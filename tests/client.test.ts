import { describe, expect, it, vi } from 'vitest';
import {
  ForbiddenError,
  NotFoundError,
  RateLimitError,
  UnauthorizedError,
  ValidationError,
  VenueFamilyClient,
  VenueFamilyError,
  verifySignature,
} from '../src/index.js';

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  });
}

function makeMockFetch(handler: (url: string, init: RequestInit) => Response | Promise<Response>): typeof fetch {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    return handler(url, init ?? {});
  }) as unknown as typeof fetch;
}

describe('VenueFamilyClient HTTP & error contract', () => {
  it('maps HTTP error statuses into typed VenueFamilyError subclasses', async () => {
    const cases: Array<[number, unknown, Record<string, string>, new (...args: never[]) => VenueFamilyError]> = [
      [401, { message: 'Unauthenticated.' }, {}, UnauthorizedError],
      [403, { message: 'Forbidden', code: 'subscription_required' }, {}, ForbiddenError],
      [404, { message: 'Event not found', error: 'Event not found' }, {}, NotFoundError],
      [422, { message: 'Validation failed', errors: { fields: ['Required'] } }, {}, ValidationError],
      [429, { message: 'Too Many Requests' }, { 'Retry-After': '45' }, RateLimitError],
      [500, { message: 'Server Error' }, {}, VenueFamilyError],
    ];

    for (const [status, body, headers, ErrorCtor] of cases) {
      const client = new VenueFamilyClient({
        organization: 'the-418-project',
        fetch: makeMockFetch(() => jsonResponse(body, status, headers)),
      });

      let caught: unknown;
      try {
        await client.events.find('missing');
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(VenueFamilyError);
      expect(caught).toBeInstanceOf(ErrorCtor);
      const apiErr = caught as VenueFamilyError;
      expect(apiErr.status).toBe(status);
      if (status === 403) expect(apiErr.code).toBe('subscription_required');
      if (status === 422) expect(apiErr.errors).toEqual({ fields: ['Required'] });
      if (status === 429) expect(apiErr.retryAfter).toBe(45);
    }
  });

  it('handles 204 No Content without failing JSON parsing', async () => {
    const client = new VenueFamilyClient({
      apiKey: '1|vf_pat_test',
      fetch: makeMockFetch(() => new Response(null, { status: 204 })),
    });

    await expect(client.auth.logout()).resolves.toBeUndefined();
  });
});

describe('VenueFamilyClient endpoints', () => {
  it('routes events.upcoming() to /events/upcoming without filters and /events without filter=upcoming when filtered', async () => {
    const calls: string[] = [];
    const client = new VenueFamilyClient({
      baseUrl: 'https://venuefamily.com/api',
      organization: 'the-418-project',
      fetch: makeMockFetch((url) => {
        calls.push(url);
        return jsonResponse({ data: [] });
      }),
    });

    await client.events.upcoming();
    await client.events.upcoming({ tags: ['dance', 'music'], location: 'main-stage', editionsOnly: true });
    await client.events.upcoming(['music'], 'studio');

    expect(calls[0]).toBe('https://venuefamily.com/api/public/the-418-project/events/upcoming');
    expect(calls[1]).toBe(
      'https://venuefamily.com/api/public/the-418-project/events?tags=dance%2Cmusic&location=main-stage&editions_only=1'
    );
    expect(calls[2]).toBe(
      'https://venuefamily.com/api/public/the-418-project/events?tags=music&location=studio'
    );
  });

  it('returns unwrapped EventDateDetailData from events.date() and forwards audience/editions_only', async () => {
    const calls: string[] = [];
    const client = new VenueFamilyClient({
      organization: 'the-418-project',
      apiKey: '1|vf_pat_abc',
      fetch: makeMockFetch((url) => {
        calls.push(url);
        return jsonResponse({
          id: 99,
          slug: 'nov-10',
          status: 'published',
          event: { id: 1, name: 'Show', slug: 'show', status: 'published', private: false, recurring: false },
        });
      }),
    });

    const dateDetail = await client.events.date(99, { audience: 'public' });
    await client.events.find('show', { audience: 'public', editionsOnly: true });
    await client.events.occurrence('show', 'nov-10', { audience: 'public', editionsOnly: true });

    expect(dateDetail.id).toBe(99);
    expect(dateDetail.event.status).toBe('published');
    expect(calls[0]).toContain('/public/the-418-project/eventDates/99?audience=public');
    expect(calls[1]).toContain('/public/the-418-project/events/show?audience=public&editions_only=1');
    expect(calls[2]).toContain('/public/the-418-project/events/show/dates/nov-10?audience=public&editions_only=1');
  });

  it('submits forms with { fields, honeypot } payload (never legacy { data })', async () => {
    let sentBody: unknown;
    const client = new VenueFamilyClient({
      organization: 'the-418-project',
      fetch: makeMockFetch((_url, init) => {
        sentBody = JSON.parse(String(init.body));
        return jsonResponse({ success: true, submission_id: 55 }, 201);
      }),
    });

    const res = await client.forms.submit(
      'contact-us',
      { name: 'Jane', email: 'jane@example.com' },
      { honeypot: '' }
    );

    expect(res.submission_id).toBe(55);
    expect(sentBody).toEqual({
      fields: { name: 'Jane', email: 'jane@example.com' },
      honeypot: '',
    });
  });

  it('uses colon-delimited Bearer <org>:<key> for reviews endpoints', async () => {
    let authHeader: string | undefined;
    let calledUrl = '';
    const client = new VenueFamilyClient({
      organization: 'the-418-project',
      apiKey: 'secret_key_123',
      fetch: makeMockFetch((url, init) => {
        calledUrl = url;
        authHeader = (init.headers as Record<string, string>)['Authorization'];
        return jsonResponse({ success: true, data: {} });
      }),
    });

    await client.reviews.stats();
    expect(calledUrl).toBe('https://venuefamily.com/api/reviews/stats');
    expect(authHeader).toBe('Bearer the-418-project:secret_key_123');
  });

  it('supports marketplace artist events, ?include=events, tags, fiscal sponsorships, and shift volunteering', async () => {
    const requests: Array<{ url: string; body?: unknown }> = [];
    const client = new VenueFamilyClient({
      organization: 'the-418-project',
      apiKey: '1|vf_pat_user',
      fetch: makeMockFetch((url, init) => {
        requests.push({
          url,
          body: init.body ? JSON.parse(String(init.body)) : undefined,
        });
        return jsonResponse({ data: [] });
      }),
    });

    await client.marketplace.artist('maya-rivers', { includeEvents: true });
    await client.marketplace.artistEvents(42);
    await client.tags.all();
    await client.fiscalSponsorships.find('community-fund');
    await client.users.volunteerOpportunities(7);
    await client.users.myVolunteerRoles(12);
    await client.users.signUpForVolunteerShift(88, 12);

    expect(requests[0].url).toContain('/public/the-418-project/marketplace/artists/maya-rivers?include=events');
    expect(requests[1].url).toContain('/public/the-418-project/marketplace/artists/42/events');
    expect(requests[2].url).toContain('/public/the-418-project/tags');
    expect(requests[3].url).toContain('/public/the-418-project/fiscal-sponsorships/community-fund');
    expect(requests[4].url).toContain('/volunteer-opportunities?organization_id=7');
    expect(requests[5].url).toContain('/volunteer-roles/my-roles?user_id=12');
    expect(requests[6].url).toContain('/volunteer-roles/sign-up');
    expect(requests[6].body).toEqual({ shift_id: 88, user_id: 12 });
  });

  it('signs conversion tracking postbacks with X-VF-Signature and builds embed URLs', async () => {
    let capturedHeaders: Record<string, string> = {};
    let capturedBody = '';
    const client = new VenueFamilyClient({
      baseUrl: 'https://venuefamily.com/api',
      organization: 'the-418-project',
      fetch: makeMockFetch((_url, init) => {
        capturedHeaders = init.headers as Record<string, string>;
        capturedBody = String(init.body);
        return jsonResponse({ recorded: true, conversion_id: 10 });
      }),
    });

    const result = await client.tracking.conversion(
      { token: 'loc_tok', transaction_id: 'txn_1', value: 45 },
      'super_secret'
    );

    expect(result.recorded).toBe(true);
    expect(capturedHeaders['X-VF-Signature']).toMatch(/^sha256=[a-f0-9]{64}$/);
    await expect(
      verifySignature(capturedBody, capturedHeaders['X-VF-Signature'], 'super_secret')
    ).resolves.toBe(true);

    expect(client.embeds.eventsUrl()).toBe('https://venuefamily.com/embed/the-418-project/events');
    expect(client.embeds.calendarUrl()).toBe(
      'https://venuefamily.com/embed/the-418-project/events?view=calendar'
    );
    expect(client.embeds.ticketsUrl('nye-2026', { token: 'tok' })).toBe(
      'https://venuefamily.com/embed/the-418-project/events/nye-2026/tickets?token=tok'
    );
    expect(client.embeds.icsUrl()).toBe(
      'https://venuefamily.com/calendar/the-418-project/events.ics'
    );
  });
});
