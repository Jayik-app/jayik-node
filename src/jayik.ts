import { Client, type JayikConfig } from './client';
import { Account, ApiKeys, Attributes, Governorates, OrderCategories, Statuses } from './resources/misc';
import { Orders } from './resources/orders';
import { Warehouses } from './resources/warehouses';
import { Webhook } from './resources/webhook';

export class Jayik {
  /** The underlying HTTP client, for endpoints this package does not wrap yet. */
  readonly client: Client;

  readonly account: Account;
  readonly orders: Orders;
  readonly warehouses: Warehouses;
  readonly orderCategories: OrderCategories;
  readonly governorates: Governorates;
  readonly statuses: Statuses;
  /** Product types used in order_items[].attribute_id. */
  readonly attributes: Attributes;
  readonly webhook: Webhook;
  readonly apiKeys: ApiKeys;

  /**
   * @param config Options, or just the API key. Anything left out falls back
   *   to the JAYIK_* environment variables.
   */
  constructor(config: JayikConfig | string | Client = {}) {
    this.client =
      config instanceof Client ? config : new Client(typeof config === 'string' ? { apiKey: config } : config);

    this.account = new Account(this.client);
    this.orders = new Orders(this.client);
    this.warehouses = new Warehouses(this.client);
    this.orderCategories = new OrderCategories(this.client);
    this.governorates = new Governorates(this.client);
    this.statuses = new Statuses(this.client);
    this.attributes = new Attributes(this.client);
    this.webhook = new Webhook(this.client);
    this.apiKeys = new ApiKeys(this.client);
  }

  /**
   * A new instance that authenticates with another merchant's API key.
   * Useful for marketplaces where each vendor has their own Jayik account.
   */
  withKey(apiKey: string): Jayik {
    return new Jayik(this.client.withKey(apiKey));
  }
}
