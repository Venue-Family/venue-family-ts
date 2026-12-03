export interface VenueFamilyConfig {
  apiKey?: string;
  organization?: string;
  baseUrl?: string;
  fetch?: typeof fetch;
}

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta?: PaginationMeta;
}

export interface TagData {
  id?: number;
  name: string;
  slug: string;
}

export interface TagGroupData {
  name: string;
  slug: string;
  color?: string | null;
  tags: TagData[];
}

export type TagGroupMap = Record<string, TagData[]>;

export interface TagsIndexResponse {
  groups: TagGroupData[];
  general: TagData[];
}

export interface LocationStub {
  id: number;
  name: string;
  stub: string | null;
}

export interface UserOrganizationData {
  id: number;
  name: string;
  slug: string;
}

export interface InterestData {
  id: number;
  name: string;
  slug?: string;
  description?: string | null;
  icon?: string | null;
  parent_id?: number | null;
  children?: InterestData[];
}

export interface UserData {
  id: number;
  name: string;
  email: string;
  chosen_name?: string | null;
  artist_name?: string | null;
  phone?: string | null;
  bio?: string | null;
  interests?: InterestData[];
  organizations?: UserOrganizationData[];
  is_staff?: boolean;
  profile_photo_url?: string | null;
  created_at?: string | null;
}

export interface MediaSlotData {
  name: string;
  slot: string;
  sort_order: number;
}

export interface MediaData {
  id: number;
  name: string;
  url: string | null;
  kind?: 'image' | 'video' | string;
  type: string;
  playback_url?: string | null;
  title?: string | null;
  description?: string | null;
  alt?: string | null;
  mime_type?: string | null;
  extension?: string | null;
  size?: number | null;
  width?: number | null;
  height?: number | null;
  aspect_ratio?: number | null;
  aspect_ratio_label?: string | null;
  primary: boolean;
  slot?: string | null;
  slots: MediaSlotData[];
  created_at?: string | null;
  updated_at?: string | null;
}

export interface LocationImageData {
  id: number;
  url: string | null;
  kind: 'image' | 'video' | string;
  playback_url: string | null;
  alt: string | null;
  primary: boolean;
}

export interface TicketTypeData {
  id: string;
  name: string;
  description: string | null;
  pricing_mode: 'fixed' | 'buyer_choice';
  price: number;
  base_price: number;
  fees_included: boolean;
  estimated_fee: number;
  min_price: number | null;
  max_price: number | null;
  preset_amounts: number[];
  seating_mode: 'general' | 'assigned' | string;
  is_pass: boolean;
  pass_dates_count: number | null;
  allows_late_join: boolean;
  date_ids: number[];
  available: number | null;
  sold_out: boolean;
  on_sale: boolean;
  sales_start_at: string | null;
  sales_end_at: string | null;
  sales_refusal: string | null;
}

export interface TicketingSummaryData {
  enabled: boolean;
  provider: 'venue' | 'eventbrite' | null;
  sold_out: boolean;
  is_free: boolean;
  currency: string;
  price_min: number | null;
  price_max: number | null;
  fees_included_by_default: boolean;
  has_assigned_seating: boolean;
  has_pass_tickets: boolean;
  is_sliding_scale: boolean;
  is_by_donation: boolean;
  sliding_scale_min_price: number | null;
  on_sale: boolean;
  sales_start_at: string | null;
  sales_end_at: string | null;
  purchase_url: string | null;
  embed_purchase_url: string | null;
  external_url: string | null;
  waiver_form_url: string | null;
  embed_waiver_form_url: string | null;
  price_info: string | null;
  direct_contact: Record<string, unknown> | null;
}

export interface EventDateTicketingData extends TicketingSummaryData {
  ticket_types: TicketTypeData[];
}

export interface EventDateTimesData {
  setup: string | null;
  setup_at: string | null;
  event_start: string | null;
  event_start_at: string | null;
  event_end: string | null;
  event_end_at: string | null;
  cleanup: string | null;
  cleanup_at: string | null;
  time_zone: string;
}

export interface EventPhaseData {
  key: string;
  id: string | number | null;
  name: string;
  description: string | null;
  start_time: string | null;
  end_time: string | null;
  start_time_formatted: string | null;
  end_time_formatted: string | null;
  starts_at: string | null;
  ends_at: string | null;
  sort: number;
  locations: LocationStub[];
}

