import React, { useEffect, useState, useCallback } from 'react';
import { repository } from '../services/rpc/repository';
import { rpcClient } from '../services/rpc/client';
import type { FullCouncilState, AssessmentHistoryView } from '../types/contract';
import { formatHash, DEFAULT_PAGE_SIZE } from '../constants/network';

interface AuditWorkbenchProps {
  state: FullCouncilState;
}

export const AuditWorkbench: React.FC<AuditWorkbenchProps> = ({ state }) => {
  const roles = state.roles;
  const caps = state.caps;
  const codeHash = state.codeHash;

  const [selectedRoleId, setSelectedRoleId] = useState<number>(
    roles.length > 0 ? roles[0].role_id : 1
  );
  const [history, setHistory] = useState<AssessmentHistoryView[]>([]);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);

  const fetchHistory = useCallback(async () => {
    if (!selectedRoleId) return;
    setLoading(true);
    try {
      const records = await repository.getAssessmentHistory(
        selectedRoleId,
        offset,
        DEFAULT_PAGE_SIZE
      );
      setHistory(records);
    } catch (err) {
      console.warn('Failed to load assessment history:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedRoleId, offset]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  return (
    <div className="workbench-grid">
      {/* Column 1: Cross-Epoch Assessment History */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Cross-Epoch Assessment History</h2>
        </div>

        {roles.length > 0 && (
          <div className="form-group" style={{ marginBottom: '16px' }}>
            <label className="form-label" htmlFor="audit-role-selector">
              Select Maintainer Role
            </label>
            <select
              id="audit-role-selector"
              className="form-select"
              value={selectedRoleId}
              onChange={(e) => {
                setSelectedRoleId(Number(e.target.value));
                setOffset(0);
              }}
            >
              {roles.map((r) => (
                <option key={r.role_id} value={r.role_id}>
                  Role #{r.role_id}: {r.github_username} (Current Epoch: {r.role_epoch})
                </option>
              ))}
            </select>
          </div>
        )}

        {loading ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            Loading historical assessments...
          </p>
        ) : history.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            No assessment records found for Role #{selectedRoleId}.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {history.map((rec, idx) => (
              <div
                key={`${rec.epoch}-${rec.attempt}-${idx}`}
                style={{
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <strong>
                    Attempt #{rec.attempt} (Role Epoch #{rec.epoch})
                  </strong>
                  <span
                    className={`status-chip ${
                      rec.outcome === 'CONTINUITY_PRESENT'
                        ? 'success'
                        : rec.outcome === 'VACANCY_THRESHOLD_MET'
                        ? 'danger'
                        : 'warning'
                    }`}
                  >
                    {rec.outcome}
                  </span>
                </div>

                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '6px' }}>
                  Assessed at: {rec.assessed_at}
                </div>

                <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  {rec.reason}
                </div>

                <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)' }}>
                  Fingerprint: <span className="tx-mono">{formatHash(rec.fingerprint, 8)}</span>
                </div>
              </div>
            ))}

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: '32px', padding: '4px 12px', fontSize: '0.75rem' }}
                disabled={offset === 0}
                onClick={() => setOffset((prev) => Math.max(0, prev - DEFAULT_PAGE_SIZE))}
              >
                Previous
              </button>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', alignSelf: 'center' }}>
                Offset {offset} (Page Size: {DEFAULT_PAGE_SIZE})
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: '32px', padding: '4px 12px', fontSize: '0.75rem' }}
                disabled={history.length < DEFAULT_PAGE_SIZE}
                onClick={() => setOffset((prev) => prev + DEFAULT_PAGE_SIZE)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Column 2: System Caps & Operational Status */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Governance Bounds & System Status</h2>
        </div>

        {caps ? (
          <table className="data-table" style={{ marginBottom: '20px' }}>
            <tbody>
              <tr>
                <th>Policy Version</th>
                <td>{caps.policy_version}</td>
              </tr>
              <tr>
                <th>Maximum Maintainer Roles</th>
                <td>{caps.max_roles} roles</td>
              </tr>
              <tr>
                <th>Max Backups Per Role</th>
                <td>{caps.max_backups_per_role} ordered backups</td>
              </tr>
              <tr>
                <th>Maximum Voters</th>
                <td>{caps.max_voters} members</td>
              </tr>
              <tr>
                <th>Absence Evidence Window</th>
                <td>
                  {caps.absence_window_seconds}s ({Math.round(caps.absence_window_seconds / 86400)} days)
                </td>
              </tr>
              <tr>
                <th>Ballot Voting Duration</th>
                <td>
                  {caps.ballot_duration_seconds}s ({Math.round(caps.ballot_duration_seconds / 86400)} days)
                </td>
              </tr>
            </tbody>
          </table>
        ) : (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            Loading governance bounds...
          </p>
        )}

        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
          <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: '8px' }}>
            Code Hash & Operational Upgrades
          </h3>
          <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginBottom: '8px' }}>
            The contract code is verified on GenLayer Studionet. Operational code upgrade is reserved for designated upgrader multisigs.
          </p>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Code SHA-256:{' '}
            <span className="tx-mono">{codeHash ? formatHash(codeHash, 10) : 'Verified on Studionet'}</span>
          </div>
        </div>

        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px', marginTop: '16px' }}>
          <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: '8px' }}>
            RPC Budget & Diagnostics
          </h3>
          <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
            Session RPC Calls: <strong>{rpcClient.getCallCount()}</strong> | Active Cached Entries:{' '}
            <strong>{rpcClient.getCacheSize()}</strong> (10s TTL with in-flight deduplication)
          </p>
        </div>
      </div>
    </div>
  );
};
