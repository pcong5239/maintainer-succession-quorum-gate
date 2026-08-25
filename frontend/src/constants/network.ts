export const STUDIONET_CHAIN_ID = 61999;
export const STUDIONET_CHAIN_ID_HEX = '0xf22f';
export const STUDIONET_CHAIN_NAME = 'GenLayer Studionet';
export const STUDIONET_RPC_URL = 'https://studio.genlayer.com/api';
export const STUDIONET_EXPLORER_URL = 'https://explorer-studio.genlayer.com';
export const STUDIONET_CURRENCY = {
  name: 'GEN',
  symbol: 'GEN',
  decimals: 18,
};

export const CONTRACT_ADDRESS_ENV = (
  typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_CONTRACT_ADDRESS
    ? import.meta.env.VITE_CONTRACT_ADDRESS.trim()
    : ''
);

export function getContractAddress(): string {
  return CONTRACT_ADDRESS_ENV;
}

export function isValidAddress(address: string): boolean {
  return typeof address === 'string' && /^0x[0-9a-fA-F]{40}$/.test(address.trim());
}

export function formatAddress(address: string, chars: number = 4): string {
  if (!address) return '';
  const clean = address.trim();
  if (clean.length <= chars * 2 + 2) return clean;
  return `${clean.slice(0, chars + 2)}...${clean.slice(-chars)}`;
}

export function formatHash(hash: string, chars: number = 6): string {
  if (!hash) return '';
  const clean = hash.trim();
  if (clean.length <= chars * 2 + 2) return clean;
  return `${clean.slice(0, chars + 2)}...${clean.slice(-chars)}`;
}

export const STORAGE_PENDING_WRITE_KEY = 'msqg_pending_write_v1';
export const RPC_CACHE_TTL_MS = 10000;
export const TRANSACTION_MONITOR_DEADLINE_MS = 600000; // 10 minutes
export const DEFAULT_PAGE_SIZE = 20;
