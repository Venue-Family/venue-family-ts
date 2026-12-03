import type {
  ArtistData,
  EventDateData,
  EventFeedEntry,
  EventLinkData,
  EventOccurrenceData,
  EventSpaceData,
  LineupEntryData,
  MediaData,
  PublicEventData,
  ScheduleItemData,
  TagData,
  TagGroupMap,
  TicketingSummaryData,
} from '../types.js';
import { isPrivateEvent, isReservedEvent } from '../types.js';

const NON_EDITION_TYPES = new Set(['rehearsal', 'setup', 'cleanup']);

export function isEditionDate(date: Pick<EventDateData, 'type'>): boolean {
  if (!date.type) {
    return true;
  }
  return !NON_EDITION_TYPES.has(date.type.toLowerCase());
}

export function filterEditionDates<T extends Pick<EventDateData, 'type'>>(dates: readonly T[]): T[] {
  return dates.filter(isEditionDate);
}

function dateTimestamp(date: EventDateData): number {
  const iso = date.ends_at ?? date.starts_at ?? (date.date ? `${date.date}T23:59:59Z` : null);
  if (!iso) {
    return Number.NaN;
  }
  return Date.parse(iso);
}

export function resolveActiveOccurrence(
  event: Pick<PublicEventData, 'next_date' | 'all_dates' | 'event_dates'>,
  now: Date = new Date()
): EventDateData | null {
  const candidates = event.event_dates?.length ? event.event_dates : event.all_dates;
  const nowMs = now.getTime();

  if (event.next_date) {
    const matched =
      event.next_date.id != null
        ? candidates.find((d) => d.id === event.next_date?.id)
        : undefined;
    const nextCandidate = matched ?? event.next_date;
    const ts = dateTimestamp(nextCandidate);
    if (Number.isNaN(ts) || ts >= nowMs) {
      return nextCandidate;
    }
  }

  if (!candidates || candidates.length === 0) {
    return event.next_date ?? null;
  }

  const sortedAsc = [...candidates].sort((a, b) => dateTimestamp(a) - dateTimestamp(b));
  const upcoming = sortedAsc.find((d) => {
    const ts = dateTimestamp(d);
    return !Number.isNaN(ts) && ts >= nowMs;
  });

  if (upcoming) {
    return upcoming;
  }

  return sortedAsc[sortedAsc.length - 1] ?? null;
}

export interface ResolvedEventView {
  name: string;
  subtitle: string | null;
  description: string | null;
  imageUrl: string;
  images: MediaData[];
  links: EventLinkData[];
  ticketing: TicketingSummaryData;
  schedule: ScheduleItemData[];
  spaces: EventSpaceData[];
  occurrence: EventDateData | null;
}

export function selectMediaBySlot(
  images: readonly MediaData[] | undefined | null,
  slot: string = 'banner'
): MediaData | null {
  if (!images || images.length === 0) {
    return null;
  }

  const direct = images
    .filter((img) => img.slot === slot || img.slots?.some((s) => s.slot === slot))
    .sort((a, b) => {
      const aOrder = a.slots?.find((s) => s.slot === slot)?.sort_order ?? Number.MAX_SAFE_INTEGER;
      const bOrder = b.slots?.find((s) => s.slot === slot)?.sort_order ?? Number.MAX_SAFE_INTEGER;
      return aOrder - bOrder;
    });

  if (direct.length > 0 && direct[0].url) {
    return direct[0];
  }

  const primary = images.find((img) => img.primary && img.url);
  if (primary) {
    return primary;
  }

  return images.find((img) => Boolean(img.url)) ?? images[0] ?? null;
}

export function applyDateOverrides(
  event: PublicEventData,
  occurrence?: EventDateData | EventOccurrenceData | null
): ResolvedEventView {
  const active = occurrence ?? resolveActiveOccurrence(event);

  const dateImages = active?.images && active.images.length > 0 ? active.images : [];
  const images = dateImages.length > 0 ? dateImages : event.images ?? [];

  const imageUrl =
    (active?.image && active.image.trim() !== '' ? active.image : null) ??
    selectMediaBySlot(dateImages, 'banner')?.url ??
    (event.image_url && event.image_url.trim() !== '' ? event.image_url : null) ??
    selectMediaBySlot(event.images, 'banner')?.url ??
    '';

  const links =
    active?.links && active.links.length > 0 ? active.links : event.links ?? [];

  return {
    name: active?.name && active.name.trim() !== '' ? active.name : event.name,
    subtitle:
      active?.subtitle && active.subtitle.trim() !== ''
        ? active.subtitle
        : event.subtitle ?? null,
    description:
      active?.description && active.description.trim() !== ''
        ? active.description
        : event.description ?? null,
    imageUrl,
    images,
    links,
    ticketing: active?.ticketing ?? event.ticketing,
    schedule: active?.schedule ?? [],
    spaces: active?.spaces && active.spaces.length > 0 ? active.spaces : event.spaces ?? [],
    occurrence: active,
  };
}

