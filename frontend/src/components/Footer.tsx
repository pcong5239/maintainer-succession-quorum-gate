import React, { useState } from 'react';
import {
  STUDIONET_CHAIN_NAME,
  STUDIONET_CHAIN_ID,
  STUDIONET_EXPLORER_URL,
  getContractAddress,
  formatAddress,
} from '../constants/network';

export const Footer: React.FC = () => {
  const [copied, setCopied] = useState(false);
  const contractAddress = getContractAddress();

  const handleCopy = () => {
    if (!contractAddress) return;
    navigator.clipboard.writeText(contractAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <footer className="workbench-footer" role="contentinfo">
      <div className="footer-meta-row">
        <div>
          <span>Network: </span>
          <strong>{STUDIONET_CHAIN_NAME}</strong> (Chain ID: {STUDIONET_CHAIN_ID})
        </div>

        <div>
          <span>Contract: </span>
          {contractAddress ? (
            <>
              <a
                href={`${STUDIONET_EXPLORER_URL}/address/${contractAddress}`}
                target="_blank"
                rel="noreferrer"
                className="tx-mono"
                title={contractAddress}
              >
                {formatAddress(contractAddress, 6)}
              </a>
              <button
                type="button"
                onClick={handleCopy}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--cobalt-primary)',
                  cursor: 'pointer',
                  marginLeft: '6px',
                  fontSize: '0.75rem',
                }}
                aria-label="Copy contract address"
              >
                {copied ? '[Copied]' : '[Copy]'}
              </button>
            </>
          ) : (
            <span style={{ color: 'var(--status-danger-text)' }}>[Not Configured]</span>
          )}
        </div>

        <div className="footer-links">
          <a href={STUDIONET_EXPLORER_URL} target="_blank" rel="noreferrer">
            Block Explorer
          </a>
          <a
            href="https://github.com/genlayerlabs"
            target="_blank"
            rel="noreferrer"
          >
            GenLayer Protocol
          </a>
        </div>
      </div>

      <div className="footer-disclaimer">
        Notice: Studionet is a testnet environment and public account activity is not legal proof of personal identity. Maintainer Succession Quorum Gate enforces consensus-gated app-local release authorization and does not claim to execute off-chain credential transfers on GitHub or the npm registry.
      </div>
    </footer>
  );
};
