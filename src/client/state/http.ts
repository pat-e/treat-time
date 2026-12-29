import { readDeviceToken } from './storage';

/** `status` is 0 when the server could not be reached at all. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const isUnreachable = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 0;

const UNREACHABLE = 'The Treat Time server cannot be reached right now.';

export interface RequestOptions {
  body?: unknown;
  /** Lets the request outlive the page. */
  keepalive?: boolean;
  timeout?: number;
  credentials?: RequestCredentials;
}

export async function request<T>(
  method: string,
  url: string,
  { body, keepalive = false, timeout = 8000, credentials }: RequestOptions = {},
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = readDeviceToken();
  if (token) headers['X-Device-Token'] = token;
  try {
    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
        keepalive,
        ...(credentials && { credentials }),
      });
    } catch {
      throw new ApiError(0, UNREACHABLE);
    }
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      // A proxy without a running backend answers 502–504: that is "offline" to us.
      const status = res.status >= 502 ? 0 : res.status;
      throw new ApiError(status, data?.error ?? `Request failed (${res.status})`);
    }
    if (res.status === 204) return undefined as T;
    try {
      return (await res.json()) as T;
    } catch {
      // Not our server, e.g. the login page of a public Wi-Fi.
      throw new ApiError(0, UNREACHABLE);
    }
  } finally {
    clearTimeout(timer);
  }
}
