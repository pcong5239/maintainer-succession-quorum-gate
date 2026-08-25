import React, { useEffect, useRef } from 'react';
import { useWallet } from '../services/wallet/WalletContext';
import { getProviderBrandName, EIP6963ProviderDetail } from '../services/wallet/eip6963';

export const WalletModal: React.FC = () => {
  const { isModalOpen, closeModal, providers, connect, isConnecting, error, clearError } =
    useWallet();
  const modalRef = useRef<HTMLDivElement>(null);
  const firstButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const triggerElementRef = useRef<HTMLElement | null>(null);

  // Capture trigger element before modal opens and restore focus on close
  useEffect(() => {
    if (isModalOpen) {
      triggerElementRef.current = document.activeElement as HTMLElement;
      const background = document.querySelectorAll<HTMLElement>(
        '.workbench-header, .workbench-main, .app-container > footer'
      );
      background.forEach((element) => element.setAttribute('inert', ''));
      // Focus first button on next tick
      setTimeout(() => {
        (firstButtonRef.current || closeButtonRef.current)?.focus();
      }, 0);
      return () => background.forEach((element) => element.removeAttribute('inert'));
    } else if (triggerElementRef.current) {
      triggerElementRef.current.focus();
      triggerElementRef.current = null;
    }
  }, [isModalOpen]);

  // Handle Escape key and focus trap
  useEffect(() => {
    if (!isModalOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeModal();
        return;
      }

      if (e.key === 'Tab' && modalRef.current) {
        const focusableElements = modalRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusableElements.length === 0) return;

        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            lastElement.focus();
            e.preventDefault();
          }
        } else {
          if (document.activeElement === lastElement) {
            firstElement.focus();
            e.preventDefault();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen, closeModal]);

  if (!isModalOpen) return null;

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeModal();
      }}
    >
      <div
        className="modal-content"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wallet-modal-title"
        ref={modalRef}
      >
        <div className="modal-header">
          <h2 id="wallet-modal-title" className="modal-title">
            Select Wallet
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            className="btn btn-secondary"
            style={{ minHeight: '32px', minWidth: '32px', padding: '4px 8px', fontSize: '0.875rem' }}
            onClick={closeModal}
            aria-label="Close wallet selection dialog"
          >
            [x]
          </button>
        </div>

        {error && (
          <div className="alert alert-danger" role="alert">
            <span>{error}</span>
            <button
              type="button"
              onClick={clearError}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 'bold' }}
              aria-label="Dismiss error"
            >
              x
            </button>
          </div>
        )}

        <div className="wallet-provider-list" role="list">
          {providers.length === 0 ? (
            <div style={{ padding: '16px 0', textAlign: 'center', color: 'var(--text-secondary)' }}>
              <p>No supported EIP-6963 wallet detected.</p>
              <p style={{ fontSize: '0.8125rem', marginTop: '4px', color: 'var(--text-muted)' }}>
                Please install or enable MetaMask, OKX Wallet, or Rabby.
              </p>
            </div>
          ) : (
            providers.map((detail: EIP6963ProviderDetail, idx: number) => {
              const brand = getProviderBrandName(detail);
              return (
                <button
                  key={detail.info.uuid || detail.info.rdns || idx}
                  ref={idx === 0 ? firstButtonRef : undefined}
                  type="button"
                  className="wallet-provider-btn"
                  disabled={isConnecting}
                  onClick={() => connect(detail)}
                  role="listitem"
                >
                  <span style={{ fontWeight: 600 }}>{brand}</span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    {detail.info.rdns}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center' }}>
          Supports MetaMask, OKX Wallet, and Rabby via EIP-6963.
        </p>
      </div>
    </div>
  );
};
