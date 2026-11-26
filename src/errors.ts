/** The parts of an API answer kept on errors and returned by `client.send()`. */
export interface ApiResponse {
  status: number;
  headers: Headers;
  /** The decoded JSON body, or null when the body was empty or not JSON. */
  body: unknown;
  /** The raw body text. */
  text: string;
}

export class JayikError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
  }
}

/** The request never got an answer: network failure or timeout. See `cause`. */
export class ConnectionError extends JayikError {}

/** A webhook that is not signed by Jayik, or cannot be checked. */
export class InvalidSignatureError extends JayikError {}

/**
 * Any non-2xx answer from the API. Error bodies look like
 * {"status": false, "message": "..." | {"field": ["..."]}, "data": []}.
 */
export class RequestError extends JayikError {
  /** HTTP status. */
  readonly status: number;

  readonly response: ApiResponse;

  /** Field => messages, filled for validation failures. */
  errors: Record<string, string[]> = {};

  constructor(message: string, response: ApiResponse) {
    super(message);
    this.status = response.status;
    this.response = response;
  }

  static fromResponse(response: ApiResponse): RequestError {
    const body = response.body;
    let message: unknown =
      body !== null && typeof body === 'object' ? (body as Record<string, unknown>).message : undefined;
    const errors: Record<string, string[]> = {};

    if (message !== null && typeof message === 'object') {
      for (const [field, messages] of Object.entries(message)) {
        errors[field] = (Array.isArray(messages) ? messages : [messages]).map(String);
      }

      message = Object.values(errors)[0]?.[0] ?? 'The given data was invalid.';
    }

    if (typeof message !== 'string' || message === '') {
      message = `Jayik API request failed with status ${response.status}.`;
    }

    const ErrorClass = STATUS_MAP[response.status] ?? RequestError;
    const error = new ErrorClass(message as string, response);
    error.errors = errors;

    return error;
  }
}

/** 400 — invalid or refused input. */
export class ValidationError extends RequestError {}

/** 401 — missing or invalid key. */
export class AuthenticationError extends RequestError {}

/** 403 — inactive account, missing permission, or action not allowed. */
export class PermissionDeniedError extends RequestError {}

/** 404 — nothing with that id on your account. */
export class NotFoundError extends RequestError {}

/** 409 — not possible in the order's current state. */
export class ConflictError extends RequestError {}

/** 422 — valid request that cannot be carried out. */
export class UnprocessableError extends RequestError {}

/** 429 — rate limit (120 requests/minute per account) reached. */
export class RateLimitError extends RequestError {
  /** Seconds to wait before retrying, from the Retry-After header. */
  get retryAfter(): number | null {
    const value = this.response.headers.get('Retry-After');

    return value !== null && /^\s*\d+(\.\d+)?\s*$/.test(value) ? Math.trunc(Number(value)) : null;
  }
}

const STATUS_MAP: Record<number, new (message: string, response: ApiResponse) => RequestError> = {
  400: ValidationError,
  401: AuthenticationError,
  403: PermissionDeniedError,
  404: NotFoundError,
  409: ConflictError,
  422: UnprocessableError,
  429: RateLimitError,
};
