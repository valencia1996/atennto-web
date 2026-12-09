import type {
  CourierPayoutAccount,
  ReceiverBankAccount,
} from '../data/directory';

/**
 * Enmascara identificadores sensibles (cuentas bancarias, cédulas, llaves)
 * conservando únicamente los últimos 4 caracteres visibles: "****1234".
 */
export function maskSensitiveValue(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^\*{4}.{1,4}$/.test(trimmed)) return trimmed;
  const compact = trimmed.replace(/\s+/g, '');
  if (compact.length <= 4) return '****';
  return `****${compact.slice(-4)}`;
}

export function isMaskedSensitiveValue(raw?: string | null): boolean {
  return typeof raw === 'string' && /^\*{4}.{0,4}$/.test(raw.trim());
}

export function maskReceiverBankAccount(
  account?: ReceiverBankAccount | null,
): ReceiverBankAccount | null {
  if (!account) return null;
  return {
    ...account,
    accountNumber: maskSensitiveValue(account.accountNumber),
    documentId: maskSensitiveValue(account.documentId),
    ...(account.llaveBreB
      ? { llaveBreB: maskSensitiveValue(account.llaveBreB) }
      : {}),
  };
}

export function maskCourierPayoutAccount(
  account?: CourierPayoutAccount | null,
): CourierPayoutAccount | null {
  if (!account) return null;
  return {
    ...account,
    accountNumber: maskSensitiveValue(account.accountNumber),
    documentId: maskSensitiveValue(account.documentId),
    ...(account.llaveBreB
      ? { llaveBreB: maskSensitiveValue(account.llaveBreB) }
      : {}),
  };
}

export function maskSessionBankAccount<
  T extends { accountNumber: string; documentId?: string; llaveBreB?: string },
>(account?: T | null): T | null {
  if (!account) return null;
  return {
    ...account,
    accountNumber: maskSensitiveValue(account.accountNumber),
    ...(typeof account.documentId === 'string'
      ? { documentId: maskSensitiveValue(account.documentId) }
      : {}),
    ...(account.llaveBreB
      ? { llaveBreB: maskSensitiveValue(account.llaveBreB) }
      : {}),
  };
}
