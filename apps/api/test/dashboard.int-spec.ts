import { bearer, createLot, createTestApp, offerPayload, resetDatabase, TestContext } from './helpers';

describe('Dashboard & appointments (integration)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(() => resetDatabase(ctx));
  afterAll(() => ctx.app.close());

  it('returns zeros on an empty inventory', async () => {
    const res = await ctx.http().get('/api/dashboard').set(bearer(ctx.advisorToken)).expect(200);
    expect(res.body).toMatchObject({ totalLots: 0, projectedValue: 0, achievedValue: 0, collectedValue: 0, progressPercent: 0 });
  });

  it('computes projected, achieved and collected values and progress', async () => {
    const l1 = await createLot(ctx, { block: 'A', number: '1', price: 100_000_000 });
    const l2 = await createLot(ctx, { block: 'A', number: '2', price: 50_000_000 });
    await createLot(ctx, { block: 'B', number: '1', price: 50_000_000 });
    await createLot(ctx, { block: 'B', number: '2', price: 50_000_000 });

    // plan started 20 days ago: installment #2 is due in ~10 days, inside the 30-day window
    const start = new Date(Date.now() - 20 * 86_400_000).toISOString().slice(0, 10);
    const o1 = (await ctx.http().post('/api/offers').set(bearer(ctx.advisorToken)).send(offerPayload(l1.id, { startDate: start })).expect(201)).body;
    await ctx.http().post('/api/offers').set(bearer(ctx.advisorToken)).send(offerPayload(l2.id, { separationAmount: 1_000_000 })).expect(201);
    await ctx.http().post(`/api/offers/${o1.id}/accept`).set(bearer(ctx.advisorToken)).expect(200);
    await ctx.http().put(`/api/offers/${o1.id}/installments/${o1.installments[0].id}/paid`).set(bearer(ctx.advisorToken)).send({ paid: true }).expect(200);

    const res = await ctx.http().get('/api/dashboard').set(bearer(ctx.advisorToken)).expect(200);
    expect(res.body).toMatchObject({
      totalLots: 4,
      byStatus: { available: 2, offered: 1, separated: 1, sold: 0 },
      projectedValue: 250_000_000,
      achievedValue: 100_000_000,
      collectedValue: 5_000_000,
      progressPercent: 25,
    });
    expect(res.body.byBlock).toEqual([
      { block: 'A', total: 2, committed: 1 },
      { block: 'B', total: 2, committed: 0 },
    ]);
    // next unpaid installment of the accepted offer falls within the next 30 days
    expect(res.body.upcomingInstallments).toHaveLength(1);
    expect(res.body.upcomingInstallments[0]).toMatchObject({ lot: 'A-1', amount: o1.installments[1].amount });
  });

  describe('appointments', () => {
    const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString();

    it('creates and lists appointments, stored in UTC', async () => {
      const lot = await createLot(ctx, { block: 'C', number: '9' });
      await ctx.http()
        .post('/api/appointments')
        .set(bearer(ctx.advisorToken))
        .send({ title: 'Visita', startsAt: '2030-05-01T10:00:00-05:00', clientName: 'Ana', lotId: lot.id })
        .expect(201);
      const res = await ctx.http().get('/api/appointments?from=2030-05-01T00:00:00Z&to=2030-05-02T00:00:00Z').set(bearer(ctx.advisorToken)).expect(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0]).toMatchObject({ title: 'Visita', startsAt: '2030-05-01T15:00:00.000Z', lotBlock: 'C', lotNumber: '9', durationMinutes: 60 });
    });

    it('validates the payload', async () => {
      await ctx.http().post('/api/appointments').set(bearer(ctx.advisorToken)).send({ title: 'x', startsAt: tomorrow() }).expect(400);
      await ctx.http().post('/api/appointments').set(bearer(ctx.advisorToken)).send({ title: 'Visita', startsAt: 'mañana' }).expect(400);
    });

    it('only the creator or an admin can delete an appointment', async () => {
      const mine = await ctx.http().post('/api/appointments').set(bearer(ctx.adminToken)).send({ title: 'Del admin', startsAt: tomorrow() }).expect(201);
      await ctx.http().delete(`/api/appointments/${mine.body.id}`).set(bearer(ctx.advisorToken)).expect(403);
      const own = await ctx.http().post('/api/appointments').set(bearer(ctx.advisorToken)).send({ title: 'Del asesor', startsAt: tomorrow() }).expect(201);
      await ctx.http().delete(`/api/appointments/${own.body.id}`).set(bearer(ctx.advisorToken)).expect(204);
      await ctx.http().delete(`/api/appointments/${mine.body.id}`).set(bearer(ctx.adminToken)).expect(204);
    });
  });
});
