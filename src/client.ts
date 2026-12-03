import { createApiError } from './errors.js';
import type {
  ArtistData,
  ArtistEventData,
  ComingSoonEventData,
  ConversionPostbackPayload,
  EventDateData,
  EventDateDetailData,
  EventFeedEntry,
  EventOccurrenceData,
  EventReadOptions,
  EventsFilterOptions,
  FiscalSponsorshipData,
  FormData,
  FormSubmissionResponse,
  InterestData,
  LocationData,
  LocationsFilterOptions,
  PaginatedResponse,
  PrivateEventData,
  PublicEventData,
  ReviewData,
  TagsIndexResponse,
  UserData,
  VenueFamilyConfig,
  VolunteerAssignmentData,
  VolunteerOpportunityData,
} from './types.js';
import { signPayload } from './webhooks.js';

type QueryParamValue = string | number | boolean | Array<string | number> | undefined | null;

function buildQueryString(params: Record<string, QueryParamValue>): string {
  const search = new URLSearchParams();
  for (const [key, raw] of Object.entries(params)) {
    if (raw === undefined || raw === null) {
      continue;
    }
    if (Array.isArray(raw)) {
      if (raw.length > 0) {
        search.append(key, raw.map(String).join(','));
      }
      continue;
    }
    if (typeof raw === 'boolean') {
      search.append(key, raw ? '1' : '0');
      continue;
    }
    search.append(key, String(raw));
  }
  const encoded = search.toString();
  return encoded ? `?${encoded}` : '';
}

function normalizeEventsQuery(filters: EventsFilterOptions = {}): Record<string, QueryParamValue> {
  const { editionsOnly, editions_only, ...rest } = filters;
  const query: Record<string, QueryParamValue> = { ...rest };
  if (editionsOnly !== undefined) {
    query.editions_only = editionsOnly ? 1 : 0;
  } else if (editions_only !== undefined) {
    query.editions_only = editions_only ? 1 : 0;
  }
  return query;
}

export interface LoginOptions {
  organizationSlug?: string;
  deviceName?: string;
  purpose?: 'embed';
}

export interface EmbedUrlOptions {
  token?: string;
  query?: Record<string, string | number | boolean | undefined>;
}

export class VenueFamilyClient {
  private readonly baseUrl: string;
  private readonly rootUrl: string;
  private readonly apiKey?: string;
  private readonly organization?: string;
  private readonly customFetch: typeof fetch;

  constructor(config: VenueFamilyConfig = {}) {
    this.baseUrl = (config.baseUrl ?? 'https://venuefamily.com/api').replace(/\/+$/, '');
    this.rootUrl = this.baseUrl.replace(/\/api\/?$/, '');
    this.apiKey = config.apiKey;
    this.organization = config.organization;
    this.customFetch = config.fetch ?? fetch.bind(globalThis);
  }

  public forOrganization(organization: string): VenueFamilyClient {
    return new VenueFamilyClient({
      baseUrl: this.baseUrl,
      apiKey: this.apiKey,
      organization,
      fetch: this.customFetch,
    });
  }

  private getOrgSlug(): string {
    if (!this.organization) {
      throw new Error(
        'Organization slug is required. Pass organization in config or use client.forOrganization("slug").'
      );
    }
    return this.organization;
  }

  private async request<T>(
    path: string,
    options: RequestInit & { authHeader?: string } = {}
  ): Promise<T> {
    const { authHeader, ...fetchOptions } = options;
    const url = `${this.baseUrl}/${path.replace(/^\/+/, '')}`;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...((fetchOptions.headers as Record<string, string>) || {}),
    };

    if (authHeader) {
      headers['Authorization'] = authHeader;
    } else if (this.apiKey && !headers['Authorization']) {
      headers['Authorization'] = `Bearer ${this.apiKey}`;
    }

    const response = await this.customFetch(url, {
      ...fetchOptions,
      headers,
    });

