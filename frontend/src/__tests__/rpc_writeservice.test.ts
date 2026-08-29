import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { RpcClient, rpcClient } from '../services/rpc/client';
import { WriteSafetyService } from '../services/rpc/writeService';
import { GovernanceRepository } from '../services/rpc/repository';
import type { EIP1193Provider } from '../services/wallet/eip6963';
import { STORAGE_PENDING_WRITE_KEY } from '../constants/network';
import type {
  BallotVoteView,
} from '../types/contract';

// Mock contract address for tests
vi.mock('../constants/network', async () => {
  const actual = await vi.importActual<any>('../constants/network');
  return {
    ...actual,
    getContractAddress: () => '0x1111111111111111111111111111111111111111',
  };
});

describe('RPC Client Deduplication & Cache Safety', () => {
  let rpc: RpcClient;

  beforeEach(() => {
    rpc = new RpcClient();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deduplicates concurrent in-flight read requests to the same method', async () => {
    let rawCallCount = 0;
    vi.spyOn(rpc, 'createGenLayerClient').mockReturnValue({
      readContract: vi.fn().mockImplementation(async () => {
        rawCallCount++;
        await new Promise((r) => setTimeout(r, 50));
        return { initialized: true, state: 'ACTIVE' };
      }),
    } as any);

    // Dispatch 3 simultaneous read calls
    const [r1, r2, r3] = await Promise.all([
      rpc.readContract('get_council', []),
      rpc.readContract('get_council', []),
      rpc.readContract('get_council', []),
    ]);

    expect(r1).toEqual({ initialized: true, state: 'ACTIVE' });
    expect(r2).toEqual({ initialized: true, state: 'ACTIVE' });
    expect(r3).toEqual({ initialized: true, state: 'ACTIVE' });
    expect(rawCallCount).toBe(1);
  });

  it('caches responses for 10 seconds and honors explicit cache invalidation', async () => {
    let callCount = 0;
    vi.spyOn(rpc, 'createGenLayerClient').mockReturnValue({
      readContract: vi.fn().mockImplementation(async () => {
        callCount++;
        return { count: callCount };
      }),
    } as any);

    const first = await rpc.readContract('get_roles_count', []);
    expect(first).toEqual({ count: 1 });

    // Second call within 10s hits cache
    const second = await rpc.readContract('get_roles_count', []);
    expect(second).toEqual({ count: 1 });
    expect(callCount).toBe(1);

    // Invalidate cache
    rpc.invalidateCache('get_roles_count');

    // Third call re-fetches
    const third = await rpc.readContract('get_roles_count', []);
    expect(third).toEqual({ count: 2 });
    expect(callCount).toBe(2);
  });

  it('reads the latest finalized state instead of a non-final snapshot', async () => {
    const readContract = vi.fn().mockResolvedValue({ initialized: true, state: 'ACTIVE' });
    vi.spyOn(rpc, 'createGenLayerClient').mockReturnValue({ readContract } as any);

    await rpc.readContract('get_council', []);

    expect(readContract).toHaveBeenCalledWith({
      address: '0x1111111111111111111111111111111111111111',
      functionName: 'get_council',
      args: [],
      transactionHashVariant: 'latest-final',
    });
  });

  it('does not retry an exhausted hourly quota', async () => {
    const readContract = vi.fn().mockRejectedValue(new Error('Rate limit exceeded: 500 requests per hour'));
    vi.spyOn(rpc, 'createGenLayerClient').mockReturnValue({ readContract } as any);

    await expect(rpc.readContract('get_council', [])).rejects.toThrow(/500 requests per hour/);
    expect(readContract).toHaveBeenCalledTimes(1);
  });
});

