export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface HealthResponse {
  status: string;
  service: string;
  time: string;
}

async function rawFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    credentials: 'include',
    cache: 'no-store',
  });
}

let refreshing: Promise<boolean> | null = null;
/** Renova a sessão uma única vez, mesmo com várias requisições 401 simultâneas. */
function refreshSession(): Promise<boolean> {
  refreshing ??= rawFetch('/auth/refresh', { method: 'POST' })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res = await rawFetch(path, init);
  if (res.status === 401 && !path.startsWith('/auth/') && (await refreshSession())) {
    res = await rawFetch(path, init);
  }
  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(res.status, err?.code ?? 'ERROR', err?.message ?? `Erro ${res.status}`);
  }
  return data as T;
}

/** Baixa um arquivo autenticado (o cookie httpOnly impede usar um link direto entre origens). */
export async function download(path: string, fallbackName: string): Promise<void> {
  let res = await rawFetch(path);
  if (res.status === 401 && (await refreshSession())) res = await rawFetch(path);
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new ApiError(res.status, 'ERROR', data?.error?.message ?? `Erro ${res.status}`);
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1];
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name ?? fallbackName;
  a.click();
  URL.revokeObjectURL(url);
}

export const post = <T>(path: string, body?: unknown) =>
  api<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return api<HealthResponse>('/health', { signal });
}

export const errorMessage = (err: unknown) =>
  err instanceof ApiError ? err.message : 'Não foi possível conectar ao servidor';
