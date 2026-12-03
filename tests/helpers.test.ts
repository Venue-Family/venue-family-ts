import { describe, expect, it } from 'vitest';
import {
  applyDateOverrides,
  cleanDescription,
  filterEditionDates,
  filterLineupForDate,
  flattenTags,
  groupRecurringByWeekday,
  isEditionDate,
  normalizeSocialLinks,
  resolveActiveOccurrence,
  selectMediaBySlot,
  summarizeEventDates,
  toPlainText,
  windowArchiveDates,
} from '../src/events/index.js';
import {
  formatPriceRange,
  getPassDates,
  resolveTicketing,
  summarizeTicketing,
} from '../src/tickets/index.js';
import { buildArtistJsonLd, buildEventJsonLd, buildJsonLdGraph } from '../src/seo/index.js';
import {
  buildAddToCalendarLinks,
  expandEventsForCalendar,
  toFullCalendarEvent,
} from '../src/calendar/index.js';
import type { ArtistData, EventDateData, PublicEventData, TicketingSummaryData } from '../src/types.js';

function baseTicketing(overrides: Partial<TicketingSummaryData> = {}): TicketingSummaryData {
  return {
    enabled: false,
    provider: null,
    sold_out: false,
    is_free: false,
    currency: 'USD',
    price_min: null,
    price_max: null,
    fees_included_by_default: false,
    has_assigned_seating: false,
    has_pass_tickets: false,
    is_sliding_scale: false,
    is_by_donation: false,
    sliding_scale_min_price: null,
    on_sale: false,
    sales_start_at: null,
    sales_end_at: null,
    purchase_url: null,
    embed_purchase_url: null,
    external_url: null,
    waiver_form_url: null,
    embed_waiver_form_url: null,
    price_info: null,
    direct_contact: null,
    ...overrides,
  };
}

function makeDate(overrides: Partial<EventDateData> = {}): EventDateData {
  return {
    id: 1,
    date: '2026-12-31',
    date_formatted: 'December 31, 2026',
    starts_at: '2026-12-31T20:00:00-08:00',
    ends_at: '2027-01-01T01:00:00-08:00',
    event_start: '20:00',
    event_end: '01:00',
    rental_start: '18:00',
    rental_end: '02:00',
    times: {
      setup: '18:00',
      setup_at: '2026-12-31T18:00:00-08:00',
      event_start: '20:00',
      event_start_at: '2026-12-31T20:00:00-08:00',
      event_end: '01:00',
      event_end_at: '2027-01-01T01:00:00-08:00',
      cleanup: '02:00',
      cleanup_at: '2027-01-01T02:00:00-08:00',
      time_zone: 'America/Los_Angeles',
    },
    phases: [],
    type: 'event',
    status: 'published',
    locations: [{ id: 10, name: 'Main Stage', stub: 'main-stage' }],
    ...overrides,
  };
}

function makeEvent(overrides: Partial<PublicEventData> = {}): PublicEventData {
  const next = makeDate();
  return {
    id: 100,
    name: 'NYE Celebration',
    slug: 'nye',
    subtitle: 'Series Subtitle',
    type: 'concert',
    booking_type: 'managed',
    age_restriction: '21+',
    status: 'published',
    recurring: false,
    private: false,
    reserved: false,
    next_date: next,
    all_dates: [next],
    image_url: 'https://cdn.test/series.jpg',
    images: [],
    media: [],
    links: [{ name: 'Website', url: 'https://series.test' }],
    tickets_info: null,
    ticketing: baseTicketing(),
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-10-01T00:00:00Z',
    performers: [],
    tags: { genre: [{ name: 'Music', slug: 'music' }], general: [{ name: 'Music', slug: 'music' }, { name: 'Dance', slug: 'dance' }] },
    description: 'Series description',
    ...overrides,
  };
}