export interface EventLinkData {
  name?: string | null;
  label?: string | null;
  url: string;
  [key: string]: unknown;
}

export interface ScheduleItemData {
  id: number;
  title: string;
  description: string | null;
  starts_at: string | null;
  ends_at: string | null;
  space_id: number | null;
  act_id: number | null;
  [key: string]: unknown;
}

export interface EventSpaceData {
  id: number;
  name: string | null;
  stub: string | null;
  title: string | null;
  description: string | null;
  image: string | null;
}

export interface LineupEntryData {
  id: number;
  artist_id: number | null;
  name: string;
  description: string | null;
  image: string | null;
  links: EventLinkData[];
  billing: string | null;
  date_ids: number[];
}

export interface PerformerData {
  id: number;
  artist_name: string;
  description: string | null;
  image: string | null;
  links: EventLinkData[];
  starts_at: string | null;
  ends_at: string | null;
}

export interface ProducerData {
  id: number;
  artist_name: string;
  profile_image: string | null;
}

export interface EventDateData {
  id: number | null;
  date: string;
  date_formatted: string;
  starts_at: string | null;
  ends_at: string | null;
  event_start: string | null;
  event_end: string | null;
  event_start_formatted?: string | null;
  event_end_formatted?: string | null;
  rental_start: string | null;
  rental_end: string | null;
  times: EventDateTimesData;
  phases: EventPhaseData[];
  type: 'event' | 'rehearsal' | 'setup' | 'cleanup' | string | null;
  status?: string;
  state?: 'held' | 'booked' | 'upcoming' | 'past' | 'cancelled' | null;
  images?: MediaData[];
  links?: EventLinkData[] | null;
  ticketing?: EventDateTicketingData | null;
  locations: LocationStub[];
  slug?: string | null;
  url?: string | null;
  public_url?: string | null;
  name?: string | null;
  subtitle?: string | null;
  description?: string | null;
  image?: string | null;
  schedule?: ScheduleItemData[];
  spaces?: EventSpaceData[];
}

export interface EventOccurrenceData extends EventDateData {
  lineup: LineupEntryData[];
  state: 'upcoming' | 'past' | 'cancelled' | null;
  event: {
    id: number;
    name: string;
    slug: string;
    recurring: boolean;
  };
}

export interface EventDateDetailData {
  id: number;
  slug: string | null;
  url: string | null;
  name: string | null;
  subtitle: string | null;
  description: string | null;
  status: string;
  type: string | null;
  date: string | null;
  date_formatted: string | null;
  event_start: string | null;
  event_end: string | null;
  starts_at: string | null;
  ends_at: string | null;
  rental_start: string | null;
  rental_end: string | null;
  times: EventDateTimesData;
  phases: EventPhaseData[];
  links: EventLinkData[] | null;
  tickets: TicketTypeData[];
  ticketing: EventDateTicketingData;
  locations: LocationStub[];
  images: MediaData[];
  media: MediaData[];
  event: {
    id: number;
    name: string;
    slug: string;
    subtitle: string | null;
    description: string | null;
    status: string;
    private: boolean;
    recurring: boolean;
    image_url: string;
    images: MediaData[];
    media: MediaData[];
    links: EventLinkData[] | null;
  };
}

export interface EventMetadataData {
  guest_requirements?: string | null;
  temp?: string | null;
  tickets?: string | null;
  scholarships?: string | null;
  food?: string | null;
  attendees?: string | null;
  [key: string]: unknown;
}

export interface PublicEventData {
  id: number;
  name: string;
  slug: string;
  subtitle: string | null;
  type: string | null;
  booking_type: string | null;
  age_restriction: string | null;
  status: string;
  recurring: boolean;
  private: false;
  reserved: false;
  coming_soon?: false;
  next_date: EventDateData | null;
  all_dates: EventDateData[];
  event_dates?: EventDateData[];
  image_url: string;
  images: MediaData[];
  media: MediaData[];
  links: EventLinkData[] | null;
  tickets_info: string | unknown[] | null;
  ticketing: TicketingSummaryData;
  created_at: string;
  updated_at: string;
  performers: PerformerData[];
  tags: TagGroupMap;
  description?: string | null;
  metadata?: EventMetadataData;
  lineup?: LineupEntryData[];
  spaces?: EventSpaceData[];
  producers?: ProducerData[];
  booking?: Record<string, unknown>;
}

