import { bearer, createLot, createTestApp, offerPayload, resetDatabase, TestContext } from './helpers';

describe('Lots (integration)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(() => resetDatabase(ctx));
  afterAll(() => ctx.app.close());

  const newLot = { block: 'B', number: '7', areaM2: 1250.5, price: 150_000_000, registration: '040-777' };

  it('admin creates a lot; price per m² is derived; status starts as available', async () => {
    const res = await ctx.http().post('/api/lots').set(bearer(ctx.adminToken)).send(newLot).expect(201);
    expect(res.body).toMatchObject({ ...newLot, status: 'available', pricePerM2: Math.round(150_000_000 / 1250.5) });
  });

  it('advisors can read lots but cannot create, edit or delete them', async () => {
    const lot = await createLot(ctx);
    await ctx.http().get('/api/lots').set(bearer(ctx.advisorToken)).expect(200);
    await ctx.http().post('/api/lots').set(bearer(ctx.advisorToken)).send(newLot).expect(403);
    await ctx.http().patch(`/api/lots/${lot.id}`).set(bearer(ctx.advisorToken)).send({ price: 1 }).expect(403);
    await ctx.http().delete(`/api/lots/${lot.id}`).set(bearer(ctx.advisorToken)).expect(403);
  });

  it('rejects duplicated block+number with 409', async () => {
    await ctx.http().post('/api/lots').set(bearer(ctx.adminToken)).send(newLot).expect(201);
    await ctx.http().post('/api/lots').set(bearer(ctx.adminToken)).send(newLot).expect(409);
  });

  it.each([
    ['negative area', { areaM2: -1 }],
    ['decimal price', { price: 10.5 }],
    ['empty block', { block: '' }],
    ['status cannot be set by hand', { status: 'sold' }],
  ])('validates input: %s', async (_case, patch) => {
    await ctx.http().post('/api/lots').set(bearer(ctx.adminToken)).send({ ...newLot, ...patch }).expect(400);
  });

  it('filters by block, status and free text, and lists distinct blocks', async () => {
    await createLot(ctx, { block: 'A', number: '1', registration: '040-111' });
    await createLot(ctx, { block: 'A', number: '2', status: 'sold' });
    await createLot(ctx, { block: 'C', number: '3', notes: 'Esquinero' });

    const byBlock = await ctx.http().get('/api/lots?block=A').set(bearer(ctx.adminToken)).expect(200);
    expect(byBlock.body.map((l: { number: string }) => l.number)).toEqual(['1', '2']);

    const byStatus = await ctx.http().get('/api/lots?status=sold').set(bearer(ctx.adminToken)).expect(200);
    expect(byStatus.body).toHaveLength(1);

    const byText = await ctx.http().get('/api/lots?q=esquin').set(bearer(ctx.adminToken)).expect(200);
    expect(byText.body[0].number).toBe('3');

    const byRegistration = await ctx.http().get('/api/lots?q=040-111').set(bearer(ctx.adminToken)).expect(200);
    expect(byRegistration.body).toHaveLength(1);

    const blocks = await ctx.http().get('/api/lots/blocks').set(bearer(ctx.adminToken)).expect(200);
    expect(blocks.body).toEqual(['A', 'C']);

    await ctx.http().get('/api/lots?status=reserved').set(bearer(ctx.adminToken)).expect(400);
  });

  it('sorts lot numbers naturally (2 before 10)', async () => {
    for (const n of ['10', '2', '1']) await createLot(ctx, { block: 'Z', number: n });
    const res = await ctx.http().get('/api/lots?block=Z').set(bearer(ctx.adminToken)).expect(200);
    expect(res.body.map((l: { number: string }) => l.number)).toEqual(['1', '2', '10']);
  });

  it('returns 404 for unknown lots and 400 for malformed ids', async () => {
    await ctx.http().get('/api/lots/00000000-0000-0000-0000-000000000000').set(bearer(ctx.adminToken)).expect(404);
    await ctx.http().get('/api/lots/abc').set(bearer(ctx.adminToken)).expect(400);
  });

  it('does not allow changing the price of a lot with offers, nor deleting a separated lot', async () => {
    const lot = await createLot(ctx);
    const offer = await ctx.http().post('/api/offers').set(bearer(ctx.advisorToken)).send(offerPayload(lot.id)).expect(201);
    await ctx.http().patch(`/api/lots/${lot.id}`).set(bearer(ctx.adminToken)).send({ price: 1 }).expect(409);
    await ctx.http().patch(`/api/lots/${lot.id}`).set(bearer(ctx.adminToken)).send({ notes: 'ok' }).expect(200);
    await ctx.http().post(`/api/offers/${offer.body.id}/accept`).set(bearer(ctx.advisorToken)).expect(200);
    await ctx.http().delete(`/api/lots/${lot.id}`).set(bearer(ctx.adminToken)).expect(409);
  });

  it('deletes an available lot', async () => {
    const lot = await createLot(ctx);
    await ctx.http().delete(`/api/lots/${lot.id}`).set(bearer(ctx.adminToken)).expect(204);
    await ctx.http().get(`/api/lots/${lot.id}`).set(bearer(ctx.adminToken)).expect(404);
  });

  describe('CSV', () => {
    it('exports the inventory as CSV', async () => {
      await createLot(ctx, { block: 'A', number: '1', areaM2: 1000, price: 100_000_000, notes: 'con, coma' });
      const res = await ctx.http().get('/api/lots/export.csv').set(bearer(ctx.advisorToken)).expect(200);
      expect(res.headers['content-type']).toMatch(/text\/csv/);
      expect(res.text).toBe('block,number,area_m2,price,registration,notes\nA,1,1000,100000000,,"con, coma"\n');
    });

    it('imports: creates new lots, updates existing ones and reports bad lines', async () => {
      await createLot(ctx, { block: 'A', number: '1', price: 1_000 });
      const csv = 'block,number,area_m2,price\nA,1,500,2000\nA,2,600,3000\nA,3,abc,1\n';
      const res = await ctx.http().post('/api/lots/import').set(bearer(ctx.adminToken)).send({ csv }).expect(200);
      expect(res.body).toMatchObject({ created: 1, updated: 1, skipped: 0 });
      expect(res.body.errors).toEqual([{ line: 4, message: 'area_m2 must be a positive number' }]);
      const lots = await ctx.http().get('/api/lots?block=A').set(bearer(ctx.adminToken)).expect(200);
      expect(lots.body.map((l: { price: number }) => l.price)).toEqual([2000, 3000]);
    });

    it('import skips price changes on lots with offers', async () => {
      const lot = await createLot(ctx, { block: 'A', number: '1' });
      await ctx.http().post('/api/offers').set(bearer(ctx.advisorToken)).send(offerPayload(lot.id)).expect(201);
      const res = await ctx.http().post('/api/lots/import').set(bearer(ctx.adminToken)).send({ csv: 'block,number,area_m2,price\nA,1,1000,1' }).expect(200);
      expect(res.body).toMatchObject({ created: 0, updated: 0, skipped: 1 });
    });

    it('rejects a CSV without the required columns, and is admin only', async () => {
      await ctx.http().post('/api/lots/import').set(bearer(ctx.adminToken)).send({ csv: 'foo,bar\n1,2' }).expect(400);
      await ctx.http().post('/api/lots/import').set(bearer(ctx.advisorToken)).send({ csv: 'block,number,area_m2,price\nA,1,1,1' }).expect(403);
    });
  });
});
