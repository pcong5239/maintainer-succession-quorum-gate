import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import {
  EIP6963Store,
  isSupportedProvider,
  getProviderBrandName,
  EIP6963ProviderDetail,
} from '../services/wallet/eip6963';
import { WalletProvider, useWallet } from '../services/wallet/WalletContext';
import { WalletModal } from '../components/WalletModal';
import { STUDIONET_CHAIN_ID_HEX } from '../constants/network';

const TestWalletConsumer: React.FC = () => {
  const { isConnected, account, chainId, openModal, disconnect, switchChain, error } = useWallet();
  return (
    <div>
      <div data-testid="connected">{String(isConnected)}</div>
      <div data-testid="account">{account || 'none'}</div>
      <div data-testid="chainId">{String(chainId)}</div>
      <div data-testid="error">{error || 'none'}</div>
      <button data-testid="btn-open-modal" onClick={openModal}>
        Open
      </button>
      <button data-testid="btn-disconnect" onClick={disconnect}>
        Disconnect
      </button>
      <button data-testid="btn-switch-chain" onClick={switchChain}>
        Switch
      </button>
    </div>
  );
};

describe('EIP-6963 Wallet Store & Provider Discovery', () => {
  let store: EIP6963Store;
  let cleanup: (() => void) | undefined;

  beforeEach(() => {
    store = new EIP6963Store();
  });

  afterEach(() => {
    if (cleanup) cleanup();
    delete (window as any).ethereum;
    vi.restoreAllMocks();
  });

  it('starts with zero providers when none are announced', () => {
    cleanup = store.init();
    expect(store.getProviders()).toHaveLength(0);
  });

  it('filters and accepts each supported provider alone (MetaMask, OKX, Rabby)', () => {
    cleanup = store.init();

    const metamaskDetail: EIP6963ProviderDetail = {
      info: { uuid: 'mm-1', name: 'MetaMask', icon: '', rdns: 'io.metamask' },
      provider: { request: vi.fn() },
    };
    const okxDetail: EIP6963ProviderDetail = {
      info: { uuid: 'okx-1', name: 'OKX Wallet', icon: '', rdns: 'com.okex.wallet' },
      provider: { request: vi.fn() },
    };
    const rabbyDetail: EIP6963ProviderDetail = {
      info: { uuid: 'rabby-1', name: 'Rabby', icon: '', rdns: 'io.rabby' },
      provider: { request: vi.fn() },
    };
    const unsupportedDetail: EIP6963ProviderDetail = {
      info: { uuid: 'phantom-1', name: 'Phantom', icon: '', rdns: 'app.phantom' },
      provider: { request: vi.fn() },
    };

    expect(isSupportedProvider(metamaskDetail)).toBe(true);
    expect(isSupportedProvider(okxDetail)).toBe(true);
    expect(isSupportedProvider(rabbyDetail)).toBe(true);
    expect(isSupportedProvider(unsupportedDetail)).toBe(false);

    expect(getProviderBrandName(metamaskDetail)).toBe('MetaMask');
    expect(getProviderBrandName(okxDetail)).toBe('OKX Wallet');
    expect(getProviderBrandName(rabbyDetail)).toBe('Rabby');
  });

  it('collects all three supported providers announced simultaneously', () => {
    cleanup = store.init();

    window.dispatchEvent(
      new CustomEvent('eip6963:announceProvider', {
        detail: {
          info: { uuid: 'uuid-mm', name: 'MetaMask', icon: '', rdns: 'io.metamask' },
          provider: { request: vi.fn() },
        },
      })
    );

    window.dispatchEvent(
      new CustomEvent('eip6963:announceProvider', {
        detail: {
          info: { uuid: 'uuid-okx', name: 'OKX Wallet', icon: '', rdns: 'com.okex.wallet' },
          provider: { request: vi.fn() },
        },
      })
    );

    window.dispatchEvent(
      new CustomEvent('eip6963:announceProvider', {
        detail: {
          info: { uuid: 'uuid-rabby', name: 'Rabby', icon: '', rdns: 'io.rabby' },
          provider: { request: vi.fn() },
        },
      })
    );

    expect(store.getProviders()).toHaveLength(3);
  });

  it('deduplicates announcements across both UUID and provider object identity', () => {
    cleanup = store.init();

    const sharedProviderObj = { request: vi.fn() };

    const detail1: EIP6963ProviderDetail = {
      info: { uuid: 'uuid-first', name: 'MetaMask', icon: '', rdns: 'io.metamask' },
      provider: sharedProviderObj,
    };
    const detail2WithSameProvider: EIP6963ProviderDetail = {
      info: { uuid: 'uuid-second', name: 'MetaMask', icon: '', rdns: 'io.metamask' },
      provider: sharedProviderObj,
    };

    window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: detail1 }));
    window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: detail2WithSameProvider }));

    // Object identity deduplication must prevent duplicate entry
    expect(store.getProviders()).toHaveLength(1);
  });

  it('rejects unidentified legacy window.ethereum provider', async () => {
    // Legacy provider with no valid identity flags
    (window as any).ethereum = {
      request: vi.fn(),
      // not MetaMask, Rabby, or OKX
    };

    cleanup = store.init();
    await new Promise((r) => setTimeout(r, 150));

    expect(store.getProviders()).toHaveLength(0);
  });

  it('accepts positively identified Rabby or OKX in legacy fallback', async () => {
    (window as any).ethereum = {
      isRabby: true,
      request: vi.fn(),
    };

    cleanup = store.init();
    await new Promise((r) => setTimeout(r, 150));

    const providers = store.getProviders();
    expect(providers).toHaveLength(1);
    expect(providers[0].info.rdns).toBe('io.rabby');
    expect(providers[0].info.name).toBe('Rabby');
  });
});

