import React, { useState } from 'react';
import { useWallet } from '../services/wallet/WalletContext';
import { writeSafetyService } from '../services/rpc/writeService';
import { repository } from '../services/rpc/repository';
import type { FullCouncilState } from '../types/contract';
import { formatAddress } from '../constants/network';

interface SuccessionWorkbenchProps {
  state: FullCouncilState;
  onRefresh: () => void;
}

export const SuccessionWorkbench: React.FC<SuccessionWorkbenchProps> = ({ state, onRefresh }) => {
  const { isConnected, account, selectedProvider } = useWallet();
  const council = state.council;
  const activeBallot = state.activeBallot;
  const isQuorumReached =
    !!activeBallot &&
    !!council &&
    activeBallot.status === 'ACTIVE' &&
    activeBallot.yes_votes >= council.quorum;

  const [actionError, setActionError] = useState<string | null>(null);

  const isCandidate =
    isConnected &&
    account &&
    activeBallot?.candidate_wallet?.toLowerCase() === account.toLowerCase();

  const handleAcceptSuccession = async () => {
    setActionError(null);
    if (!selectedProvider || !account || !activeBallot) return;

    try {
      await writeSafetyService.executeWrite(
        selectedProvider.provider,
        account,
        'accept_succession',
        [activeBallot.role_id],
        async () => {
          const role = await repository.getRole(activeBallot.role_id);
          return role.authority_state === 'SUCCESSOR_ACTIVE';
        },
        `accept_succession(role_id: ${activeBallot.role_id})`
      );
      onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to accept succession.');
    }
  };

  const handleDeclineSuccession = async () => {
    setActionError(null);
    if (!selectedProvider || !account || !activeBallot) return;

    try {
      await writeSafetyService.executeWrite(
        selectedProvider.provider,
        account,
        'decline_succession',
        [activeBallot.role_id],
        async () => {
          const ballot = await repository.getCurrentBallot(activeBallot.role_id);
          return ballot?.status === 'DECLINED';
        },
        `decline_succession(role_id: ${activeBallot.role_id})`
      );
      onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to decline succession.');
    }
  };

  return (
    <div className="workbench-grid">
      {/* Column 1: Succession Activation Status */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Succession Activation Status</h2>
          {activeBallot && (
            <span
              className={`status-chip ${
                isQuorumReached
                  ? 'success'
                  : activeBallot.status === 'ACCEPTED'
                  ? 'info'
                  : 'neutral'
              }`}
            >
              {isQuorumReached ? 'QUORUM REACHED' : activeBallot.status}
            </span>
          )}
        </div>

        {isQuorumReached && activeBallot ? (
          <div>
            <div className="alert alert-success">
              Succession ballot has passed quorum ({activeBallot.yes_votes}/{council?.quorum} YES votes). Candidate acceptance is pending.
            </div>

            <table className="data-table" style={{ marginBottom: '20px' }}>
              <tbody>
                <tr>
                  <th>Target Role</th>
                  <td>
                    <strong>Role #{activeBallot.role_id}</strong>
                  </td>
                </tr>
                <tr>
                  <th>Selected Candidate</th>
                  <td className="tx-mono">{formatAddress(activeBallot.candidate_wallet, 6)}</td>
                </tr>
                <tr>
                  <th>Backup Rank</th>
                  <td>Rank #{activeBallot.backup_index + 1}</td>
                </tr>
                <tr>
                  <th>Votes In Favor</th>
                  <td>
                    <strong>{activeBallot.yes_votes} YES votes</strong>
                  </td>
                </tr>
              </tbody>
            </table>

            <div
              style={{
                background: 'var(--bg-surface-subtle)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                padding: '12px',
                fontSize: '0.8125rem',
                color: 'var(--text-secondary)',
              }}
            >
              <strong>Governance Consequence: </strong>
              Accepting succession immediately transitions Role #{activeBallot.role_id} authority state to <code>SUCCESSOR_ACTIVE</code> and increments <code>role_epoch</code>. All pending app-local release approvals created under prior epochs will be automatically marked as <code>EXPIRED</code>.
            </div>
          </div>
        ) : (
          <div style={{ padding: '32px 0', textAlign: 'center', color: 'var(--text-secondary)' }}>
            <p>No candidate succession activation pending.</p>
            <p style={{ fontSize: '0.8125rem', marginTop: '6px', color: 'var(--text-muted)' }}>
              When a ballot passes the required quorum votes, the designated backup candidate will be presented with acceptance controls here.
            </p>
          </div>
        )}
      </div>

      {/* Column 2: Candidate Action Controls */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Candidate Action Panel</h2>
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

        {isQuorumReached && activeBallot ? (
          <div>
            {!isCandidate && (
              <div className="alert alert-warning">
                Connected account ({formatAddress(account || '')}) is not the selected candidate ({formatAddress(activeBallot.candidate_wallet)}).
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: '6px' }}>
                  Option A: Accept Succession
                </h3>
                <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginBottom: '10px' }}>
                  Activates your wallet as the authorized maintainer for Role #{activeBallot.role_id} on GenLayer and increments the role epoch.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleAcceptSuccession}
                  disabled={!isCandidate}
                >
                  Accept Succession & Activate Role
                </button>
              </div>

              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
                <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: '6px' }}>
                  Option B: Decline Succession
                </h3>
                <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginBottom: '10px' }}>
                  Declines the succession invitation.
                </p>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleDeclineSuccession}
                  disabled={!isCandidate}
                >
                  Decline Succession
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-secondary)' }}>
            <p>Candidate controls inactive.</p>
          </div>
        )}
      </div>
    </div>
  );
};
