import React, { useState } from 'react';
import { useWallet } from '../services/wallet/WalletContext';
import { writeSafetyService } from '../services/rpc/writeService';
import { repository } from '../services/rpc/repository';
import type { FullCouncilState } from '../types/contract';
import { formatAddress, formatHash } from '../constants/network';

interface AssessmentWorkbenchProps {
  state: FullCouncilState;
  onRefresh: () => void;
}

export const AssessmentWorkbench: React.FC<AssessmentWorkbenchProps> = ({ state, onRefresh }) => {
  const { isConnected, account, selectedProvider } = useWallet();
  const council = state.council;
  const roles = state.roles;

  const [selectedRoleId, setSelectedRoleId] = useState<number>(
    roles.length > 0 ? roles[0].role_id : 1
  );

  // Contest / Acknowledge form state
  const [contest, setContest] = useState(false);
  const [contestReason, setContestReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const selectedRole = roles.find((r) => r.role_id === selectedRoleId);
  const assessment = state.latestAssessments[selectedRoleId];

  const isIncumbent =
    isConnected &&
    account &&
    selectedRole?.incumbent_wallet?.toLowerCase() === account.toLowerCase();

  const handleAssessVacancy = async () => {
    setActionError(null);
    if (!selectedProvider || !account) return;

    try {
      await writeSafetyService.executeWrite(
        selectedProvider.provider,
        account,
        'assess_vacancy',
        [selectedRoleId],
        async () => {
          const updated = await repository.getRole(selectedRoleId);
          return updated.authority_state !== 'ASSESSING';
        },
        `assess_vacancy(role_id: ${selectedRoleId})`
      );
      onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Assessment execution failed.');
    }
  };

  const handleRetryUnresolved = async () => {
    setActionError(null);
    if (!selectedProvider || !account) return;

    try {
      await writeSafetyService.executeWrite(
        selectedProvider.provider,
        account,
        'retry_unresolved',
        [selectedRoleId],
        async () => {
          const updated = await repository.getRole(selectedRoleId);
          return updated.authority_state !== 'ASSESSING';
        },
        `retry_unresolved(role_id: ${selectedRoleId})`
      );
      onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Retry assessment failed.');
    }
  };

  const handleAcknowledge = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    if (!selectedProvider || !account) return;

    if (contest && !contestReason.trim()) {
      setActionError('A reason must be provided when contesting role assessment.');
      return;
    }
    if (contestReason.length > 256) {
      setActionError('Contest reason cannot exceed 256 characters.');
      return;
    }

    try {
      await writeSafetyService.executeWrite(
        selectedProvider.provider,
        account,
        'acknowledge_role',
        [selectedRoleId, contest, contestReason.trim()],
        async () => {
          const updated = await repository.getRole(selectedRoleId);
          return updated.contested === contest;
        },
        `acknowledge_role(role_id: ${selectedRoleId}, contest: ${contest})`
      );
      setContestReason('');
      onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to acknowledge role.');
    }
  };

  if (!council?.initialized) {
    return (
      <div className="panel" style={{ textAlign: 'center', padding: '40px 20px' }}>
        <p>Council is not initialized.</p>
        <p style={{ fontSize: '0.8125rem', marginTop: '6px', color: 'var(--text-muted)' }}>
          Initialize and freeze the council in the Setup tab before assessing public continuity evidence.
        </p>
      </div>
    );
  }

  return (
    <div className="workbench-grid">
      {/* Column 1: Public Evidence Analysis */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Public Continuity Evidence</h2>
          {selectedRole && (
            <span
              className={`status-chip ${
                selectedRole.authority_state === 'INCUMBENT'
                  ? 'success'
                  : selectedRole.authority_state === 'SUCCESSION_OPEN'
                  ? 'danger'
                  : 'warning'
              }`}
            >
              {selectedRole.authority_state}
            </span>
          )}
        </div>

        {roles.length > 0 && (
          <div className="form-group" style={{ marginBottom: '16px' }}>
            <label className="form-label" htmlFor="role-selector">
              Select Maintainer Role to Inspect
            </label>
            <select
              id="role-selector"
              className="form-select"
              value={selectedRoleId}
              onChange={(e) => setSelectedRoleId(Number(e.target.value))}
            >
              {roles.map((r) => (
                <option key={r.role_id} value={r.role_id}>
                  Role #{r.role_id}: {r.github_username} ({r.authority_state} · Epoch {r.role_epoch})
                </option>
              ))}
            </select>
          </div>
        )}

        {selectedRole && (
          <div style={{ marginBottom: '20px' }}>
            <table className="data-table" style={{ marginBottom: '16px' }}>
              <tbody>
                <tr>
                  <th>GitHub Login</th>
                  <td>
                    <strong>{selectedRole.github_username}</strong>
                  </td>
                </tr>
                <tr>
                  <th>Incumbent Wallet</th>
                  <td className="tx-mono">{formatAddress(selectedRole.incumbent_wallet, 6)}</td>
                </tr>
                <tr>
                  <th>Active Authority</th>
                  <td className="tx-mono">{formatAddress(selectedRole.active_authority_wallet, 6)}</td>
                </tr>
                <tr>
                  <th>Current Epoch</th>
                  <td>
                    <strong>Epoch #{selectedRole.role_epoch}</strong>
                  </td>
                </tr>
                <tr>
                  <th>Acknowledgment</th>
                  <td>
                    {selectedRole.acknowledged
                      ? `Acknowledged at ${selectedRole.acknowledged_at}`
                      : 'Unacknowledged'}
                  </td>
                </tr>
                {selectedRole.contested && (
                  <tr>
                    <th>Incumbent Contest</th>
                    <td style={{ color: 'var(--status-warning-text)' }}>
                      "{selectedRole.contest_reason}"
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {assessment ? (
              <div>
                <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: '10px' }}>
                  Latest GenLayer Consensus Assessment (Attempt #{assessment.attempt})
                </h3>

                <div
                  style={{
                    background: 'var(--bg-surface-subtle)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '12px',
                    marginBottom: '16px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                      Evidence Window:
                    </span>
                    <span
                      className={`status-chip ${
                        assessment.outcome === 'CONTINUITY_PRESENT'
                          ? 'success'
                          : assessment.outcome === 'VACANCY_THRESHOLD_MET'
                          ? 'danger'
                          : 'warning'
                      }`}
                    >
                      {assessment.outcome}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.8125rem', fontFamily: 'var(--font-mono)', marginBottom: '8px' }}>
                    <div>From: {assessment.window_start}</div>
                    <div>To: {assessment.window_end}</div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '0.8125rem' }}>
                    <div>
                      Policy Status:{' '}
                      <span className="status-chip neutral">{assessment.github_policy_status}</span>
                    </div>
                    <div>
                      Policy Semantics:{' '}
                      <span className="status-chip neutral">{assessment.policy_semantics_status}</span>
                    </div>
                    <div>
                      Activity Status:{' '}
                      <span className="status-chip neutral">{assessment.github_activity_status}</span>
                    </div>
                    <div>
                      npm Status:{' '}
                      <span className="status-chip neutral">{assessment.npm_status}</span>
                    </div>
                    <div>
                      Notice Status:{' '}
                      <span className="status-chip neutral">{assessment.notice_status}</span>
                    </div>
                  </div>

                  <div style={{ marginTop: '12px', fontSize: '0.8125rem' }}>
                    <div>
                      Interpreted Rule: <strong>{assessment.policy_absence_days} days</strong> ·{' '}
                      {assessment.qualifying_actions.join(', ') || 'No supported qualifying actions'}
                    </div>
                    <div>
                      Qualifying Activity Records:{' '}
                      <strong>{assessment.qualifying_activity_count}</strong>
                    </div>
                    {assessment.qualifying_activity_ids?.length > 0 && (
                      <div style={{ marginTop: '4px' }}>
                        {assessment.qualifying_activity_ids.map((id, idx) => (
                          <span key={idx} className="status-chip neutral tx-mono" style={{ marginRight: '4px' }}>
                            {formatHash(id, 4)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div style={{ marginTop: '12px', fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                    <strong>Reason: </strong>
                    <span>{assessment.reason}</span>
                  </div>

                  <div style={{ marginTop: '8px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Fingerprint: <span className="tx-mono">{formatHash(assessment.fingerprint, 8)}</span> · Assessed At: {assessment.assessed_at}
                  </div>
                </div>
              </div>
            ) : (
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                No consensus assessment record exists for Role #{selectedRoleId} yet.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Column 2: Assessment & Incumbent Actions */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Assessment Actions</h2>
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

        {/* Permissionless Assess Vacancy */}
        <div style={{ marginBottom: '24px' }}>
          <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: '8px' }}>
            1. Permissionless Vacancy Assessment
          </h3>
          <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginBottom: '12px' }}>
            Triggers GenLayer validators to fetch the frozen policy commit, verify exact GitHub commit/release activity over the complete 90-day window, corroborate npm metadata, and determine if the <strong>public-evidence threshold is met</strong>.
          </p>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleAssessVacancy}
              disabled={
                !isConnected ||
                council.state !== 'ACTIVE' ||
                selectedRole?.authority_state === 'ASSESSING' ||
                selectedRole?.authority_state === 'SUCCESSION_OPEN'
              }
            >
              Assess Role #{selectedRoleId}
            </button>

            {selectedRole?.authority_state === 'HOLD' && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleRetryUnresolved}
                disabled={!isConnected}
              >
                Retry Unresolved Assessment
              </button>
            )}
          </div>
        </div>

        {/* Incumbent Contest/Acknowledge Form */}
        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '20px' }}>
          <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: '8px' }}>
            2. Incumbent Acknowledge or Contest
          </h3>
          <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginBottom: '12px' }}>
            Incumbents can record on-chain acknowledgement or flag contesting evidence (reason bounded to 256 characters).
          </p>

          {!isIncumbent && (
            <div className="alert alert-info" style={{ fontSize: '0.75rem' }}>
              Connected account is not the incumbent for Role #{selectedRoleId} (
              {formatAddress(selectedRole?.incumbent_wallet || '')}).
            </div>
          )}

          <form onSubmit={handleAcknowledge}>
            <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                id="check-contest"
                type="checkbox"
                checked={contest}
                onChange={(e) => setContest(e.target.checked)}
                disabled={!isIncumbent}
              />
              <label htmlFor="check-contest" style={{ fontSize: '0.875rem', fontWeight: 500 }}>
                Contest Evidence (flag contesting status on-chain)
              </label>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="input-contest-reason">
                Contest / Acknowledge Reason (max 256 chars)
              </label>
              <textarea
                id="input-contest-reason"
                className="form-textarea"
                maxLength={256}
                placeholder="Reason or reference to active commits..."
                value={contestReason}
                onChange={(e) => setContestReason(e.target.value)}
                disabled={!isIncumbent}
              />
              <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', textAlign: 'right' }}>
                {contestReason.length}/256 chars
              </div>
            </div>

            <button type="submit" className="btn btn-secondary" disabled={!isIncumbent}>
              Submit Acknowledgment
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
