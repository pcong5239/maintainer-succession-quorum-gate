import React, { useEffect, useState, useCallback } from 'react';
import { WalletProvider } from './services/wallet/WalletContext';
import { Header, TabKey } from './components/Header';
import { Footer } from './components/Footer';
import { WalletModal } from './components/WalletModal';
import { TransactionBanner } from './components/TransactionBanner';
import { SetupWorkbench } from './components/SetupWorkbench';
import { AssessmentWorkbench } from './components/AssessmentWorkbench';
import { BallotWorkbench } from './components/BallotWorkbench';
import { SuccessionWorkbench } from './components/SuccessionWorkbench';
import { ReleaseGateWorkbench } from './components/ReleaseGateWorkbench';
import { AuditWorkbench } from './components/AuditWorkbench';
import { repository } from './services/rpc/repository';
import { rpcClient } from './services/rpc/client';
import { getContractAddress, isValidAddress } from './constants/network';
import type { FullCouncilState } from './types/contract';

const initialFullState: FullCouncilState = {
  council: null,
  roles: [],
  voters: [],
  activeBallot: null,
  latestAssessments: {},
  releaseIntents: [],
  caps: null,
  codeHash: '',
  loading: true,
  error: null,
  lastUpdated: 0,
};

const MainWorkbench: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>('setup');
  const [state, setState] = useState<FullCouncilState>(initialFullState);
  const [rpcCount, setRpcCount] = useState<number>(0);

  const contractAddress = getContractAddress();
  const isAddressConfigured = isValidAddress(contractAddress);

  const loadState = useCallback(async () => {
    if (!isAddressConfigured) {
      setState((prev) => ({
        ...prev,
        loading: false,
        error:
          'Contract address is not configured. Please set VITE_CONTRACT_ADDRESS in your environment or .env file to enable Studionet reads and writes.',
      }));
      return;
    }

    try {
      const full = await repository.fetchFullGovernanceState();
      setState(full);
      setRpcCount(rpcClient.getCallCount());
    } catch (err: any) {
      setState((prev) => ({
        ...prev,
        loading: false,
        error: err?.message || 'Failed to fetch governance state from Studionet.',
      }));
    }
  }, [isAddressConfigured]);

  useEffect(() => {
    loadState();

    // Safe periodic refresh every 15 seconds when tab is active
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden && isAddressConfigured) {
        loadState();
      }
    }, 15000);

    return () => clearInterval(interval);
  }, [loadState, isAddressConfigured]);

  return (
    <div className="app-container">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Header activeTab={activeTab} onTabChange={setActiveTab} rpcCount={rpcCount} />

      <main id="main-content" className="workbench-main" role="main">
        {!isAddressConfigured && (
          <div className="alert alert-danger" role="alert">
            <div>
              <strong>Configuration Error: </strong>
              <code>VITE_CONTRACT_ADDRESS</code> is missing or not a valid 0x address. Public reads and write actions are disabled until configured.
            </div>
          </div>
        )}

        {state.error && isAddressConfigured && (
          <div className="alert alert-warning" role="alert">
            <div>
              <strong>Notice: </strong>
              {state.error}
            </div>
          </div>
        )}

        <TransactionBanner />

        {activeTab === 'setup' && (
          <SetupWorkbench state={state} onRefresh={loadState} />
        )}
        {activeTab === 'assessment' && (
          <AssessmentWorkbench state={state} onRefresh={loadState} />
        )}
        {activeTab === 'ballot' && (
          <BallotWorkbench state={state} onRefresh={loadState} />
        )}
        {activeTab === 'succession' && (
          <SuccessionWorkbench state={state} onRefresh={loadState} />
        )}
        {activeTab === 'release' && (
          <ReleaseGateWorkbench state={state} onRefresh={loadState} />
        )}
        {activeTab === 'audit' && <AuditWorkbench state={state} />}
      </main>

      <Footer />
      <WalletModal />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <WalletProvider>
      <MainWorkbench />
    </WalletProvider>
  );
};

export default App;
