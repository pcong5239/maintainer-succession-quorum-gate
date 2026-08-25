import React, { useState } from 'react';
import { useWallet } from '../services/wallet/WalletContext';
import { writeSafetyService } from '../services/rpc/writeService';
import { repository } from '../services/rpc/repository';
import type { FullCouncilState } from '../types/contract';
import { formatAddress } from '../constants/network';

interface BallotWorkbenchProps {
  state: FullCouncilState;
  onRefresh: () => void;
}

export const BallotWorkbench: React.FC<BallotWorkbenchProps> = ({ state, onRefresh }) => {
  const { isConnected, account, selectedProvider } = useWallet();
  const council = state.council;
  const activeBallot = state.activeBallot;
  const voters = state.voters;

  const [voteChoice, setVoteChoice] = useState<'YES' | 'NO' | 'ABSTAIN'>('YES');
  const [actionError, setActionError] = useState<string | null>(null);

  const isVoter = isConnected && account && voters.includes(account.toLowerCase());

  const handleCastVote = async () => {
    setActionError(null);
    if (!selectedProvider || !account || !activeBallot) return;

    try {
      await writeSafetyService.executeWrite(
        selectedProvider.provider,
        account,
        'cast_vote',
        [activeBallot.role_id, voteChoice],
        async () => {
          const votes = await repository.getBallotVotes(activeBallot.role_id);
          return votes.some((v) => v.voter.toLowerCase() === account.toLowerCase());
        },
        `cast_vote(role_id: ${activeBallot.role_id}, choice: ${voteChoice})`
      );
      onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to cast vote.');
    }
  };

  const handleFinalizeBallot = async () => {
    setActionError(null);
    if (!selectedProvider || !account || !activeBallot) return;

    try {
      await writeSafetyService.executeWrite(
        selectedProvider.provider,
        account,
        'finalize_or_expire_ballot',
        [activeBallot.role_id],
        async () => {
          const updated = await repository.getCurrentBallot(activeBallot.role_id);
          return !updated || updated.status !== 'ACTIVE';
        },
        `finalize_or_expire_ballot(role_id: ${activeBallot.role_id})`
      );
      onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to finalize ballot.');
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
      {/* Column 1: Active Ballot Status */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Active Succession Ballot</h2>
          {activeBallot && (
            <span
              className={`status-chip ${
                activeBallot.status === 'ACCEPTED'
                  ? 'success'
                  : activeBallot.status === 'ACTIVE'
                  ? 'warning'
                  : 'danger'
              }`}
            >
              {activeBallot.status}
            </span>
          )}
        </div>

        {activeBallot ? (
          <div>
            <table className="data-table" style={{ marginBottom: '20px' }}>
              <tbody>
                <tr>
                  <th>Affected Role</th>
                  <td>
                    <strong>Role #{activeBallot.role_id}</strong>
                  </td>
                </tr>
                <tr>
                  <th>Candidate Wallet</th>
                  <td className="tx-mono">{formatAddress(activeBallot.candidate_wallet, 6)}</td>
                </tr>
                <tr>
                  <th>Backup Rank</th>
                  <td>Rank #{activeBallot.backup_index + 1}</td>
                </tr>
                <tr>
                  <th>Started At</th>
                  <td>{activeBallot.started_at}</td>
                </tr>
                <tr>
                  <th>Voting Deadline</th>
                  <td>{activeBallot.deadline}</td>
                </tr>
                <tr>
                  <th>Required Quorum</th>
                  <td>
                    <strong>{council.quorum} YES votes</strong>
                  </td>
                </tr>
              </tbody>
            </table>

            <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: '12px' }}>
              Vote Tallies ({activeBallot.total_votes} total votes)
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '20px' }}>
              <div
                style={{
                  background: 'var(--status-success-bg)',
                  border: '1px solid var(--status-success-border)',
                  padding: '12px',
                  borderRadius: 'var(--radius-sm)',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '0.75rem', color: 'var(--status-success-text)', fontWeight: 600 }}>
                  YES
                </div>
                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--status-success-text)' }}>
                  {activeBallot.yes_votes} / {council.quorum}
                </div>
              </div>

              <div
                style={{
                  background: 'var(--status-danger-bg)',
                  border: '1px solid var(--status-danger-border)',
                  padding: '12px',
                  borderRadius: 'var(--radius-sm)',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '0.75rem', color: 'var(--status-danger-text)', fontWeight: 600 }}>
                  NO
                </div>
                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--status-danger-text)' }}>
                  {activeBallot.no_votes}
                </div>
              </div>

              <div
                style={{
                  background: 'var(--bg-surface-subtle)',
                  border: '1px solid var(--border-subtle)',
                  padding: '12px',
                  borderRadius: 'var(--radius-sm)',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                  ABSTAIN
                </div>
                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {activeBallot.abstain_votes}
                </div>
              </div>
            </div>

            {/* Quorum Progress Bar */}
            <div style={{ marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '4px' }}>
                <span>Quorum Progress</span>
                <span>
                  {Math.min(100, Math.round((activeBallot.yes_votes / council.quorum) * 100))}%
                </span>
              </div>
              <div
                style={{
                  width: '100%',
                  height: '8px',
                  background: 'var(--bg-surface-inset)',
                  borderRadius: '4px',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${Math.min(100, (activeBallot.yes_votes / council.quorum) * 100)}%`,
                    height: '100%',
                    background:
                      activeBallot.yes_votes >= council.quorum
                        ? 'var(--status-success-text)'
                        : 'var(--cobalt-primary)',
                    transition: 'width 200ms ease',
                  }}
                />
              </div>
            </div>
          </div>
        ) : (
          <div style={{ padding: '32px 0', textAlign: 'center', color: 'var(--text-secondary)' }}>
            <p>No active succession ballot.</p>
            <p style={{ fontSize: '0.8125rem', marginTop: '6px', color: 'var(--text-muted)' }}>
              Ballots open automatically when GenLayer consensus establishes that the public-evidence vacancy threshold is met for a role.
            </p>
          </div>
        )}
      </div>

      {/* Column 2: Voter Actions */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Ballot Voting Actions</h2>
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

        {activeBallot?.status === 'ACTIVE' ? (
          <div>
            {!isVoter && (
              <div className="alert alert-warning">
                Connected account ({formatAddress(account || '')}) is not a registered voter in the frozen council roster.
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Cast Vote (One vote per registered voter)</label>
              <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
                <button
                  type="button"
                  className={`btn ${voteChoice === 'YES' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setVoteChoice('YES')}
                  disabled={!isVoter}
                  style={{ flex: 1 }}
                >
                  YES
                </button>
                <button
                  type="button"
                  className={`btn ${voteChoice === 'NO' ? 'btn-danger' : 'btn-secondary'}`}
                  onClick={() => setVoteChoice('NO')}
                  disabled={!isVoter}
                  style={{ flex: 1 }}
                >
                  NO
                </button>
                <button
                  type="button"
                  className={`btn ${voteChoice === 'ABSTAIN' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setVoteChoice('ABSTAIN')}
                  disabled={!isVoter}
                  style={{ flex: 1 }}
                >
                  ABSTAIN
                </button>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleCastVote}
              disabled={!isVoter}
              style={{ width: '100%', marginBottom: '24px' }}
            >
              Submit {voteChoice} Vote
            </button>

            {/* Permissionless Finalize/Expire */}
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
              <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: '8px' }}>
                Permissionless Finalize / Expire
              </h3>
              <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                If the ballot deadline has elapsed or quorum has been reached, any participant may trigger finalization.
              </p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleFinalizeBallot}
                disabled={!isConnected}
              >
                Finalize Ballot
              </button>
            </div>
          </div>
        ) : (
          <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-secondary)' }}>
            <p>Voting is currently closed.</p>
          </div>
        )}
      </div>
    </div>
  );
};
