import React, { useState } from 'react';
import { useWallet } from '../services/wallet/WalletContext';
import { writeSafetyService } from '../services/rpc/writeService';
import { repository } from '../services/rpc/repository';
import type { FullCouncilState } from '../types/contract';
import { formatAddress, isValidAddress } from '../constants/network';

interface SetupWorkbenchProps {
  state: FullCouncilState;
  onRefresh: () => void;
}

export const SetupWorkbench: React.FC<SetupWorkbenchProps> = ({ state, onRefresh }) => {
  const { isConnected, account, selectedProvider } = useWallet();
  const council = state.council;
  const isDraft = council?.state === 'DRAFT';
  const isInitialized = council?.initialized;
  const isAdmin = isConnected && account && council?.admin?.toLowerCase() === account.toLowerCase();
  const stateUnavailable = Boolean(state.error);

  // Create Council form state
  const [nonce, setNonce] = useState(`nonce-${Date.now()}`);
  const [owner, setOwner] = useState('');
  const [repo, setRepo] = useState('');
  const [npmPackage, setNpmPackage] = useState('');
  const [policyCommit, setPolicyCommit] = useState('');
  const [policyPath, setPolicyPath] = useState('GOVERNANCE.md');
  const [digest, setDigest] = useState('');
  const [quorum, setQuorum] = useState('3');

  // Add Role form state
  const [roleId, setRoleId] = useState('1');
  const [incumbentWallet, setIncumbentWallet] = useState('');
  const [githubUsername, setGithubUsername] = useState('');
  const [backupWalletsText, setBackupWalletsText] = useState('');

  // Add Voter form state
  const [voterAddress, setVoterAddress] = useState('');

  // Status/error messages
  const [actionError, setActionError] = useState<string | null>(null);

  const handleCreateCouncil = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    if (!selectedProvider || !account) return;

    if (!owner.trim() || !repo.trim()) {
      setActionError('GitHub owner and repository are required.');
      return;
    }
    if (!/^[0-9a-fA-F]{40}$/.test(policyCommit.trim())) {
      setActionError('Policy commit must be a valid 40-character hexadecimal git commit SHA.');
      return;
    }
    if (!/^[0-9a-fA-F]{64}$/.test(digest.trim())) {
      setActionError('Policy digest must be an exact 64-character hexadecimal SHA-256 string.');
      return;
    }
    const qNum = parseInt(quorum, 10);
    if (isNaN(qNum) || qNum <= 0) {
      setActionError('Quorum must be a positive integer.');
      return;
    }

    try {
      await writeSafetyService.executeWrite(
        selectedProvider.provider,
        account,
        'create_council',
        [
          nonce.trim(),
          owner.trim(),
          repo.trim(),
          npmPackage.trim(),
          policyCommit.trim().toLowerCase(),
          policyPath.trim(),
          digest.trim().toLowerCase(),
          qNum,
        ],
        async () => {
          const updated = await repository.getCouncil();
          return updated && updated.initialized;
        },
        `create_council(${owner}/${repo}, quorum: ${qNum})`
      );
      onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to create council.');
    }
  };

  const handleAddRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);

    const rId = parseInt(roleId, 10);
    if (isNaN(rId) || rId <= 0 || rId > 5) {
      setActionError('Role ID must be between 1 and 5.');
      return;
    }
    if (!isValidAddress(incumbentWallet)) {
      setActionError('Incumbent wallet must be a valid 0x Ethereum address.');
      return;
    }
    if (!githubUsername.trim()) {
      setActionError('GitHub username is required.');
      return;
    }

    const backupAddrs = backupWalletsText
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    // Contract requires 1 to 3 backup candidates
    if (backupAddrs.length === 0) {
      setActionError('Role requires at least 1 backup candidate wallet (1–3 required).');
      return;
    }
    if (backupAddrs.length > 3) {
      setActionError('A maximum of 3 ordered backup candidate wallets is allowed.');
      return;
    }

    for (const bAddr of backupAddrs) {
      if (!isValidAddress(bAddr)) {
        setActionError(`Invalid backup wallet address: ${bAddr}`);
        return;
      }
    }

    if (!selectedProvider || !account) {
      setActionError('Please connect admin wallet to add maintainer role.');
      return;
    }

    try {
      await writeSafetyService.executeWrite(
        selectedProvider.provider,
        account,
        'add_role',
        [rId, incumbentWallet.trim(), githubUsername.trim(), backupAddrs],
        async () => {
          const role = await repository.getRole(rId);
          return role && role.role_id === rId;
        },
        `add_role(role_id: ${rId}, user: ${githubUsername}, backups: ${backupAddrs.length})`
      );
      setIncumbentWallet('');
      setGithubUsername('');
      setBackupWalletsText('');
      onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to add role.');
    }
  };

  const handleAddVoter = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    if (!selectedProvider || !account) return;

    if (!isValidAddress(voterAddress)) {
      setActionError('Voter address must be a valid 0x Ethereum address.');
      return;
    }

    try {
      await writeSafetyService.executeWrite(
        selectedProvider.provider,
        account,
        'add_voter',
        [voterAddress.trim()],
        async () => {
          const voters = await repository.getAllVoters();
          return voters.includes(voterAddress.trim().toLowerCase());
        },
        `add_voter(${voterAddress.trim()})`
      );
      setVoterAddress('');
      onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to add voter.');
    }
  };

  const handleFreezeCouncil = async () => {
    setActionError(null);
    if (!selectedProvider || !account) return;

    try {
      await writeSafetyService.executeWrite(
        selectedProvider.provider,
        account,
        'freeze_council',
        [],
        async () => {
          const updated = await repository.getCouncil();
          return updated && updated.state === 'ACTIVE';
        },
        'freeze_council()'
      );
      onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to freeze council.');
    }
  };

  return (
    <div className="workbench-grid">
      {/* Column 1: Authoritative State */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Council Configuration & Roster</h2>
          {council && (
            <span className={`status-chip ${council.state === 'ACTIVE' ? 'success' : 'warning'}`}>
              {council.state}
            </span>
          )}
        </div>

        {state.loading ? (
          <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-secondary)' }} role="status">
            <p>Loading authoritative council state...</p>
          </div>
        ) : stateUnavailable ? (
          <div className="alert alert-warning" role="alert">
            Public council state is unavailable. Initialization and writes stay disabled until an authoritative Studionet read succeeds.
          </div>
        ) : council?.initialized ? (
          <div>
            <table className="data-table" style={{ marginBottom: '24px' }}>
              <tbody>
                <tr>
                  <th>Admin</th>
                  <td className="tx-mono">{formatAddress(council.admin, 6)}</td>
                </tr>
                <tr>
                  <th>Repository</th>
                  <td>
                    <strong>
                      {council.owner}/{council.repo}
                    </strong>
                  </td>
                </tr>
                {council.npm_package && (
                  <tr>
                    <th>npm Package</th>
                    <td>{council.npm_package}</td>
                  </tr>
                )}
                <tr>
                  <th>Policy Commit</th>
                  <td className="tx-mono">{formatAddress(council.policy_commit, 8)}</td>
                </tr>
                <tr>
                  <th>Policy Path</th>
                  <td>{council.policy_path}</td>
                </tr>
                <tr>
                  <th>Policy Digest</th>
                  <td className="tx-mono">{formatAddress(council.digest, 8)}</td>
                </tr>
                <tr>
                  <th>Quorum</th>
                  <td>
                    <strong>{council.quorum} votes</strong>
                  </td>
                </tr>
                <tr>
                  <th>Frozen At</th>
                  <td>{council.frozen_at || 'Not yet frozen (DRAFT)'}</td>
                </tr>
              </tbody>
            </table>

            <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: '12px' }}>
              Maintainer Roles ({state.roles.length}/5)
            </h3>
            {state.roles.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '20px' }}>
                No maintainer roles added yet.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '24px' }}>
                {state.roles.map((r) => (
                  <div
                    key={r.role_id}
                    style={{
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <strong>
                        Role #{r.role_id}: {r.github_username}
                      </strong>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <span className="status-chip info">Epoch {r.role_epoch}</span>
                        <span
                          className={`status-chip ${
                            r.authority_state === 'INCUMBENT'
                              ? 'success'
                              : r.authority_state === 'SUCCESSION_OPEN'
                              ? 'danger'
                              : 'warning'
                          }`}
                        >
                          {r.authority_state}
                        </span>
                      </div>
                    </div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                      <div>Incumbent: <span className="tx-mono">{formatAddress(r.incumbent_wallet, 6)}</span></div>
                      <div>Active Authority: <span className="tx-mono">{formatAddress(r.active_authority_wallet, 6)}</span></div>
                      <div>
                        Backups ({r.backup_wallets.length}/3):{' '}
                        {r.backup_wallets.map((b, idx) => (
                          <span key={idx} className="tx-mono" style={{ marginRight: '6px' }}>
                            #{idx + 1}: {formatAddress(b, 4)}
                          </span>
                        ))}
                      </div>
                      {r.contested && (
                        <div style={{ color: 'var(--status-warning-text)', marginTop: '4px' }}>
                          Contested: "{r.contest_reason}"
                        </div>
                      )}
                      {r.acknowledged && (
                        <div style={{ color: 'var(--status-success-text)', marginTop: '4px' }}>
                          Acknowledged at: {r.acknowledged_at}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: '12px' }}>
              Voters Set ({state.voters.length}/12)
            </h3>
            {state.voters.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                No voters registered yet.
              </p>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {state.voters.map((v, idx) => (
                  <span key={idx} className="status-chip neutral tx-mono" title={v}>
                    {formatAddress(v, 6)}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-secondary)' }}>
            <p>Council is not initialized yet.</p>
            <p style={{ fontSize: '0.8125rem', marginTop: '4px', color: 'var(--text-muted)' }}>
              Use the form on the right to configure the repository, policy commit, and quorum boundary.
            </p>
          </div>
        )}
      </div>

      {/* Column 2: Governance Actions */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Setup Actions</h2>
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

        {!isConnected && (
          <div className="alert alert-info">
            Connect wallet to perform council initialization and draft administration.
          </div>
        )}

        {state.loading ? (
          <div className="alert alert-info" role="status">
            Loading authoritative council state before enabling actions.
          </div>
        ) : stateUnavailable ? (
          <div className="alert alert-warning" role="alert">
            Setup actions are disabled while the public council read is unavailable. Retry the read before submitting any transaction.
          </div>
        ) : !isInitialized ? (
          <form onSubmit={handleCreateCouncil}>
            <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: '12px' }}>
              1. Initialize Council
            </h3>
            <div className="form-group">
              <label className="form-label" htmlFor="input-nonce">
                Client Nonce
              </label>
              <input
                id="input-nonce"
                className="form-input mono"
                type="text"
                value={nonce}
                onChange={(e) => setNonce(e.target.value)}
                required
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="input-owner">
                  GitHub Owner / Org
                </label>
                <input
                  id="input-owner"
                  className="form-input"
                  type="text"
                  placeholder="e.g. org-name"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="input-repo">
                  Repository Name
                </label>
                <input
                  id="input-repo"
                  className="form-input"
                  type="text"
                  placeholder="e.g. core-pkg"
                  value={repo}
                  onChange={(e) => setRepo(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="input-npm">
                npm Package Name (Optional)
              </label>
              <input
                id="input-npm"
                className="form-input"
                type="text"
                placeholder="e.g. @scope/pkg or empty"
                value={npmPackage}
                onChange={(e) => setNpmPackage(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="input-policy-commit">
                Policy Commit SHA (40-hex)
              </label>
              <input
                id="input-policy-commit"
                className="form-input mono"
                type="text"
                placeholder="40-hex commit hash"
                value={policyCommit}
                onChange={(e) => setPolicyCommit(e.target.value)}
                required
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '12px' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="input-policy-path">
                  Policy Path
                </label>
                <input
                  id="input-policy-path"
                  className="form-input"
                  type="text"
                  value={policyPath}
                  onChange={(e) => setPolicyPath(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="input-quorum">
                  Quorum Votes
                </label>
                <input
                  id="input-quorum"
                  className="form-input"
                  type="number"
                  min="1"
                  max="12"
                  value={quorum}
                  onChange={(e) => setQuorum(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="input-digest">
                Exact Policy SHA-256 Digest (64-hex, case-insensitive)
              </label>
              <input
                id="input-digest"
                className="form-input mono"
                type="text"
                placeholder="64-hex SHA-256 hash"
                value={digest}
                onChange={(e) => setDigest(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={!isConnected}>
              Create Council
            </button>
          </form>
        ) : isDraft ? (
          <div>
            {!isAdmin && (
              <div className="alert alert-warning">
                Connected account is not council admin ({formatAddress(council.admin)}).
              </div>
            )}

            {/* Add Role Form */}
            <form onSubmit={handleAddRole} style={{ marginBottom: '24px' }}>
              <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: '12px' }}>
                Add Maintainer Role ({state.roles.length}/5)
              </h3>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '12px' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="input-role-id">
                    Role ID
                  </label>
                  <input
                    id="input-role-id"
                    className="form-input"
                    type="number"
                    min="1"
                    max="5"
                    value={roleId}
                    onChange={(e) => setRoleId(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="input-github-user">
                    GitHub Username
                  </label>
                  <input
                    id="input-github-user"
                    className="form-input"
                    type="text"
                    placeholder="Exact GitHub login"
                    value={githubUsername}
                    onChange={(e) => setGithubUsername(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="input-incumbent-wallet">
                  Incumbent Wallet Address
                </label>
                <input
                  id="input-incumbent-wallet"
                  className="form-input mono"
                  type="text"
                  placeholder="0x..."
                  value={incumbentWallet}
                  onChange={(e) => setIncumbentWallet(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="input-backups">
                  Ordered Backup Wallets (1 to 3 required, one address per line)
                </label>
                <textarea
                  id="input-backups"
                  className="form-textarea mono"
                  placeholder="0x1111...&#10;0x2222..."
                  value={backupWalletsText}
                  onChange={(e) => setBackupWalletsText(e.target.value)}
                  required
                />
              </div>

              <button
                type="submit"
                className="btn btn-secondary"
                disabled={!isConnected || !isAdmin || state.roles.length >= 5}
              >
                Add Role #{roleId}
              </button>
            </form>

            {/* Add Voter Form */}
            <form onSubmit={handleAddVoter} style={{ marginBottom: '24px' }}>
              <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: '12px' }}>
                Add Voter ({state.voters.length}/12)
              </h3>
              <div className="form-group">
                <label className="form-label" htmlFor="input-voter-address">
                  Voter Wallet Address
                </label>
                <input
                  id="input-voter-address"
                  className="form-input mono"
                  type="text"
                  placeholder="0x..."
                  value={voterAddress}
                  onChange={(e) => setVoterAddress(e.target.value)}
                  required
                />
              </div>

              <button
                type="submit"
                className="btn btn-secondary"
                disabled={!isConnected || !isAdmin || state.voters.length >= 12}
              >
                Add Voter
              </button>
            </form>

            {/* Freeze Council Action */}
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
              <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: '8px' }}>
                Freeze Council Configuration
              </h3>
              <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                Freezing locks the governance policy, maintainer roster, ordered backups, and voter set permanently (transitioning to ACTIVE).
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleFreezeCouncil}
                disabled={!isConnected || !isAdmin || state.roles.length === 0 || state.voters.length === 0}
              >
                Freeze Council
              </button>
            </div>
          </div>
        ) : (
          <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-secondary)' }}>
            <p style={{ fontWeight: 600, color: 'var(--status-success-text)' }}>
              Council is Frozen and ACTIVE.
            </p>
            <p style={{ fontSize: '0.8125rem', marginTop: '6px', color: 'var(--text-muted)' }}>
              Governance boundary is locked. Maintainer roles, ordered backups, and voters are immutable.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
