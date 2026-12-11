import { bearer, createLot, createTestApp, offerPayload, resetDatabase, TestContext } from './helpers';

describe('Offers & payment plans (integration)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(() => resetDatabase(ctx));
  afterAll(() => ctx.app.close());

  const lotStatus = async (id: string) => (await ctx.http().get(`/api/lots/${id}`).set(bearer(ctx.adminToken))).body.status;
  const createOffer = async (lotId: string, overrides = {}) =>
    (await ctx.http().post('/api/offers').set(bearer(ctx.advisorToken)).send(offerPayload(lotId, overrides)).expect(201)).body;

  it('previews a plan without saving anything', async () => {
    const lot = await createLot(ctx);
    const { clientName: _n, clientDocument: _d, clientEmail: _e, ...terms } = offerPayload(lot.id);
    const res = await ctx.http().post('/api/offers/preview').set(bearer(ctx.advisorToken)).send(terms).expect(200);
    expect(res.body).toMatchObject({ finalPrice: 100_000_000, initialTotal: 30_000_000, financedTotal: 70_000_000 });
    expect(res.body.installments).toHaveLength(1 + 2 + 3);
    const offers = await ctx.http().get('/api/offers').set(bearer(ctx.advisorToken)).expect(200);
    expect(offers.body).toHaveLength(0);
  });

  it('creates an offer with its installments, uses the lot price and marks the lot as offered', async () => {
    const lot = await createLot(ctx, { price: 200_000_000 });
    // the client cannot impose its own list price: unknown fields are rejected
    await ctx.http().post('/api/offers').set(bearer(ctx.advisorToken)).send(offerPayload(lot.id, { listPrice: 1 })).expect(400);
    const offer = await createOffer(lot.id, { discountType: 'percent', discountValue: 10 });
    expect(offer).toMatchObject({ status: 'pending', listPrice: 200_000_000, finalPrice: 180_000_000, createdByName: 'Asesor Test' });
    expect(offer.offerNumber).toMatch(/^OF-\d{4}-\d{6}$/);
    expect(offer.installments.map((i: { seq: number }) => i.seq)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(offer.installments.reduce((s: number, i: { amount: number }) => s + i.amount, 0)).toBe(180_000_000);
    expect(await lotStatus(lot.id)).toBe('offered');
  });

  it.each([
    ['separation larger than the down payment', { separationAmount: 50_000_000 }, 400],
    ['invalid email', { clientEmail: 'not-an-email' }, 400],
    ['missing client name', { clientName: '' }, 400],
    ['non ISO date', { startDate: '10/01/2026' }, 400],
    ['too many installments', { ordinaryInstallments: 1000 }, 400],
    ['unknown lot', { lotId: '00000000-0000-0000-0000-000000000000' }, 404],
  ])('rejects %s', async (_case, patch, status) => {
    const lot = await createLot(ctx);
    await ctx.http().post('/api/offers').set(bearer(ctx.advisorToken)).send(offerPayload(lot.id, patch)).expect(status);
  });

  it('full life cycle: pending -> accepted (separated) -> fully paid (sold)', async () => {
    const lot = await createLot(ctx);
    const offer = await createOffer(lot.id);

    const accepted = await ctx.http().post(`/api/offers/${offer.id}/accept`).set(bearer(ctx.advisorToken)).expect(200);
    expect(accepted.body.status).toBe('accepted');
    expect(await lotStatus(lot.id)).toBe('separated');

    for (const inst of offer.installments) {
      await ctx.http().put(`/api/offers/${offer.id}/installments/${inst.id}/paid`).set(bearer(ctx.advisorToken)).send({ paid: true }).expect(200);
    }
    expect(await lotStatus(lot.id)).toBe('sold');

    const detail = await ctx.http().get(`/api/offers/${offer.id}`).set(bearer(ctx.advisorToken)).expect(200);
    expect(detail.body.paidTotal).toBe(100_000_000);

    // un-paying one installment brings the lot back to separated
    await ctx.http().put(`/api/offers/${offer.id}/installments/${offer.installments[5].id}/paid`).set(bearer(ctx.advisorToken)).send({ paid: false }).expect(200);
    expect(await lotStatus(lot.id)).toBe('separated');
  });

  it('allows only one accepted offer per lot and blocks new offers on a separated lot', async () => {
    const lot = await createLot(ctx);
    const first = await createOffer(lot.id);
    const second = await createOffer(lot.id, { clientName: 'Otro Cliente' });
    await ctx.http().post(`/api/offers/${first.id}/accept`).set(bearer(ctx.advisorToken)).expect(200);
    const res = await ctx.http().post(`/api/offers/${second.id}/accept`).set(bearer(ctx.advisorToken)).expect(409);
    expect(res.body.message).toMatch(/already has an accepted offer/);
    await ctx.http().post('/api/offers').set(bearer(ctx.advisorToken)).send(offerPayload(lot.id)).expect(409);
  });

  it('handles two simultaneous accepts on the same lot: exactly one wins', async () => {
    const lot = await createLot(ctx);
    const a = await createOffer(lot.id);
    const b = await createOffer(lot.id);
    const results = await Promise.all([
      ctx.http().post(`/api/offers/${a.id}/accept`).set(bearer(ctx.advisorToken)),
      ctx.http().post(`/api/offers/${b.id}/accept`).set(bearer(ctx.adminToken)),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('abandoning the accepted offer frees the lot and clears recorded payments', async () => {
    const lot = await createLot(ctx);
    const offer = await createOffer(lot.id);
    await ctx.http().post(`/api/offers/${offer.id}/accept`).set(bearer(ctx.advisorToken)).expect(200);
    await ctx.http().put(`/api/offers/${offer.id}/installments/${offer.installments[0].id}/paid`).set(bearer(ctx.advisorToken)).send({ paid: true }).expect(200);

    const abandoned = await ctx.http().post(`/api/offers/${offer.id}/abandon`).set(bearer(ctx.advisorToken)).expect(200);
    expect(abandoned.body.status).toBe('abandoned');
    expect(abandoned.body.paidTotal).toBe(0);
    expect(await lotStatus(lot.id)).toBe('available');

    await ctx.http().post(`/api/offers/${offer.id}/reopen`).set(bearer(ctx.advisorToken)).expect(200);
    expect(await lotStatus(lot.id)).toBe('offered');
  });

  it('rejects invalid transitions with 409 and payments on non accepted offers with 400', async () => {
    const lot = await createLot(ctx);
    const offer = await createOffer(lot.id);
    await ctx.http().post(`/api/offers/${offer.id}/reopen`).set(bearer(ctx.advisorToken)).expect(409);
    await ctx.http().put(`/api/offers/${offer.id}/installments/${offer.installments[0].id}/paid`).set(bearer(ctx.advisorToken)).send({ paid: true }).expect(400);
  });

  it('does not let an installment of another offer be paid through this offer', async () => {
    const lot1 = await createLot(ctx);
    const lot2 = await createLot(ctx);
    const o1 = await createOffer(lot1.id);
    const o2 = await createOffer(lot2.id);
    await ctx.http().post(`/api/offers/${o1.id}/accept`).set(bearer(ctx.advisorToken)).expect(200);
    await ctx.http().put(`/api/offers/${o1.id}/installments/${o2.installments[0].id}/paid`).set(bearer(ctx.advisorToken)).send({ paid: true }).expect(404);
  });

  it('lists and searches offers', async () => {
    const lot = await createLot(ctx);
    await createOffer(lot.id, { clientName: 'Valentina Ríos', clientDocument: '999' });
    await createOffer(lot.id, { clientName: 'Pedro Gómez' });
    const all = await ctx.http().get('/api/offers').set(bearer(ctx.advisorToken)).expect(200);
    expect(all.body).toHaveLength(2);
    const search = await ctx.http().get('/api/offers?q=valentina').set(bearer(ctx.advisorToken)).expect(200);
    expect(search.body).toHaveLength(1);
    expect(search.body[0]).toMatchObject({ lotBlock: 'A', paidTotal: 0 });
    const byDoc = await ctx.http().get('/api/offers?q=999').set(bearer(ctx.advisorToken)).expect(200);
    expect(byDoc.body).toHaveLength(1);
  });

  it('only admins delete offers, and never an accepted one', async () => {
    const lot = await createLot(ctx);
    const offer = await createOffer(lot.id);
    await ctx.http().delete(`/api/offers/${offer.id}`).set(bearer(ctx.advisorToken)).expect(403);
    await ctx.http().post(`/api/offers/${offer.id}/accept`).set(bearer(ctx.advisorToken)).expect(200);
    await ctx.http().delete(`/api/offers/${offer.id}`).set(bearer(ctx.adminToken)).expect(409);
    await ctx.http().post(`/api/offers/${offer.id}/abandon`).set(bearer(ctx.advisorToken)).expect(200);
    await ctx.http().delete(`/api/offers/${offer.id}`).set(bearer(ctx.adminToken)).expect(204);
    expect(await lotStatus(lot.id)).toBe('available');
  });
});
