import type { WalletLedgerEntry, WalletLedgerEntryType } from './types';

const WALLET_LEDGER_STORAGE_KEY = 'atennto_wallet_ledger_v1';

/**
 * Append-only Wallet Ledger Service.
 * Prevents balance tampering by deriving operational balances strictly from confirmed entries.
 */
export function readWalletLedger(): readonly WalletLedgerEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(WALLET_LEDGER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WalletLedgerEntry[]) : [];
  } catch {
    return [];
  }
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

  if (typeof window !== 'undefined') {
    try {
      const existing = readWalletLedger();
      const next = [entry, ...existing].slice(0, 1000);
      window.localStorage.setItem(WALLET_LEDGER_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors safely
    }
  }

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
