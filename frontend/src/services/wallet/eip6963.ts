export interface EIP6963ProviderInfo {
  uuid: string;
  name: string;
  icon: string;
  rdns: string;
}

export interface EIP1193Provider {
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>;
  on?: (event: string, listener: (...args: any[]) => void) => void;
  removeListener?: (event: string, listener: (...args: any[]) => void) => void;
  off?: (event: string, listener: (...args: any[]) => void) => void;
}

export interface EIP6963ProviderDetail {
  info: EIP6963ProviderInfo;
  provider: EIP1193Provider;
}

export interface EIP6963AnnounceProviderEvent extends CustomEvent {
  type: 'eip6963:announceProvider';
  detail: EIP6963ProviderDetail;
}

// Supported RDNS strictly limited to MetaMask, OKX Wallet, and Rabby
export const ALLOWED_RDNS = new Set<string>([
  'io.metamask',
  'io.metamask.mobile',
  'io.metamask.mmi',
  'io.rabby',
  'com.okex.wallet',
]);

export function isSupportedProvider(detail: EIP6963ProviderDetail): boolean {
  if (!detail || !detail.info || !detail.provider) return false;
  if (typeof detail.provider.request !== 'function') return false;
  const rdns = (detail.info.rdns || '').trim().toLowerCase();
  return ALLOWED_RDNS.has(rdns);
}

export function getProviderBrandName(detail: EIP6963ProviderDetail): string {
  const rdns = (detail.info.rdns || '').trim().toLowerCase();
  if (rdns.startsWith('io.metamask')) return 'MetaMask';
  if (rdns.startsWith('io.rabby')) return 'Rabby';
  if (rdns.startsWith('com.okex.wallet')) return 'OKX Wallet';
  return detail.info.name || 'Supported Wallet';
}

export class EIP6963Store {
  private providersList: EIP6963ProviderDetail[] = [];
  private listeners: Set<(providers: EIP6963ProviderDetail[]) => void> = new Set();
  private hasEip6963Announcements = false;

  public init(): () => void {
    if (typeof window === 'undefined') return () => {};

    const handleAnnounce = (event: Event) => {
      const customEvent = event as EIP6963AnnounceProviderEvent;
      if (!customEvent.detail || !customEvent.detail.info || !customEvent.detail.provider) return;

      const detail = customEvent.detail;
      if (isSupportedProvider(detail)) {
        this.hasEip6963Announcements = true;

        // Remove legacy fallback once an authentic EIP-6963 announcement is received
        this.providersList = this.providersList.filter(
          (p) => p.info.uuid !== 'window.ethereum.fallback'
        );

        // Dual deduplication: match by UUID or provider object reference
        const existingIndex = this.providersList.findIndex(
          (p) => p.info.uuid === detail.info.uuid || p.provider === detail.provider
        );

        if (existingIndex >= 0) {
          this.providersList[existingIndex] = detail;
        } else {
          this.providersList.push(detail);
        }
        this.notify();
      }
    };

    // Step 1: Register event listener BEFORE dispatching requestProvider
    window.addEventListener('eip6963:announceProvider', handleAnnounce);

    // Step 2: Request providers
    window.dispatchEvent(new Event('eip6963:requestProvider'));

    // Step 3: Bounded window.ethereum fallback ONLY if zero EIP-6963 announcements occur
    const timer = setTimeout(() => {
      if (!this.hasEip6963Announcements && typeof window !== 'undefined') {
        const eth = (window as any).ethereum;
        if (eth && typeof eth.request === 'function') {
          let rdns = '';
          let name = '';

          // Positively identify Rabby, OKX, or MetaMask only
          if (eth.isRabby) {
            rdns = 'io.rabby';
            name = 'Rabby';
          } else if (eth.isOkxWallet || eth.isOKExWallet) {
            rdns = 'com.okex.wallet';
            name = 'OKX Wallet';
          } else if (
            eth.isMetaMask &&
            !eth.isPhantom &&
            !eth.isCoinbaseWallet &&
            !eth.isBraveWallet &&
            !eth.isRabby &&
            !eth.isOkxWallet
          ) {
            rdns = 'io.metamask';
            name = 'MetaMask';
          }

          // Only add if explicitly identified as one of the 3 supported wallets
          if (rdns && ALLOWED_RDNS.has(rdns)) {
            const alreadyPresent = this.providersList.some(
              (p) => p.provider === eth || p.info.uuid === 'window.ethereum.fallback'
            );
            if (!alreadyPresent) {
              const fallbackDetail: EIP6963ProviderDetail = {
                info: {
                  uuid: 'window.ethereum.fallback',
                  name,
                  icon: '',
                  rdns,
                },
                provider: eth,
              };
              this.providersList.push(fallbackDetail);
              this.notify();
            }
          }
        }
      }
    }, 100);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('eip6963:announceProvider', handleAnnounce);
      this.providersList = [];
      this.listeners.clear();
      this.hasEip6963Announcements = false;
    };
  }

  public subscribe(listener: (providers: EIP6963ProviderDetail[]) => void): () => void {
    this.listeners.add(listener);
    listener(this.getProviders());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getProviders(): EIP6963ProviderDetail[] {
    return [...this.providersList];
  }

  private notify(): void {
    const list = this.getProviders();
    for (const listener of this.listeners) {
      try {
        listener(list);
      } catch (err) {
        console.error('Error in EIP6963 subscriber listener:', err);
      }
    }
  }
}

export const eip6963Store = new EIP6963Store();
