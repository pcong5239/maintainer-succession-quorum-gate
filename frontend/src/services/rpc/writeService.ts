import { TransactionStatus, type Hash } from 'genlayer-js/types';
import {
  STUDIONET_CHAIN_ID,
  getContractAddress,
  isValidAddress,
  STORAGE_PENDING_WRITE_KEY,
  TRANSACTION_MONITOR_DEADLINE_MS,
} from '../../constants/network';
import { rpcClient } from './client';
import { repository } from './repository';
import type { EIP1193Provider } from '../wallet/eip6963';
import type {
  PendingWriteOperation,
  WriteResult,
} from '../../types/contract';

const isNonRetryableQuotaError = (error: unknown): boolean =>
  String((error as any)?.message || error || '').toLowerCase().includes('requests per hour');

export class WriteSafetyService {
  private inFlightLock = false;
  private currentOperation: PendingWriteOperation | null = null;
  private listeners: Set<(op: PendingWriteOperation | null) => void> = new Set();

  constructor() {
    this.reconcileOnLoad();
  }

  public subscribe(listener: (op: PendingWriteOperation | null) => void): () => void {
    this.listeners.add(listener);
    listener(this.currentOperation);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener(this.currentOperation);
      } catch (err) {
        console.error('Error notifying write safety listener:', err);
      }
    }
  }

  /**
   * Probe storage capability to guarantee durable recovery before submitting writes.
   */
  public probeStorageCapability(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const testKey = `__msqg_storage_probe_${Date.now()}`;
      window.sessionStorage.setItem(testKey, '1');
      const val = window.sessionStorage.getItem(testKey);
      window.sessionStorage.removeItem(testKey);
      return val === '1';
    } catch {
      try {
        const testKey = `__msqg_storage_probe_${Date.now()}`;
        window.localStorage.setItem(testKey, '1');
        const val = window.localStorage.getItem(testKey);
        window.localStorage.removeItem(testKey);
        return val === '1';
      } catch {
        return false;
      }
    }
  }

  private persistPendingOperation(op: PendingWriteOperation): void {
    try {
      const data = JSON.stringify(op);
      window.sessionStorage.setItem(STORAGE_PENDING_WRITE_KEY, data);
    } catch {
      try {
        const data = JSON.stringify(op);
        window.localStorage.setItem(STORAGE_PENDING_WRITE_KEY, data);
      } catch (e) {
        console.warn('Failed to persist pending write operation:', e);
      }
    }
  }

  private clearPersistedOperation(): void {
    try {
      window.sessionStorage.removeItem(STORAGE_PENDING_WRITE_KEY);
    } catch (e) {
      console.warn('Error clearing sessionStorage pending write:', e);
    }
    try {
      window.localStorage.removeItem(STORAGE_PENDING_WRITE_KEY);
    } catch (e) {
      console.warn('Error clearing localStorage pending write:', e);
    }
  }

  private async reconcileRestoredOperation(hash: string): Promise<void> {
    try {
      const client = rpcClient.createGenLayerClient();
      const receipt: any = await client.waitForTransactionReceipt({
        hash: hash as Hash,
        status: TransactionStatus.FINALIZED,
        interval: 2500,
        retries: 2,
      });

      if (!receipt) {
        if (this.currentOperation) {
          this.currentOperation.stage = 'RECOVERABLE_FAILURE';
          this.currentOperation.error = 'Restored transaction could not be finalized on Studionet.';
          this.persistPendingOperation(this.currentOperation);
          this.notify();
        }
        return;
      }

      const finalizedStatus = String(receipt.statusName ?? receipt.status);
      const consensusResult = String(receipt.resultName ?? receipt.result);
      const leaderReceipt = receipt?.consensus_data?.leader_receipt?.[0];
      const execResult = String(
        receipt.txExecutionResultName ??
          receipt.txExecutionResult ??
          leaderReceipt?.execution_result ??
          leaderReceipt?.genvm_result ??
          ''
      );

      const isFinalized = finalizedStatus === 'FINALIZED' || finalizedStatus === '7';
      const isConsensusSuccess = ['SUCCESS', 'AGREE', 'MAJORITY_AGREE', '1', '6'].includes(consensusResult);
      const isExecSuccess = !execResult || ['SUCCESS', 'FINISHED_WITH_RETURN', '1', ''].includes(execResult);

      if (isFinalized && isConsensusSuccess && isExecSuccess) {
        if (this.currentOperation) {
          rpcClient.invalidateCache();
          this.currentOperation.stage = 'AUTHORITATIVE_READBACK';
          this.persistPendingOperation(this.currentOperation);
          this.notify();

          const readbackSuccess = await this.verifyRestoredReadback(this.currentOperation);
          if (!readbackSuccess) {
            throw new Error(
              'Restored transaction finalized, but authoritative state readback did not confirm its expected transition.'
            );
          }

          this.currentOperation.stage = 'VERIFIED_SUCCESS';
          this.currentOperation.receipt = {
            status: finalizedStatus,
            result: consensusResult,
            executionResult: execResult,
          };
          this.persistPendingOperation(this.currentOperation);
          this.notify();
        }
      } else {
        if (this.currentOperation) {
          this.currentOperation.stage = 'RECOVERABLE_FAILURE';
          this.currentOperation.error = `Restored transaction reconciliation failed (status: ${finalizedStatus}, result: ${consensusResult}, exec: ${execResult})`;
          this.persistPendingOperation(this.currentOperation);
          this.notify();
        }
      }
    } catch (err: any) {
      if (this.currentOperation) {
        this.currentOperation.stage = 'RECOVERABLE_FAILURE';
        this.currentOperation.error = err?.message || 'Failed to reconcile restored transaction on Studionet.';
        this.persistPendingOperation(this.currentOperation);
        this.notify();
      }
    } finally {
      this.inFlightLock = false;
    }
  }

  private async verifyRestoredReadback(op: PendingWriteOperation): Promise<boolean> {
    const roleId = Number(op.args[0]);
    switch (op.method) {
      case 'create_council':
        return repository.getNonceUsed(op.actor, String(op.args[0]));
      case 'add_role': {
        const role = await repository.getRole(roleId);
        return role.role_id === roleId;
      }
      case 'add_voter':
        return (await repository.getAllVoters()).includes(String(op.args[0]).toLowerCase());
      case 'freeze_council':
        return (await repository.getCouncil()).state === 'ACTIVE';
      case 'acknowledge_role': {
        const role = await repository.getRole(roleId);
        return Boolean(op.args[1]) ? role.contested : role.acknowledged;
      }
      case 'assess_vacancy':
      case 'retry_unresolved':
        return Boolean(await repository.getCurrentAssessment(roleId));
      case 'cast_vote':
        return (await repository.getBallotVotes(roleId)).some(
          (vote) => vote.voter.toLowerCase() === op.actor && vote.choice === String(op.args[1])
        );
      case 'accept_succession': {
        const role = await repository.getRole(roleId);
        return role.authority_state === 'SUCCESSOR_ACTIVE' &&
          role.active_authority_wallet.toLowerCase() === op.actor;
      }
      case 'decline_succession':
        return (await repository.getCurrentBallot(roleId))?.status === 'DECLINED';
      case 'finalize_or_expire_ballot':
        return (await repository.getCurrentBallot(roleId))?.status !== 'ACTIVE';
      case 'create_release_intent':
        return (await repository.getReleaseIntent(String(op.args[0]))).digest === String(op.args[0]).toLowerCase();
      case 'approve_release_intent':
        return (await repository.getReleaseIntent(String(op.args[0]))).approved_role_count > 0;
      case 'finalize_release_intent': {
        const status = (await repository.getReleaseIntent(String(op.args[0]))).status;
        return status === 'APPROVED' || status === 'EXPIRED';
      }
      default:
        return false;
    }
  }

  private reconcileOnLoad(): void {
    if (typeof window === 'undefined') return;
    try {
      const raw =
        window.sessionStorage.getItem(STORAGE_PENDING_WRITE_KEY) ||
        window.localStorage.getItem(STORAGE_PENDING_WRITE_KEY);
      if (raw) {
        const op: PendingWriteOperation = JSON.parse(raw);
        // Only restore if within reasonable window (15 minutes) and had a submitted hash
        if (Date.now() - op.timestamp < 900000 && op.hash) {
          this.currentOperation = {
            ...op,
            stage: 'CONSENSUS_PENDING',
          };
          this.inFlightLock = true;
          // Asynchronously perform real reconciliation on Studionet
          void this.reconcileRestoredOperation(op.hash);
        } else {
          this.clearPersistedOperation();
        }
      }
    } catch (err) {
      console.warn('Failed to reconcile pending write on load:', err);
    }
  }

  public getCurrentOperation(): PendingWriteOperation | null {
    return this.currentOperation;
  }

  public clearCurrentOperation(): void {
    this.currentOperation = null;
    this.inFlightLock = false;
    this.clearPersistedOperation();
    this.notify();
  }

  /**
   * Execute a contract write method with end-to-end safety checks and readback verification.
   */
  public async executeWrite(
    provider: EIP1193Provider,
    account: string,
    method: string,
    args: unknown[],
    readbackFn: () => Promise<boolean>,
    normalizedSummary: string = ''
  ): Promise<WriteResult> {
    const contractAddress = getContractAddress();
    if (!isValidAddress(contractAddress)) {
      throw new Error(
        'Contract address is not configured or invalid. Please configure VITE_CONTRACT_ADDRESS.'
      );
    }

    if (!account || !isValidAddress(account)) {
      throw new Error('Valid connected wallet account is required to execute transaction.');
    }

    // Prevent writing if an unresolved operation exists or lock is active
    if (
      this.inFlightLock ||
      (this.currentOperation &&
        this.currentOperation.stage !== 'VERIFIED_SUCCESS' &&
        this.currentOperation.stage !== 'RECOVERABLE_FAILURE')
    ) {
      throw new Error(
        'A transaction write or reconciliation is already in progress. Please wait for resolution.'
      );
    }

    // 1. Durability probe
    const storageOk = this.probeStorageCapability();
    if (!storageOk) {
      throw new Error(
        'Browser storage is unavailable. Write aborted to prevent unrecoverable transaction state.'
      );
    }

    // 2. Establish single-flight lock and initial operation state
    this.inFlightLock = true;
    const opId = `tx_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    this.currentOperation = {
      id: opId,
      method,
      args,
      normalizedArgsSummary: normalizedSummary || `${method}(${args.length} args)`,
      actor: account.toLowerCase(),
      chainId: STUDIONET_CHAIN_ID,
      contractAddress: contractAddress.toLowerCase(),
      timestamp: Date.now(),
      stage: 'VALIDATING',
    };
    this.persistPendingOperation(this.currentOperation);
    this.notify();

    try {
      // 3. Awaiting signature
      this.currentOperation.stage = 'AWAITING_SIGNATURE';
      this.persistPendingOperation(this.currentOperation);
      this.notify();

      const client = rpcClient.createGenLayerClient(account, provider);
      const txHash = (await client.writeContract({
        address: contractAddress as `0x${string}`,
        functionName: method,
        args: args as any,
        value: 0n,
      })) as `0x${string}`;

      if (!txHash || !txHash.startsWith('0x')) {
        throw new Error('Write invocation did not return a valid transaction hash.');
      }

      // 4. Submitted & Consensus Pending
      this.currentOperation.hash = txHash;
      this.currentOperation.stage = 'SUBMITTED';
      this.persistPendingOperation(this.currentOperation);
      this.notify();

      this.currentOperation.stage = 'CONSENSUS_PENDING';
      this.persistPendingOperation(this.currentOperation);
      this.notify();

      // 5. Monitor transaction with timeout
      const startTime = Date.now();
      let receipt: any = null;

      while (Date.now() - startTime < TRANSACTION_MONITOR_DEADLINE_MS) {
        if (typeof document !== 'undefined' && document.hidden) {
          await new Promise((r) => setTimeout(r, 1000));
          continue;
        }

        try {
          receipt = await client.waitForTransactionReceipt({
            hash: txHash as Hash,
            status: TransactionStatus.FINALIZED,
            interval: 2500,
            retries: 2,
          });
          if (receipt) break;
        } catch {
          await new Promise((r) => setTimeout(r, 2500));
        }
      }

      if (!receipt) {
        throw new Error(
          `Transaction ${txHash} did not finalize within the 10-minute monitor window.`
        );
      }

      // 6. Verify finality
      const finalizedStatus = String(receipt.statusName ?? receipt.status);
      if (finalizedStatus !== 'FINALIZED' && finalizedStatus !== '7') {
        throw new Error(`Transaction finality check failed (status: ${finalizedStatus}).`);
      }

      this.currentOperation.stage = 'FINALIZED';
      this.persistPendingOperation(this.currentOperation);
      this.notify();

      // 7. Verify consensus and execution result
      this.currentOperation.stage = 'VERIFYING_EXECUTION';
      this.persistPendingOperation(this.currentOperation);
      this.notify();

      const consensusResult = String(receipt.resultName ?? receipt.result);
      if (!['SUCCESS', 'AGREE', 'MAJORITY_AGREE', '1', '6'].includes(consensusResult)) {
        throw new Error(`Consensus validation rejected transaction (result: ${consensusResult}).`);
      }

      const leaderReceipt = receipt?.consensus_data?.leader_receipt?.[0];
      const execResult = String(
        receipt.txExecutionResultName ??
          receipt.txExecutionResult ??
          leaderReceipt?.execution_result ??
          leaderReceipt?.genvm_result ??
          ''
      );

      if (execResult && !['SUCCESS', 'FINISHED_WITH_RETURN', '1', ''].includes(execResult)) {
        throw new Error(`Contract execution failed with status: ${execResult}.`);
      }

      // 8. Invalidate affected read caches
      rpcClient.invalidateCache();

      // 9. Authoritative Readback (bounded retry window)
      this.currentOperation.stage = 'AUTHORITATIVE_READBACK';
      this.persistPendingOperation(this.currentOperation);
      this.notify();

      let readbackSuccess = false;
      const readbackStart = Date.now();
      while (Date.now() - readbackStart < 4000) {
        try {
          readbackSuccess = await readbackFn();
          if (readbackSuccess) break;
        } catch (rbErr) {
          if (isNonRetryableQuotaError(rbErr)) {
            throw rbErr;
          }
          console.warn('Readback attempt encountered error, retrying:', rbErr);
        }
        await new Promise((r) => setTimeout(r, 600));
      }

      // 10. If readback failed after retry window, must transition to RECOVERABLE_FAILURE and throw
      if (!readbackSuccess) {
        throw new Error(
          'Authoritative state readback failed to confirm expected state changes after transaction finalization.'
        );
      }

      // 11. Verified Success ONLY if readback succeeded
      this.currentOperation.stage = 'VERIFIED_SUCCESS';
      this.currentOperation.receipt = {
        status: finalizedStatus,
        result: consensusResult,
        executionResult: execResult,
      };
      this.persistPendingOperation(this.currentOperation);
      this.notify();

      return {
        hash: txHash,
        stage: 'VERIFIED_SUCCESS',
        readbackSuccess: true,
      };
    } catch (err: any) {
      console.error(`Write operation failed for ${method}:`, err);
      if (this.currentOperation) {
        this.currentOperation.stage = 'RECOVERABLE_FAILURE';
        this.currentOperation.error = err?.message || 'Transaction execution failed.';
        this.persistPendingOperation(this.currentOperation);
        this.notify();
      }
      throw err;
    } finally {
      this.inFlightLock = false;
    }
  }
}

export const writeSafetyService = new WriteSafetyService();
