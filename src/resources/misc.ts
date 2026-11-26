import type { Page } from '../page';
import type { JayikRecord } from '../types';
import { Resource } from './resource';

export class Account extends Resource {
  /** The merchant behind the API key. */
  details(): Promise<{ user: JayikRecord; roles: string[]; permissions: string[]; [key: string]: any }> {
    return this.client.get('auth/details');
  }

  async permissions(): Promise<string[]> {
    return (await this.details()).permissions ?? [];
  }
}

export class OrderCategories extends Resource {
  list(take = 10, page = 1): Promise<Page> {
    return this.paginate('v2/order-categories', { take, page });
  }

  lazy(): AsyncGenerator<JayikRecord, void, undefined> {
    return this.lazyPages('v2/order-categories');
  }

  get(id: string): Promise<JayikRecord> {
    return this.client.get(`v2/order-categories/${id}`);
  }

  create(name: string): Promise<JayikRecord> {
    return this.client.post('v2/order-categories', { name });
  }

  update(id: string, name: string): Promise<JayikRecord> {
    return this.client.put(`v2/order-categories/${id}`, { name });
  }

  async delete(id: string): Promise<void> {
    await this.client.delete(`v2/order-categories/${id}`);
  }

  /** Set the category used as the account's default. */
  async setDefault(id: string): Promise<void> {
    await this.client.put('v2/order-categories/default', { default_order_category_id: id });
  }
}

export class Governorates extends Resource {
  list(take = 10, page = 1): Promise<Page> {
    return this.paginate('v2/governorates', { take, page });
  }

  /** Every governorate (id, name, number). Reference data: cache it on your side. */
  all(): Promise<JayikRecord[]> {
    return this.allPages('v2/governorates', { take: 50 });
  }

  get(id: string): Promise<JayikRecord> {
    return this.client.get(`v2/governorates/${id}`);
  }
}

export class Statuses extends Resource {
  list(take = 10, page = 1): Promise<Page> {
    return this.paginate('v2/statuses', { take, page });
  }

  /**
   * Every order status. `name` is the stable code (see OrderStatus);
   * ids are UUIDs. Reference data: cache it on your side.
   */
  all(): Promise<JayikRecord[]> {
    return this.allPages('v2/statuses', { take: 50 });
  }

  get(id: string): Promise<JayikRecord> {
    return this.client.get(`v2/statuses/${id}`);
  }
}

/** Product types; their ids feed order_items[].attribute_id. */
export class Attributes extends Resource {
  list(take = 15, page = 1): Promise<Page> {
    return this.paginate('v2/attributes', { take, page });
  }

  all(): Promise<JayikRecord[]> {
    return this.allPages('v2/attributes');
  }
}

export class ApiKeys extends Resource {
  /** Keys without their values (values are only shown on create/regenerate). */
  list(take = 10, page = 1): Promise<Page> {
    return this.paginate('v2/api-keys', { take, page });
  }

  get(id: string): Promise<JayikRecord> {
    return this.client.get(`v2/api-keys/${id}`);
  }

  /**
   * Create a key. The `key` field of the result is shown only this once:
   * store it securely.
   */
  create(description: string | null = null): Promise<JayikRecord> {
    return this.client.post('v2/api-keys', { description });
  }

  /**
   * Issue a new value for a key. The old value stops working immediately;
   * the new one is in the result's `key` field, shown only this once.
   */
  regenerate(id: string): Promise<JayikRecord> {
    return this.client.post('v2/api-keys/regenerate', { id });
  }

  /** Switch a key on or off. Pass a description to change it too. */
  update(id: string, active: boolean, description?: string | null): Promise<JayikRecord> {
    const body: Record<string, unknown> = { active: active ? 1 : 0 };

    if (description !== undefined && description !== null) {
      body.description = description;
    }

    return this.client.put(`v2/api-keys/${id}`, body);
  }

  delete(id: string): Promise<JayikRecord> {
    return this.client.delete(`v2/api-keys/${id}`);
  }
}
