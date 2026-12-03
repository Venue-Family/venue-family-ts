export interface VenueFamilyErrorDetails {
  status: number;
  message: string;
  errors?: Record<string, string[]>;
  code?: string;
  retryAfter?: number;
  body?: unknown;
}

export class VenueFamilyError extends Error {
  public readonly status: number;
  public readonly errors?: Record<string, string[]>;
  public readonly code?: string;
  public readonly retryAfter?: number;
  public readonly body?: unknown;

  constructor(details: VenueFamilyErrorDetails) {
    super(details.message);
    this.name = new.target.name;
    this.status = details.status;
    this.errors = details.errors;
    this.code = details.code;
    this.retryAfter = details.retryAfter;
    this.body = details.body;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class UnauthorizedError extends VenueFamilyError {}
export class ForbiddenError extends VenueFamilyError {}
export class NotFoundError extends VenueFamilyError {}
export class ValidationError extends VenueFamilyError {}
export class RateLimitError extends VenueFamilyError {}

function parseRetryAfter(header: string | null): number | undefined {
  if (!header) {
    return undefined;
  }
  const trimmed = header.trim();
  if (/^\d+$/.test(trimmed)) {
    return Number.parseInt(trimmed, 10);
  }
  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate)) {
    return Math.max(0, Math.ceil((parsedDate - Date.now()) / 1000));
  }
  return undefined;
}

export function createApiError(
  status: number,
  statusText: string,
  body: unknown,
  retryAfterHeader: string | null = null
): VenueFamilyError {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  const message =
    (typeof record?.message === 'string' && record.message) ||
    (typeof record?.error === 'string' && record.error) ||
    `Venue Family API Error: ${status} ${statusText}`.trim();

  const rawErrors = record?.errors ?? record?.details;
  const errors =
    rawErrors && typeof rawErrors === 'object' && !Array.isArray(rawErrors)
      ? (rawErrors as Record<string, string[]>)
      : undefined;

  const code = typeof record?.code === 'string' ? record.code : undefined;
  const retryAfter = parseRetryAfter(retryAfterHeader);

  const details: VenueFamilyErrorDetails = {
    status,
    message,
    errors,
    code,
    retryAfter,
    body,
  };

  switch (status) {
    case 401:
      return new UnauthorizedError(details);
    case 403:
      return new ForbiddenError(details);
    case 404:
      return new NotFoundError(details);
    case 422:
      return new ValidationError(details);
    case 429:
      return new RateLimitError(details);
    default:
      return new VenueFamilyError(details);
  }
}
