import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomInt } from 'crypto';
import { and, asc, desc, eq, ilike, ne, or, SQL, sql } from 'drizzle-orm';
import { DB, Database } from '../database/database.module';
import { Installment, installments, lots, Offer, offers, users } from '../database/schema';
import { LotsService } from '../lots/lots.service';
import { nextOfferStatus, OfferAction } from './domain/offer-state';
import { buildPaymentPlan, PaymentPlan } from './domain/payment-plan';
import { CreateOfferDto, ListOffersQuery, PreviewOfferDto } from './offers.dto';

export interface OfferListItem extends Offer {
  lotBlock: string;
  lotNumber: string;
  createdByName: string | null;
  paidTotal: number;
}

export interface OfferDetail extends OfferListItem {
  lotAreaM2: number;
  installments: Installment[];
}

@Injectable()
export class OffersService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly lotsService: LotsService,
  ) {}

  async preview(dto: PreviewOfferDto): Promise<PaymentPlan> {
    const lot = await this.lotsService.get(dto.lotId);
    return buildPaymentPlan({ ...dto, listPrice: lot.price });
  }

  async create(dto: CreateOfferDto, userId: string): Promise<OfferDetail> {
    const id = await this.db.transaction(async (tx) => {
      const [lot] = await tx.select().from(lots).where(eq(lots.id, dto.lotId)).for('update');
      if (!lot) throw new NotFoundException('Lot not found');
      if (lot.status === 'separated' || lot.status === 'sold') {
        throw new ConflictException('This lot is already separated or sold');
      }
      const plan = buildPaymentPlan({ ...dto, listPrice: lot.price });
      const [offer] = await tx
        .insert(offers)
        .values({
          offerNumber: `OF-${new Date().getUTCFullYear()}-${randomInt(100000, 999999)}`,
          lotId: lot.id,
          createdBy: userId,
          clientName: dto.clientName,
          clientDocument: dto.clientDocument,
          clientEmail: dto.clientEmail ?? null,
          clientPhone: dto.clientPhone ?? null,
          notes: dto.notes ?? null,
          listPrice: lot.price,
          discountType: dto.discountType,
          discountValue: dto.discountValue,
          finalPrice: plan.finalPrice,
          separationAmount: dto.separationAmount,
          initialPercent: dto.initialPercent,
          initialInstallments: dto.initialInstallments,
          ordinaryInstallments: dto.ordinaryInstallments,
          startDate: dto.startDate,
        })
        .returning();
      await tx.insert(installments).values(plan.installments.map((p) => ({ ...p, offerId: offer.id })));
      await this.lotsService.recomputeStatus(lot.id, tx);
      return offer.id;
    });
    return this.get(id);
  }

  private baseSelect() {
    return this.db
      .select({
        offer: offers,
        lotBlock: lots.block,
        lotNumber: lots.number,
        lotAreaM2: lots.areaM2,
        createdByName: users.fullName,
        paidTotal: sql<number>`coalesce((select sum(${installments.amount}) from ${installments}
          where ${installments.offerId} = ${offers.id} and ${installments.paid}), 0)`.mapWith(Number),
      })
      .from(offers)
      .innerJoin(lots, eq(lots.id, offers.lotId))
      .leftJoin(users, eq(users.id, offers.createdBy));
  }

  async list(query: ListOffersQuery = {}): Promise<OfferListItem[]> {
    const filters: SQL[] = [];
    if (query.lotId) filters.push(eq(offers.lotId, query.lotId));
    if (query.status) filters.push(eq(offers.status, query.status));
    if (query.q?.trim()) {
      const like = `%${query.q.trim()}%`;
      filters.push(or(ilike(offers.clientName, like), ilike(offers.clientDocument, like), ilike(offers.offerNumber, like))!);
    }
    const rows = await this.baseSelect()
      .where(filters.length ? and(...filters) : undefined)
      .orderBy(desc(offers.createdAt));
    return rows.map(({ offer, lotAreaM2: _a, ...rest }) => ({ ...offer, ...rest }));
  }

  async get(id: string): Promise<OfferDetail> {
    const [row] = await this.baseSelect().where(eq(offers.id, id));
    if (!row) throw new NotFoundException('Offer not found');
    const items = await this.db.select().from(installments).where(eq(installments.offerId, id)).orderBy(asc(installments.seq));
    const { offer, ...rest } = row;
    return { ...offer, ...rest, installments: items };
  }

  async transition(id: string, action: OfferAction): Promise<OfferDetail> {
    await this.db.transaction(async (tx) => {
      const [offer] = await tx.select().from(offers).where(eq(offers.id, id));
      if (!offer) throw new NotFoundException('Offer not found');
      // lock the lot so two advisors cannot accept two offers of the same lot at the same time
      await tx.select({ id: lots.id }).from(lots).where(eq(lots.id, offer.lotId)).for('update');
      const [other] = await tx
        .select({ id: offers.id })
        .from(offers)
        .where(and(eq(offers.lotId, offer.lotId), eq(offers.status, 'accepted'), ne(offers.id, id)))
        .limit(1);
      const status = nextOfferStatus(offer.status, action, Boolean(other));
      await tx.update(offers).set({ status }).where(eq(offers.id, id));
      if (status !== 'accepted') {
        // payments recorded on an offer that is no longer accepted are cleared
        await tx.update(installments).set({ paid: false, paidAt: null }).where(eq(installments.offerId, id));
      }
      await this.lotsService.recomputeStatus(offer.lotId, tx);
    });
    return this.get(id);
  }

  async setInstallmentPaid(offerId: string, installmentId: string, paid: boolean): Promise<OfferDetail> {
    await this.db.transaction(async (tx) => {
      const [offer] = await tx.select().from(offers).where(eq(offers.id, offerId));
      if (!offer) throw new NotFoundException('Offer not found');
      if (offer.status !== 'accepted') throw new BadRequestException('Payments can only be recorded on accepted offers');
      const rows = await tx
        .update(installments)
        .set({ paid, paidAt: paid ? new Date() : null })
        .where(and(eq(installments.id, installmentId), eq(installments.offerId, offerId)))
        .returning({ id: installments.id });
      if (rows.length === 0) throw new NotFoundException('Installment not found');
      await this.lotsService.recomputeStatus(offer.lotId, tx);
    });
    return this.get(offerId);
  }

  async remove(id: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [offer] = await tx.select().from(offers).where(eq(offers.id, id));
      if (!offer) throw new NotFoundException('Offer not found');
      if (offer.status === 'accepted') throw new ConflictException('Abandon the offer before deleting it');
      await tx.delete(offers).where(eq(offers.id, id));
      await this.lotsService.recomputeStatus(offer.lotId, tx);
    });
  }
}