describe('@venue-family/sdk/events helpers', () => {
  it('filters edition dates vs internal rehearsal/setup/cleanup sessions', () => {
    const dates = [
      makeDate({ id: 1, type: 'event' }),
      makeDate({ id: 2, type: null }),
      makeDate({ id: 3, type: 'rehearsal' }),
      makeDate({ id: 4, type: 'setup' }),
      makeDate({ id: 5, type: 'cleanup' }),
    ];

    expect(isEditionDate(dates[0])).toBe(true);
    expect(isEditionDate(dates[1])).toBe(true);
    expect(isEditionDate(dates[2])).toBe(false);
    expect(filterEditionDates(dates).map((d) => d.id)).toEqual([1, 2]);
  });

  it('resolves active occurrence, applies date overrides, selects media by slot, and filters lineup', () => {
    const past = makeDate({ id: 10, date: '2026-09-01', starts_at: '2026-09-01T19:00:00-07:00', ends_at: '2026-09-01T21:00:00-07:00' });
    const next = makeDate({
      id: 11,
      name: 'NYE 2026: Masquerade',
      subtitle: 'Edition Subtitle',
      description: 'Edition copy',
      image: 'https://cdn.test/edition.jpg',
      links: [{ name: 'Edition Link', url: 'https://edition.test' }],
      images: [
        { id: 1, name: 'page.jpg', url: 'https://cdn.test/page.jpg', type: 'image', primary: false, slot: 'page', slots: [{ name: 'page', slot: 'page', sort_order: 1 }] },
        { id: 2, name: 'banner.jpg', url: 'https://cdn.test/banner.jpg', type: 'image', primary: true, slot: 'banner', slots: [{ name: 'banner', slot: 'banner', sort_order: 1 }] },
      ],
    });

    const event = makeEvent({
      next_date: next,
      all_dates: [past, next],
      lineup: [
        { id: 1, artist_id: 5, name: 'Act A', description: null, image: null, links: [], billing: 'headliner', date_ids: [11] },
        { id: 2, artist_id: null, name: 'Act B', description: null, image: null, links: [], billing: 'opener', date_ids: [10] },
      ],
    });

    const active = resolveActiveOccurrence(event, new Date('2026-10-01T12:00:00Z'));
    expect(active?.id).toBe(11);

    const view = applyDateOverrides(event, active);
    expect(view.name).toBe('NYE 2026: Masquerade');
    expect(view.subtitle).toBe('Edition Subtitle');
    expect(view.imageUrl).toBe('https://cdn.test/edition.jpg');
    expect(view.links[0].url).toBe('https://edition.test');
    expect(selectMediaBySlot(view.images, 'banner')?.id).toBe(2);
    expect(filterLineupForDate(event.lineup, 11).map((a) => a.name)).toEqual(['Act A']);
    expect(flattenTags(event.tags).map((t) => t.slug)).toEqual(['music', 'dance']);
    expect(summarizeEventDates(event, { now: new Date('2026-10-01T12:00:00Z') })).toMatchObject({
      upcomingCount: 1,
      additionalCount: 0,
      totalCount: 2,
    });
    expect(windowArchiveDates([past, next], 1).map((d) => d.id)).toEqual([11]);
  });

  it('groups recurring events by weekday in venue timezone', () => {
    // 2026-12-03 is Thursday in America/Los_Angeles
    const thurs = makeEvent({
      id: 1,
      recurring: true,
      next_date: makeDate({ date: '2026-12-03', starts_at: '2026-12-03T19:00:00-08:00', ends_at: '2026-12-03T21:00:00-08:00' }),
    });
    const groups = groupRecurringByWeekday([thurs]);
    expect(groups).toHaveLength(1);
    expect(groups[0].weekday).toBe('Thursday');
  });

  it('cleans dirty WYSIWYG HTML/Markdown and safely normalizes social links', () => {
    const dirty = '\\<span style="color: red;">****Doors:** 7pm** &amp; [Tickets](https://tix.test)\\</span>';
    expect(cleanDescription(dirty)).toBe('**Doors:** 7pm &amp; [Tickets](https://tix.test)');
    expect(toPlainText(dirty)).toBe('Doors: 7pm & Tickets');

    const artist: Pick<ArtistData, 'website' | 'social_media' | 'links'> = {
      website: 'example.com',
      social_media: { instagram: '@dj_sonic', twitter: 'djsonic' },
      links: [
        { name: 'Bad XSS', url: 'javascript:alert(1)' },
        { name: 'Bandcamp', url: 'https://djsonic.bandcamp.com' },
      ],
    };

    const normalized = normalizeSocialLinks(artist);
    expect(normalized.map((l) => l.url)).toEqual([
      'https://example.com/',
      'https://instagram.com/dj_sonic',
      'https://x.com/djsonic',
      'https://djsonic.bandcamp.com/',
    ]);
  });
});

