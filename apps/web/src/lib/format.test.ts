import { dateOnly, LOT_STATUS, money, moneyShort, OFFER_STATUS } from './format';

// Intl output uses non-breaking spaces; normalise them to compare readable strings.
const n = (s: string) => s.replace(/\s/g, ' ');

describe('format helpers', () => {
  it('formats Colombian pesos without decimals', () => {
    expect(n(money(157140000))).toBe('$ 157.140.000');
    expect(n(money(0))).toBe('$ 0');
  });

  it('formats compact amounts for KPI cards', () => {
    expect(moneyShort(9_691_400_000)).toBe('$9,69 mil M');
    expect(moneyShort(621_800_000)).toBe('$621,8 M');
    expect(n(moneyShort(950_000))).toBe('$ 950.000');
  });

  it('formats date-only values without shifting the day by time zone', () => {
    // a naive new Date('2026-01-01') is UTC midnight and shows 31 Dec in America/Bogota
    expect(dateOnly('2026-01-01')).toMatch(/^01/);
    expect(dateOnly('2026-12-31')).toMatch(/^31/);
  });

  it('has a Spanish label for every status', () => {
    expect(Object.values(LOT_STATUS)).toEqual(['Disponible', 'Ofertado', 'Separado', 'Vendido']);
    expect(Object.values(OFFER_STATUS)).toEqual(['Pendiente', 'Aceptada', 'Abandonada']);
  });
});
