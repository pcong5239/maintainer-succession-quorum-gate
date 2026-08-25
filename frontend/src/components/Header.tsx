import React from 'react';
import { useWallet } from '../services/wallet/WalletContext';
import { formatAddress, STUDIONET_CHAIN_NAME, STUDIONET_CHAIN_ID } from '../constants/network';
import { rpcClient } from '../services/rpc/client';

export type TabKey = 'setup' | 'assessment' | 'ballot' | 'succession' | 'release' | 'audit';

interface HeaderProps {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  rpcCount: number;
}

export const Header: React.FC<HeaderProps> = ({ activeTab, onTabChange, rpcCount }) => {
  const { isConnected, account, isCorrectChain, openModal, disconnect, switchChain } = useWallet();

  return (
    <header className="workbench-header" role="banner">
      <div className="header-brand">
        <h1 className="header-title">Maintainer Succession Quorum Gate</h1>
        <span className="header-badge" title={`Connected to Chain ${STUDIONET_CHAIN_ID}`}>
          {STUDIONET_CHAIN_NAME}
        </span>
      </div>

      <nav className="nav-command-bar" aria-label="Workbench Navigation">
        <button
          type="button"
          className={`nav-tab-btn ${activeTab === 'setup' ? 'active' : ''}`}
          onClick={() => onTabChange('setup')}
          aria-current={activeTab === 'setup' ? 'page' : undefined}
        >
          Setup & Roster
        </button>
        <button
          type="button"
          className={`nav-tab-btn ${activeTab === 'assessment' ? 'active' : ''}`}
          onClick={() => onTabChange('assessment')}
          aria-current={activeTab === 'assessment' ? 'page' : undefined}
        >
          Evidence Assessment
        </button>
        <button
          type="button"
          className={`nav-tab-btn ${activeTab === 'ballot' ? 'active' : ''}`}
          onClick={() => onTabChange('ballot')}
          aria-current={activeTab === 'ballot' ? 'page' : undefined}
        >
          Quorum Ballot
        </button>
        <button
          type="button"
          className={`nav-tab-btn ${activeTab === 'succession' ? 'active' : ''}`}
          onClick={() => onTabChange('succession')}
          aria-current={activeTab === 'succession' ? 'page' : undefined}
        >
          Succession Activation
        </button>
        <button
          type="button"
          className={`nav-tab-btn ${activeTab === 'release' ? 'active' : ''}`}
          onClick={() => onTabChange('release')}
          aria-current={activeTab === 'release' ? 'page' : undefined}
        >
          Release Gate
        </button>
        <button
          type="button"
          className={`nav-tab-btn ${activeTab === 'audit' ? 'active' : ''}`}
          onClick={() => onTabChange('audit')}
          aria-current={activeTab === 'audit' ? 'page' : undefined}
        >
          Audit History
        </button>
      </nav>

      <div className="header-actions">
        <span className="rpc-diag-counter" title="Total RPC Reads performed this session">
          RPC Reads: {rpcCount || rpcClient.getCallCount()}
        </span>

        {isConnected ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {!isCorrectChain && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={switchChain}
                style={{ minHeight: '36px', padding: '4px 12px', fontSize: '0.8125rem' }}
              >
                Switch Network
              </button>
            )}
            <span
              className="status-chip neutral"
              style={{ padding: '6px 10px', fontSize: '0.8125rem' }}
              title={account || ''}
            >
              {formatAddress(account || '')}
            </span>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={disconnect}
              style={{ minHeight: '36px', padding: '4px 12px', fontSize: '0.8125rem' }}
              aria-label="Disconnect wallet"
            >
              Disconnect
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-primary" onClick={openModal}>
            Connect Wallet
          </button>
        )}
      </div>
    </header>
  );
};
