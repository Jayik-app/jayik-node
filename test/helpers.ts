import { Jayik, type JayikConfig } from '../src';

export const BASE = 'https://api.jayik.test/api/merchant';

export interface FakeResponse {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
}

export interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  /** Decoded JSON body, or undefined when none was sent. */
  body: any;
}

/** A fetch stand-in that answers with the given responses in order; the last one repeats. */
export function fakeFetch(...responses: FakeResponse[]) {
  const calls: Call[] = [];
  let index = 0;

  const fetch = (async (url: string | URL | Request, init: RequestInit = {}) => {
    calls.push({
      url: String(url),
      method: init.method ?? 'GET',
      headers: init.headers as Record<string, string>,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    });

    const response = responses[Math.min(index++, responses.length - 1)] ?? {};

    return new Response(response.body === undefined ? null : JSON.stringify(response.body), {
      status: response.status ?? 200,
      headers: response.headers,
    });
  }) as typeof globalThis.fetch;

  return { fetch, calls };
}

export function makeJayik(responses: FakeResponse[], config: JayikConfig = {}) {
  const { fetch, calls } = fakeFetch(...responses);
  const slept: number[] = [];

  const jayik = new Jayik({
    apiKey: 'jk_test_key',
    baseUrl: BASE,
    webhook: { secret: 'whsec_test' },
    fetch,
    sleep: (seconds) => {
      slept.push(seconds);
    },
    ...config,
  });

  return { jayik, calls, slept };
}
