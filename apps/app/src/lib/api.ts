import { API_URL } from './config';

export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}

interface Opts { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown; token?: string | undefined }

export async function api<T>(path: string, opts: Opts = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: opts.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      },
      ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
    });
  } catch {
    throw new ApiError('NETWORK', 'Cannot reach the Hearby server. Is it running?', 0);
  }
  let json: { ok: boolean; data?: T; error?: { code: string; message: string } } | null = null;
  try { json = await res.json(); } catch { /* non-JSON */ }
  if (!json || !json.ok) {
    throw new ApiError(json?.error?.code ?? 'HTTP', json?.error?.message ?? `Request failed (${res.status})`, res.status);
  }
  return json.data as T;
}
