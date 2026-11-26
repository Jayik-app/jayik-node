import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { InvalidSignatureError, Jayik, SignatureVerifier, type WebhookEvent } from '../src';

const now = () => Math.floor(Date.now() / 1000);
const verifier = new SignatureVerifier('whsec_test');
const jayik = new Jayik({ apiKey: 'jk_test_key', webhook: { secret: 'whsec_test' } });

const servers: ReturnType<typeof createServer>[] = [];

afterEach(() => {
  for (const server of servers.splice(0)) {
    server.close();
  }
});

/** Start a real HTTP server around the handler and return a function that posts to it. */
async function serve(onEvent: (event: WebhookEvent) => void | Promise<void>) {
  const handler = jayik.webhook.handler({ onEvent, onError: () => {} });
  const server = createServer((req, res) => void handler(req, res));

  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  const { port } = server.address() as AddressInfo;

  return (body: string, headers: Record<string, string> = {}, method = 'POST') =>
    fetch(`http://127.0.0.1:${port}/jayik/webhook`, {
      method,
      body: method === 'POST' ? body : undefined,
      headers: { 'Content-Type': 'application/json', ...headers },
    });
}

describe('webhooks', () => {
  it('signs with the documented scheme', () => {
    const body = '{"opration":"updated","data":{"tr":"100"}}';
    const expected = 'sha256=' + createHmac('sha256', 'whsec_test').update(`1700000000.${body}`).digest('hex');

    expect(verifier.sign(body, 1700000000)).toBe(expected);
    expect(verifier.sign(Buffer.from(body), '1700000000')).toBe(expected);
  });

  it('delivers a signed webhook to the handler', async () => {
    const events: WebhookEvent[] = [];
    const deliver = await serve((event) => void events.push(event));

    const body =
      '{"opration":"updated","data":{"tr":"100","status":{"name":"Delivered"},"driver":{"id":null,"name":null,"phone":null}}}';
    const timestamp = now();

    const response = await deliver(body, {
      'X-Jayik-Timestamp': String(timestamp),
      'X-Jayik-Signature': verifier.sign(body, timestamp),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: true });
    expect(events).toHaveLength(1);
    expect(events[0]!.isUpdated).toBe(true);
    expect(events[0]!.isCreated).toBe(false);
    expect(events[0]!.tr).toBe('100');
    expect(events[0]!.status).toBe('Delivered');
    expect(events[0]!.driver).toEqual({ id: null, name: null, phone: null });
  });

  it('rejects a tampered body', async () => {
    const events: WebhookEvent[] = [];
    const deliver = await serve((event) => void events.push(event));
    const timestamp = now();

    const response = await deliver('{"opration":"updated","data":{"tr":"999"}}', {
      'X-Jayik-Timestamp': String(timestamp),
      'X-Jayik-Signature': verifier.sign('{"opration":"updated","data":{"tr":"100"}}', timestamp),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ message: 'Invalid signature.' });
    expect(events).toHaveLength(0);
  });

  it('rejects missing headers, old timestamps and other methods', async () => {
    const deliver = await serve(() => {});
    const body = '{"opration":"created","data":{}}';
    const old = now() - 301;

    expect((await deliver(body)).status).toBe(401);
    expect(
      (await deliver(body, { 'X-Jayik-Timestamp': String(old), 'X-Jayik-Signature': verifier.sign(body, old) })).status,
    ).toBe(401);
    expect((await deliver(body, {}, 'GET')).status).toBe(405);
  });

  it('answers 500 when the listener throws', async () => {
    const deliver = await serve(() => {
      throw new Error('boom');
    });
    const body = '{}';
    const timestamp = now();

    const response = await deliver(body, {
      'X-Jayik-Timestamp': String(timestamp),
      'X-Jayik-Signature': verifier.sign(body, timestamp),
    });

    expect(response.status).toBe(500);
  });

  it('verifies nothing without a configured secret', () => {
    const unconfigured = new SignatureVerifier(null);
    const body = '{}';

    expect(unconfigured.isValid(body, unconfigured.sign(body, now()), String(now()))).toBe(false);
  });

  it('constructs an event from a raw body and headers', () => {
    const body = '{"opration":"forceDeleted","data":{"tr":100,"status":"Cancelled"}}';
    const timestamp = now();
    const signature = verifier.sign(body, timestamp);

    // Node-style lowercase header map
    const event = jayik.webhook.constructEvent(body, {
      'x-jayik-timestamp': String(timestamp),
      'x-jayik-signature': signature,
    });

    expect(event.isDeleted).toBe(true);
    expect(event.tr).toBe('100');
    expect(event.status).toBe('Cancelled');

    // fetch-style Headers object and a Buffer body
    const headers = new Headers({ 'X-Jayik-Timestamp': String(timestamp), 'X-Jayik-Signature': signature });

    expect(jayik.webhook.constructEvent(Buffer.from(body), headers).operation).toBe('forceDeleted');

    expect(() =>
      jayik.webhook.constructEvent(body, { 'x-jayik-timestamp': String(timestamp), 'x-jayik-signature': 'sha256=00' }),
    ).toThrow(InvalidSignatureError);
    expect(() =>
      jayik.webhook.constructEvent(body, { 'x-jayik-timestamp': 'abc', 'x-jayik-signature': signature }),
    ).toThrow('Invalid Jayik webhook timestamp.');
  });
});
