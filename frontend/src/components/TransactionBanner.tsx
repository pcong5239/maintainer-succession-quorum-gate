import React, { useEffect, useState } from 'react';
import { writeSafetyService } from '../services/rpc/writeService';
import type { PendingWriteOperation } from '../types/contract';
import { STUDIONET_EXPLORER_URL, formatHash } from '../constants/network';

export const TransactionBanner: React.FC = () => {
  const [operation, setOperation] = useState<PendingWriteOperation | null>(
    writeSafetyService.getCurrentOperation()
  );

  useEffect(() => {
    return writeSafetyService.subscribe((op) => {
      setOperation(op ? { ...op } : null);
    });
  }, []);

  if (!operation || operation.stage === 'IDLE') return null;

  const isSuccess = operation.stage === 'VERIFIED_SUCCESS';
  const isFailed = operation.stage === 'RECOVERABLE_FAILURE';
  const isPending = !isSuccess && !isFailed;

  return (
    <section
      className="tx-surface"
      role="region"
      aria-label="Transaction Status Surface"
      aria-live="polite"
    >
      <div className="tx-surface-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="tx-stage-badge">{operation.stage}</span>
          <strong style={{ fontSize: '0.9375rem' }}>{operation.method}</strong>
        </div>

        {(isSuccess || isFailed) && (
          <button
            type="button"
            className="btn btn-secondary"
            style={{ minHeight: '28px', padding: '2px 8px', fontSize: '0.75rem' }}
            onClick={() => writeSafetyService.clearCurrentOperation()}
          >
            Dismiss
          </button>
        )}
      </div>

      <div className="tx-details">
        <p style={{ marginBottom: '4px' }}>
          <span>Summary: </span>
          <strong>{operation.normalizedArgsSummary}</strong>
        </p>

        {operation.hash && (
          <p style={{ marginBottom: '4px' }}>
            <span>Transaction Hash: </span>
            <a
              href={`${STUDIONET_EXPLORER_URL}/tx/${operation.hash}`}
              target="_blank"
              rel="noreferrer"
              className="tx-mono"
              style={{ color: 'var(--cobalt-primary)' }}
            >
              {formatHash(operation.hash, 8)}
            </a>
          </p>
        )}

        {isPending && (
          <p style={{ color: 'var(--cobalt-primary)', fontStyle: 'italic', fontSize: '0.8125rem' }}>
            {operation.stage === 'AWAITING_SIGNATURE' && 'Please confirm the signature in your wallet...'}
            {operation.stage === 'CONSENSUS_PENDING' && 'Awaiting GenLayer validator consensus & finality...'}
            {operation.stage === 'VERIFYING_EXECUTION' && 'Verifying contract execution result...'}
            {operation.stage === 'AUTHORITATIVE_READBACK' && 'Performing authoritative post-write readback...'}
          </p>
        )}

        {isSuccess && (
          <p style={{ color: 'var(--status-success-text)', fontWeight: 600 }}>
            Transaction confirmed and state transition verified on GenLayer Studionet.
          </p>
        )}

        {isFailed && (
          <p style={{ color: 'var(--status-danger-text)', fontWeight: 600 }}>
            Error: {operation.error || 'Transaction execution failed.'}
          </p>
        )}
      </div>
    </section>
  );
};