describe('Governance Repository - Contract Views & Pagination API', () => {
  let repo: GovernanceRepository;

  beforeEach(() => {
    repo = new GovernanceRepository();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('binds to every 18 exact Python contract view methods with exact arguments', async () => {
    const readSpy = vi.spyOn(rpcClient, 'readContract').mockResolvedValue({} as any);

    // 1. get_council
    await repo.getCouncil();
    expect(readSpy).toHaveBeenLastCalledWith('get_council');

    // 2. get_role
    await repo.getRole(1);
    expect(readSpy).toHaveBeenLastCalledWith('get_role', [1]);

    // 3. get_roles
    await repo.getRoles(0, 5);
    expect(readSpy).toHaveBeenLastCalledWith('get_roles', [0, 5]);

    // 4. get_roles_count
    readSpy.mockResolvedValueOnce(3 as any);
    const rolesCount = await repo.getRolesCount();
    expect(rolesCount).toBe(3);
    expect(readSpy).toHaveBeenLastCalledWith('get_roles_count');

    // 5. get_voters
    await repo.getVoters(0, 10);
    expect(readSpy).toHaveBeenLastCalledWith('get_voters', [0, 10]);

    // 6. get_voters_count
    readSpy.mockResolvedValueOnce(5 as any);
    const votersCount = await repo.getVotersCount();
    expect(votersCount).toBe(5);
    expect(readSpy).toHaveBeenLastCalledWith('get_voters_count');

    // 7. get_current_assessment
    await repo.getCurrentAssessment(1);
    expect(readSpy).toHaveBeenLastCalledWith('get_current_assessment', [1]);

    // 8. get_assessment_history
    await repo.getAssessmentHistory(1, 0, 10);
    expect(readSpy).toHaveBeenLastCalledWith('get_assessment_history', [1, 0, 10]);

    // 9. get_current_ballot
    await repo.getCurrentBallot(1);
    expect(readSpy).toHaveBeenLastCalledWith('get_current_ballot', [1]);

    // 10. get_ballot_votes
    await repo.getBallotVotes(1);
    expect(readSpy).toHaveBeenLastCalledWith('get_ballot_votes', [1]);

    // 11. get_release_intent
    await repo.getReleaseIntent('0xabc');
    expect(readSpy).toHaveBeenLastCalledWith('get_release_intent', ['0xabc']);

    // 12. get_release_intents
    await repo.getReleaseIntents(0, 10);
    expect(readSpy).toHaveBeenLastCalledWith('get_release_intents', [0, 10]);

    // 13. get_release_intents_count
    readSpy.mockResolvedValueOnce(2 as any);
    const intentCount = await repo.getReleaseIntentsCount();
    expect(intentCount).toBe(2);
    expect(readSpy).toHaveBeenLastCalledWith('get_release_intents_count');

    // 14. get_nonce_used
    await repo.getNonceUsed('0xadmin', 'nonce-1');
    expect(readSpy).toHaveBeenLastCalledWith('get_nonce_used', ['0xadmin', 'nonce-1']);

    // 15. get_role_authority
    await repo.getRoleAuthority(1);
    expect(readSpy).toHaveBeenLastCalledWith('get_role_authority', [1]);

    // 16. get_upgraders
    await repo.getUpgraders();
    expect(readSpy).toHaveBeenLastCalledWith('get_upgraders');

    // 17. get_code_hash
    await repo.getCodeHash();
    expect(readSpy).toHaveBeenLastCalledWith('get_code_hash');

    // 18. get_caps
    await repo.getCaps();
    expect(readSpy).toHaveBeenLastCalledWith('get_caps');
  });

  it('propagates current-assessment read failures to authoritative readback callers', async () => {
    const error = new Error('Rate limit exceeded: 500 requests per hour');
    vi.spyOn(rpcClient, 'readContract').mockRejectedValue(error);

    await expect(repo.getCurrentAssessment(1)).rejects.toThrow(/500 requests per hour/);
  });

  it('correctly aggregates paginated roles, voters, and release intents', async () => {
    // Roles pagination
    vi.spyOn(repo, 'getRolesCount').mockResolvedValue(2);
    vi.spyOn(repo, 'getRoles').mockResolvedValue([
      {
        role_id: 1,
        incumbent_wallet: '0x222',
        active_authority_wallet: '0x222',
        github_username: 'alice',
        backup_wallets: ['0x333'],
        authority_state: 'INCUMBENT',
        role_epoch: 1,
        contested: false,
        contest_reason: '',
        acknowledged: true,
        acknowledged_at: '2026-08-25T12:00:00Z',
      },
      {
        role_id: 2,
        incumbent_wallet: '0x444',
        active_authority_wallet: '0x444',
        github_username: 'bob',
        backup_wallets: ['0x555'],
        authority_state: 'INCUMBENT',
        role_epoch: 1,
        contested: false,
        contest_reason: '',
        acknowledged: false,
        acknowledged_at: '',
      },
    ]);

    const allRoles = await repo.getAllRoles();
    expect(allRoles).toHaveLength(2);
    expect(allRoles[0].github_username).toBe('alice');
    expect(allRoles[0].active_authority_wallet).toBe('0x222');

    // Voters pagination
    vi.spyOn(repo, 'getVotersCount').mockResolvedValue(2);
    vi.spyOn(repo, 'getVoters').mockResolvedValue(['0xAAA', '0xBBB']);

    const allVoters = await repo.getAllVoters();
    expect(allVoters).toEqual(['0xaaa', '0xbbb']);

    // Release intents pagination
    vi.spyOn(repo, 'getReleaseIntentsCount').mockResolvedValue(1);
    vi.spyOn(repo, 'getReleaseIntents').mockResolvedValue([
      {
        digest: '0x123',
        creator: '0x222',
        description: 'Release 1.0',
        created_at: '2026-08-25T12:00:00Z',
        status: 'COLLECTING',
        required_role_count: 2,
        approved_role_count: 1,
        role_epoch_snapshot: '{"1": 1, "2": 1}',
      },
    ]);

    const allIntents = await repo.getAllReleaseIntents();
    expect(allIntents).toHaveLength(1);
    expect(allIntents[0].creator).toBe('0x222');
    expect(allIntents[0].description).toBe('Release 1.0');
  });

  it('correctly maps ballot vote derivation from get_ballot_votes', async () => {
    const mockVotes: BallotVoteView[] = [
      {
        voter: '0x5555555555555555555555555555555555555555',
        choice: 'YES',
      },
      {
        voter: '0x6666666666666666666666666666666666666666',
        choice: 'NO',
      },
    ];

    vi.spyOn(rpcClient, 'readContract').mockResolvedValue(mockVotes);

    const votes = await repo.getBallotVotes(1);
    expect(votes).toHaveLength(2);
    expect(votes[0].choice).toBe('YES');
    expect(votes.some((v) => v.voter === '0x5555555555555555555555555555555555555555')).toBe(true);
  });
});

describe('Write Safety Service Single-Flight & Recovery Invariants', () => {
  let service: WriteSafetyService;

  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    service = new WriteSafetyService();
  });

  afterEach(() => {
    service.clearCurrentOperation();
    vi.restoreAllMocks();
  });

  it('probes storage capability and prevents write if browser storage is unavailable', async () => {
    vi.spyOn(service, 'probeStorageCapability').mockReturnValue(false);

    const mockProvider: EIP1193Provider = {
      request: vi.fn(),
    };

    await expect(
      service.executeWrite(
        mockProvider,
        '0x2222222222222222222222222222222222222222',
        'freeze_council',
        [],
        async () => true
      )
    ).rejects.toThrow(/Browser storage is unavailable/);

    expect(service.getCurrentOperation()).toBeNull();
  });

  it('maintains in-flight single-flight lock and rejects duplicate concurrent writes', async () => {
    const mockProvider: EIP1193Provider = {
      request: vi.fn(),
    };

    let writeResolve: ((val: any) => void) | null = null;
    const writePromise = new Promise((resolve) => {
      writeResolve = resolve;
    });

    vi.spyOn(rpcClient, 'createGenLayerClient').mockReturnValue({
      writeContract: vi.fn().mockReturnValue(writePromise),
      waitForTransactionReceipt: vi.fn().mockResolvedValue({
        status: 'FINALIZED',
        result: 'SUCCESS',
        txExecutionResult: 'SUCCESS',
      }),
    } as any);

    const rpcSpy = vi.spyOn(service as any, 'probeStorageCapability').mockReturnValue(true);

    // Start first write
    void service.executeWrite(
      mockProvider,
      '0x2222222222222222222222222222222222222222',
      'add_voter',
      ['0x3333333333333333333333333333333333333333'],
      async () => true
    );

    // Immediate second write must be rejected by single-flight lock
    await expect(
      service.executeWrite(
        mockProvider,
        '0x2222222222222222222222222222222222222222',
        'add_voter',
        ['0x4444444444444444444444444444444444444444'],
        async () => true
      )
    ).rejects.toThrow(/A transaction write or reconciliation is already in progress/);

    // Complete first write
    writeResolve!('0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    rpcSpy.mockRestore();
  });

  it('CRITICAL: false authoritative readback must transition to RECOVERABLE_FAILURE and throw (never VERIFIED_SUCCESS)', async () => {
    const mockProvider: EIP1193Provider = {
      request: vi.fn(),
    };

    vi.spyOn(rpcClient, 'createGenLayerClient').mockReturnValue({
      writeContract: vi.fn().mockResolvedValue('0x9999999999999999999999999999999999999999999999999999999999999999'),
      waitForTransactionReceipt: vi.fn().mockResolvedValue({
        status: 'FINALIZED',
        result: 'SUCCESS',
        txExecutionResult: 'SUCCESS',
      }),
    } as any);

    vi.spyOn(service as any, 'probeStorageCapability').mockReturnValue(true);

    // Readback function returns false
    const failingReadback = vi.fn().mockResolvedValue(false);

    await expect(
      service.executeWrite(
        mockProvider,
        '0x2222222222222222222222222222222222222222',
        'freeze_council',
        [],
        failingReadback
      )
    ).rejects.toThrow(/Authoritative state readback failed to confirm expected state changes/);

    const currentOp = service.getCurrentOperation();
    expect(currentOp).not.toBeNull();
    expect(currentOp?.stage).toBe('RECOVERABLE_FAILURE');
    expect(currentOp?.stage).not.toBe('VERIFIED_SUCCESS');
  });

  it('does not retry authoritative readback after an exhausted hourly quota', async () => {
    const mockProvider: EIP1193Provider = { request: vi.fn() };
    vi.spyOn(rpcClient, 'createGenLayerClient').mockReturnValue({
      writeContract: vi.fn().mockResolvedValue('0x9999999999999999999999999999999999999999999999999999999999999999'),
      waitForTransactionReceipt: vi.fn().mockResolvedValue({
        status: 'FINALIZED',
        result: 'SUCCESS',
        txExecutionResult: 'SUCCESS',
      }),
    } as any);
    vi.spyOn(service as any, 'probeStorageCapability').mockReturnValue(true);

    const readback = vi.fn().mockRejectedValue(new Error('Rate limit exceeded: 500 requests per hour'));

    await expect(
      service.executeWrite(
        mockProvider,
        '0x2222222222222222222222222222222222222222',
        'assess_vacancy',
        [1],
        readback
      )
    ).rejects.toThrow(/500 requests per hour/);

    expect(readback).toHaveBeenCalledTimes(1);
    expect(service.getCurrentOperation()?.stage).toBe('RECOVERABLE_FAILURE');
  });

  it('restored persisted operation requires receipt and authoritative readback before verified success', async () => {
    const pendingOp = {
      id: 'tx_restored_1',
      hash: '0x8888888888888888888888888888888888888888888888888888888888888888',
      method: 'freeze_council',
      args: [],
      actor: '0x2222222222222222222222222222222222222222',
      chainId: 61999,
      contractAddress: '0x1111111111111111111111111111111111111111',
      timestamp: Date.now() - 10000,
      stage: 'CONSENSUS_PENDING',
    };

    window.sessionStorage.setItem(STORAGE_PENDING_WRITE_KEY, JSON.stringify(pendingOp));

    let receiptResolve: ((val: any) => void) | null = null;
    const receiptPromise = new Promise((resolve) => {
      receiptResolve = resolve;
    });

    vi.spyOn(rpcClient, 'createGenLayerClient').mockReturnValue({
      waitForTransactionReceipt: vi.fn().mockReturnValue(receiptPromise),
    } as any);
    vi.spyOn(rpcClient, 'readContract').mockResolvedValue({ initialized: true, state: 'ACTIVE' } as any);

    // Initialize new service instance which triggers reconcileOnLoad
    const restoredService = new WriteSafetyService();

    expect(restoredService.getCurrentOperation()?.hash).toBe(pendingOp.hash);
    expect(restoredService.getCurrentOperation()?.stage).toBe('CONSENSUS_PENDING');

    // Attempting a write while reconciliation is in-flight must be rejected
    const mockProvider: EIP1193Provider = { request: vi.fn() };
    await expect(
      restoredService.executeWrite(
        mockProvider,
        '0x2222222222222222222222222222222222222222',
        'freeze_council',
        [],
        async () => true
      )
    ).rejects.toThrow(/A transaction write or reconciliation is already in progress/);

    // Resolve receipt on Studionet with success
    receiptResolve!({
      status: 'FINALIZED',
      result: 'SUCCESS',
      txExecutionResult: 'SUCCESS',
    });

    await new Promise((r) => setTimeout(r, 50));

    expect(restoredService.getCurrentOperation()?.stage).toBe('VERIFIED_SUCCESS');
  });

  it('does not verify a restored transaction when authoritative readback fails', async () => {
    window.sessionStorage.setItem(STORAGE_PENDING_WRITE_KEY, JSON.stringify({
      id: 'tx_restored_2',
      hash: '0x7777777777777777777777777777777777777777777777777777777777777777',
      method: 'freeze_council',
      args: [],
      actor: '0x2222222222222222222222222222222222222222',
      chainId: 61999,
      contractAddress: '0x1111111111111111111111111111111111111111',
      timestamp: Date.now(),
      stage: 'CONSENSUS_PENDING',
    }));
    vi.spyOn(rpcClient, 'createGenLayerClient').mockReturnValue({
      waitForTransactionReceipt: vi.fn().mockResolvedValue({
        status: 'FINALIZED', result: 'SUCCESS', txExecutionResult: 'SUCCESS',
      }),
    } as any);
    vi.spyOn(rpcClient, 'readContract').mockResolvedValue({ initialized: true, state: 'DRAFT' } as any);

    const restoredService = new WriteSafetyService();
    await new Promise((r) => setTimeout(r, 50));
    expect(restoredService.getCurrentOperation()?.stage).toBe('RECOVERABLE_FAILURE');
    expect(restoredService.getCurrentOperation()?.error).toMatch(/authoritative state readback/i);
  });
});
