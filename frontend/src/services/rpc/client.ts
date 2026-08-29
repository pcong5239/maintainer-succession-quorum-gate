import { createClient, chains } from 'genlayer-js';
import {
  STUDIONET_CHAIN_ID,
  STUDIONET_RPC_URL,
  getContractAddress,
  RPC_CACHE_TTL_MS,
  isValidAddress,
} from '../../constants/network';
import type { EIP1193Provider } from '../wallet/eip6963';

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

export class RpcClient {
  private cache = new Map<string, CacheEntry<unknown>>();
  private inFlightReads = new Map<string, Promise<unknown>>();
  private rpcCallCount = 0;
  private sharedCooldownUntil = 0;

  public getCallCount(): number {
    return this.rpcCallCount;
  }

  public resetCallCount(): void {
    this.rpcCallCount = 0;
  }

  public getCacheSize(): number {
    return this.cache.size;
  }

  public invalidateCache(methodFilter?: string): void {
    if (!methodFilter) {
      this.cache.clear();
      return;
    }
    for (const key of Array.from(this.cache.keys())) {
      if (key.includes(methodFilter)) {
        this.cache.delete(key);
      }
    }
  }

  private getCacheKey(contractAddress: string, method: string, args: unknown[]): string {
    return `${STUDIONET_CHAIN_ID}:${contractAddress.toLowerCase()}:${method}:${JSON.stringify(args, (_key, val) =>
      typeof val === 'bigint' ? val.toString() : val
    )}`;
  }

  public createGenLayerClient(account?: string, provider?: EIP1193Provider) {
    return createClient({
      endpoint: STUDIONET_RPC_URL,
      chain: chains.studionet,
      ...(account ? { account: account as `0x${string}` } : {}),
      ...(provider ? { provider: provider as any } : {}),
    });
  }

  public async readContract<T>(
    method: string,
    args: unknown[] = [],
    options: { bypassCache?: boolean } = {}
  ): Promise<T> {
    const contractAddress = getContractAddress();
    if (!isValidAddress(contractAddress)) {
      throw new Error(
        'Contract address is not configured or invalid. Please configure VITE_CONTRACT_ADDRESS.'
      );
    }

    const cacheKey = this.getCacheKey(contractAddress, method, args);

    // 1. Check cache if not bypassed
    if (!options.bypassCache) {
      const cached = this.cache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < RPC_CACHE_TTL_MS) {
        return cached.data as T;
      }
    }

    // 2. Check in-flight deduplication
    if (this.inFlightReads.has(cacheKey)) {
      return this.inFlightReads.get(cacheKey) as Promise<T>;
    }

    // 3. Execute read with 429 backoff handling
    const readPromise = (async () => {
      // Respect shared cooldown if active
      if (Date.now() < this.sharedCooldownUntil) {
        const waitMs = this.sharedCooldownUntil - Date.now();
        await new Promise((r) => setTimeout(r, Math.min(waitMs, 5000)));
      }

      let attempt = 0;
      const maxRetries = 3;

      while (attempt <= maxRetries) {
        try {
          this.rpcCallCount++;
          const client = this.createGenLayerClient();
          const result = await client.readContract({
            address: contractAddress as `0x${string}`,
            functionName: method,
            args: args as any,
            transactionHashVariant: 'latest-final' as any,
          });

          // Cache result
          this.cache.set(cacheKey, {
            data: result,
            timestamp: Date.now(),
          });

          return result as T;
        } catch (error: any) {
          attempt++;
          const isRateLimit =
            error?.status === 429 ||
            error?.code === 429 ||
            String(error?.message || '').includes('429') ||
            String(error?.message || '').toLowerCase().includes('rate limit');

          // An hourly quota is not recoverable with a short retry loop. Retrying
          // here only creates more RPC traffic and can hide the real readback
          // failure from the user.
          const isHourlyQuota = String(error?.message || '').toLowerCase().includes('requests per hour');
          if (isHourlyQuota) {
            throw error;
          }

          if (isRateLimit && attempt <= maxRetries) {
            // Check for Retry-After header or compute exponential jitter
            let retryAfterMs = 2500 * Math.pow(1.5, attempt) + Math.random() * 1000;
            if (error?.headers && typeof error.headers.get === 'function') {
              const retryHeader = error.headers.get('Retry-After');
              if (retryHeader) {
                const parsed = parseInt(retryHeader, 10);
                if (!isNaN(parsed) && parsed > 0) {
                  retryAfterMs = parsed * 1000;
                }
              }
            }
            // Bound retry between 2.5s and 10s
            retryAfterMs = Math.max(2500, Math.min(retryAfterMs, 10000));
            this.sharedCooldownUntil = Date.now() + retryAfterMs;
            await new Promise((r) => setTimeout(r, retryAfterMs));
            continue;
          }

          throw error;
        }
      }

      throw new Error(`RPC read failed for method ${method} after ${maxRetries} retries.`);
    })();

    this.inFlightReads.set(cacheKey, readPromise);

    try {
      return await readPromise;
    } finally {
      this.inFlightReads.delete(cacheKey);
    }
  }
}

export const rpcClient = new RpcClient();
