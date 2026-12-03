import type {
  EventDateData,
  EventDateTicketingData,
  EventLinkData,
  PublicEventData,
  TicketingSummaryData,
} from '../types.js';

export interface ResolvedTicketingSummary {
  enabled: boolean;
  provider: 'venue' | 'eventbrite' | null;
  buyable: boolean;
  soldOut: boolean;
  onSale: boolean;
  isFree: boolean;
  isByDonation: boolean;
  isSlidingScale: boolean;
  hasPassTickets: boolean;
  hasAssignedSeating: boolean;
  purchaseUrl: string | null;
  ctaKind: 'venue' | 'embed' | 'external' | 'link' | 'none';
  priceLabel: string;
  minPrice: number | null;
  maxPrice: number | null;
  currency: string;
}

export interface PriceFormatOptions {
  freeLabel?: string;
  byDonationLabel?: string;
  slidingScalePrefix?: string;
  fromPrefix?: string;
  currencySymbol?: string;
  preferEmbed?: boolean;
}

function formatMoney(amount: number, symbol: string = '$'): string {
  const rounded = Math.round(amount * 100) / 100;
  return Number.isInteger(rounded) ? `${symbol}${rounded}` : `${symbol}${rounded.toFixed(2)}`;
}

export function resolveTicketing(
  event: Pick<PublicEventData, 'ticketing'>,
  occurrence?: Pick<EventDateData, 'ticketing'> | null
): TicketingSummaryData | EventDateTicketingData {
  if (occurrence?.ticketing) {
    return occurrence.ticketing;
  }
  return event.ticketing;
}

export function formatPriceRange(
  ticketing: TicketingSummaryData | null | undefined,
  options: PriceFormatOptions = {}
): string {
  if (!ticketing) {
    return '';
  }

  const symbol = options.currencySymbol ?? '$';
  const freeLabel = options.freeLabel ?? 'Free';
  const byDonationLabel = options.byDonationLabel ?? 'By Donation';
  const slidingPrefix = options.slidingScalePrefix ?? 'Sliding Scale';
  const fromPrefix = options.fromPrefix ?? 'From ';

  if (!ticketing.enabled) {
    return ticketing.price_info ?? '';
  }

  if (ticketing.is_by_donation) {
    return byDonationLabel;
  }

  if (ticketing.is_free) {
    return freeLabel;
  }

  if (ticketing.is_sliding_scale) {
    const floor = ticketing.sliding_scale_min_price ?? ticketing.price_min;
    if (floor !== null && floor !== undefined) {
      return `${slidingPrefix} (${formatMoney(floor, symbol)}+)`;
    }
    return slidingPrefix;
  }

  const min = ticketing.price_min;
  const max = ticketing.price_max;

  if (min === null && max === null) {
    return ticketing.price_info ?? '';
  }
  if (min !== null && max === null) {
    return `${fromPrefix}${formatMoney(min, symbol)}`;
  }
  if (min !== null && max !== null) {
    if (min === max) {
      return formatMoney(min, symbol);
    }
    return `${formatMoney(min, symbol)}–${formatMoney(max, symbol)}`;
  }

  return '';
}

function findTicketLink(links?: readonly EventLinkData[] | null): string | null {
  if (!links || links.length === 0) {
    return null;
  }
  const matched = links.find((l) => {
    const label = `${l.name ?? ''} ${l.label ?? ''}`.toLowerCase();
    return label.includes('ticket') || label.includes('register') || label.includes('rsvp');
  });
  return matched?.url ?? null;
}

export function summarizeTicketing(
  ticketing: TicketingSummaryData | null | undefined,
  links?: readonly EventLinkData[] | null,
  options: PriceFormatOptions = {}
): ResolvedTicketingSummary {
  if (!ticketing) {
    return {
      enabled: false,
      provider: null,
      buyable: false,
      soldOut: false,
      onSale: false,
      isFree: false,
      isByDonation: false,
      isSlidingScale: false,
      hasPassTickets: false,
      hasAssignedSeating: false,
      purchaseUrl: null,
      ctaKind: 'none',
      priceLabel: '',
      minPrice: null,
      maxPrice: null,
      currency: 'USD',
    };
  }

  let purchaseUrl: string | null = null;
  let ctaKind: ResolvedTicketingSummary['ctaKind'] = 'none';

  if (options.preferEmbed && ticketing.embed_purchase_url) {
    purchaseUrl = ticketing.embed_purchase_url;
    ctaKind = 'embed';
  } else if (ticketing.purchase_url) {
    purchaseUrl = ticketing.purchase_url;
    ctaKind = 'venue';
  } else if (ticketing.embed_purchase_url) {
    purchaseUrl = ticketing.embed_purchase_url;
    ctaKind = 'embed';
  } else if (ticketing.external_url) {
    purchaseUrl = ticketing.external_url;
    ctaKind = 'external';
  } else {
    const fallback = findTicketLink(links);
    if (fallback) {
      purchaseUrl = fallback;
      ctaKind = 'link';
    }
  }

  const buyable =
    ticketing.enabled && ticketing.on_sale && !ticketing.sold_out && Boolean(purchaseUrl);

  return {
    enabled: ticketing.enabled,
    provider: ticketing.provider,
    buyable,
    soldOut: ticketing.sold_out,
    onSale: ticketing.on_sale,
    isFree: ticketing.is_free,
    isByDonation: ticketing.is_by_donation,
    isSlidingScale: ticketing.is_sliding_scale,
    hasPassTickets: ticketing.has_pass_tickets,
    hasAssignedSeating: ticketing.has_assigned_seating,
    purchaseUrl,
    ctaKind,
    priceLabel: formatPriceRange(ticketing, options),
    minPrice: ticketing.price_min,
    maxPrice: ticketing.price_max,
    currency: ticketing.currency,
  };
}

export function getPassDates(
  event: Pick<PublicEventData, 'all_dates' | 'event_dates'>,
  ticketing: EventDateTicketingData | TicketingSummaryData | null | undefined
): EventDateData[] {
  if (!ticketing || !('ticket_types' in ticketing) || !Array.isArray(ticketing.ticket_types)) {
    return [];
  }

  const dateIds = new Set<number>();
  for (const type of ticketing.ticket_types) {
    if (type.is_pass) {
      for (const id of type.date_ids ?? []) {
        dateIds.add(id);
      }
    }
  }

  if (dateIds.size === 0) {
    return [];
  }

  const allDates = event.event_dates?.length ? event.event_dates : event.all_dates;
  return allDates.filter((d) => d.id !== null && dateIds.has(d.id));
}
