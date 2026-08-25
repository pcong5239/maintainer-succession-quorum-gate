import React, { useState } from 'react';
import { useWallet } from '../services/wallet/WalletContext';
import { writeSafetyService } from '../services/rpc/writeService';
import { repository } from '../services/rpc/repository';
import type { FullCouncilState } from '../types/contract';
import { formatAddress, formatHash } from '../constants/network';

interface ReleaseGateWorkbenchProps {
  state: FullCouncilState;
  onRefresh: () => void;
}

export const ReleaseGateWorkbench: React.FC<ReleaseGateWorkbenchProps> = ({ state, onRefresh }) => {
  const { isConnected, account, selectedProvider } = useWallet();
  const council = state.council;
  const intents = state.releaseIntents;
  const roles = state.roles;

  // Create Release Intent state
  const [digest, setDigest] = useState('');
  const [description, setDescription] = useState('');

  // Status / error messages
  const [actionError, setActionError] = useState<string | null>(null);

  // Check if connected account holds active authority on any maintainer role
  const activeRole = roles.find(
    (r) =>
      account &&
      r.active_authority_wallet.toLowerCase() === account.toLowerCase() &&
      (r.authority_state === 'INCUMBENT' || r.authority_state === 'SUCCESSOR_ACTIVE')
  );

  const handleCreateReleaseIntent = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    if (!selectedProvider || !account) return;

    if (!/^[0-9a-fA-F]{64}$/.test(digest.trim())) {
      setActionError('Release digest must be an exact 64-character hexadecimal SHA-256 hash.');
      return;
    }
    if (!description.trim()) {
      setActionError('Description is required for the release intent.');
      return;
    }

    try {
      await writeSafetyService.executeWrite(
        selectedProvider.provider,
        account,
        'create_release_intent',
        [digest.trim().toLowerCase(), description.trim()],
        async () => {
          const intent = await repository.getReleaseIntent(digest.trim().toLowerCase());
          return intent && intent.digest === digest.trim().toLowerCase();
        },
        `create_release_intent(${formatHash(digest.trim(), 4)}, "${description.trim()}")`
      );
      setDigest('');
      setDescription('');
      onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to create release intent.');
    }
  };

  const handleApproveRelease = async (intentDigest: string) => {
    setActionError(null);
    if (!selectedProvider || !account) return;

    try {
      await writeSafetyService.executeWrite(
        selectedProvider.provider,
        account,
        'approve_release_intent',
        [intentDigest],
        async () => {
          const intent = await repository.getReleaseIntent(intentDigest);
          return intent && intent.approved_role_count > 0;
        },
        `approve_release_intent(${formatHash(intentDigest, 4)})`
      );
      onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to approve release intent.');
    }
  };

  const handleFinalizeRelease = async (intentDigest: string) => {
    setActionError(null);
    if (!selectedProvider || !account) return;

    try {
      await writeSafetyService.executeWrite(
        selectedProvider.provider,
        account,
        'finalize_release_intent',
        [intentDigest],
        async () => {
          const intent = await repository.getReleaseIntent(intentDigest);
          return intent?.status === 'APPROVED' || intent?.status === 'EXPIRED';
        },
        `finalize_release_intent(${formatHash(intentDigest, 4)})`
      );
      onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to finalize release intent.');
    }
  };

  if (!council?.initialized) {
    return (
      <div className="panel" style={{ textAlign: 'center', padding: '40px 20px' }}>
        <p>Council is not initialized.</p>
      </div>
    );
  }

  return (
    <div className="workbench-grid">
      {/* Column 1: Release Intents Register */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">App-Local Release Gate ({intents.length})</h2>
        </div>

        <div
          style={{
            background: 'var(--bg-surface-subtle)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-sm)',
            padding: '12px',
            fontSize: '0.8125rem',
            color: 'var(--text-secondary)',
            marginBottom: '16px',
          }}
        >
          <strong>Epoch Invalidation Invariant: </strong>
          Release intents capture the active role epochs at creation. If maintainer succession activates for any role, its epoch increments and all prior release approvals under stale snapshots are automatically invalidated and reported as <code>EXPIRED</code>.
        </div>

        {intents.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            No release intents registered yet.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {intents.map((it) => (
              <div
                key={it.digest}
                style={{
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span className="tx-mono" style={{ fontWeight: 600 }}>
                    {formatHash(it.digest, 8)}
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <span
                      className={`status-chip ${
                        it.status === 'APPROVED'
                          ? 'success'
                          : it.status === 'EXPIRED'
                          ? 'danger'
                          : 'warning'
                      }`}
                    >
                      {it.status}
                    </span>
                  </div>
                </div>

                <div style={{ fontSize: '0.875rem', marginBottom: '8px' }}>
                  <strong>{it.description}</strong>
                </div>

                <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                  <div>
                    Creator: <span className="tx-mono">{formatAddress(it.creator, 6)}</span> at {it.created_at}
                  </div>
                  <div>
                    Role Approvals:{' '}
                    <strong>
                      {it.approved_role_count} / {it.required_role_count} required
                    </strong>
                  </div>
                  {(() => {
                    let epochEntries: [string, number][] = [];
                    if (typeof it.role_epoch_snapshot === 'string') {
                      try {
                        epochEntries = Object.entries(JSON.parse(it.role_epoch_snapshot));
                      } catch {
                        epochEntries = [];
                      }
                    } else if (it.role_epoch_snapshot && typeof it.role_epoch_snapshot === 'object') {
                      epochEntries = Object.entries(it.role_epoch_snapshot as any);
                    }
                    if (epochEntries.length === 0) return null;
                    return (
                      <div style={{ marginTop: '4px' }}>
                        Epoch Snapshot:{' '}
                        {epochEntries.map(([rId, ep]) => (
                          <span key={rId} className="tx-mono" style={{ marginRight: '6px' }}>
                            Role #{rId}: ep {String(ep)}
                          </span>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                  {activeRole && it.status === 'COLLECTING' && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: '32px', padding: '4px 12px', fontSize: '0.8125rem' }}
                      onClick={() => handleApproveRelease(it.digest)}
                      disabled={!isConnected}
                    >
                      Approve as Role #{activeRole.role_id}
                    </button>
                  )}
                  {it.status === 'COLLECTING' && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: '32px', padding: '4px 12px', fontSize: '0.8125rem' }}
                      onClick={() => handleFinalizeRelease(it.digest)}
                      disabled={!isConnected}
                    >
                      Finalize Release
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Column 2: Create Release Intent Form */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Submit Release Intent</h2>
        </div>

        {actionError && (
          <div className="alert alert-danger" role="alert">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              style={{ background: 'none', border: 'none', cursor: 'pointer' }}
            >
              x
            </button>
          </div>
        )}

        <form onSubmit={handleCreateReleaseIntent}>
          <div className="form-group">
            <label className="form-label" htmlFor="input-rel-digest">
              Release Bundle SHA-256 Digest (64-hex)
            </label>
            <input
              id="input-rel-digest"
              className="form-input mono"
              type="text"
              placeholder="e.g. 64-hex package bundle hash"
              value={digest}
              onChange={(e) => setDigest(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="input-rel-description">
              Release Description / Version Tag
            </label>
            <textarea
              id="input-rel-description"
              className="form-textarea"
              placeholder="e.g. Release v2.4.0 — Security patch and maintenance updates"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={!isConnected || council.state !== 'ACTIVE'}
          >
            Create Release Intent
          </button>
        </form>
      </div>
    </div>
  );
};
