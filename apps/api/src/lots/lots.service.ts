import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, ilike, or, sql, SQL } from 'drizzle-orm';
import { rethrowUnique } from '../common/pg-errors';
import { DB, Database } from '../database/database.module';
import { installments, Lot, lots, offers } from '../database/schema';
import { deriveLotStatus } from './domain/lot-status';
import { lotsToCsv, parseLotsCsv } from './domain/lots-csv';
import { CreateLotDto, ListLotsQuery, UpdateLotDto } from './lots.dto';

export type LotView = Lot & { pricePerM2: number };

const withPricePerM2 = (lot: Lot): LotView => ({ ...lot, pricePerM2: Math.round(lot.price / lot.areaM2) });

/** Any drizzle executor: the database or an open transaction. */
type Executor = Pick<Database, 'select' | 'update'>;

@Injectable()
export class LotsService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async list(query: ListLotsQuery = {}): Promise<LotView[]> {
    const filters: SQL[] = [];
    if (query.block) filters.push(eq(lots.block, query.block));
    if (query.status) filters.push(eq(lots.status, query.status));
    if (query.q?.trim()) {
      const like = `%${query.q.trim()}%`;
      filters.push(or(ilike(lots.number, like), ilike(lots.registration, like), ilike(lots.notes, like))!);
    }
    const rows = await this.db
      .select()
      .from(lots)
      .where(filters.length ? and(...filters) : undefined)
      // natural order: block, then numeric part of the lot number
      .orderBy(asc(lots.block), sql`length(${lots.number})`, asc(lots.number));
    return rows.map(withPricePerM2);
  }

  async blocks(): Promise<string[]> {
    const rows = await this.db.selectDistinct({ block: lots.block }).from(lots).orderBy(asc(lots.block));
    return rows.map((r) => r.block);
  }

  async get(id: string): Promise<LotView> {
    const row = await this.db.query.lots.findFirst({ where: eq(lots.id, id) });
    if (!row) throw new NotFoundException('Lot not found');
    return withPricePerM2(row);
  }

  async create(dto: CreateLotDto): Promise<LotView> {
    try {
      const [row] = await this.db.insert(lots).values(dto).returning();
      return withPricePerM2(row);
    } catch (err) {
      rethrowUnique(err, `Lot ${dto.block}-${dto.number} already exists`);
    }
  }

  async update(id: string, dto: UpdateLotDto): Promise<LotView> {
    const current = await this.get(id);
    if (dto.price !== undefined && dto.price !== current.price && current.status !== 'available') {
      throw new ConflictException('The price of a lot with active offers cannot be changed');
    }
    try {
      const [row] = await this.db
        .update(lots)
        .set({ ...dto, updatedAt: new Date() })
        .where(eq(lots.id, id))
        .returning();
      return withPricePerM2(row);
    } catch (err) {
      rethrowUnique(err, 'Another lot already has that block and number');
    }
  }

  async remove(id: string): Promise<void> {
    const lot = await this.get(id);
    if (lot.status === 'separated' || lot.status === 'sold') {
      throw new ConflictException('A separated or sold lot cannot be deleted');
    }
    await this.db.delete(lots).where(eq(lots.id, id));
  }

  /** Re-derives and stores a lot status from its offers. Call inside the same transaction that changed them. */
  async recomputeStatus(lotId: string, tx: Executor = this.db): Promise<void> {
    const rows = await tx
      .select({
        status: offers.status,
        unpaid: sql<number>`count(${installments.id}) filter (where ${installments.paid} = false)`.mapWith(Number),
      })
      .from(offers)
      .leftJoin(installments, eq(installments.offerId, offers.id))
      .where(eq(offers.lotId, lotId))
      .groupBy(offers.id);
    const status = deriveLotStatus(rows.map((r) => ({ status: r.status, fullyPaid: r.unpaid === 0 })));
    await tx.update(lots).set({ status, updatedAt: new Date() }).where(eq(lots.id, lotId));
  }

  async exportCsv(): Promise<string> {
    return lotsToCsv(await this.list());
  }

  /** Upserts lots by (block, number). Prices of lots with offers are left untouched. */
  async importCsv(text: string): Promise<{ created: number; updated: number; skipped: number; errors: { line: number; message: string }[] }> {
    const parsed = parseLotsCsv(text);
    if (parsed.rows.length === 0 && parsed.errors.length) throw new BadRequestException({ message: 'Invalid CSV', errors: parsed.errors });

    let created = 0;
    let updated = 0;
    let skipped = 0;
    await this.db.transaction(async (tx) => {
      for (const row of parsed.rows) {
        const existing = await tx.query.lots.findFirst({ where: and(eq(lots.block, row.block), eq(lots.number, row.number)) });
        if (!existing) {
          await tx.insert(lots).values(row);
          created++;
        } else if (existing.status !== 'available' && existing.price !== row.price) {
          skipped++;
          parsed.errors.push({ line: 0, message: `Lot ${row.block}-${row.number} has offers; price not changed` });
        } else {
          await tx
            .update(lots)
            .set({ areaM2: row.areaM2, price: row.price, registration: row.registration, notes: row.notes, updatedAt: new Date() })
            .where(eq(lots.id, existing.id));
          updated++;
        }
      }
    });
    return { created, updated, skipped, errors: parsed.errors };
  }
}
