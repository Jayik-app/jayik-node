import { describe, expect, it } from 'vitest';
import {
  ConnectionError,
  JayikError,
  NotFoundError,
  RateLimitError,
  RequestError,
  ValidationError,
  formatDate,
} from '../src';
import { BASE, makeJayik } from './helpers';

describe('client', () => {
  it('sends the API key and unwraps the data wrapper', async () => {
    const { jayik, calls } = makeJayik([
      { body: { status: true, message: 'Order Created Successfully', data: { id: 7, tr: '100' } } },
    ]);

    const order = await jayik.orders.create({
      customer_phone: '07800000000',
      customer_address: 'Baghdad',
      amount: 5000,
      order_category_id: 'c1',
      governorate_id: 1,
    });

    expect(order).toEqual({ id: 7, tr: '100' });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      method: 'POST',
      url: `${BASE}/v2/orders`,
      headers: { 'X-API-KEY': 'jk_test_key', Accept: 'application/json', 'Content-Type': 'application/json' },
      body: { customer_phone: '07800000000', amount: 5000 },
    });
  });

  it('returns bare responses untouched', async () => {
    const { jayik, calls } = makeJayik([
      { body: { user: { id: 'u1' }, roles: [], permissions: ['merchant-get-order'] } },
      { body: { exists: true } },
    ]);

    expect(await jayik.account.permissions()).toEqual(['merchant-get-order']);
    expect(await jayik.orders.trExists('ABC 1')).toBe(true);

    expect(calls[0]!.url).toBe(`${BASE}/auth/details`);
    expect(calls[1]!.url).toBe(`${BASE}/v2/orders/tr-exists/ABC%201`);
  });

  it('builds filters and includes, and returns a page', async () => {
    const { jayik, calls } = makeJayik([
      { body: { current_page: 1, data: [{ id: 1 }, { id: 2 }], per_page: 2, last_page: 3, total: 5 } },
    ]);

    const page = await jayik.orders.list({
      take: 2,
      simple: false,
      sort: '-created_at',
      include: ['status', 'customer'],
      filter: { status_id: ['a', 'b'], 'customer.phone': '0780', tr: null },
    });

    expect(page.length).toBe(2);
    expect(page.total).toBe(5);
    expect(page.hasMorePages).toBe(true);
    expect([...page].map((order) => order.id)).toEqual([1, 2]);
    expect(JSON.parse(JSON.stringify(page)).total).toBe(5);

    const query = Object.fromEntries(new URL(calls[0]!.url).searchParams);

    expect(query).toEqual({
      take: '2',
      simple: '0',
      sort: '-created_at',
      include: 'status,customer',
      'filter[status_id]': 'a,b',
      'filter[customer.phone]': '0780',
    });
  });

  it('walks every page lazily', async () => {
    const { jayik, calls } = makeJayik([
      { body: { current_page: 1, data: [{ id: 1 }, { id: 2 }], per_page: 2, last_page: 2 } },
      { body: { current_page: 2, data: [{ id: 3 }], per_page: 2, last_page: 2 } },
    ]);

    const ids: number[] = [];

    for await (const order of jayik.orders.lazy({ take: 2 })) {
      ids.push(order.id);
    }

    expect(ids).toEqual([1, 2, 3]);
    expect(calls).toHaveLength(2);
    expect(new URL(calls[1]!.url).searchParams.get('page')).toBe('2');
  });

  it('collects reference data across pages with all()', async () => {
    const { jayik, calls } = makeJayik([
      { body: { current_page: 1, data: [{ id: 'a' }], per_page: 1, next_page_url: 'x' } },
      { body: { current_page: 2, data: [{ id: 'b' }], per_page: 1, next_page_url: null } },
    ]);

    expect(await jayik.governorates.all()).toEqual([{ id: 'a' }, { id: 'b' }]);
    expect(new URL(calls[0]!.url).searchParams.get('take')).toBe('50');
  });

  it('finds an order by tracking number, or null', async () => {
    const { jayik, calls } = makeJayik([{ body: { current_page: 1, data: [], per_page: 1 } }]);

    expect(await jayik.orders.findByTr('nope', ['status'])).toBeNull();
    expect(Object.fromEntries(new URL(calls[0]!.url).searchParams)).toEqual({
      'filter[tr]': 'nope',
      include: 'status',
      take: '1',
      simple: '1',
    });
  });

  it('exposes validation errors', async () => {
    const { jayik } = makeJayik([
      {
        status: 400,
        body: { status: false, message: { customer_phone: ['The customer phone field is required.'] }, data: [] },
      },
    ]);

    const error = await jayik.orders.create({} as any).catch((e) => e);

    expect(error).toBeInstanceOf(ValidationError);
    expect(error).toBeInstanceOf(RequestError);
    expect(error.name).toBe('ValidationError');
    expect(error.status).toBe(400);
    expect(error.message).toBe('The customer phone field is required.');
    expect(error.errors).toEqual({ customer_phone: ['The customer phone field is required.'] });
  });

  it('maps status codes to errors', async () => {
    const { jayik } = makeJayik([{ status: 404, body: { status: false, message: 'Not found', data: [] } }]);

    await expect(jayik.orders.get(99)).rejects.toThrow(NotFoundError);
    await expect(jayik.orders.get(99)).rejects.toThrow('Not found');
  });

  it('falls back to a generic error for other statuses and non-JSON bodies', async () => {
    const { jayik } = makeJayik([{ status: 500 }]);

    const error = await jayik.statuses.list().catch((e) => e);

    expect(error.constructor).toBe(RequestError);
    expect(error.message).toBe('Jayik API request failed with status 500.');
  });

  it('retries rate-limited requests after the given delay', async () => {
    const { jayik, slept } = makeJayik([
      { status: 429, body: { status: false, message: 'Too many', data: [] }, headers: { 'Retry-After': '3' } },
      { body: { status: true, message: 'ok', data: { tr_code: '100006537' } } },
    ]);

    expect(await jayik.orders.generateTr()).toBe('100006537');
    expect(slept).toEqual([3]);
  });

  it('throws a RateLimitError when retries are exhausted', async () => {
    const { jayik, slept } = makeJayik(
      [{ status: 429, body: { status: false, message: 'Too many', data: [] }, headers: { 'Retry-After': '12' } }],
      { rateLimit: { retries: 0 } },
    );

    const error = await jayik.statuses.get('x').catch((e) => e);

    expect(error).toBeInstanceOf(RateLimitError);
    expect(error.retryAfter).toBe(12);
    expect(slept).toEqual([]);
  });

  it('does not wait longer than maxWait', async () => {
    const { jayik, calls, slept } = makeJayik(
      [{ status: 429, body: { message: 'Too many' }, headers: { 'Retry-After': '120' } }],
      { rateLimit: { retries: 2, maxWait: 30 } },
    );

    await expect(jayik.statuses.get('x')).rejects.toThrow(RateLimitError);
    expect(calls).toHaveLength(1);
    expect(slept).toEqual([]);
  });

  it("uses another merchant's key with withKey()", async () => {
    const { jayik, calls } = makeJayik([{ body: { status: true, message: 'ok', data: null } }]);

    await jayik.withKey('jk_vendor').webhook.remove();

    expect(calls[0]).toMatchObject({ method: 'PUT', headers: { 'X-API-KEY': 'jk_vendor' }, body: { webhook: null } });
  });

  it('fails before any request when the key is missing', async () => {
    const { jayik, calls } = makeJayik([{}]);

    await expect(jayik.withKey('').orders.list()).rejects.toThrow(JayikError);
    expect(calls).toHaveLength(0);
  });

  it('formats Date objects in request bodies', async () => {
    const { jayik, calls } = makeJayik([{ body: { status: true, message: 'ok', data: {} } }]);
    const from = new Date(2026, 10, 30, 9, 5, 0);

    await jayik.orders.create({
      customer_phone: '0780',
      customer_address: 'x',
      amount: 0,
      order_category_id: 'c',
      governorate_id: 1,
      scheduled_delivery_date_from: from,
    });

    expect(formatDate(from)).toBe('2026-11-30 09:05:00');
    expect(calls[0]!.body.scheduled_delivery_date_from).toBe('2026-11-30 09:05:00');
  });

  it('wraps network failures in a ConnectionError', async () => {
    const { jayik } = makeJayik([], {
      fetch: (async () => {
        throw new TypeError('fetch failed');
      }) as typeof fetch,
    });

    const error = await jayik.account.details().catch((e) => e);

    expect(error).toBeInstanceOf(ConnectionError);
    expect(error.cause).toBeInstanceOf(TypeError);
  });

  it('sends the expected bodies for small write endpoints', async () => {
    const { jayik, calls } = makeJayik([{ body: { status: true, message: 'ok', data: {} } }]);

    await jayik.apiKeys.create();
    await jayik.apiKeys.update('k1', false);
    await jayik.webhook.test();
    await jayik.webhook.test('100', 'updated');
    await jayik.orders.delete(5);
    await jayik.warehouses.setDefault('w1');

    expect(calls.map((call) => [call.method, call.url.replace(BASE, ''), call.body])).toEqual([
      ['POST', '/v2/api-keys', { description: null }],
      ['PUT', '/v2/api-keys/k1', { active: 0 }],
      ['POST', '/v2/webhook/test', {}],
      ['POST', '/v2/webhook/test', { tr: '100', operation: 'updated' }],
      ['DELETE', '/v2/orders/5', undefined],
      ['PUT', '/v2/warehouses/default', { default_warehouse_id: 'w1' }],
    ]);
  });
});