export function filterLineupForDate(
  lineup: readonly LineupEntryData[] | undefined | null,
  dateId: number
): LineupEntryData[] {
  if (!lineup || lineup.length === 0) {
    return [];
  }
  return lineup.filter((entry) => entry.date_ids.includes(dateId));
}

export function flattenTags(tags: TagGroupMap | undefined | null): TagData[] {
  if (!tags || typeof tags !== 'object') {
    return [];
  }
  const seen = new Set<string>();
  const result: TagData[] = [];
  for (const groupTags of Object.values(tags)) {
    if (!Array.isArray(groupTags)) {
      continue;
    }
    for (const tag of groupTags) {
      if (!seen.has(tag.slug)) {
        seen.add(tag.slug);
        result.push(tag);
      }
    }
  }
  return result;
}

export interface EventDatesSummary {
  next: EventDateData | null;
  additionalCount: number;
  upcomingCount: number;
  totalCount: number;
}

export function summarizeEventDates(
  event: Pick<PublicEventData, 'next_date' | 'all_dates' | 'event_dates'>,
  options: { now?: Date; editionsOnly?: boolean } = {}
): EventDatesSummary {
  const now = options.now ?? new Date();
  const rawDates = event.event_dates?.length ? event.event_dates : event.all_dates;
  const dates = options.editionsOnly ? filterEditionDates(rawDates) : rawDates;
  const nowMs = now.getTime();
  const upcomingDates = dates.filter((d) => {
    const ts = dateTimestamp(d);
    return !Number.isNaN(ts) && ts >= nowMs;
  });

  const next = resolveActiveOccurrence(
    { next_date: event.next_date, all_dates: dates, event_dates: dates },
    now
  );

  const upcomingCount = upcomingDates.length;
  return {
    next,
    additionalCount: Math.max(0, upcomingCount - (next ? 1 : 0)),
    upcomingCount,
    totalCount: dates.length,
  };
}

export interface WeekdayGroup<T extends EventFeedEntry = PublicEventData> {
  weekday: string;
  weekdayIndex: number;
  events: T[];
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function resolveWeekday(date: EventDateData, timeZone?: string): { weekday: string; index: number } | null {
  const iso = date.starts_at ?? (date.date ? `${date.date}T12:00:00Z` : null);
  if (!iso) {
    return null;
  }
  const tz = timeZone ?? date.times?.time_zone ?? 'UTC';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return null;
  }
  try {
    const name = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: tz }).format(d);
    const index = WEEKDAY_NAMES.indexOf(name);
    if (index >= 0) {
      return { weekday: name, index };
    }
  } catch {
    // Fallback if invalid timezone string
  }
  const utcDay = d.getUTCDay();
  return { weekday: WEEKDAY_NAMES[utcDay] ?? 'Sunday', index: utcDay };
}

export function groupRecurringByWeekday<T extends EventFeedEntry>(
  events: readonly T[],
  options: { timeZone?: string; editionsOnly?: boolean } = {}
): Array<WeekdayGroup<T>> {
  const groups = new Map<number, WeekdayGroup<T>>();

  for (const event of events) {
    if (isReservedEvent(event) || isPrivateEvent(event)) {
      continue;
    }
    const candidates = options.editionsOnly
      ? filterEditionDates(event.all_dates ?? [])
      : event.all_dates ?? [];
    const targetDate = event.next_date ?? candidates[0] ?? null;
    if (!targetDate) {
      continue;
    }
    const info = resolveWeekday(targetDate, options.timeZone);
    if (!info) {
      continue;
    }
    const existing = groups.get(info.index);
    if (existing) {
      existing.events.push(event);
    } else {
      groups.set(info.index, {
        weekday: info.weekday,
        weekdayIndex: info.index,
        events: [event],
      });
    }
  }

  return Array.from(groups.values()).sort((a, b) => a.weekdayIndex - b.weekdayIndex);
}

