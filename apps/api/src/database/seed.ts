import * as bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { buildPaymentPlan } from '../offers/domain/payment-plan';
import { createPool } from './pool';
import { runMigrations } from './migrate';
import * as schema from './schema';

/**
 * Reproducible demo data: 2 users, 4 blocks (A-D) x 12 lots, a few offers in every state.
 * Idempotent: does nothing if the database already has users.
 * Default passwords come from env so they are never hard-coded for production.
 */
export async function seed(url = process.env.DATABASE_URL): Promise<void> {
  await runMigrations(url);
  const pool = createPool(url);
  const db = drizzle(pool, { schema });
  try {
    const existing = await db.select({ id: schema.users.id }).from(schema.users).limit(1);
    if (existing.length) {
      console.log('Database already seeded, skipping');
      return;
    }

    const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'admin1234';
    const advisorPassword = process.env.SEED_ADVISOR_PASSWORD ?? 'asesor1234';
    const [admin, advisor] = await db
      .insert(schema.users)
      .values([
        { username: 'admin', fullName: 'Administrador', role: 'admin', passwordHash: await bcrypt.hash(adminPassword, 10) },
        { username: 'asesor', fullName: 'Laura Gómez', role: 'advisor', passwordHash: await bcrypt.hash(advisorPassword, 10) },
      ])
      .returning();

    // deterministic pseudo-random generator so every run produces the same inventory
    let s = 42;
    const rand = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);

    const lotValues: (typeof schema.lots.$inferInsert)[] = [];
    for (const block of ['A', 'B', 'C', 'D']) {
      for (let n = 1; n <= 12; n++) {
        const areaM2 = Math.round((1000 + rand() * 1500) * 100) / 100;
        const pricePerM2 = 95_000 + Math.round(rand() * 40) * 1_000;
        lotValues.push({
          block,
          number: String(n),
          areaM2,
          price: Math.round((areaM2 * pricePerM2) / 100_000) * 100_000,
          registration: `040-${100000 + lotValues.length * 37}`,
          notes: n % 5 === 0 ? 'Esquinero, vista a la reserva' : null,
        });
      }
    }
    const insertedLots = await db.insert(schema.lots).values(lotValues).returning();

    const demoOffers: { lot: number; client: string; doc: string; status: 'pending' | 'accepted' | 'abandoned'; paid: number }[] = [
      { lot: 0, client: 'Carlos Pérez', doc: '1012345678', status: 'accepted', paid: 4 },
      { lot: 3, client: 'María Rodríguez', doc: '52987654', status: 'accepted', paid: 1 },
      { lot: 13, client: 'Andrés Martínez', doc: '80123456', status: 'pending', paid: 0 },
      { lot: 14, client: 'Sofía Herrera', doc: '1098765432', status: 'pending', paid: 0 },
      { lot: 26, client: 'Jorge Castillo', doc: '72123987', status: 'abandoned', paid: 0 },
    ];

    const start = new Date();
    start.setUTCMonth(start.getUTCMonth() - 3);
    const startDate = start.toISOString().slice(0, 10);

    let i = 0;
    for (const d of demoOffers) {
      const lot = insertedLots[d.lot];
      const terms = {
        discountType: 'percent' as const,
        discountValue: 5,
        separationAmount: 5_000_000,
        initialPercent: 30,
        initialInstallments: 3,
        ordinaryInstallments: 24,
        startDate,
      };
      const plan = buildPaymentPlan({ ...terms, listPrice: lot.price });
      const [offer] = await db
        .insert(schema.offers)
        .values({
          ...terms,
          offerNumber: `OF-DEMO-${String(++i).padStart(4, '0')}`,
          lotId: lot.id,
          createdBy: i % 2 ? advisor.id : admin.id,
          clientName: d.client,
          clientDocument: d.doc,
          clientEmail: `${d.client.split(' ')[0].toLowerCase()}@example.com`,
          clientPhone: '300 000 0000',
          listPrice: lot.price,
          finalPrice: plan.finalPrice,
          status: d.status,
        })
        .returning();
      await db.insert(schema.installments).values(
        plan.installments.map((p, idx) => ({ ...p, offerId: offer.id, paid: idx < d.paid, paidAt: idx < d.paid ? new Date() : null })),
      );
      const lotStatus = d.status === 'accepted' ? 'separated' : d.status === 'pending' ? 'offered' : 'available';
      await db.update(schema.lots).set({ status: lotStatus }).where(eq(schema.lots.id, lot.id));
    }

    const at = (days: number, hour: number) => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      d.setHours(hour, 0, 0, 0);
      return d;
    };
    await db.insert(schema.appointments).values([
      { title: 'Visita al proyecto', startsAt: at(1, 10), clientName: 'Andrés Martínez', lotId: insertedLots[13].id, createdBy: advisor.id },
      { title: 'Firma de promesa', startsAt: at(3, 15), clientName: 'María Rodríguez', lotId: insertedLots[3].id, createdBy: admin.id },
      { title: 'Llamada de seguimiento', startsAt: at(5, 9), durationMinutes: 30, clientName: 'Sofía Herrera', createdBy: advisor.id },
    ]);

    console.log(`Seeded ${insertedLots.length} lots, ${demoOffers.length} offers, 2 users (admin / asesor)`);
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  seed().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
