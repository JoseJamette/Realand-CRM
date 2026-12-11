import { nextOfferStatus, OfferTransitionError } from './offer-state';

describe('offer state machine', () => {
  it('accepts a pending offer when the lot has no other accepted offer', () => {
    expect(nextOfferStatus('pending', 'accept', false)).toBe('accepted');
  });

  it('refuses to accept when the lot already has an accepted offer', () => {
    expect(() => nextOfferStatus('pending', 'accept', true)).toThrow('already has an accepted offer');
  });

  it.each(['accepted', 'abandoned'] as const)('cannot accept an offer that is %s', (status) => {
    expect(() => nextOfferStatus(status, 'accept', false)).toThrow(OfferTransitionError);
  });

  it.each(['pending', 'accepted'] as const)('abandons a %s offer', (status) => {
    expect(nextOfferStatus(status, 'abandon', false)).toBe('abandoned');
  });

  it('cannot abandon an already abandoned offer', () => {
    expect(() => nextOfferStatus('abandoned', 'abandon', false)).toThrow(OfferTransitionError);
  });

  it('reopens only abandoned offers', () => {
    expect(nextOfferStatus('abandoned', 'reopen', true)).toBe('pending');
    expect(() => nextOfferStatus('pending', 'reopen', false)).toThrow(OfferTransitionError);
  });
});