export function windowArchiveDates<T extends EventDateData>(
  dates: readonly T[],
  limit: number = 10
): T[] {
  if (limit <= 0) {
    return [];
  }
  return [...dates]
    .sort((a, b) => dateTimestamp(b) - dateTimestamp(a))
    .slice(0, limit);
}

/**
 * Clean dirty WYSIWYG HTML (`\<span>`, `<span style="...">`) and malformed
 * nested CommonMark asterisk runs (`****A**B**`) emitted by rich-text pastes.
 */
export function cleanDescription(raw: string | null | undefined): string {
  if (!raw) {
    return '';
  }

  let text = raw.replace(/\r\n?/g, '\n');

  // Unescape backslash-escaped HTML tags such as \<span> or \</span>
  text = text.replace(/\\(<\/?[a-zA-Z][^>]*>)/g, '$1');

  // Unwrap inline <span> wrappers while preserving their inner content
  text = text.replace(/<\/?span\b[^>]*>/gi, '');

  // Collapse malformed quadruple/triple asterisk openers left by pasted bold spans:
  // e.g. "****Label:** Value**" -> "**Label:** Value"
  text = text.replace(/\*{4}([^*\n]+?)\*{2}([^*\n]*?)\*{2}/g, '**$1**$2');
  text = text.replace(/\*{3,}(?=\S)/g, '**');
  text = text.replace(/(?<=\S)\*{3,}/g, '**');

  // Collapse empty bold pairs "** **"
  text = text.replace(/\*\*\s+\*\*/g, ' ');

  return text.trim();
}

const ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

export function toPlainText(raw: string | null | undefined): string {
  const cleaned = cleanDescription(raw);
  if (!cleaned) {
    return '';
  }

  return cleaned
    // Block breaks before stripping tags
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    // Markdown links & images: [label](url) / ![alt](url) -> label / alt
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // Markdown headings, blockquotes, list markers, emphasis, inline code
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/(`{1,3})([^`]*?)\1/g, '$2')
    .replace(/(\*\*|__|\*|_)(.*?)\1/g, '$2')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (m) => ENTITY_MAP[m] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

export interface NormalizedSocialLink {
  name: string;
  url: string;
  platform: 'website' | 'instagram' | 'twitter' | 'facebook' | 'youtube' | 'tiktok' | 'other';
}

function sanitizeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const withScheme =
    /^https?:\/\//i.test(trimmed) || trimmed.includes(':')
      ? trimmed
      : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function detectPlatform(url: string): NormalizedSocialLink['platform'] {
  const lower = url.toLowerCase();
  if (lower.includes('instagram.com')) return 'instagram';
  if (lower.includes('twitter.com') || lower.includes('x.com')) return 'twitter';
  if (lower.includes('facebook.com')) return 'facebook';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
  if (lower.includes('tiktok.com')) return 'tiktok';
  return 'website';
}

export function normalizeSocialLinks(
  artist: Pick<ArtistData, 'website' | 'social_media' | 'links'>
): NormalizedSocialLink[] {
  const seen = new Set<string>();
  const result: NormalizedSocialLink[] = [];

  const pushUrl = (rawUrl: string | null | undefined, label?: string | null) => {
    if (!rawUrl) {
      return;
    }
    const safe = sanitizeHttpUrl(rawUrl);
    if (!safe) {
      return;
    }
    const key = safe.replace(/\/+$/, '').toLowerCase();
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    const platform = detectPlatform(safe);
    result.push({
      name: label?.trim() || platform,
      url: safe,
      platform,
    });
  };

  if (artist.website) {
    pushUrl(artist.website, 'Website');
  }

  if (artist.social_media && typeof artist.social_media === 'object') {
    for (const [platform, value] of Object.entries(artist.social_media)) {
      if (!value) continue;
      const handle = value.trim().replace(/^@+/, '');
      if (/^https?:\/\//i.test(value)) {
        pushUrl(value, platform);
      } else if (platform === 'instagram') {
        pushUrl(`https://instagram.com/${handle}`, 'Instagram');
      } else if (platform === 'twitter' || platform === 'x') {
        pushUrl(`https://x.com/${handle}`, 'X');
      } else {
        pushUrl(value, platform);
      }
    }
  }

  for (const link of artist.links ?? []) {
    pushUrl(link.url, link.name ?? link.label ?? undefined);
  }

  return result;
}
