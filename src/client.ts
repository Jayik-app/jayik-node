import { ConnectionError, JayikError, RequestError, type ApiResponse } from './errors';

export interface JayikConfig {
  /**
   * Created in the Tajr dashboard (https://tajr.jayik.app/api-keys). The key
   * acts as the merchant account that owns it; keep it server-side only.
   * Defaults to the JAYIK_API_KEY environment variable.
   */
  apiKey?: string;

  /** Defaults to JAYIK_BASE_URL, then https://api.jayik.app/api/merchant. */
  baseUrl?: string;

  /** Request timeout in seconds (JAYIK_TIMEOUT, default 30). 0 disables it. */
  timeout?: number;

  /**
   * The API allows 120 requests/minute per account and answers 429 with a
   * Retry-After header. The client waits and retries up to `retries` times
   * (JAYIK_RATE_LIMIT_RETRIES, default 2), never sleeping longer than
   * `maxWait` seconds per attempt (JAYIK_RATE_LIMIT_MAX_WAIT, default 30).
   * Set retries to 0 to get a RateLimitError immediately.
   */
  rateLimit?: { retries?: number; maxWait?: number };

  /**
   * `secret` is the `secret.value` returned by `jayik.webhook.get()` (starts
   * with whsec_; JAYIK_WEBHOOK_SECRET). Webhooks older than `tolerance`
   * seconds are rejected (JAYIK_WEBHOOK_TOLERANCE, default 300; 0 disables).
   */
  webhook?: { secret?: string; tolerance?: number };

  /** Replace the fetch implementation. Mainly for tests. */
  fetch?: typeof fetch;

  /** Replace the wait between rate-limit retries (receives seconds). Mainly for tests. */
  sleep?: (seconds: number) => void | Promise<void>;
}

export interface ResolvedConfig {
  apiKey: string | undefined;
  baseUrl: string;
  timeout: number;
  rateLimit: { retries: number; maxWait: number };
  webhook: { secret: string | undefined; tolerance: number };
  fetch?: typeof fetch;
  sleep?: (seconds: number) => void | Promise<void>;
}

export type QueryValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | ReadonlyArray<string | number>
  | { [key: string]: QueryValue };

export type Query = { [key: string]: QueryValue };

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

function envInt(name: string, fallback: number): number {
  const value = Number.parseInt(process.env[name] ?? '', 10);

  return Number.isNaN(value) ? fallback : value;
}

export function resolveConfig(config: JayikConfig = {}): ResolvedConfig {
  return {
    apiKey: config.apiKey ?? process.env.JAYIK_API_KEY,
    baseUrl: config.baseUrl ?? process.env.JAYIK_BASE_URL ?? 'https://api.jayik.app/api/merchant',
    timeout: config.timeout ?? envInt('JAYIK_TIMEOUT', 30),
    rateLimit: {
      retries: config.rateLimit?.retries ?? envInt('JAYIK_RATE_LIMIT_RETRIES', 2),
      maxWait: config.rateLimit?.maxWait ?? envInt('JAYIK_RATE_LIMIT_MAX_WAIT', 30),
    },
    webhook: {
      secret: config.webhook?.secret ?? process.env.JAYIK_WEBHOOK_SECRET,
      tolerance: config.webhook?.tolerance ?? envInt('JAYIK_WEBHOOK_TOLERANCE', 300),
    },
    fetch: config.fetch,
    sleep: config.sleep,
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date);
}

/**
 * Drops null/undefined, turns arrays into CSV (include: ['status', 'customer'])
 * and booleans into 1/0 so `filter[...]` style objects can be passed naturally.
 */
export function normalizeQuery(query: Query): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  for (const [key, raw] of Object.entries(query)) {
    let value: unknown = raw;

    if (value === null || value === undefined) {
      continue;
    }

    if (typeof value === 'boolean') {
      value = value ? 1 : 0;
    } else if (Array.isArray(value)) {
      value = value.join(',');

      if (value === '') {
        continue;
      }
    } else if (isPlainObject(value)) {
      value = normalizeQuery(value as Query);

      if (Object.keys(value as object).length === 0) {
        continue;
      }
    }

    out[key] = value;
  }

  return out;
}

