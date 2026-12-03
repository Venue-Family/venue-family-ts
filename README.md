# @venue-family/sdk

Official TypeScript & JavaScript SDK for [Venue Family](https://venuefamily.com) — typed API client, event/date normalization, ticketing summaries, Schema.org JSON-LD builders, calendar adapters, and dynamic iframe embed helpers.

---

## Installation

```bash
npm install @venue-family/sdk
# or
pnpm add @venue-family/sdk
# or
yarn add @venue-family/sdk
```

---

## Subpath Exports

The core client and types live at `@venue-family/sdk`. Tree-shakeable domain helpers live under dedicated subpath exports:

- `@venue-family/sdk` — `VenueFamilyClient`, typed errors (`NotFoundError`, `ValidationError`, `RateLimitError`, ...), discriminated-union DTOs & type guards, `attachEmbedListener`, `signPayload`, `verifySignature`.
- `@venue-family/sdk/events` — `isEditionDate`, `filterEditionDates`, `resolveActiveOccurrence`, `applyDateOverrides`, `selectMediaBySlot`, `filterLineupForDate`, `flattenTags`, `summarizeEventDates`, `groupRecurringByWeekday`, `windowArchiveDates`, `cleanDescription`, `toPlainText`, `normalizeSocialLinks`.
- `@venue-family/sdk/tickets` — `resolveTicketing`, `summarizeTicketing`, `formatPriceRange`, `getPassDates`.
- `@venue-family/sdk/seo` — `buildEventJsonLd`, `buildArtistJsonLd`, `buildJsonLdGraph`.
- `@venue-family/sdk/calendar` — `expandEventsForCalendar`, `toFullCalendarEvent`, `buildAddToCalendarLinks`.

---

## Quick Start

### 1. Events, Occurrences & Payload Helpers

```typescript
import { VenueFamilyClient, isPublicEvent } from '@venue-family/sdk';
import { applyDateOverrides, cleanDescription } from '@venue-family/sdk/events';
import { formatPriceRange, summarizeTicketing } from '@venue-family/sdk/tickets';

const venue = new VenueFamilyClient({
  organization: 'the-418-project',
});

const { data: feed } = await venue.events.upcoming({
  tags: ['dance', 'workshop'],
  location: 'main-theater',
  editionsOnly: true,
});

for (const entry of feed) {
  if (!isPublicEvent(entry)) continue; // skips Private Event & Reserved room holds
  const view = applyDateOverrides(entry);
  const tickets = summarizeTicketing(view.ticketing, view.links);

  console.log(view.name, view.imageUrl, formatPriceRange(view.ticketing));
  console.log('Buyable:', tickets.buyable, tickets.purchaseUrl);
  console.log(cleanDescription(view.description));
}
```

### 2. Calendar Expansion (Preserving Room Holds)

```typescript
import { VenueFamilyClient } from '@venue-family/sdk';
import { expandEventsForCalendar, toFullCalendarEvent } from '@venue-family/sdk/calendar';

const venue = new VenueFamilyClient({ organization: 'the-418-project' });
const { data: entries } = await venue.events.all({
  start_date: '2026-12-01',
  end_date: '2026-12-31',
  audience: 'public',
});

// Preserves public, private, tentative, and reserved room-hold dates (including rehearsals/setups)
const calendarItems = expandEventsForCalendar(entries);
const fcEvents = calendarItems.map((item) => toFullCalendarEvent(item));
```

### 3. Marketplace Artists & Events

```typescript
const { data: artist } = await venue.marketplace.artist('maya-rivers', { includeEvents: true });
const { data: artistEvents } = await venue.marketplace.artistEvents(artist.id);
```

### 4. Forms & User Authentication

```typescript
const { token } = await venue.auth.login('artist@example.com', 'mypassword', {
  organizationSlug: 'the-418-project',
});

const authClient = new VenueFamilyClient({ apiKey: token, organization: 'the-418-project' });
const me = await authClient.users.me();

await venue.forms.submit('contact-us', {
  name: 'Jane Doe',
  email: 'jane@example.com',
});
```

### 5. Auto-Resizing Dynamic Iframe Embeds & Conversion Postbacks

```typescript
import { attachEmbedListener, signPayload } from '@venue-family/sdk';

const detach = attachEmbedListener('venue-family-embed', {
  allowedOrigin: 'https://venuefamily.com',
  onResize: (height) => console.log('Embed height:', height),
  onFormPageChanged: (ev) => console.log('Form page:', ev.page, '/', ev.pages),
  onFormSubmitted: (ev) => console.log('Submitted form:', ev.slug, ev.submissionId),
  onTicketPurchase: (order) => console.log('Order:', order.orderNumber, order.total),
});

// Note: Venue Family sends NO outbound webhooks.
// Use signPayload() / client.tracking.conversion() when sending HMAC-signed
// conversion tracking postbacks to POST /api/track/conversion.
```

---

## License

MIT License.
