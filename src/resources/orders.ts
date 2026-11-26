import type { Page } from '../page';
import type { CreateBatchOrderInput, CreateOrderInput, Include, JayikRecord, ListOrdersQuery } from '../types';
import { Resource } from './resource';

export class Orders extends Resource {
  /**
   * List orders.
   *
   *     await jayik.orders.list({
   *       filter: { warehouse_id: id, status_id: [a, b] },
   *       include: ['status', 'customer'],
   *       sort: '-created_at',
   *     });
   */
  list(query: ListOrdersQuery = {}): Promise<Page> {
    return this.paginate('v2/orders', query);
  }

  /**
   * Iterate every matching order across all pages (one request per page).
   *
   *     for await (const order of jayik.orders.lazy({ take: 200 })) { ... }
   */
  lazy(query: ListOrdersQuery = {}): AsyncGenerator<JayikRecord, void, undefined> {
    return this.lazyPages('v2/orders', query);
  }

  /** Fetch one order by its numeric id. */
  get(id: number, include: Include = []): Promise<JayikRecord> {
    return this.client.get(`v2/orders/${id}`, { include });
  }

  /** Fetch one order by its tracking number, or null when none matches. */
  async findByTr(tr: string, include: Include = []): Promise<JayikRecord | null> {
    const page = await this.list({ filter: { tr }, include, take: 1, simple: true });

    return page.items[0] ?? null;
  }

  /** Create one order (status Pending). Returns the order record. */
  create(order: CreateOrderInput): Promise<JayikRecord> {
    return this.client.post('v2/orders', order);
  }

  /**
   * Create 1–300 orders, all-or-none. The API returns no order data;
   * look the orders up afterwards by their `tr`.
   */
  async createBatch(orders: CreateBatchOrderInput[]): Promise<void> {
    await this.client.post('v2/orders/batch', { orders });
  }

  /** Ask the API for an unused tracking number. */
  async generateTr(): Promise<string> {
    return String((await this.client.get('v2/orders/generate-tr')).tr_code);
  }

  async trExists(tr: string): Promise<boolean> {
    return Boolean((await this.client.get(`v2/orders/tr-exists/${encodeURIComponent(tr)}`))?.exists);
  }

  /** Cancel an order. Only while Pending, AwaitingPickup or PickupDelayed. */
  cancel(tr: string): Promise<JayikRecord> {
    return this.client.put('v2/orders/cancel', { tr });
  }

  /** Move a Pending order to AwaitingPickup. */
  readyToPickup(tr: string): Promise<JayikRecord> {
    return this.client.put('v2/orders/ready-to-pickup', { tr });
  }

  /** Permanently delete an order by numeric id. Only while Pending. */
  delete(id: number): Promise<JayikRecord> {
    return this.client.delete(`v2/orders/${id}`);
  }
}
