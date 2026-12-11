import type { LotStatus, OfferStatus } from '../../database/schema';

export interface OfferSnapshot {
  status: OfferStatus;
  /** true when every installment of the offer is paid */
  fullyPaid: boolean;
}

/**
 * A lot's commercial status is never edited by hand: it is derived from its offers.
 *  - an accepted offer that is fully paid  -> sold
 *  - an accepted offer                     -> separated
 *  - at least one pending offer            -> offered
 *  - otherwise                             -> available
 */
export function deriveLotStatus(offers: OfferSnapshot[]): LotStatus {
  const accepted = offers.find((o) => o.status === 'accepted');
  if (accepted) return accepted.fullyPaid ? 'sold' : 'separated';
  if (offers.some((o) => o.status === 'pending')) return 'offered';
  return 'available';
}

export const LOT_STATUS_LABEL_ES: Record<LotStatus, string> = {
  available: 'Disponible',
  offered: 'Ofertado',
  separated: 'Separado',
  sold: 'Vendido',
};
