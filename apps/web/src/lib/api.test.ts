import { api, ApiError, setUnauthorizedHandler, tokenStore } from './api';

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(typeof body === 'string' ? body : JSON.stringify(body)),
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

describe('api client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    tokenStore.set(null);
  });

  it('sends JSON with the bearer token and uses POST when there is a body', async () => {
    tokenStore.set('abc');
    const fetchMock = mockFetch(200, { ok: true });
    await api('/lots', { body: { a: 1 } });
    expect(fetchMock).toHaveBeenCalledWith('/api/lots', {
      method: 'POST',
      headers: { Authorization: 'Bearer abc', 'Content-Type': 'application/json' },
      body: '{"a":1}',
    });
  });

  it('uses GET without body and no auth header when logged out', async () => {
    const fetchMock = mockFetch(200, []);
    await api('/lots');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'GET', headers: {} });
  });

  it('turns validation errors into a readable ApiError', async () => {
    mockFetch(400, { message: ['price must be an integer', 'block should not be empty'] });
    const err = await api('/lots', { body: {} }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 400, message: 'price must be an integer. block should not be empty' });
  });

  it('calls the unauthorized handler on 401 (except for the login call)', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    mockFetch(401, { message: 'Invalid or expired token' });
    await expect(api('/dashboard')).rejects.toBeInstanceOf(ApiError);
    expect(handler).toHaveBeenCalledTimes(1);

    mockFetch(401, { message: 'Invalid credentials' });
    await expect(api('/auth/login', { body: {} })).rejects.toThrow('Invalid credentials');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('returns undefined for 204 and raw text when asked', async () => {
    mockFetch(204, null);
    await expect(api('/lots/1', { method: 'DELETE' })).resolves.toBeUndefined();
    mockFetch(200, 'a,b\n1,2');
    await expect(api('/lots/export.csv', { raw: true })).resolves.toBe('a,b\n1,2');
  });
});