export interface ComingSoonEventData {
  id: number;
  name: string;
  slug: string;
  subtitle: string | null;
  type: null;
  booking_type: null;
  age_restriction: string | null;
  status: 'approved' | string;
  coming_soon: true;
  recurring: boolean;
  private: false;
  reserved: false;
  next_date: EventDateData | null;
  all_dates: EventDateData[];
  event_dates: EventDateData[];
  image_url: string;
  images: MediaData[];
  media: MediaData[];
  links: null;
  tickets_info: string | unknown[] | null;
  ticketing: TicketingSummaryData;
  created_at: string;
  updated_at: string;
  performers: PerformerData[];
  lineup: LineupEntryData[];
  spaces: EventSpaceData[];
  tags: TagGroupMap;
  description: string | null;
}

export interface PrivateEventData {
  id: null;
  name: string;
  slug: null;
  subtitle: null;
  type: null;
  booking_type: null;
  age_restriction: string | null;
  status: string;
  recurring: boolean;
  private: true;
  reserved: false;
  next_date: EventDateData | null;
  all_dates: EventDateData[];
  image_url: string;
  links: null;
  tickets_info: null;
  ticketing: TicketingSummaryData;
  created_at: string;
  updated_at: string;
  lineup?: LineupEntryData[];
  spaces?: EventSpaceData[];
}

export interface ReservedEventData {
  id: null;
  name: string;
  slug: null;
  subtitle: null;
  type: null;
  booking_type: null;
  age_restriction: null;
  status: 'reserved';
  recurring: false;
  private: false;
  reserved: true;
  next_date: EventDateData;
  all_dates: EventDateData[];
  image_url: string;
  images: MediaData[];
  media: MediaData[];
  links: null;
  tickets_info: null;
  ticketing: null;
  created_at: null;
  updated_at: null;
  performers: [];
  tags: TagGroupMap;
  description: null;
}

export type EventFeedEntry =
  | PublicEventData
  | ComingSoonEventData
  | PrivateEventData
  | ReservedEventData;

/** @deprecated Prefer `EventFeedEntry` or `PublicEventData`. */
export type EventData = PublicEventData;

export function isReservedEvent(entry: EventFeedEntry): entry is ReservedEventData {
  return entry.reserved === true;
}

export function isPrivateEvent(entry: EventFeedEntry): entry is PrivateEventData {
  return entry.private === true && entry.id === null;
}

export function isComingSoonEvent(entry: EventFeedEntry): entry is ComingSoonEventData {
  return 'coming_soon' in entry && entry.coming_soon === true;
}

export function isPublicEvent(entry: EventFeedEntry): entry is PublicEventData {
  return !isReservedEvent(entry) && !isPrivateEvent(entry) && !isComingSoonEvent(entry);
}

export interface ArtistAffiliationData {
  organization_id: number | null;
  name: string;
  role: string | null;
  website: string | null;
}

export interface ArtistEventData extends PublicEventData {
  roles: {
    is_producer: boolean;
    is_artist: boolean;
  };
}

export interface ArtistData {
  id: number;
  artist_name: string;
  bio: string | null;
  profile_image: string | null;
  location: string | null;
  travel_distance: number | null;
  website: string | null;
  interests: InterestData[];
  portfolio_images: string[];
  images: MediaData[];
  social_media: Record<string, string>;
  links: EventLinkData[];
  affiliation: ArtistAffiliationData | null;
  events?: ArtistEventData[];
}

export interface LocationChildData {
  id: number;
  name: string;
  stub: string | null;
  type: string | null;
  status: string;
  description: string | null;
  capacity: number | null;
  square_footage: number | null;
  price_per_hour: number | null;
  decibels_permitted: number | null;
  features: string[];
  parent_id: number | null;
}

export interface LocationData {
  id: number;
  name: string;
  stub: string | null;
  type: string | null;
  status: string;
  description: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
  time_zone: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  capacity: number | null;
  square_footage: number | null;
  price_per_hour: number | null;
  decibels_permitted: number | null;
  alcohol_permitted: boolean | null;
  fire_permitted: boolean | null;
  parking_available: boolean | null;
  features: string[];
  parent_id: number | null;
  parent?: { id: number; name: string; type: string | null } | null;
  children: LocationChildData[];
  images: LocationImageData[];
  organization: UserOrganizationData;
  created_at: string | null;
  updated_at: string | null;
}

