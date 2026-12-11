import type { OfferStatus } from '../../database/schema';

export type OfferAction = 'accept' | 'abandon' | 'reopen';

export class OfferTransitionError extends Error {}

const TRANSITIONS: Record<OfferAction, { from: OfferStatus[]; to: OfferStatus }> = {
  accept: { from: ['pending'], to: 'accepted' },
  abandon: { from: ['pending', 'accepted'], to: 'abandoned' },
  reopen: { from: ['abandoned'], to: 'pending' },
};

/**
 * Offer state machine.
 *   pending --accept--> accepted
 *   pending|accepted --abandon--> abandoned
 *   abandoned --reopen--> pending
 * A lot can only have one accepted offer at a time.
 */
export function nextOfferStatus(current: OfferStatus, action: OfferAction, lotHasOtherAccepted: boolean): OfferStatus {
  const rule = TRANSITIONS[action];
  if (!rule) throw new OfferTransitionError(`Unknown action ${String(action)}`);
  if (!rule.from.includes(current)) {
    throw new OfferTransitionError(`Cannot ${action} an offer that is ${current}`);
  }
  if (action === 'accept' && lotHasOtherAccepted) {
    throw new OfferTransitionError('The lot already has an accepted offer');
  }
  return rule.to;
}