describe('@venue-family/sdk/tickets helpers', () => {
  it('resolves ticketing, formats prices (free, donation, sliding scale, range), and resolves pass dates', () => {
    expect(formatPriceRange(baseTicketing({ enabled: true, is_free: true }))).toBe('Free');
    expect(formatPriceRange(baseTicketing({ enabled: true, is_by_donation: true, is_sliding_scale: true, sliding_scale_min_price: 0 }))).toBe('By Donation');
    expect(formatPriceRange(baseTicketing({ enabled: true, is_sliding_scale: true, sliding_scale_min_price: 15 }))).toBe('Sliding Scale ($15+)');
    expect(formatPriceRange(baseTicketing({ enabled: true, price_min: 15, price_max: 40 }))).toBe('$15–$40');
    expect(formatPriceRange(baseTicketing({ enabled: false, price_info: '$10 door' }))).toBe('$10 door');

    const d1 = makeDate({ id: 201 });
    const d2 = makeDate({ id: 202 });
    const event = makeEvent({ all_dates: [d1, d2] });
    const dateTicketing = {
      ...baseTicketing({
        enabled: true,
        provider: 'venue',
        on_sale: true,
        purchase_url: 'https://venuefamily.com/events/nye/tickets',
        has_pass_tickets: true,
        price_min: 50,
        price_max: 50,
      }),
      ticket_types: [
        {
          id: 'pass',
          name: 'Weekend Pass',
          description: null,
          pricing_mode: 'fixed' as const,
          price: 50,
          base_price: 50,
          fees_included: false,
          estimated_fee: 0,
          min_price: null,
          max_price: null,
          preset_amounts: [],
          seating_mode: 'general',
          is_pass: true,
          pass_dates_count: 2,
          allows_late_join: false,
          date_ids: [201, 202],
          available: 20,
          sold_out: false,
          on_sale: true,
          sales_start_at: null,
          sales_end_at: null,
          sales_refusal: null,
        },
      ],
    };

    const resolved = resolveTicketing(event, makeDate({ ticketing: dateTicketing }));
    const summary = summarizeTicketing(resolved);
    expect(summary.buyable).toBe(true);
    expect(summary.ctaKind).toBe('venue');
    expect(summary.priceLabel).toBe('$50');
    expect(getPassDates(event, resolved).map((d) => d.id)).toEqual([201, 202]);
  });
});

describe('@venue-family/sdk/seo & /calendar helpers', () => {
  it('builds EventSeries + cancelled Event JSON-LD and Artist JSON-LD graphs', () => {
    const recurringEvent = makeEvent({
      recurring: true,
      all_dates: [
        makeDate({ id: 1, slug: 'jan', status: 'published' }),
        makeDate({ id: 2, slug: 'feb', status: 'cancelled' }),
      ],
      lineup: [{ id: 1, artist_id: 77, name: 'Listed Star', description: null, image: null, links: [], billing: null, date_ids: [1] }],
    });

    const nodes = buildEventJsonLd(recurringEvent, {
      canonicalUrl: 'https://418project.org/events/nye',
      occurrenceUrlBuilder: (d) => `https://418project.org/events/nye/${d.slug}`,
      organizer: { name: 'The 418 Project', url: 'https://418project.org' },
      artistUrlBuilder: (id) => `https://418project.org/artists/${id}`,
    });

    expect(Array.isArray(nodes)).toBe(true);
    const list = nodes as Array<Record<string, unknown>>;
    expect(list[0]['@type']).toBe('EventSeries');
    expect(list[1].eventStatus).toBe('https://schema.org/EventScheduled');
    expect((list[1].performer as Array<Record<string, unknown>>)[0].url).toBe('https://418project.org/artists/77');
    expect(list[2].eventStatus).toBe('https://schema.org/EventCancelled');

    const artistNode = buildArtistJsonLd(
      {
        id: 77,
        artist_name: 'Listed Star',
        bio: '**Bio** here',
        profile_image: 'https://cdn.test/avatar.jpg',
        location: 'Santa Cruz',
        travel_distance: 20,
        website: 'https://star.test',
        interests: [],
        portfolio_images: [],
        images: [],
        social_media: {},
        links: [],
        affiliation: null,
      },
      { canonicalUrl: 'https://418project.org/artists/77' }
    );

    const graph = buildJsonLdGraph([nodes, artistNode]);
    expect(graph['@context']).toBe('https://schema.org');
    expect(graph['@graph']).toHaveLength(4);
  });

  it('expands all calendar dates (preserving rehearsal/setup/cleanup) and builds Add-to-Calendar links', () => {
    const event = makeEvent({
      all_dates: [
        makeDate({ id: 1, type: 'rehearsal', date: '2026-12-30', starts_at: '2026-12-30T18:00:00-08:00', ends_at: '2026-12-30T21:00:00-08:00' }),
        makeDate({ id: 2, type: 'event', date: '2026-12-31', starts_at: '2026-12-31T20:00:00-08:00', ends_at: '2027-01-01T01:00:00-08:00' }),
      ],
    });

    const items = expandEventsForCalendar([event]);
    expect(items).toHaveLength(2);
    expect(items[0].dateType).toBe('rehearsal');
    const fc = toFullCalendarEvent(items[1], () => ({ backgroundColor: '#112233' }));
    expect(fc.backgroundColor).toBe('#112233');
    expect(fc.extendedProps.kind).toBe('public');

    const links = buildAddToCalendarLinks(event, event.all_dates[1]);
    expect(links.googleCalendarUrl).toContain('https://calendar.google.com/calendar/render?');
    expect(links.icsContent).toContain('BEGIN:VCALENDAR');
    expect(links.icsContent).toContain('SUMMARY:NYE Celebration');
    expect(links.icsContent).toContain('END:VCALENDAR');
  });
});
