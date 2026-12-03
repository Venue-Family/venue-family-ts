import {
  applyDateOverrides,
  filterLineupForDate,
  normalizeSocialLinks,
  toPlainText,
} from '../events/index.js';
import type {
  ArtistData,
  ArtistEventData,
  EventDateData,
  LineupEntryData,
  PublicEventData,
  TicketingSummaryData,
} from '../types.js';

export interface SeoOrganizationInfo {
  name: string;
  url?: string;
}

export interface SeoPlaceInfo {
  name: string;
  address?: {
    streetAddress?: string;
    addressLocality?: string;
    addressRegion?: string;
    postalCode?: string;
    addressCountry?: string;
  };
}

export interface BuildEventJsonLdOptions {
  canonicalUrl: string;
  occurrenceUrlBuilder?: (date: EventDateData, event: PublicEventData) => string;
  organizer?: SeoOrganizationInfo;
  defaultLocation?: SeoPlaceInfo;
  defaultImageUrl?: string;
  artistUrlBuilder?: (artistId: number, entry: LineupEntryData) => string | undefined;
  priceCurrency?: string;
}

export interface BuildArtistJsonLdOptions {
  canonicalUrl: string;
  organizationName?: string;
  eventUrlBuilder?: (event: ArtistEventData) => string | undefined;
}

function buildOffer(
  ticketing: TicketingSummaryData | null | undefined,
  url: string,
  defaultCurrency: string = 'USD'
): Record<string, unknown> | undefined {
  if (!ticketing || !ticketing.enabled) {
    return undefined;
  }

  const availability = ticketing.sold_out
    ? 'https://schema.org/SoldOut'
    : ticketing.on_sale
      ? 'https://schema.org/InStock'
      : 'https://schema.org/PreOrder';

  const offerUrl = ticketing.purchase_url ?? ticketing.external_url ?? url;

  if (ticketing.is_free) {
    return {
      '@type': 'Offer',
      price: 0,
      priceCurrency: ticketing.currency || defaultCurrency,
      availability,
      url: offerUrl,
    };
  }

  if (ticketing.price_min !== null && ticketing.price_max !== null && ticketing.price_min !== ticketing.price_max) {
    return {
      '@type': 'AggregateOffer',
      lowPrice: ticketing.price_min,
      highPrice: ticketing.price_max,
      priceCurrency: ticketing.currency || defaultCurrency,
      availability,
      url: offerUrl,
    };
  }

  if (ticketing.price_min !== null) {
    return {
      '@type': 'Offer',
      price: ticketing.price_min,
      priceCurrency: ticketing.currency || defaultCurrency,
      availability,
      url: offerUrl,
    };
  }

  return undefined;
}

function buildLocationNode(
  date: EventDateData | null | undefined,
  defaultLocation?: SeoPlaceInfo
): Record<string, unknown> | undefined {
  const firstLoc = date?.locations?.[0];
  const name = firstLoc?.name || defaultLocation?.name;
  if (!name) {
    return undefined;
  }

  const node: Record<string, unknown> = {
    '@type': 'Place',
    name,
  };

  if (defaultLocation?.address) {
    node.address = {
      '@type': 'PostalAddress',
      ...defaultLocation.address,
    };
  }

  return node;
}

