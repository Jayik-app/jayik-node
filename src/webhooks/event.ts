import { WebhookOperation } from '../constants';
import type { JayikRecord } from '../types';
import type { RawBody } from './signature';

/**
 * A parsed webhook body: {"opration": "...", "data": {order record + driver}}.
 * (The API spells the key "opration".)
 */
export class WebhookEvent {
  /** One of the WebhookOperation values. */
  readonly operation: string;

  /** The order record, plus a `driver` object. */
  readonly order: JayikRecord;

  /** The full decoded body. */
  readonly payload: JayikRecord;

  constructor(payload: unknown) {
    this.payload = payload !== null && typeof payload === 'object' ? (payload as JayikRecord) : {};
    this.operation = String(this.payload.opration ?? this.payload.operation ?? '');

    const data = this.payload.data;
    this.order = data !== null && typeof data === 'object' ? data : {};
  }

  /** Parse a raw request body. Verify its signature first. */
  static fromBody(body: RawBody): WebhookEvent {
    const text = typeof body === 'string' ? body : Buffer.from(body).toString('utf8');

    try {
      return new WebhookEvent(JSON.parse(text));
    } catch {
      return new WebhookEvent({});
    }
  }

  is(operation: string): boolean {
    return this.operation === operation;
  }

  get isCreated(): boolean {
    return this.is(WebhookOperation.CREATED);
  }

  get isUpdated(): boolean {
    return this.is(WebhookOperation.UPDATED);
  }

  get isAssigned(): boolean {
    return this.is(WebhookOperation.ASSIGNED);
  }

  get isDeleted(): boolean {
    return this.is(WebhookOperation.DELETED) || this.is(WebhookOperation.FORCE_DELETED);
  }

  /** The order's tracking number. */
  get tr(): string | null {
    return this.order.tr != null ? String(this.order.tr) : null;
  }

  /** The order's status code, e.g. "Delivered" (see OrderStatus). */
  get status(): string | null {
    const status = this.order.status;

    if (status !== null && typeof status === 'object') {
      return status.name ?? null;
    }

    return typeof status === 'string' ? status : null;
  }

  /** Driver id/name/phone; values are null unless enabled for the account. */
  get driver(): JayikRecord {
    const driver = this.order.driver;

    return driver !== null && typeof driver === 'object' ? driver : {};
  }
}
