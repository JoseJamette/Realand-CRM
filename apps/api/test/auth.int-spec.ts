import { bearer, createTestApp, PASSWORD, resetDatabase, TestContext } from './helpers';

describe('Auth & RBAC (integration)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(() => resetDatabase(ctx));
  afterAll(() => ctx.app.close());

  it('GET /api/health is public', async () => {
    const res = await ctx.http().get('/api/health').expect(200);
    expect(res.body).toEqual({ status: 'ok', version: expect.any(String) });
  });

  it('logs in with valid credentials and never returns the password hash', async () => {
    const res = await ctx.http().post('/api/auth/login').send({ username: 'admin', password: PASSWORD }).expect(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ username: 'admin', role: 'admin' });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('accepts the username with different case and spaces', async () => {
    await ctx.http().post('/api/auth/login').send({ username: '  Admin ', password: PASSWORD }).expect(200);
  });

  it.each([
    ['wrong password', { username: 'admin', password: 'nope-nope' }],
    ['unknown user', { username: 'ghost', password: PASSWORD }],
  ])('returns the same 401 for %s', async (_case, body) => {
    const res = await ctx.http().post('/api/auth/login').send(body).expect(401);
    expect(res.body.message).toBe('Invalid credentials');
  });

  it('rejects a login payload with unexpected fields (400)', async () => {
    await ctx.http().post('/api/auth/login').send({ username: 'admin', password: PASSWORD, role: 'admin' }).expect(400);
  });

  it('blocks inactive users', async () => {
    await ctx.http().patch(`/api/users/${ctx.advisorId}`).set(bearer(ctx.adminToken)).send({ isActive: false }).expect(200);
    await ctx.http().post('/api/auth/login').send({ username: 'asesor', password: PASSWORD }).expect(401);
  });

  it('protects every non-public route (deny by default)', async () => {
    for (const path of ['/api/auth/me', '/api/lots', '/api/offers', '/api/dashboard', '/api/appointments', '/api/users']) {
      await ctx.http().get(path).expect(401);
    }
    await ctx.http().get('/api/lots').set({ Authorization: 'Bearer not-a-jwt' }).expect(401);
  });

  it('GET /api/auth/me returns the current user', async () => {
    const res = await ctx.http().get('/api/auth/me').set(bearer(ctx.advisorToken)).expect(200);
    expect(res.body).toMatchObject({ username: 'asesor', role: 'advisor' });
  });

  it('only admins can manage users', async () => {
    await ctx.http().get('/api/users').set(bearer(ctx.advisorToken)).expect(403);
    await ctx.http().post('/api/users').set(bearer(ctx.advisorToken)).send({ username: 'x1', fullName: 'X', password: '12345678', role: 'admin' }).expect(403);
    const res = await ctx.http().get('/api/users').set(bearer(ctx.adminToken)).expect(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].passwordHash).toBeUndefined();
  });

  it('creates users, validates input and rejects duplicates', async () => {
    const body = { username: 'nuevo', fullName: 'Nuevo Asesor', password: 'password1', role: 'advisor' };
    await ctx.http().post('/api/users').set(bearer(ctx.adminToken)).send(body).expect(201);
    await ctx.http().post('/api/users').set(bearer(ctx.adminToken)).send(body).expect(409);
    await ctx.http().post('/api/users').set(bearer(ctx.adminToken)).send({ ...body, username: 'otro', password: 'short' }).expect(400);
    await ctx.http().post('/api/users').set(bearer(ctx.adminToken)).send({ ...body, username: 'Mal Nombre' }).expect(400);
    await ctx.http().post('/api/auth/login').send({ username: 'nuevo', password: 'password1' }).expect(200);
  });

  it('an admin cannot deactivate, demote or delete their own account', async () => {
    await ctx.http().patch(`/api/users/${ctx.adminId}`).set(bearer(ctx.adminToken)).send({ isActive: false }).expect(400);
    await ctx.http().patch(`/api/users/${ctx.adminId}`).set(bearer(ctx.adminToken)).send({ role: 'advisor' }).expect(400);
    await ctx.http().delete(`/api/users/${ctx.adminId}`).set(bearer(ctx.adminToken)).expect(400);
  });

  it('changing the password invalidates the old one', async () => {
    await ctx.http().patch(`/api/users/${ctx.advisorId}`).set(bearer(ctx.adminToken)).send({ password: 'brand-new-pass' }).expect(200);
    await ctx.http().post('/api/auth/login').send({ username: 'asesor', password: PASSWORD }).expect(401);
    await ctx.http().post('/api/auth/login').send({ username: 'asesor', password: 'brand-new-pass' }).expect(200);
  });
});