function appendQuery(params: URLSearchParams, value: unknown, key: string): void {
  if (isPlainObject(value)) {
    for (const [child, childValue] of Object.entries(value)) {
      appendQuery(params, childValue, `${key}[${child}]`);
    }

    return;
  }

  params.append(key, String(value));
}

export function buildQueryString(query: Query): string {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(normalizeQuery(query))) {
    appendQuery(params, value, key);
  }

  return params.toString();
}

const pad = (value: number): string => String(value).padStart(2, '0');

/** "YYYY-MM-DD HH:MM:SS" in the process's local time zone. */
export function formatDate(date: Date): string {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

function normalizeBody(value: unknown): unknown {
  if (value instanceof Date) {
    return formatDate(value);
  }

  if (Array.isArray(value)) {
    return value.map(normalizeBody);
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, normalizeBody(child)]));
  }

  return value;
}

/**
 * Responses in the {status, message, data} wrapper are unwrapped to `data`;
 * bare objects, arrays and page objects are returned as they are.
 */
export function unwrap(json: unknown): unknown {
  if (isPlainObject(json) && 'data' in json && 'message' in json && typeof json.status === 'boolean') {
    return json.data;
  }

  return json;
}

export class Client {
  readonly config: ResolvedConfig;

  constructor(config: JayikConfig = {}) {
    this.config = resolveConfig(config);
  }

  withKey(apiKey: string): Client {
    return new Client({ ...this.config, apiKey });
  }

  get<T = any>(uri: string, query: Query = {}): Promise<T> {
    return this.request<T>('GET', uri, query);
  }

  post<T = any>(uri: string, body: object = {}): Promise<T> {
    return this.request<T>('POST', uri, {}, body);
  }

  put<T = any>(uri: string, body: object = {}): Promise<T> {
    return this.request<T>('PUT', uri, {}, body);
  }

  delete<T = any>(uri: string): Promise<T> {
    return this.request<T>('DELETE', uri);
  }

  /** Send a request and return the decoded, unwrapped payload. */
  async request<T = any>(method: Method, uri: string, query: Query = {}, body?: object): Promise<T> {
    return unwrap((await this.send(method, uri, query, body)).body) as T;
  }

  /** Send a request and return the raw response (already checked for errors). */
  async send(method: Method, uri: string, query: Query = {}, body?: object): Promise<ApiResponse> {
    const { apiKey, timeout, rateLimit } = this.config;

    if (typeof apiKey !== 'string' || apiKey === '') {
      throw new JayikError('Jayik API key is not configured. Set JAYIK_API_KEY or use jayik.withKey().');
    }

    const queryString = buildQueryString(query);
    const url =
      `${this.config.baseUrl.replace(/\/+$/, '')}/${uri.replace(/^\/+/, '')}` + (queryString ? `?${queryString}` : '');

    const headers: Record<string, string> = { 'X-API-KEY': apiKey, Accept: 'application/json' };
    let payload: string | undefined;

    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(normalizeBody(body));
    }

    const retries = Math.max(0, rateLimit.retries);
    const maxWait = Math.max(0, rateLimit.maxWait);
    const doFetch = this.config.fetch ?? globalThis.fetch;

    for (let attempt = 0; ; attempt++) {
      const response = await this.fetchOnce(doFetch, url, {
        method,
        headers,
        body: payload,
        signal: timeout > 0 ? AbortSignal.timeout(timeout * 1000) : undefined,
      });

      if (response.status === 429 && attempt < retries) {
        const wait = Math.max(1, Number.parseInt(response.headers.get('Retry-After') ?? '', 10) || 0);

        if (wait <= maxWait) {
          await this.sleep(wait);

          continue;
        }
      }

      if (response.status < 200 || response.status >= 300) {
        throw RequestError.fromResponse(response);
      }

      return response;
    }
  }

  private async fetchOnce(doFetch: typeof fetch, url: string, init: RequestInit): Promise<ApiResponse> {
    try {
      const response = await doFetch(url, init);
      const text = await response.text();
      let body: unknown = null;

      if (text !== '') {
        try {
          body = JSON.parse(text);
        } catch {
          body = null;
        }
      }

      return { status: response.status, headers: response.headers, body, text };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);

      throw new ConnectionError(`Jayik API request failed: ${reason}`, { cause: error });
    }
  }

  private async sleep(seconds: number): Promise<void> {
    if (this.config.sleep) {
      await this.config.sleep(seconds);

      return;
    }

    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
  }
}
