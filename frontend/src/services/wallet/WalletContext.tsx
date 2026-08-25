import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  EIP6963ProviderDetail,
  eip6963Store,
  EIP1193Provider,
} from './eip6963';
import {
  STUDIONET_CHAIN_ID,
  STUDIONET_CHAIN_ID_HEX,
  STUDIONET_CHAIN_NAME,
  STUDIONET_RPC_URL,
  STUDIONET_EXPLORER_URL,
  STUDIONET_CURRENCY,
} from '../../constants/network';

interface WalletContextType {
  providers: EIP6963ProviderDetail[];
  selectedProvider: EIP6963ProviderDetail | null;
  account: string | null;
  chainId: number | null;
  isConnected: boolean;
  isCorrectChain: boolean;
  isConnecting: boolean;
  isModalOpen: boolean;
  error: string | null;
  openModal: () => void;
  closeModal: () => void;
  connect: (providerDetail: EIP6963ProviderDetail) => Promise<void>;
  disconnect: () => void;
  switchChain: () => Promise<void>;
  clearError: () => void;
}

const WalletContext = createContext<WalletContextType | null>(null);

export const WalletProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [providers, setProviders] = useState<EIP6963ProviderDetail[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<EIP6963ProviderDetail | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Store active provider and exact listener functions for deterministic removal
  const activeListenersRef = useRef<{
    provider: EIP1193Provider | null;
    accountsChanged?: (accs: any) => void;
    chainChanged?: (cIdHex: any) => void;
    disconnect?: () => void;
  }>({ provider: null });

  const cleanupListeners = useCallback(() => {
    const { provider, accountsChanged, chainChanged, disconnect: onDisconnect } =
      activeListenersRef.current;
    if (provider) {
      try {
        if (typeof provider.removeListener === 'function') {
          if (accountsChanged) provider.removeListener('accountsChanged', accountsChanged);
          if (chainChanged) provider.removeListener('chainChanged', chainChanged);
          if (onDisconnect) provider.removeListener('disconnect', onDisconnect);
        } else if (typeof provider.off === 'function') {
          if (accountsChanged) provider.off('accountsChanged', accountsChanged);
          if (chainChanged) provider.off('chainChanged', chainChanged);
          if (onDisconnect) provider.off('disconnect', onDisconnect);
        }
      } catch (e) {
        console.warn('Failed to remove provider listeners:', e);
      }
    }
    activeListenersRef.current = { provider: null };
  }, []);

  // Discover providers without requesting accounts
  useEffect(() => {
    const cleanup = eip6963Store.init();
    const unsubscribe = eip6963Store.subscribe((list) => {
      setProviders(list);
    });

    return () => {
      unsubscribe();
      cleanup();
      cleanupListeners();
    };
  }, [cleanupListeners]);

  const clearError = useCallback(() => setError(null), []);

  const openModal = useCallback(() => {
    clearError();
    setIsModalOpen(true);
  }, [clearError]);

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
  }, []);

  const disconnect = useCallback(() => {
    cleanupListeners();
    setSelectedProvider(null);
    setAccount(null);
    setChainId(null);
    setIsConnecting(false);
    clearError();
  }, [cleanupListeners, clearError]);

  const switchChainOnProvider = useCallback(async (provider: EIP1193Provider): Promise<void> => {
    try {
      await provider.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: STUDIONET_CHAIN_ID_HEX }],
      });
    } catch (switchError: any) {
      // Error code 4902 indicates chain has not been added to wallet
      const isUnrecognized =
        switchError?.code === 4902 ||
        switchError?.message?.includes('Unrecognized chain') ||
        switchError?.message?.includes('wallet_addEthereumChain') ||
        switchError?.data?.originalError?.code === 4902;

      if (isUnrecognized) {
        await provider.request({
          method: 'wallet_addEthereumChain',
          params: [
            {
              chainId: STUDIONET_CHAIN_ID_HEX,
              chainName: STUDIONET_CHAIN_NAME,
              rpcUrls: [STUDIONET_RPC_URL],
              nativeCurrency: STUDIONET_CURRENCY,
              blockExplorerUrls: [STUDIONET_EXPLORER_URL],
            },
          ],
        });
        await provider.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: STUDIONET_CHAIN_ID_HEX }],
        });
      } else {
        throw switchError;
      }
    }
  }, []);

  const connect = useCallback(
    async (providerDetail: EIP6963ProviderDetail) => {
      setIsConnecting(true);
      clearError();

      // Clean up previous provider listeners if any
      cleanupListeners();

      const provider = providerDetail.provider;

      try {
        // Step 1: Explicitly request accounts on THIS exact selected provider
        const accounts = (await provider.request({
          method: 'eth_requestAccounts',
        })) as string[];

        if (!accounts || accounts.length === 0) {
          throw new Error('No accounts authorized by wallet.');
        }

        const selectedAccount = accounts[0].toLowerCase();

        // Step 2: Get current chain ID
        const chainIdHex = (await provider.request({
          method: 'eth_chainId',
        })) as string;
        const currentChainId = parseInt(chainIdHex, 16);

        // Step 3: Prompt chain switch if not Studionet
        if (currentChainId !== STUDIONET_CHAIN_ID) {
          try {
            await switchChainOnProvider(provider);
            const updatedHex = (await provider.request({
              method: 'eth_chainId',
            })) as string;
            setChainId(parseInt(updatedHex, 16));
          } catch (chainErr: any) {
            console.warn('Chain switch was declined or failed:', chainErr);
            setChainId(currentChainId);
          }
        } else {
          setChainId(currentChainId);
        }

        setSelectedProvider(providerDetail);
        setAccount(selectedAccount);
        closeModal();

        // Step 4: Attach exact listener references to THIS exact provider
        if (typeof provider.on === 'function') {
          const handleAccountsChanged = (accs: any) => {
            const accList = Array.isArray(accs) ? accs : [];
            if (accList.length === 0) {
              disconnect();
            } else {
              setAccount(accList[0].toLowerCase());
            }
          };

          const handleChainChanged = (cIdHex: any) => {
            const newChain = typeof cIdHex === 'string' ? parseInt(cIdHex, 16) : Number(cIdHex);
            setChainId(newChain);
          };

          const handleDisconnect = () => {
            disconnect();
          };

          provider.on('accountsChanged', handleAccountsChanged);
          provider.on('chainChanged', handleChainChanged);
          provider.on('disconnect', handleDisconnect);

          activeListenersRef.current = {
            provider,
            accountsChanged: handleAccountsChanged,
            chainChanged: handleChainChanged,
            disconnect: handleDisconnect,
          };
        }
      } catch (err: any) {
        console.error('Wallet connection failed:', err);
        cleanupListeners();
        setSelectedProvider(null);
        setAccount(null);
        setChainId(null);
        setError(err?.message || 'Failed to connect wallet.');
      } finally {
        setIsConnecting(false);
      }
    },
    [cleanupListeners, clearError, closeModal, disconnect, switchChainOnProvider]
  );

  const switchChain = useCallback(async () => {
    if (!selectedProvider || !selectedProvider.provider) {
      setError('No wallet connected.');
      return;
    }
    clearError();
    try {
      await switchChainOnProvider(selectedProvider.provider);
      const chainIdHex = (await selectedProvider.provider.request({
        method: 'eth_chainId',
      })) as string;
      setChainId(parseInt(chainIdHex, 16));
    } catch (err: any) {
      setError(err?.message || 'Failed to switch network.');
    }
  }, [selectedProvider, clearError, switchChainOnProvider]);

  const isConnected = !!account && !!selectedProvider;
  const isCorrectChain = chainId === STUDIONET_CHAIN_ID;

  return (
    <WalletContext.Provider
      value={{
        providers,
        selectedProvider,
        account,
        chainId,
        isConnected,
        isCorrectChain,
        isConnecting,
        isModalOpen,
        error,
        openModal,
        closeModal,
        connect,
        disconnect,
        switchChain,
        clearError,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
};

export const useWallet = (): WalletContextType => {
  const context = useContext(WalletContext);
  if (!context) {
    throw new Error('useWallet must be used within a WalletProvider');
  }
  return context;
};
