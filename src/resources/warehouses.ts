import type { Page } from '../page';
import type { BusinessHoursInput, CreateWarehouseInput, JayikRecord, WarehouseInput } from '../types';
import { Resource } from './resource';

/**
 * Pickup points. In a marketplace, create one warehouse per vendor and pass
 * its id as `warehouse_id` when creating that vendor's orders.
 */
export class Warehouses extends Resource {
  list(take = 15, page = 1): Promise<Page> {
    return this.paginate('v2/warehouses', { take, page });
  }

  lazy(): AsyncGenerator<JayikRecord, void, undefined> {
    return this.lazyPages('v2/warehouses');
  }

  get(id: string): Promise<JayikRecord> {
    return this.client.get(`v2/warehouses/${id}`);
  }

  create(warehouse: CreateWarehouseInput): Promise<JayikRecord> {
    return this.client.post('v2/warehouses', warehouse);
  }

  /**
   * Same fields as create, all optional. Always send governorate_id:
   * omitting it clears the warehouse's governorate.
   */
  update(id: string, warehouse: WarehouseInput): Promise<JayikRecord> {
    return this.client.put(`v2/warehouses/${id}`, warehouse);
  }

  async delete(id: string): Promise<void> {
    await this.client.delete(`v2/warehouses/${id}`);
  }

  /** Set the warehouse used when an order is created without one. */
  async setDefault(id: string): Promise<void> {
    await this.client.put('v2/warehouses/default', { default_warehouse_id: id });
  }

  /** One entry per day: id, warehouse_id, day, opens_at, closes_at, is_closed. */
  businessHours(id: string): Promise<JayikRecord[]> {
    return this.client.get(`v2/warehouses/${id}/business-hours`);
  }

  /**
   * Keyed by lowercase day name; days left out are unchanged.
   *
   *     { sunday: { is_closed: false, opens_at: '09:00', closes_at: '17:00' },
   *       friday: { is_closed: true } }
   */
  async updateBusinessHours(id: string, hours: BusinessHoursInput): Promise<void> {
    await this.client.put(`v2/warehouses/${id}/business-hours`, { business_hours: hours });
  }
}
