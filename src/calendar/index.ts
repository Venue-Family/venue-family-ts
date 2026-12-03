import { summarizeTicketing, type ResolvedTicketingSummary } from '../tickets/index.js';
import type {
  EventDateData,
  EventFeedEntry,
  LocationStub,
  PublicEventData,
} from '../types.js';
import { isComingSoonEvent, isPrivateEvent, isReservedEvent } from '../types.js';

export type CalendarItemKind = 'public' | 'private' | 'tentative' | 'reserved';

export interface CalendarOccurrenceItem {
  key: string;
  kind: CalendarItemKind;
  eventId: number | null;
  dateId: number | null;
  title: string;
  slug: string | null;
  dateSlug: string | null;
  date: string;
  startsAt: string | null;
  endsAt: string | null;
  holdStartsAt: string | null;
  holdEndsAt: string | null;
  dateType: string | null;
  state: string | null;
  recurring: boolean;
  locations: LocationStub[];
  imageUrl: string | null;
  publicUrl: string | null;
  ticketing: ResolvedTicketingSummary | null;
}

export interface ExpandCalendarOptions {
  /** If true, use load-in/load-out (`times.setup_at`/`cleanup_at`) when available for start/end. */
  useHoldWindow?: boolean;
}

function resolveEventKind(entry: EventFeedEntry): CalendarItemKind {
  if (isReservedEvent(entry)) {
    return 'reserved';
  }
  if (isPrivateEvent(entry)) {
    return 'private';
  }
  if (isComingSoonEvent(entry) || entry.status !== 'published') {
    return 'tentative';
  }
  return 'public';
}

export function expandEventsForCalendar(
  entries: readonly EventFeedEntry[],
  options: ExpandCalendarOptions = {}
): CalendarOccurrenceItem[] {
  const seenKeys = new Set<string>();
  const items: CalendarOccurrenceItem[] = [];

  for (const entry of entries) {
    const kind = resolveEventKind(entry);
    const rawDates: EventDateData[] = [];

    if ('event_dates' in entry && Array.isArray(entry.event_dates) && entry.event_dates.length > 0) {
      rawDates.push(...entry.event_dates);
    } else if (Array.isArray(entry.all_dates) && entry.all_dates.length > 0) {
      rawDates.push(...entry.all_dates);
    } else if (entry.next_date) {
      rawDates.push(entry.next_date);
    }

    for (const date of rawDates) {
      const locKey = (date.locations ?? []).map((l) => l.stub ?? l.id).join(',');
      const dedupeKey =
        date.id !== null
          ? `date:${date.id}`
          : `${kind}:${entry.name}:${date.starts_at ?? date.date}:${locKey}`;

      if (seenKeys.has(dedupeKey)) {
        continue;
      }
      seenKeys.add(dedupeKey);

      const holdStart = date.times?.setup_at ?? date.starts_at;
      const holdEnd = date.times?.cleanup_at ?? date.ends_at;
      const startsAt = options.useHoldWindow ? holdStart : date.starts_at ?? holdStart;
      const endsAt = options.useHoldWindow ? holdEnd : date.ends_at ?? holdEnd;

      const ticketing =
        kind === 'reserved'
          ? null
          : summarizeTicketing(
              date.ticketing ?? entry.ticketing,
              date.links ?? entry.links ?? null
            );

      items.push({
        key: dedupeKey,
        kind,
        eventId: entry.id,
        dateId: date.id,
        title: date.name && kind === 'public' ? date.name : entry.name,
        slug: entry.slug,
        dateSlug: date.slug ?? null,
        date: date.date,
        startsAt,
        endsAt,
        holdStartsAt: holdStart,
        holdEndsAt: holdEnd,
        dateType: date.type ?? null,
        state: date.state ?? null,
        recurring: entry.recurring,
        locations: date.locations ?? [],
        imageUrl: kind === 'public' ? (date.image ?? (entry.image_url || null)) : null,
        publicUrl: kind === 'public' ? (date.public_url ?? date.url ?? null) : null,
        ticketing,
      });
    }
  }

  return items.sort((a, b) => {
    const aKey = a.startsAt ?? a.date;
    const bKey = b.startsAt ?? b.date;
    return aKey.localeCompare(bKey);
  });
}

export interface FullCalendarEventInput {
  id: string;
  title: string;
  start: string;
  end?: string;
  url?: string;
  backgroundColor?: string;
  borderColor?: string;
  textColor?: string;
  extendedProps: {
    kind: CalendarItemKind;
    eventId: number | null;
    dateId: number | null;
    dateType: string | null;
    state: string | null;
    locations: LocationStub[];
    ticketing: ResolvedTicketingSummary | null;
  };
}

export interface FullCalendarPalette {
  backgroundColor?: string;
  borderColor?: string;
  textColor?: string;
}

export function toFullCalendarEvent(
  item: CalendarOccurrenceItem,
  colorResolver?: (item: CalendarOccurrenceItem) => FullCalendarPalette | undefined
): FullCalendarEventInput {
  const colors = colorResolver?.(item) ?? {};
  return {
    id: item.key,
    title: item.title,
    start: item.startsAt ?? item.date,
    ...(item.endsAt ? { end: item.endsAt } : {}),
    ...(item.publicUrl ? { url: item.publicUrl } : {}),
    ...colors,
    extendedProps: {
      kind: item.kind,
      eventId: item.eventId,
      dateId: item.dateId,
      dateType: item.dateType,
      state: item.state,
      locations: item.locations,
      ticketing: item.ticketing,
    },
  };
}

function formatIcsUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return iso.replace(/[-:]/g, '').slice(0, 15);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

export interface AddToCalendarLinksOptions {
  url?: string;
  description?: string;
  locationName?: string;
  uidDomain?: string;
}

export interface AddToCalendarLinks {
  googleCalendarUrl: string;
  icsContent: string;
}

export function buildAddToCalendarLinks(
  event: Pick<PublicEventData, 'id' | 'name' | 'slug' | 'description'>,
  date: EventDateData,
  options: AddToCalendarLinksOptions = {}
): AddToCalendarLinks {
  const title = date.name?.trim() || event.name;
  const startIso = date.starts_at ?? `${date.date}T00:00:00Z`;
  const endIso = date.ends_at ?? startIso;
  const startCompact = formatIcsUtc(startIso);
  const endCompact = formatIcsUtc(endIso);

  const location =
    options.locationName ??
    (date.locations ?? [])
      .map((l) => l.name)
      .filter(Boolean)
      .join(', ');
  const description = options.description ?? date.description ?? event.description ?? '';
  const url = options.url ?? date.public_url ?? date.url ?? '';

  const gcalParams = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${startCompact}/${endCompact}`,
  });
  if (description) gcalParams.set('details', description);
  if (location) gcalParams.set('location', location);

  const googleCalendarUrl = `https://calendar.google.com/calendar/render?${gcalParams.toString()}`;

  const uidDomain = options.uidDomain ?? 'venuefamily.com';
  const uid = `event-${event.id}-date-${date.id ?? date.date}@${uidDomain}`;
  const dtstamp = formatIcsUtc(new Date().toISOString());

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Venue Family//SDK//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtstamp}`,
    `DTSTART:${startCompact}`,
    `DTEND:${endCompact}`,
    `SUMMARY:${escapeIcsText(title)}`,
  ];

  if (description) lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
  if (location) lines.push(`LOCATION:${escapeIcsText(location)}`);
  if (url) lines.push(`URL:${url}`);

  lines.push('END:VEVENT', 'END:VCALENDAR');

  return {
    googleCalendarUrl,
    icsContent: `${lines.join('\r\n')}\r\n`,
  };
}
