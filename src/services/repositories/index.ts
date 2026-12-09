import {
  apiCreateMerchant,
  apiDeleteMerchant,
  apiFetchMerchants,
  apiUpdateMerchant,
} from '../../utils/apiClient';
import type { BusinessRecord } from '../../data/directory';
import type { MerchantRepository } from './types';

export * from './types';
export * from './walletLedgerService';
export * from './mediaService';

/**
 * Unified async Merchant Repository backed by the Express/SQLite REST API (`/api/merchants`).
 * Swapping to PostgreSQL / Cloud SQL only requires changing the server adapter behind `/api/*`.
 */
export const merchantRepository: MerchantRepository = {
  async listAll(): Promise<BusinessRecord[]> {
    const res = await apiFetchMerchants();
    return res.ok && Array.isArray(res.merchants) ? res.merchants : [];
  },

  async save(business: BusinessRecord): Promise<BusinessRecord> {
    const updated = await apiUpdateMerchant(business);
    if (!updated.ok) {
      await apiCreateMerchant(business);
    }
    return business;
  },

  async remove(id: string): Promise<void> {
    await apiDeleteMerchant(id);
  },
};