describe('Wallet Context & Modal Interaction & Listener Teardown', () => {
  it('opens modal without dispatching eth_requestAccounts and closes on cancel with zero RPC', async () => {
    const mockRequest = vi.fn();
    const detail: EIP6963ProviderDetail = {
      info: { uuid: 'mm-modal-test', name: 'MetaMask', icon: '', rdns: 'io.metamask' },
      provider: { request: mockRequest },
    };

    const onRequest = () => {
      window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail }));
    };
    window.addEventListener('eip6963:requestProvider', onRequest);

    render(
      <WalletProvider>
        <TestWalletConsumer />
        <WalletModal />
      </WalletProvider>
    );

    expect(screen.getByTestId('connected').textContent).toBe('false');

    // Open modal
    fireEvent.click(screen.getByTestId('btn-open-modal'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(mockRequest).not.toHaveBeenCalled();

    // Close modal via close button
    fireEvent.click(screen.getByLabelText('Close wallet selection dialog'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockRequest).not.toHaveBeenCalled();

    window.removeEventListener('eip6963:requestProvider', onRequest);
  });

  it('connects to selected provider explicitly and cleans up exact listeners on disconnect', async () => {
    const mockRemoveListener = vi.fn();
    const mockOn = vi.fn();
    const mockRequest = vi.fn().mockImplementation(async ({ method }) => {
      if (method === 'eth_requestAccounts') return ['0x1111111111111111111111111111111111111111'];
      if (method === 'eth_chainId') return STUDIONET_CHAIN_ID_HEX;
      return null;
    });

    const detail: EIP6963ProviderDetail = {
      info: { uuid: 'mm-listener-test', name: 'MetaMask', icon: '', rdns: 'io.metamask' },
      provider: {
        request: mockRequest,
        on: mockOn,
        removeListener: mockRemoveListener,
      },
    };

    const onRequest = () => {
      window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail }));
    };
    window.addEventListener('eip6963:requestProvider', onRequest);

    render(
      <WalletProvider>
        <TestWalletConsumer />
        <WalletModal />
      </WalletProvider>
    );

    fireEvent.click(screen.getByTestId('btn-open-modal'));
    const walletBtn = screen.getByText('MetaMask');

    await act(async () => {
      fireEvent.click(walletBtn);
    });

    expect(mockRequest).toHaveBeenCalledWith({ method: 'eth_requestAccounts' });
    expect(screen.getByTestId('connected').textContent).toBe('true');
    expect(mockOn).toHaveBeenCalledWith('accountsChanged', expect.any(Function));
    expect(mockOn).toHaveBeenCalledWith('chainChanged', expect.any(Function));
    expect(mockOn).toHaveBeenCalledWith('disconnect', expect.any(Function));

    // Trigger disconnect and verify listeners are detached
    await act(async () => {
      fireEvent.click(screen.getByTestId('btn-disconnect'));
    });

    expect(screen.getByTestId('connected').textContent).toBe('false');
    expect(mockRemoveListener).toHaveBeenCalledWith('accountsChanged', expect.any(Function));
    expect(mockRemoveListener).toHaveBeenCalledWith('chainChanged', expect.any(Function));
    expect(mockRemoveListener).toHaveBeenCalledWith('disconnect', expect.any(Function));

    window.removeEventListener('eip6963:requestProvider', onRequest);
  });

  it('handles unknown-chain (4902) by requesting wallet_addEthereumChain', async () => {
    const mockRequest = vi.fn().mockImplementation(async ({ method }) => {
      if (method === 'eth_requestAccounts') return ['0x1111111111111111111111111111111111111111'];
      if (method === 'eth_chainId') return '0x1'; // mainnet initially
      if (method === 'wallet_switchEthereumChain') {
        const err: any = new Error('Unrecognized chain');
        err.code = 4902;
        throw err;
      }
      if (method === 'wallet_addEthereumChain') {
        return null;
      }
      return null;
    });

    const detail: EIP6963ProviderDetail = {
      info: { uuid: 'okx-chain-test', name: 'OKX Wallet', icon: '', rdns: 'com.okex.wallet' },
      provider: { request: mockRequest, on: vi.fn() },
    };

    const onRequest = () => {
      window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail }));
    };
    window.addEventListener('eip6963:requestProvider', onRequest);

    render(
      <WalletProvider>
        <TestWalletConsumer />
        <WalletModal />
      </WalletProvider>
    );

    fireEvent.click(screen.getByTestId('btn-open-modal'));
    await act(async () => {
      fireEvent.click(screen.getByText('OKX Wallet'));
    });

    expect(mockRequest).toHaveBeenCalledWith({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: STUDIONET_CHAIN_ID_HEX }],
    });
    expect(mockRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'wallet_addEthereumChain',
      })
    );

    window.removeEventListener('eip6963:requestProvider', onRequest);
  });
});
