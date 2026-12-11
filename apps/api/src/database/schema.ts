import {
  bigint,
  boolean,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const roleEnum = pgEnum('role', ['admin', 'advisor']);
export const lotStatusEnum = pgEnum('lot_status', ['available', 'offered', 'separated', 'sold']);
export const offerStatusEnum = pgEnum('offer_status', ['pending', 'accepted', 'abandoned']);
export const discountTypeEnum = pgEnum('discount_type', ['none', 'percent', 'fixed']);
export const installmentKindEnum = pgEnum('installment_kind', ['separation', 'initial', 'ordinary']);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  username: text('username').notNull().unique(),
  fullName: text('full_name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: roleEnum('role').notNull().default('advisor'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const lots = pgTable(
  'lots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    block: text('block').notNull(),
    number: text('number').notNull(),
    areaM2: numeric('area_m2', { precision: 12, scale: 2, mode: 'number' }).notNull(),
    price: bigint('price', { mode: 'number' }).notNull(),
    registration: text('registration'),
    notes: text('notes'),
    status: lotStatusEnum('status').notNull().default('available'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('lots_block_number_uq').on(t.block, t.number), index('lots_status_idx').on(t.status)],
);

export const offers = pgTable(
  'offers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    offerNumber: text('offer_number').notNull().unique(),
    lotId: uuid('lot_id')
      .notNull()
      .references(() => lots.id, { onDelete: 'cascade' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    clientName: text('client_name').notNull(),
    clientDocument: text('client_document').notNull(),
    clientEmail: text('client_email'),
    clientPhone: text('client_phone'),
    listPrice: bigint('list_price', { mode: 'number' }).notNull(),
    discountType: discountTypeEnum('discount_type').notNull().default('none'),
    discountValue: numeric('discount_value', { precision: 16, scale: 2, mode: 'number' }).notNull().default(0),
    finalPrice: bigint('final_price', { mode: 'number' }).notNull(),
    separationAmount: bigint('separation_amount', { mode: 'number' }).notNull(),
    initialPercent: numeric('initial_percent', { precision: 5, scale: 2, mode: 'number' }).notNull(),
    initialInstallments: integer('initial_installments').notNull(),
    ordinaryInstallments: integer('ordinary_installments').notNull(),
    startDate: date('start_date', { mode: 'string' }).notNull(),
    status: offerStatusEnum('status').notNull().default('pending'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('offers_lot_idx').on(t.lotId), index('offers_status_idx').on(t.status)],
);

export const installments = pgTable(
  'installments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    offerId: uuid('offer_id')
      .notNull()
      .references(() => offers.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    kind: installmentKindEnum('kind').notNull(),
    dueDate: date('due_date', { mode: 'string' }).notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    paid: boolean('paid').notNull().default(false),
    paidAt: timestamp('paid_at', { withTimezone: true }),
  },
  (t) => [uniqueIndex('installments_offer_seq_uq').on(t.offerId, t.seq)],
);

export const appointments = pgTable(
  'appointments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    title: text('title').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    durationMinutes: integer('duration_minutes').notNull().default(60),
    clientName: text('client_name'),
    lotId: uuid('lot_id').references(() => lots.id, { onDelete: 'set null' }),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('appointments_starts_idx').on(t.startsAt)],
);

export type User = typeof users.$inferSelect;
export type Lot = typeof lots.$inferSelect;
export type Offer = typeof offers.$inferSelect;
export type Installment = typeof installments.$inferSelect;
export type Appointment = typeof appointments.$inferSelect;
export type Role = (typeof roleEnum.enumValues)[number];
export type LotStatus = (typeof lotStatusEnum.enumValues)[number];
export type OfferStatus = (typeof offerStatusEnum.enumValues)[number];
