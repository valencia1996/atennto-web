import type { WalletLedgerEntry, WalletLedgerEntryType } from './types';

const LEGACY_WALLET_LEDGER_STORAGE_KEY = 'atennto_wallet_ledger_v1';

// In-memory runtime ledger buffer; authoritative financial balances persist in SQLite on the server.
let memoryWalletLedger: WalletLedgerEntry[] = [];

if (typeof window !== 'undefined') {
  try {
    window.localStorage.removeItem(LEGACY_WALLET_LEDGER_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup errors safely
  }
}

/**
 * Append-only in-memory Wallet Ledger Service.
 * Prevents local browser storage of financial data; confirmed server balances remain authoritative.
 */
export function readWalletLedger(): readonly WalletLedgerEntry[] {
  return memoryWalletLedger;
}

export function appendWalletLedgerEntry(input: {
  entityType: 'courier' | 'merchant';
  entityId: string;
  type: WalletLedgerEntryType;
  amountCop: number;
  reference: string;
  concept: string;
  status?: 'confirmed' | 'pending_webhook';
  environment?: 'production' | 'sandbox';
}): WalletLedgerEntry {
  const entry: WalletLedgerEntry = Object.freeze({
    id: `wtx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    entityType: input.entityType,
    entityId: input.entityId,
    type: input.type,
    amountCop: Math.round(input.amountCop),
    reference: input.reference.trim(),
    concept: input.concept.trim(),
    status: input.status ?? 'confirmed',
    environment: input.environment ?? 'production',
    createdAtIso: new Date().toISOString(),
  });

  memoryWalletLedger = [entry, ...memoryWalletLedger].slice(0, 1000);
  return entry;
}

export function computeConfirmedBalanceFromLedger(
  entityType: 'courier' | 'merchant',
  entityId: string,
  entries: readonly WalletLedgerEntry[] = readWalletLedger(),
): number {
  return entries.reduce((acc, item) => {
    if (
      item.entityType === entityType &&
      item.entityId === entityId &&
      item.status === 'confirmed' &&
      item.environment === 'production'
    ) {
      return acc + item.amountCop;
    }
    return acc;
  }, 0);
}
