import { deriveLotStatus } from './lot-status';

describe('deriveLotStatus', () => {
  it('is available without offers', () => {
    expect(deriveLotStatus([])).toBe('available');
  });

  it('is available when every offer was abandoned', () => {
    expect(deriveLotStatus([{ status: 'abandoned', fullyPaid: false }])).toBe('available');
  });

  it('is offered with at least one pending offer', () => {
    expect(
      deriveLotStatus([
        { status: 'abandoned', fullyPaid: false },
        { status: 'pending', fullyPaid: false },
      ]),
    ).toBe('offered');
  });

  it('is separated with an accepted offer, even if other offers are pending', () => {
    expect(
      deriveLotStatus([
        { status: 'pending', fullyPaid: false },
        { status: 'accepted', fullyPaid: false },
      ]),
    ).toBe('separated');
  });

  it('is sold when the accepted offer is fully paid', () => {
    expect(deriveLotStatus([{ status: 'accepted', fullyPaid: true }])).toBe('sold');
  });

  it('ignores "fully paid" on offers that are not accepted', () => {
    expect(deriveLotStatus([{ status: 'pending', fullyPaid: true }])).toBe('offered');
  });
});
