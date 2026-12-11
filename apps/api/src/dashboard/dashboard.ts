import { Controller, Get, Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, lte, sql } from 'drizzle-orm';
import { DB, Database } from '../database/database.module';
import { installments, lots, offers } from '../database/schema';

export interface DashboardSummary {
  totalLots: number;
  byStatus: Record<'available' | 'offered' | 'separated' | 'sold', number>;
  projectedValue: number;
  achievedValue: number;
  collectedValue: number;
  progressPercent: number;
  byBlock: { block: string; total: number; committed: number }[];
  upcomingInstallments: {
    offerId: string;
    offerNumber: string;
    clientName: string;
    lot: string;
    dueDate: string;
    amount: number;
  }[];
}

const todayIso = () => new Date().toISOString().slice(0, 10);
const inDaysIso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

@Injectable()
export class DashboardService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async summary(): Promise<DashboardSummary> {
    const statusRows = await this.db
      .select({ status: lots.status, count: sql<number>`count(*)`.mapWith(Number), value: sql<number>`coalesce(sum(${lots.price}),0)`.mapWith(Number) })
      .from(lots)
      .groupBy(lots.status);

    const byStatus = { available: 0, offered: 0, separated: 0, sold: 0 };
    let totalLots = 0;
    let projectedValue = 0;
    for (const r of statusRows) {
      byStatus[r.status] = r.count;
      totalLots += r.count;
      projectedValue += r.value;
    }

    const [achieved] = await this.db
      .select({ value: sql<number>`coalesce(sum(${offers.finalPrice}),0)`.mapWith(Number) })
      .from(offers)
      .where(eq(offers.status, 'accepted'));

    const [collected] = await this.db
      .select({ value: sql<number>`coalesce(sum(${installments.amount}),0)`.mapWith(Number) })
      .from(installments)
      .innerJoin(offers, eq(offers.id, installments.offerId))
      .where(and(eq(offers.status, 'accepted'), eq(installments.paid, true)));

    const byBlock = await this.db
      .select({
        block: lots.block,
        total: sql<number>`count(*)`.mapWith(Number),
        committed: sql<number>`count(*) filter (where ${lots.status} in ('separated','sold'))`.mapWith(Number),
      })
      .from(lots)
      .groupBy(lots.block)
      .orderBy(asc(lots.block));

    const upcoming = await this.db
      .select({
        offerId: offers.id,
        offerNumber: offers.offerNumber,
        clientName: offers.clientName,
        lot: sql<string>`${lots.block} || '-' || ${lots.number}`,
        dueDate: installments.dueDate,
        amount: installments.amount,
      })
      .from(installments)
      .innerJoin(offers, eq(offers.id, installments.offerId))
      .innerJoin(lots, eq(lots.id, offers.lotId))
      .where(
        and(eq(offers.status, 'accepted'), eq(installments.paid, false), gte(installments.dueDate, todayIso()), lte(installments.dueDate, inDaysIso(30))),
      )
      .orderBy(asc(installments.dueDate))
      .limit(10);

    const committed = byStatus.separated + byStatus.sold;
    return {
      totalLots,
      byStatus,
      projectedValue,
      achievedValue: achieved.value,
      collectedValue: collected.value,
      progressPercent: totalLots ? Math.round((committed / totalLots) * 1000) / 10 : 0,
      byBlock,
      upcomingInstallments: upcoming,
    };
  }
}

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  summary() {
    return this.dashboard.summary();
  }
}
