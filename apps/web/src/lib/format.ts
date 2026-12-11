import type { LotStatus, OfferStatus } from '../types';

const cop = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const num = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });

export const money = (n: number): string => cop.format(n);
export const number = (n: number): string => num.format(n);

/** Compact money for KPI cards: $9.691 M */
export function moneyShort(n: number): string {
  if (Math.abs(n) >= 1e9) return `$${num.format(Math.round(n / 1e7) / 100)} mil M`;
  if (Math.abs(n) >= 1e6) return `$${num.format(Math.round(n / 1e5) / 10)} M`;
  return money(n);
}

/** Formats a date-only ISO string (YYYY-MM-DD) without timezone shifts. */
export function dateOnly(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Formats a UTC timestamp in the browser's local time zone. */
export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
}

export const LOT_STATUS: Record<LotStatus, string> = {
  available: 'Disponible',
  offered: 'Ofertado',
  separated: 'Separado',
  sold: 'Vendido',
};

export const OFFER_STATUS: Record<OfferStatus, string> = {
  pending: 'Pendiente',
  accepted: 'Aceptada',
  abandoned: 'Abandonada',
};

export const INSTALLMENT_KIND = { separation: 'Separación', initial: 'Cuota inicial', ordinary: 'Cuota ordinaria' } as const;
