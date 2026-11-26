import type { JayikRecord } from '../types';
import { WebhookEvent } from '../webhooks/event';
import { createWebhookHandler, type WebhookHandler, type WebhookHandlerOptions } from '../webhooks/handler';
import { SignatureVerifier, type HeadersLike, type RawBody } from '../webhooks/signature';
import { Resource } from './resource';

/** Manage where Jayik sends order events, and receive them. */
export class Webhook extends Resource {
  /**
   * Current settings: `webhook` (URL), `secret` (its `value` is the signing
   * secret, put it in JAYIK_WEBHOOK_SECRET) and `signature` (scheme details).
   */
  get(): Promise<JayikRecord> {
    return this.client.get('v2/webhook');
  }

  /** The signing secret (whsec_...). */
  async secret(): Promise<string | null> {
    return (await this.get())?.secret?.value ?? null;
  }

  /**
   * Set the URL that receives events. Must be https://.
   * Call get() afterwards if you need to confirm the saved value.
   */
  set(url: string): Promise<JayikRecord> {
    return this.client.put('v2/webhook', { webhook: url });
  }

  /** Stop receiving events. */
  remove(): Promise<JayikRecord> {
    return this.client.put('v2/webhook', { webhook: null });
  }

  /**
   * Ask Jayik to send a test event to your URL: real data when `tr` is
   * given, sample data otherwise. `operation` defaults to "created"
   * (see WebhookOperation). Returns what was dispatched.
   */
  test(tr?: string | null, operation?: string | null): Promise<JayikRecord> {
    const body: Record<string, string> = {};

    if (tr != null) body.tr = tr;
    if (operation != null) body.operation = operation;

    return this.client.post('v2/webhook/test', body);
  }

  /** Re-send a `created` event for the order to your URL. */
  redeliver(tr: string): Promise<JayikRecord> {
    return this.client.post(`v2/webhook/deliveries/${encodeURIComponent(tr)}`);
  }

  /** A verifier using the configured webhook secret and tolerance. */
  get verifier(): SignatureVerifier {
    const { secret, tolerance } = this.client.config.webhook;

    return new SignatureVerifier(secret, tolerance);
  }

  /**
   * Verify an incoming webhook and parse it. Throws InvalidSignatureError
   * when it was not signed by Jayik.
   *
   * @param rawBody The request body exactly as received, before JSON decoding.
   */
  constructEvent(rawBody: RawBody, headers: HeadersLike): WebhookEvent {
    this.verifier.verifyHeaders(rawBody, headers);

    return WebhookEvent.fromBody(rawBody);
  }

  /**
   * A (req, res) handler for node:http, Express and Connect that verifies
   * the signature and calls you with the event.
   *
   *     app.post('/jayik/webhook', jayik.webhook.handler(async (event) => { ... }));
   */
  handler(onEvent: WebhookHandlerOptions['onEvent'] | WebhookHandlerOptions): WebhookHandler {
    return createWebhookHandler(this.verifier, typeof onEvent === 'function' ? { onEvent } : onEvent);
  }
}
