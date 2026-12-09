import type { BusinessRecord, CourierRecord, OrderRecord } from '../../data/directory';

export type WalletLedgerEntryType =
  | 'freight_earned'
  | 'freight_settlement'
  | 'credit_recharge_wompi'
  | 'connection_fee_debit'
  | 'refund_adjustment';

export type WalletLedgerStatus = 'confirmed' | 'pending_webhook' | 'voided';

/**
 * Immutable append-only ledger entry for wallet_transactions.
 * Balances are always derived from summing confirmed entries (never mutated in place).
 */
export interface WalletLedgerEntry {
  readonly id: string;
  readonly entityType: 'courier' | 'merchant';
  readonly entityId: string;
  readonly type: WalletLedgerEntryType;
  readonly amountCop: number; // positive = credit, negative = debit
  readonly reference: string;
  readonly concept: string;
  readonly status: WalletLedgerStatus;
  readonly environment: 'production' | 'sandbox';
  readonly createdAtIso: string;
}

export interface MerchantRepository {
  listAll(): Promise<BusinessRecord[]>;
  save(business: BusinessRecord): Promise<BusinessRecord>;
  remove(id: string): Promise<void>;
}

export interface OrderRepository {
  listAll(): Promise<OrderRecord[]>;
  create(order: OrderRecord): Promise<OrderRecord>;
  updateStatus(orderId: string, status: OrderRecord['status']): Promise<void>;
}

export interface CourierRepository {
  listAll(): Promise<CourierRecord[]>;
  save(courier: CourierRecord): Promise<CourierRecord>;
}

export interface MediaUploadResult {
  url: string;
  bytes: number;
  mimeType: string;
  storage: 'remote' | 'compressed_inline';
}
