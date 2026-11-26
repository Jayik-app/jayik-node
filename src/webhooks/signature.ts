import { createHmac, timingSafeEqual } from 'node:crypto';
import { InvalidSignatureError } from '../errors';

export const SIGNATURE_HEADER = 'X-Jayik-Signature';

export const TIMESTAMP_HEADER = 'X-Jayik-Timestamp';

/** The raw request body, before any JSON decoding. */
export type RawBody = string | Uint8Array;

/** Node's `req.headers`, a fetch `Headers` object, or any plain header map. */
export type HeadersLike =
  | { get(name: string): string | null }
  | Record<string, string | string[] | undefined>;

export function getHeader(headers: HeadersLike, name: string): string | null {
  if (typeof (headers as { get?: unknown }).get === 'function') {
    return (headers as { get(name: string): string | null }).get(name);
  }

  const wanted = name.toLowerCase();

  for (const [key, value] of Object.entries(headers as Record<string, string | string[] | undefined>)) {
    if (key.toLowerCase() === wanted) {
      return (Array.isArray(value) ? value[0] : value) ?? null;
    }
  }

  return null;
}

/**
 * Jayik signs each webhook with HMAC-SHA256 over "{timestamp}.{raw body}"
 * and sends it as "X-Jayik-Signature: sha256={hex}" next to
 * "X-Jayik-Timestamp: {unix seconds}".
 */
export class SignatureVerifier {
  private readonly secret: string | null | undefined;

  private readonly tolerance: number;

  /**
   * @param tolerance Maximum age in seconds; 0 disables the age check.
   */
  constructor(secret: string | null | undefined, tolerance = 300) {
    this.secret = secret;
    this.tolerance = tolerance;
  }

  sign(payload: RawBody, timestamp: number | string): string {
    return (
      'sha256=' +
      createHmac('sha256', this.secret ?? '')
        .update(`${timestamp}.`)
        .update(payload)
        .digest('hex')
    );
  }

  /** Throws InvalidSignatureError unless the payload was signed by Jayik. */
  verify(payload: RawBody, signature: string | null | undefined, timestamp: string | null | undefined): void {
    if (!this.secret) {
      throw new InvalidSignatureError('Jayik webhook secret is not configured (JAYIK_WEBHOOK_SECRET).');
    }

    if (!signature || !timestamp) {
      throw new InvalidSignatureError('Missing Jayik signature headers.');
    }

    if (!/^\d+$/.test(timestamp)) {
      throw new InvalidSignatureError('Invalid Jayik webhook timestamp.');
    }

    if (this.tolerance > 0 && Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > this.tolerance) {
      throw new InvalidSignatureError('Jayik webhook timestamp is outside the allowed tolerance.');
    }

    const expected = Buffer.from(this.sign(payload, timestamp));
    const given = Buffer.from(signature);

    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      throw new InvalidSignatureError('Jayik webhook signature mismatch.');
    }
  }

  isValid(payload: RawBody, signature: string | null | undefined, timestamp: string | null | undefined): boolean {
    try {
      this.verify(payload, signature, timestamp);
    } catch (error) {
      if (error instanceof InvalidSignatureError) {
        return false;
      }

      throw error;
    }

    return true;
  }

  /** Verify using a request's headers. */
  verifyHeaders(payload: RawBody, headers: HeadersLike): void {
    this.verify(payload, getHeader(headers, SIGNATURE_HEADER), getHeader(headers, TIMESTAMP_HEADER));
  }
}
