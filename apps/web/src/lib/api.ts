const TOKEN_KEY = 'realand.token';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

let memoryToken: string | null = null;

export const tokenStore = {
  get(): string | null {
    return safeStorage()?.getItem(TOKEN_KEY) ?? memoryToken;
  },
  set(token: string | null) {
    memoryToken = token;
    const s = safeStorage();
    if (!s) return;
    if (token) s.setItem(TOKEN_KEY, token);
    else s.removeItem(TOKEN_KEY);
  },
};

let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn;
};

/** Thin fetch wrapper: JSON in/out, bearer token, readable error messages. */
export async function api<T>(path: string, options: { method?: string; body?: unknown; raw?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`/api${path}`, {
    method: options.method ?? (options.body !== undefined ? 'POST' : 'GET'),
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 401 && path !== '/auth/login') onUnauthorized();
  if (!res.ok) {
    let message = `Error ${res.status}`;
    let details: unknown;
    try {
      const data = await res.json();
      details = data;
      message = Array.isArray(data.message) ? data.message.join('. ') : (data.message ?? message);
    } catch {
      /* not json */
    }
    throw new ApiError(res.status, message, details);
  }
  if (res.status === 204) return undefined as T;
  return (options.raw ? res.text() : res.json()) as Promise<T>;
}
