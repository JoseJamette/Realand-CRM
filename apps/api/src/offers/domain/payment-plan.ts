/**
 * Pure payment-plan calculator (no framework, no database) so it can be unit tested in isolation.
 * Every amount is an integer number of pesos.
 */
export type DiscountType = 'none' | 'percent' | 'fixed';
export type InstallmentKind = 'separation' | 'initial' | 'ordinary';

export interface PaymentPlanInput {
  listPrice: number;
  discountType: DiscountType;
  discountValue: number;
  separationAmount: number;
  /** percentage of the final price paid as down payment (cuota inicial), separation included */
  initialPercent: number;
  initialInstallments: number;
  ordinaryInstallments: number;
  /** ISO date (YYYY-MM-DD) of the separation payment */
  startDate: string;
}

export interface PlannedInstallment {
  seq: number;
  kind: InstallmentKind;
  dueDate: string;
  amount: number;
}

export interface PaymentPlan {
  listPrice: number;
  discountAmount: number;
  finalPrice: number;
  initialTotal: number;
  financedTotal: number;
  installments: PlannedInstallment[];
}

export class PaymentPlanError extends Error {}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Adds calendar months to an ISO date, clamping to the end of the month (Jan 31 + 1 -> Feb 28/29). */
export function addMonths(isoDate: string, months: number): string {
  if (!ISO_DATE.test(isoDate)) throw new PaymentPlanError(`Invalid date: ${isoDate}`);
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

/** Splits an amount into n integer parts; the last part absorbs the rounding remainder. */
export function splitEvenly(total: number, parts: number): number[] {
  if (parts <= 0) return [];
  const base = Math.floor(total / parts);
  const result = Array<number>(parts).fill(base);
  result[parts - 1] = total - base * (parts - 1);
  return result;
}

export function computeDiscount(listPrice: number, type: DiscountType, value: number): number {
  switch (type) {
    case 'none':
      return 0;
    case 'percent':
      if (value < 0 || value >= 100) throw new PaymentPlanError('Percent discount must be between 0 and 99.99');
      return Math.round((listPrice * value) / 100);
    case 'fixed':
      if (value < 0 || value >= listPrice) throw new PaymentPlanError('Fixed discount must be lower than the list price');
      return Math.round(value);
    default:
      throw new PaymentPlanError(`Unknown discount type: ${String(type)}`);
  }
}

export function buildPaymentPlan(input: PaymentPlanInput): PaymentPlan {
  const { listPrice, separationAmount, initialPercent, initialInstallments, ordinaryInstallments, startDate } = input;

  if (!Number.isInteger(listPrice) || listPrice <= 0) throw new PaymentPlanError('List price must be a positive integer');
  if (initialPercent <= 0 || initialPercent > 100) throw new PaymentPlanError('Initial percent must be in (0, 100]');
  if (!Number.isInteger(initialInstallments) || initialInstallments < 0)
    throw new PaymentPlanError('Initial installments must be a non-negative integer');
  if (!Number.isInteger(ordinaryInstallments) || ordinaryInstallments < 0)
    throw new PaymentPlanError('Ordinary installments must be a non-negative integer');
  if (!ISO_DATE.test(startDate)) throw new PaymentPlanError(`Invalid start date: ${startDate}`);

  const discountAmount = computeDiscount(listPrice, input.discountType, input.discountValue);
  const finalPrice = listPrice - discountAmount;
  const initialTotal = Math.round((finalPrice * initialPercent) / 100);
  const financedTotal = finalPrice - initialTotal;

  if (!Number.isInteger(separationAmount) || separationAmount <= 0)
    throw new PaymentPlanError('Separation amount must be a positive integer');
  if (separationAmount > initialTotal)
    throw new PaymentPlanError('Separation amount cannot exceed the down payment (cuota inicial)');

  const initialRemainder = initialTotal - separationAmount;
  if (initialRemainder > 0 && initialInstallments === 0)
    throw new PaymentPlanError('At least one initial installment is required to pay the rest of the down payment');
  if (financedTotal > 0 && ordinaryInstallments === 0)
    throw new PaymentPlanError('At least one ordinary installment is required to pay the financed balance');

  const plan: PlannedInstallment[] = [{ seq: 1, kind: 'separation', dueDate: startDate, amount: separationAmount }];

  const initialParts = initialRemainder > 0 ? splitEvenly(initialRemainder, initialInstallments) : [];
  initialParts.forEach((amount, i) => {
    plan.push({ seq: plan.length + 1, kind: 'initial', dueDate: addMonths(startDate, i + 1), amount });
  });

  const offset = initialParts.length;
  const ordinaryParts = financedTotal > 0 ? splitEvenly(financedTotal, ordinaryInstallments) : [];
  ordinaryParts.forEach((amount, j) => {
    plan.push({ seq: plan.length + 1, kind: 'ordinary', dueDate: addMonths(startDate, offset + j + 1), amount });
  });

  return { listPrice, discountAmount, finalPrice, initialTotal, financedTotal, installments: plan };
}
