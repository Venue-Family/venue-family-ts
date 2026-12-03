import type {
  FormPageChangedEmbedEvent,
  FormSubmittedEmbedEvent,
  ProfileUpdatedEmbedEvent,
  ScrollToErrorEmbedEvent,
  TicketPurchaseCompleteEmbedEvent,
  VenueFamilyEmbedEvent,
} from './types.js';

const DEFAULT_MARGIN = 24;

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Compute an HMAC-SHA256 signature header (`sha256=<hex>`) using Web Crypto.
 *
 * Venue Family sends NO outbound webhooks; this helper is primarily for
 * signing conversion tracking postbacks sent to `POST /api/track/conversion`
 * (`X-VF-Signature`).
 */
export async function signPayload(payload: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signatureBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  const hexHash = Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return `sha256=${hexHash}`;
}

/**
 * Constant-time HMAC-SHA256 verification (`sha256=<hex>` or bare `<hex>`).
 * Works in Node.js, Deno, Bun, and Web standard runtimes.
 */
export async function verifySignature(
  payload: string,
  signatureHeader: string,
  secret: string
): Promise<boolean> {
  if (!signatureHeader || !secret) {
    return false;
  }

  const expectedPrefix = 'sha256=';
  const provided = (
    signatureHeader.startsWith(expectedPrefix)
      ? signatureHeader.slice(expectedPrefix.length)
      : signatureHeader
  ).toLowerCase();

  const expected = (await signPayload(payload, secret)).slice(expectedPrefix.length);

  return constantTimeEquals(expected, provided);
}

/** @deprecated Venue Family sends no outbound webhooks; use `verifySignature`. */
export const verifyWebhookSignature = verifySignature;

export interface EmbedListenerOptions {
  allowedOrigin?: string;
  margin?: number;
  onResize?: (height: number) => void;
  onTicketPurchase?: (event: TicketPurchaseCompleteEmbedEvent) => void;
  onFormSubmitted?: (event: FormSubmittedEmbedEvent) => void;
  onFormPageChanged?: (event: FormPageChangedEmbedEvent) => void;
  onScrollToError?: (event: ScrollToErrorEmbedEvent) => void;
  onProfileUpdated?: (event: ProfileUpdatedEmbedEvent) => void;
  onEvent?: (event: VenueFamilyEmbedEvent) => void;
}

function scrollPageTo(top: number): void {
  const calm =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({
    top: Math.max(0, Math.round(top)),
    behavior: calm ? 'auto' : 'smooth',
  });
}

/**
 * Attach an iframe auto-resize, scroll-coordination, and event listener matching
 * `resources/embed/host-listener.js` and `EmbedCatalog::messages()`.
 *
 * Strictly isolates messages to the target iframe (`event.source === frame.contentWindow`)
 * so multiple embeds on the same page never cross-talk.
 */
export function attachEmbedListener(
  iframe: HTMLIFrameElement | string,
  options: EmbedListenerOptions = {}
): () => void {
  const allowedOrigin = options.allowedOrigin ?? 'https://venuefamily.com';
  const margin = options.margin ?? DEFAULT_MARGIN;

  const handler = (event: MessageEvent) => {
    if (allowedOrigin !== '*' && event.origin !== allowedOrigin) {
      return;
    }

    const frameEl =
      typeof iframe === 'string'
        ? (document.getElementById(iframe) as HTMLIFrameElement | null)
        : iframe;

    if (!frameEl || !frameEl.contentWindow || event.source !== frameEl.contentWindow) {
      return;
    }

    const data = event.data as VenueFamilyEmbedEvent;
    if (!data || typeof data !== 'object' || !('type' in data)) {
      return;
    }

    const onScreen = frameEl.getBoundingClientRect().top;
    const frameTop = onScreen + window.scrollY;

    switch (data.type) {
      case 'resize':
        if (typeof data.height === 'number') {
          frameEl.style.height = `${data.height}px`;
          options.onResize?.(data.height);
        }
        break;

      case 'scroll-into-view':
        if (typeof data.top === 'number') {
          scrollPageTo(frameTop + data.top - margin);
        }
        break;

      case 'scroll-to-error':
        if (typeof data.top === 'number' && typeof data.bottom === 'number') {
          scrollPageTo(frameTop + (data.top + data.bottom) / 2 - window.innerHeight / 2);
        } else {
          scrollPageTo(frameTop - margin);
        }
        options.onScrollToError?.(data);
        break;

      case 'form-page-changed':
        if (typeof data.top === 'number' && onScreen + data.top < 0) {
          scrollPageTo(frameTop + data.top - margin);
        }
        options.onFormPageChanged?.(data);
        break;

      case 'form-submitted':
        if (typeof data.top === 'number' && onScreen + data.top < 0) {
          scrollPageTo(frameTop + data.top - margin);
        }
        options.onFormSubmitted?.(data);
        break;

      case 'ticket-purchase-complete':
        options.onTicketPurchase?.(data);
        break;

      case 'profile-updated':
        options.onProfileUpdated?.(data);
        break;
    }

    options.onEvent?.(data);
  };

  window.addEventListener('message', handler);

  return () => {
    window.removeEventListener('message', handler);
  };
}