function buildPerformerNodes(
  lineup: readonly LineupEntryData[] | undefined,
  artistUrlBuilder?: (artistId: number, entry: LineupEntryData) => string | undefined
): Array<Record<string, unknown>> {
  if (!lineup || lineup.length === 0) {
    return [];
  }

  return lineup.map((entry) => {
    const url =
      entry.artist_id !== null && artistUrlBuilder
        ? artistUrlBuilder(entry.artist_id, entry)
        : undefined;
    const sameAs = entry.links?.map((l) => l.url).filter((u) => /^https?:\/\//i.test(u));

    return {
      '@type': 'Person',
      name: entry.name,
      ...(url ? { url } : {}),
      ...(entry.image ? { image: entry.image } : {}),
      ...(sameAs && sameAs.length > 0 ? { sameAs } : {}),
    };
  });
}

function buildSingleDateEventNode(
  event: PublicEventData,
  date: EventDateData | null,
  options: BuildEventJsonLdOptions,
  superEventRef?: Record<string, unknown>
): Record<string, unknown> {
  const resolved = applyDateOverrides(event, date);
  const url = date && options.occurrenceUrlBuilder
    ? options.occurrenceUrlBuilder(date, event)
    : options.canonicalUrl;

  const isCancelled = date?.status === 'cancelled' || date?.state === 'cancelled' || event.status === 'cancelled';
  const eventStatus = isCancelled
    ? 'https://schema.org/EventCancelled'
    : 'https://schema.org/EventScheduled';

  const image = resolved.imageUrl || options.defaultImageUrl;
  const description = toPlainText(resolved.description);
  const location = buildLocationNode(date, options.defaultLocation);
  const offers = buildOffer(resolved.ticketing, url, options.priceCurrency ?? 'USD');

  const dateLineup =
    date && date.id !== null && event.lineup
      ? filterLineupForDate(event.lineup, date.id)
      : event.lineup;
  const performers = buildPerformerNodes(dateLineup, options.artistUrlBuilder);

  const node: Record<string, unknown> = {
    '@type': 'Event',
    '@id': `${url}#event`,
    name: resolved.name,
    url,
    eventStatus,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    ...(date?.starts_at ? { startDate: date.starts_at } : date?.date ? { startDate: date.date } : {}),
    ...(date?.ends_at ? { endDate: date.ends_at } : {}),
    ...(description ? { description } : {}),
    ...(image ? { image } : {}),
    ...(location ? { location } : {}),
    ...(options.organizer
      ? {
          organizer: {
            '@type': 'Organization',
            name: options.organizer.name,
            ...(options.organizer.url ? { url: options.organizer.url } : {}),
          },
        }
      : {}),
    ...(performers.length > 0 ? { performer: performers } : {}),
    ...(offers ? { offers } : {}),
    ...(superEventRef ? { superEvent: superEventRef } : {}),
  };

  return node;
}

export function buildEventJsonLd(
  event: PublicEventData,
  options: BuildEventJsonLdOptions
): Record<string, unknown> | Array<Record<string, unknown>> {
  const dates = event.event_dates?.length ? event.event_dates : event.all_dates;

  if (event.recurring && dates.length > 0) {
    const seriesRef = {
      '@type': 'EventSeries',
      '@id': `${options.canonicalUrl}#series`,
      name: event.name,
      url: options.canonicalUrl,
    };

    const seriesImage = event.image_url || options.defaultImageUrl;
    const seriesDescription = toPlainText(event.description);

    const seriesNode: Record<string, unknown> = {
      ...seriesRef,
      ...(seriesDescription ? { description: seriesDescription } : {}),
      ...(seriesImage ? { image: seriesImage } : {}),
      ...(options.organizer
        ? {
            organizer: {
              '@type': 'Organization',
              name: options.organizer.name,
              ...(options.organizer.url ? { url: options.organizer.url } : {}),
            },
          }
        : {}),
    };

    const editionNodes = dates.map((date) =>
      buildSingleDateEventNode(event, date, options, { '@id': `${options.canonicalUrl}#series` })
    );

    return [seriesNode, ...editionNodes];
  }

  return buildSingleDateEventNode(event, event.next_date ?? dates[0] ?? null, options);
}

export function buildArtistJsonLd(
  artist: ArtistData,
  options: BuildArtistJsonLdOptions
): Record<string, unknown> {
  const sameAs = normalizeSocialLinks(artist).map((l) => l.url);
  const description = toPlainText(artist.bio);

  const performerIn =
    artist.events && artist.events.length > 0
      ? artist.events.map((ev) => {
          const evUrl = options.eventUrlBuilder ? options.eventUrlBuilder(ev) : undefined;
          return {
            '@type': 'Event',
            name: ev.name,
            ...(evUrl ? { url: evUrl } : {}),
            ...(ev.next_date?.starts_at ? { startDate: ev.next_date.starts_at } : {}),
          };
        })
      : undefined;

  return {
    '@type': 'Person',
    '@id': `${options.canonicalUrl}#artist`,
    name: artist.artist_name,
    url: options.canonicalUrl,
    ...(description ? { description } : {}),
    ...(artist.profile_image ? { image: artist.profile_image } : {}),
    ...(artist.location
      ? {
          homeLocation: {
            '@type': 'Place',
            name: artist.location,
          },
        }
      : {}),
    ...(options.organizationName
      ? {
          affiliation: {
            '@type': 'Organization',
            name: options.organizationName,
          },
        }
      : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    ...(performerIn ? { performerIn } : {}),
  };
}

export function buildJsonLdGraph(
  nodes: Array<Record<string, unknown> | Array<Record<string, unknown>> | null | undefined>
): { '@context': 'https://schema.org'; '@graph': Array<Record<string, unknown>> } {
  const flat: Array<Record<string, unknown>> = [];
  for (const item of nodes) {
    if (!item) continue;
    if (Array.isArray(item)) {
      flat.push(...item);
    } else {
      flat.push(item);
    }
  }
  return {
    '@context': 'https://schema.org',
    '@graph': flat,
  };
}
