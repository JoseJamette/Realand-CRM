import { addMonths, buildPaymentPlan, computeDiscount, PaymentPlanError, PaymentPlanInput, splitEvenly } from './payment-plan';

const base: PaymentPlanInput = {
  listPrice: 100_000_000,
  discountType: 'none',
  discountValue: 0,
  separationAmount: 5_000_000,
  initialPercent: 30,
  initialInstallments: 5,
  ordinaryInstallments: 12,
  startDate: '2026-01-15',
};

describe('addMonths', () => {
  it('adds months keeping the day', () => {
    expect(addMonths('2026-01-15', 1)).toBe('2026-02-15');
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15');
  });

  it('clamps to the last day of shorter months', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29'); // leap year
    expect(addMonths('2026-03-31', 1)).toBe('2026-04-30');
  });

  it('rejects malformed dates', () => {
    expect(() => addMonths('15/01/2026', 1)).toThrow(PaymentPlanError);
  });
});

describe('splitEvenly', () => {
  it('keeps the exact total and puts the remainder in the last part', () => {
    const parts = splitEvenly(100, 3);
    expect(parts).toEqual([33, 33, 34]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('returns an empty list for zero parts', () => {
    expect(splitEvenly(100, 0)).toEqual([]);
  });
});

describe('computeDiscount', () => {
  it.each([
    ['none', 10, 0],
    ['percent', 5, 5_000_000],
    ['fixed', 2_500_000, 2_500_000],
  ] as const)('%s discount of %p', (type, value, expected) => {
    expect(computeDiscount(100_000_000, type, value)).toBe(expected);
  });

  it('rejects a percent discount of 100 or more', () => {
    expect(() => computeDiscount(1000, 'percent', 100)).toThrow(PaymentPlanError);
  });

  it('rejects a fixed discount equal to the price', () => {
    expect(() => computeDiscount(1000, 'fixed', 1000)).toThrow(PaymentPlanError);
  });
});

describe('buildPaymentPlan', () => {
  it('builds separation + initial + ordinary installments that add up to the final price', () => {
    const plan = buildPaymentPlan(base);
    expect(plan.finalPrice).toBe(100_000_000);
    expect(plan.initialTotal).toBe(30_000_000);
    expect(plan.financedTotal).toBe(70_000_000);
    expect(plan.installments).toHaveLength(1 + 5 + 12);
    expect(plan.installments.reduce((s, i) => s + i.amount, 0)).toBe(plan.finalPrice);

    const [sep, ...rest] = plan.installments;
    expect(sep).toEqual({ seq: 1, kind: 'separation', dueDate: '2026-01-15', amount: 5_000_000 });
    expect(rest.filter((i) => i.kind === 'initial').every((i) => i.amount === 5_000_000)).toBe(true);
    expect(rest[0].dueDate).toBe('2026-02-15');
    expect(plan.installments.at(-1)!.dueDate).toBe('2027-06-15');
  });

  it('numbers installments consecutively and dates them monthly', () => {
    const plan = buildPaymentPlan(base);
    plan.installments.forEach((inst, i) => {
      expect(inst.seq).toBe(i + 1);
      expect(inst.dueDate).toBe(addMonths(base.startDate, i));
    });
  });

  it('applies a percent discount before computing the down payment', () => {
    const plan = buildPaymentPlan({ ...base, discountType: 'percent', discountValue: 10 });
    expect(plan.discountAmount).toBe(10_000_000);
    expect(plan.finalPrice).toBe(90_000_000);
    expect(plan.initialTotal).toBe(27_000_000);
  });

  it('absorbs rounding in the last installment of each group', () => {
    const plan = buildPaymentPlan({ ...base, listPrice: 100_000_001, initialInstallments: 3, ordinaryInstallments: 7 });
    expect(plan.installments.reduce((s, i) => s + i.amount, 0)).toBe(100_000_001);
    expect(plan.installments.every((i) => Number.isInteger(i.amount))).toBe(true);
  });

  it('allows paying the whole down payment as separation (no initial installments)', () => {
    const plan = buildPaymentPlan({ ...base, separationAmount: 30_000_000, initialInstallments: 0 });
    expect(plan.installments.filter((i) => i.kind === 'initial')).toHaveLength(0);
    expect(plan.installments[1].kind).toBe('ordinary');
    expect(plan.installments[1].dueDate).toBe('2026-02-15');
  });

  it('allows a cash sale (100 % down payment, no financing)', () => {
    const plan = buildPaymentPlan({ ...base, initialPercent: 100, ordinaryInstallments: 0 });
    expect(plan.financedTotal).toBe(0);
    expect(plan.installments.filter((i) => i.kind === 'ordinary')).toHaveLength(0);
  });

  it.each<[string, Partial<PaymentPlanInput>, RegExp]>([
    ['separation above the down payment', { separationAmount: 40_000_000 }, /cannot exceed/],
    ['zero separation', { separationAmount: 0 }, /Separation amount/],
    ['missing initial installments', { initialInstallments: 0 }, /initial installment/],
    ['missing ordinary installments', { ordinaryInstallments: 0 }, /ordinary installment/],
    ['initial percent of 0', { initialPercent: 0 }, /Initial percent/],
    ['initial percent above 100', { initialPercent: 101 }, /Initial percent/],
    ['non integer list price', { listPrice: 10.5 }, /List price/],
    ['fractional installments', { ordinaryInstallments: 2.5 }, /Ordinary installments/],
    ['invalid start date', { startDate: '2026-13' }, /start date/],
  ])('rejects %s', (_name, patch, message) => {
    expect(() => buildPaymentPlan({ ...base, ...patch })).toThrow(message);
  });
});