    const rawText = await response.text();
    let parsed: unknown = null;
    if (rawText.length > 0) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = rawText;
      }
    }

    if (!response.ok) {
      throw createApiError(
        response.status,
        response.statusText,
        parsed,
        response.headers?.get?.('Retry-After') ?? null
      );
    }

    if (response.status === 204 || rawText.length === 0) {
      return undefined as T;
    }

    return parsed as T;
  }

  private buildEmbedUrl(path: string, options: EmbedUrlOptions = {}): string {
    const params: Record<string, QueryParamValue> = {
      ...(options.query ?? {}),
    };
    if (options.token) {
      params.token = options.token;
    }
    const qs = buildQueryString(params);
    return `${this.rootUrl}/${path.replace(/^\/+/, '')}${qs}`;
  }

  // --- Auth & User Management ---

  public readonly auth = {
    login: async (
      email: string,
      password: string,
      organizationOrOptions?: string | LoginOptions,
      deviceName: string = 'TS SDK',
      purpose?: 'embed'
    ): Promise<{ token: string; user: UserData }> => {
      const opts: LoginOptions =
        typeof organizationOrOptions === 'object' && organizationOrOptions !== null
          ? organizationOrOptions
          : { organizationSlug: organizationOrOptions, deviceName, purpose };

      const body: Record<string, unknown> = {
        email,
        password,
        device_name: opts.deviceName ?? 'TS SDK',
      };
      if (opts.organizationSlug) body.organization_slug = opts.organizationSlug;
      if (opts.purpose) body.purpose = opts.purpose;

      return this.request('auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    },

    register: async (userData: Record<string, unknown>): Promise<{ token: string; user: UserData }> => {
      return this.request('auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData),
      });
    },

    user: async (): Promise<UserData> => {
      const res = await this.request<{ user: UserData }>('auth/user');
      return res.user;
    },

    updateProfile: async (attributes: Partial<UserData>): Promise<UserData> => {
      const res = await this.request<{ user: UserData }>('auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(attributes),
      });
      return res.user;
    },

    updatePassword: async (
      currentPassword: string,
      password: string,
      passwordConfirmation: string
    ): Promise<{ message: string }> => {
      return this.request('auth/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          current_password: currentPassword,
          password,
          password_confirmation: passwordConfirmation,
        }),
      });
    },

    logout: async (): Promise<{ message: string }> => {
      return this.request('auth/logout', { method: 'POST' });
    },
  };

  public readonly users = {
    me: async (): Promise<UserData> => this.auth.user(),
    updateProfile: async (attributes: Partial<UserData>): Promise<UserData> =>
      this.auth.updateProfile(attributes),
    volunteerOpportunities: async (
      organizationId: number,
      filters: { search?: string; per_page?: number; page?: number } = {}
    ): Promise<{ success: boolean; data: VolunteerOpportunityData[]; pagination?: unknown }> => {
      const qs = buildQueryString({ organization_id: organizationId, ...filters });
      return this.request(`volunteer-opportunities${qs}`);
    },
    myVolunteerRoles: async (
      userId: number
    ): Promise<{ success: boolean; data: VolunteerAssignmentData[] }> => {
      const qs = buildQueryString({ user_id: userId });
      return this.request(`volunteer-roles/my-roles${qs}`);
    },
    signUpForVolunteerShift: async (
      shiftId: number,
      userId: number
    ): Promise<{ success: boolean; data?: unknown; message?: string }> => {
      return this.request('volunteer-roles/sign-up', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shift_id: shiftId, user_id: userId }),
      });
    },
    cancelVolunteerShift: async (
      shiftId: number,
      userId: number
    ): Promise<{ success: boolean; message?: string }> => {
      return this.request('volunteer-roles/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shift_id: shiftId, user_id: userId }),
      });
    },
  };

  // --- Events ---

  public readonly events = {
    all: async (filters: EventsFilterOptions = {}): Promise<PaginatedResponse<EventFeedEntry>> => {
      const qs = buildQueryString(normalizeEventsQuery(filters));
      return this.request<PaginatedResponse<EventFeedEntry>>(`public/${this.getOrgSlug()}/events${qs}`);
    },

    upcoming: async (
      filtersOrTags?: EventsFilterOptions | string | string[],
      location?: string
    ): Promise<PaginatedResponse<EventFeedEntry>> => {
      const filters: EventsFilterOptions =
        typeof filtersOrTags === 'string' || Array.isArray(filtersOrTags)
          ? { tags: filtersOrTags, location }
          : { ...(filtersOrTags ?? {}) };

      const hasIndexOnlyFilters = Boolean(
        filters.tags ||
          filters.location ||
          filters.start_date ||
          filters.end_date ||
          filters.type ||
          filters.category ||
          filters.search ||
          filters.per_page ||
          filters.page ||
          filters.filter
      );

      const query = normalizeEventsQuery(filters);
      if (hasIndexOnlyFilters) {
        // Deliberately omit filter=upcoming: index() with filter=upcoming drops recurring events.
        delete query.filter;
        const qs = buildQueryString(query);
        return this.request<PaginatedResponse<EventFeedEntry>>(`public/${this.getOrgSlug()}/events${qs}`);
      }

      const qs = buildQueryString(query);
      return this.request<PaginatedResponse<EventFeedEntry>>(
        `public/${this.getOrgSlug()}/events/upcoming${qs}`
      );
    },

    past: async (
      filters: Omit<EventsFilterOptions, 'filter'> = {}
    ): Promise<PaginatedResponse<EventFeedEntry>> => {
      const qs = buildQueryString(normalizeEventsQuery(filters));
      return this.request<PaginatedResponse<EventFeedEntry>>(
        `public/${this.getOrgSlug()}/events/past${qs}`
      );
    },

    recurring: async (
      filters: Omit<EventsFilterOptions, 'filter'> = {}
    ): Promise<{ data: Array<PublicEventData | PrivateEventData> }> => {
      const qs = buildQueryString(normalizeEventsQuery(filters));
      return this.request<{ data: Array<PublicEventData | PrivateEventData> }>(
        `public/${this.getOrgSlug()}/events/recurring${qs}`
      );
    },

    search: async (
      queryTerm: string,
      filters: Omit<EventsFilterOptions, 'q' | 'search'> = {}
    ): Promise<PaginatedResponse<EventFeedEntry>> => {
      const qs = buildQueryString({ q: queryTerm, ...normalizeEventsQuery(filters) });
      return this.request<PaginatedResponse<EventFeedEntry>>(
        `public/${this.getOrgSlug()}/events/search${qs}`
      );
    },

    find: async (
      eventSlug: string,
      options: EventReadOptions = {}
    ): Promise<{ data: PublicEventData | ComingSoonEventData | PrivateEventData }> => {
      const qs = buildQueryString({
        audience: options.audience,
        editions_only: options.editionsOnly ? 1 : undefined,
      });
      return this.request(`public/${this.getOrgSlug()}/events/${encodeURIComponent(eventSlug)}${qs}`);
    },

    dates: async (
      eventSlug: string,
      options: { audience?: 'public' } = {}
    ): Promise<{ data: EventDateData[] }> => {
      const qs = buildQueryString({ audience: options.audience });
      return this.request<{ data: EventDateData[] }>(
        `public/${this.getOrgSlug()}/events/${encodeURIComponent(eventSlug)}/dates${qs}`
      );
    },

    occurrence: async (
      eventSlug: string,
      occurrenceSlug: string,
      options: EventReadOptions = {}
    ): Promise<{ data: EventOccurrenceData }> => {
      const qs = buildQueryString({
        audience: options.audience,
        editions_only: options.editionsOnly ? 1 : undefined,
      });
      return this.request<{ data: EventOccurrenceData }>(
        `public/${this.getOrgSlug()}/events/${encodeURIComponent(eventSlug)}/dates/${encodeURIComponent(occurrenceSlug)}${qs}`
      );
    },

    /** Fetch one EventDate by numeric ID. Returns the unwrapped EventDateDetailData payload directly. */
    date: async (
      eventDateId: number,
      options: { audience?: 'public' } = {}
    ): Promise<EventDateDetailData> => {
      const qs = buildQueryString({ audience: options.audience });
      return this.request<EventDateDetailData>(
        `public/${this.getOrgSlug()}/eventDates/${eventDateId}${qs}`
      );
    },

    globalUpcoming: async (): Promise<PublicEventData[]> => {
      return this.request<PublicEventData[]>('events/upcoming');
    },

    globalSearch: async (queryTerm: string): Promise<PublicEventData[]> => {
      const qs = buildQueryString({ q: queryTerm });
      return this.request<PublicEventData[]>(`events/search${qs}`);
    },
  };

  // --- Locations ---

  public readonly locations = {
    all: async (filters: LocationsFilterOptions = {}): Promise<{ data: LocationData[] }> => {
      const qs = buildQueryString(filters as Record<string, QueryParamValue>);
      return this.request<{ data: LocationData[] }>(`public/${this.getOrgSlug()}/locations${qs}`);
    },

    find: async (locationId: number): Promise<{ data: LocationData }> => {
      return this.request<{ data: LocationData }>(
        `public/${this.getOrgSlug()}/locations/${locationId}`
      );
    },

    mapData: async (): Promise<{ data: unknown[] }> => {
      return this.request<{ data: unknown[] }>(`public/${this.getOrgSlug()}/locations/map`);
    },
  };

  // --- Forms ---

  public readonly forms = {
    all: async (
      filters: { system_function?: string; slot?: string; function?: string } = {}
    ): Promise<{ success: boolean; data: FormData[]; forms: FormData[] }> => {
      const qs = buildQueryString(filters);
      return this.request(`public/${this.getOrgSlug()}/forms${qs}`);
    },

    find: async (slugOrSlot: string): Promise<{ success: boolean; form: FormData; data: FormData }> => {
      return this.request(`public/${this.getOrgSlug()}/forms/${encodeURIComponent(slugOrSlot)}`);
    },

    submit: async (
      slugOrSlot: string,
      fields: Record<string, unknown>,
      options: { honeypot?: string; extra?: Record<string, unknown> } = {}
    ): Promise<FormSubmissionResponse> => {
      const body: Record<string, unknown> = {
        ...(options.extra ?? {}),
        fields,
      };
      if (options.honeypot !== undefined) {
        body.honeypot = options.honeypot;
      }
      return this.request(`public/${this.getOrgSlug()}/forms/${encodeURIComponent(slugOrSlot)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    },
  };

  // --- Marketplace ---

  public readonly marketplace = {
    artists: async (
      filters: { search?: string; interests?: number[] } = {}
    ): Promise<{ data: ArtistData[] }> => {
      const qs = buildQueryString({
        search: filters.search,
        ...(filters.interests?.length ? {} : {}),
      });
      const search = new URLSearchParams(qs.startsWith('?') ? qs.slice(1) : '');
      if (filters.interests) {
        for (const id of filters.interests) {
          search.append('interests[]', String(id));
        }
      }
      const queryStr = search.toString();
      return this.request<{ data: ArtistData[] }>(
        `public/${this.getOrgSlug()}/marketplace/artists${queryStr ? `?${queryStr}` : ''}`
      );
    },

    artist: async (
      idOrSlug: number | string,
      options: { includeEvents?: boolean } = {}
    ): Promise<{ data: ArtistData }> => {
      const qs = buildQueryString({
        include: options.includeEvents ? 'events' : undefined,
      });
      return this.request<{ data: ArtistData }>(
        `public/${this.getOrgSlug()}/marketplace/artists/${encodeURIComponent(String(idOrSlug))}${qs}`
      );
    },

    artistEvents: async (idOrSlug: number | string): Promise<{ data: ArtistEventData[] }> => {
      return this.request<{ data: ArtistEventData[] }>(
        `public/${this.getOrgSlug()}/marketplace/artists/${encodeURIComponent(String(idOrSlug))}/events`
      );
    },

    interests: async (): Promise<{ data: InterestData[] }> => {
      return this.request<{ data: InterestData[] }>(`public/${this.getOrgSlug()}/marketplace/interests`);
    },
  };

  // --- Tags, Interests & Fiscal Sponsorships ---

  public readonly tags = {
    all: async (): Promise<TagsIndexResponse> => {
      return this.request<TagsIndexResponse>(`public/${this.getOrgSlug()}/tags`);
    },
  };

  public readonly interests = {
    all: async (): Promise<{ data: InterestData[] }> => this.request('interests'),
    flat: async (): Promise<{ data: InterestData[] }> => this.request('interests/flat'),
    find: async (id: number): Promise<{ data: InterestData }> => this.request(`interests/${id}`),
  };

  public readonly fiscalSponsorships = {
    all: async (
      filters: { search?: string; status?: string; limit?: number; per_page?: number; page?: number } = {}
    ): Promise<PaginatedResponse<FiscalSponsorshipData>> => {
      const qs = buildQueryString(filters);
      return this.request<PaginatedResponse<FiscalSponsorshipData>>(
        `public/${this.getOrgSlug()}/fiscal-sponsorships${qs}`
      );
    },
    statuses: async (): Promise<{ data: Record<string, string> }> => {
      return this.request(`public/${this.getOrgSlug()}/fiscal-sponsorships/statuses`);
    },
    find: async (idOrSlug: number | string): Promise<{ data: FiscalSponsorshipData }> => {
      return this.request<{ data: FiscalSponsorshipData }>(
        `public/${this.getOrgSlug()}/fiscal-sponsorships/${encodeURIComponent(String(idOrSlug))}`
      );
    },
  };

  // --- Reviews (Organization API Key: Bearer <org_slug>:<api_key>) ---

  private getOrgAuthHeader(): string {
    if (!this.apiKey) {
      throw new Error('Organization API key is required for reviews endpoints.');
    }
    if (this.apiKey.includes(':')) {
      return `Bearer ${this.apiKey}`;
    }
    return `Bearer ${this.getOrgSlug()}:${this.apiKey}`;
  }

  public readonly reviews = {
    all: async (
      filters: {
        location_id?: number;
        status?: 'pending' | 'approved' | 'rejected';
        type?: 'review' | 'comment' | 'feedback';
        per_page?: number;
        page?: number;
      } = {}
    ): Promise<PaginatedResponse<ReviewData> & { success: boolean }> => {
      const qs = buildQueryString(filters);
      return this.request(`reviews${qs}`, {
        authHeader: this.getOrgAuthHeader(),
      });
    },

    stats: async (): Promise<{ success: boolean; data: Record<string, unknown> }> => {
      return this.request('reviews/stats', {
        authHeader: this.getOrgAuthHeader(),
      });
    },

    create: async (
      data: Record<string, unknown>
    ): Promise<{ success: boolean; data: ReviewData }> => {
      return this.request('reviews', {
        method: 'POST',
        authHeader: this.getOrgAuthHeader(),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
    },

    updateStatus: async (
      reviewId: number,
      status: 'pending' | 'approved' | 'rejected'
    ): Promise<{ success: boolean }> => {
      return this.request(`reviews/${reviewId}/status`, {
        method: 'PATCH',
        authHeader: this.getOrgAuthHeader(),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
    },
  };

  // --- Conversion Tracking & Health ---

  public readonly tracking = {
    conversion: async (
      payload: ConversionPostbackPayload,
      trackingSecret: string
    ): Promise<{ recorded: boolean; conversion_id: number | null }> => {
      const rawBody = JSON.stringify(payload);
      const signature = await signPayload(rawBody, trackingSecret);
      return this.request('track/conversion', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-VF-Signature': signature,
        },
        body: rawBody,
      });
    },
  };

  public async health(): Promise<{ status: string; timestamp: string; service: string; version: string }> {
    return this.request('health');
  }

  // --- Embed & Calendar URL Builders ---

  public readonly embeds = {
    eventsUrl: (options: EmbedUrlOptions = {}): string =>
      this.buildEmbedUrl(`embed/${encodeURIComponent(this.getOrgSlug())}/events`, options),

    pastEventsUrl: (options: EmbedUrlOptions = {}): string =>
      this.buildEmbedUrl(`embed/${encodeURIComponent(this.getOrgSlug())}/events-past`, options),

    calendarUrl: (options: EmbedUrlOptions = {}): string =>
      this.buildEmbedUrl(`embed/${encodeURIComponent(this.getOrgSlug())}/events`, {
        ...options,
        query: { view: 'calendar', ...(options.query ?? {}) },
      }),

    ticketsUrl: (eventSlug: string, options: EmbedUrlOptions = {}): string =>
      this.buildEmbedUrl(
        `embed/${encodeURIComponent(this.getOrgSlug())}/events/${encodeURIComponent(eventSlug)}/tickets`,
        options
      ),

    formUrl: (formSlug: string, options: EmbedUrlOptions = {}): string =>
      this.buildEmbedUrl(
        `embed/${encodeURIComponent(this.getOrgSlug())}/forms/${encodeURIComponent(formSlug)}`,
        options
      ),

    widgetUrl: (options: EmbedUrlOptions = {}): string =>
      this.buildEmbedUrl(`embed/${encodeURIComponent(this.getOrgSlug())}/widget`, options),

    icsUrl: (): string =>
      `${this.rootUrl}/calendar/${encodeURIComponent(this.getOrgSlug())}/events.ics`,

    eventIcsUrl: (eventSlug: string): string =>
      `${this.rootUrl}/events/${encodeURIComponent(eventSlug)}/calendar.ics`,
  };
}