export interface FormFieldData {
  id: string | number | null;
  name: string | null;
  slug: string | null;
  label: string | null;
  type: string;
  required: boolean;
  placeholder: string | null;
  options: unknown;
  help_text: string | null;
  sort_order: number;
}

export interface FormData {
  id: number;
  name: string;
  title: string;
  description: string | null;
  slug: string;
  system_function?: string | null;
  url?: string;
  embed_url?: string;
  fields?: FormFieldData[];
}

export interface FormSubmissionResponse {
  success: boolean;
  message?: string;
  submission_id?: number;
  redirect_url?: string | null;
}

export interface FiscalSponsorshipData {
  id: number;
  name: string;
  title: string | null;
  description: string | null;
  slug: string | null;
  status: string;
  sort_order: number | null;
  image: {
    url: string | null;
    name: string | null;
    alt: string;
  };
  donation: {
    donorbox_url: string | null;
    darkmode: boolean | null;
  };
  links: {
    self: string;
    donation: string | null;
  };
  created_at: string | null;
  updated_at: string | null;
}

export interface ReviewData {
  id: number;
  rating: number | null;
  content: string | null;
  type: string;
  status: string;
  reviewer: {
    name: string;
    email: string | null;
  };
  location: {
    id: number;
    name: string;
    city: string | null;
    state: string | null;
  };
  created_at: string;
  updated_at: string;
}

export interface VolunteerOpportunityData {
  id: number;
  [key: string]: unknown;
}

export interface VolunteerAssignmentData {
  id: number;
  [key: string]: unknown;
}

export interface EventsFilterOptions {
  filter?: 'upcoming' | 'past' | 'recurring' | 'all';
  start_date?: string;
  end_date?: string;
  location?: string;
  type?: string;
  category?: string;
  tags?: string | string[];
  search?: string;
  q?: string;
  exclude_types?: string | string[];
  exclude_private?: boolean | 0 | 1;
  exclude_reserved?: boolean | 0 | 1;
  audience?: 'public';
  editions_only?: boolean | 0 | 1;
  editionsOnly?: boolean;
  limit?: number;
  per_page?: number;
  page?: number;
}

export interface EventReadOptions {
  audience?: 'public';
  editionsOnly?: boolean;
}

export interface LocationsFilterOptions {
  city?: string;
  state?: string;
  capacity_min?: number;
  capacity_max?: number;
  price_min?: number;
  price_max?: number;
  features?: string | string[];
  search?: string;
  sort_by?: 'name' | 'capacity' | 'price_per_hour' | 'created_at';
  sort_order?: 'asc' | 'desc';
}

export interface ConversionPostbackPayload {
  token: string;
  transaction_id?: string;
  value?: number;
  currency?: string;
  metadata?: Record<string, unknown>;
  [key: string]: unknown;
}

// --- Embed postMessage Event Types (matches App\Support\Embed\EmbedCatalog::messages()) ---

export interface ResizeEmbedEvent {
  type: 'resize';
  height: number;
}

export interface ScrollIntoViewEmbedEvent {
  type: 'scroll-into-view';
  top: number;
}

export interface ScrollToErrorEmbedEvent {
  type: 'scroll-to-error';
  top?: number;
  bottom?: number;
}

export interface FormPageChangedEmbedEvent {
  type: 'form-page-changed';
  slug: string;
  formId: number;
  page: number;
  pages: number;
  top?: number;
}

export interface FormSubmittedEmbedEvent {
  type: 'form-submitted';
  slug: string;
  formId: number;
  submissionId: number;
  top?: number;
}

export interface TicketPurchaseCompleteEmbedEvent {
  type: 'ticket-purchase-complete';
  orderNumber: string;
  orderId: number;
  status: string;
  total: number; // in cents
  quantity: number;
  currency: string;
  eventId: number;
  eventName: string;
}

export interface ProfileUpdatedEmbedEvent {
  type: 'profile-updated';
}

export interface SignInSuccessEmbedEvent {
  type: 'signin_success';
  event?: unknown;
  organization?: unknown;
  eventDate?: unknown;
}

export type VenueFamilyEmbedEvent =
  | ResizeEmbedEvent
  | ScrollIntoViewEmbedEvent
  | ScrollToErrorEmbedEvent
  | FormPageChangedEmbedEvent
  | FormSubmittedEmbedEvent
  | TicketPurchaseCompleteEmbedEvent
  | ProfileUpdatedEmbedEvent
  | SignInSuccessEmbedEvent;
