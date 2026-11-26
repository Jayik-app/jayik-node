import type { IncomingMessage, ServerResponse } from 'node:http';
import { InvalidSignatureError } from '../errors';
import { WebhookEvent } from './event';
import { SignatureVerifier } from './signature';

export interface WebhookHandlerOptions {
  /** Called for every verified webhook. Jayik expects a 2xx within 5 seconds, so hand slow work to a queue. */
  onEvent: (event: WebhookEvent) => void | Promise<void>;

  /** Called when `onEvent` throws (the request is answered with a 500). Defaults to console.error. */
  onError?: (error: unknown) => void;
}

type IncomingRequest = IncomingMessage & { body?: unknown; rawBody?: unknown };

export type WebhookHandler = (req: IncomingRequest, res: ServerResponse) => Promise<void>;

const isRaw = (value: unknown): value is string | Uint8Array =>
  typeof value === 'string' || value instanceof Uint8Array;

/**
 * The exact bytes Jayik sent. Returns null when a body parser has already
 * consumed the stream and left only a parsed object behind.
 */
async function readRawBody(req: IncomingRequest): Promise<string | Uint8Array | null> {
  if (isRaw(req.rawBody)) {
    return req.rawBody;
  }

  if (isRaw(req.body)) {
    return req.body;
  }

  if (req.body !== undefined || req.readableEnded) {
    return null;
  }

  const chunks: Buffer[] = [];

  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }

  return Buffer.concat(chunks);
}

function respond(res: ServerResponse, status: number, body: object): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

/**
 * A request handler for `node:http`, Express, Connect and anything else that
 * passes Node's (req, res). Rejects unsigned requests with a 401 and answers
 * {"received": true} once `onEvent` has run.
 */
export function createWebhookHandler(verifier: SignatureVerifier, options: WebhookHandlerOptions): WebhookHandler {
  return async (req, res) => {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      respond(res, 405, { message: 'Method not allowed.' });

      return;
    }

    const body = await readRawBody(req);

    if (body === null) {
      respond(res, 500, {
        message: 'The raw request body is not available. Mount the Jayik webhook handler before any JSON body parser.',
      });

      return;
    }

    try {
      verifier.verifyHeaders(body, req.headers);
    } catch (error) {
      if (error instanceof InvalidSignatureError) {
        respond(res, 401, { message: 'Invalid signature.' });

        return;
      }

      throw error;
    }

    try {
      await options.onEvent(WebhookEvent.fromBody(body));
    } catch (error) {
      (options.onError ?? console.error)(error);
      respond(res, 500, { message: 'Webhook handler failed.' });

      return;
    }

    respond(res, 200, { received: true });
  };
}
