# 0015. UI language from the profile, read inside Suspense

- **Status:** Accepted
- **Date:** 2026-12-30

## Context
The app has `es-CO` and `en` catalogs (SPEC §3.1), and `profiles.locale`
stores the user's language. Before #72 the UI text always used the default
locale: pages and the `(app)` shell called `getMessages(DEFAULT_LOCALE)`,
while money and dates already followed the profile. An English user saw
English numbers with Spanish labels.

The app runs with `cacheComponents`. A page's static shell is prerendered
once for everyone, and anything that reads the request (cookies, the
session) must render inside `<Suspense>`. The user's language comes from the
session, so it can't be known in the static shell. The six system categories
(`Otros gastos`, `Ajustes`…) are also seeded in Spanish for everyone.

## Decision
- **Source:** `profiles.locale`, through `getLocale()` / `getLocaleMessages()`
  in `src/lib/i18n/server.ts`. Both use React `cache` on top of
  `getProfilePrefs()`, so a request reads the profile once, and most loaders
  read it anyway.
- **Where:** only inside `<Suspense>`. Each page's async loader reads its own
  messages, after its first `Promise.all` that includes the profile, so it
  adds no round trip. Text that used to sit in the page outside the boundary
  (form titles, the Settings links) moved into the loaders.
- **Shell:** the header, tab bar and quick-add "+" stream in behind their
  existing `<Suspense>` boundaries. Their instant fallbacks have **no text**
  (blank labels of the same height, an inert "+"), so nothing ever shows in
  the wrong language. The layout stays mounted across navigations, so this
  happens only on a full page load. `<html lang>` is set from the client by
  `DocumentLang`, since the root layout can't read the session.
- **Before sign-in** (login, auth callbacks) and on the welcome step the
  locale is `es-CO`. There is no profile choice yet; #73 adds it.
  *Update (#73):* login and the auth callbacks stay `es-CO`. The welcome
  step starts from the browser's `Accept-Language`, read in its Suspense
  loader. It sends the client only the `welcome` section of both catalogs
  (a few strings), so the picker switches the screen with no round trip,
  and the choice is saved to `profiles.locale`. Settings › Idioma writes
  the same column and calls `refresh()`, which re-renders the whole tree,
  shell included.
- **System categories:** names stay user data, as stored. A system row whose
  name is still its default in any catalog shows the user's locale's name
  (`categoryDisplayName`, applied in the DB mappers). A renamed one shows as
  stored. No migration and no "renamed" flag: the default names are
  constants, checked against the seed by a unit test.

## Alternatives considered
- **A locale cookie** mirroring the profile. It saves the profile read, but
  it is still request data under `cacheComponents`, so it doesn't help the
  static shell. It can also drift from the profile across devices.
- **Locale in the URL** (`/en/...`), which lets each language prerender its
  own static shell. It rewrites every route, link and redirect for a choice
  most users make once.
- **Shipping both catalogs to the client** and picking one there. The page
  would still render once in the default language before switching, and
  every page would carry the other language's strings.
- **A `renamed` column on categories** to decide when to translate. It needs
  a migration and a backfill. Comparing with the known defaults gives the
  same answer.

## Consequences
- Every signed-in screen follows `profiles.locale`, and #73 only has to write
  that column for the whole app to switch.
- New page text must be read inside a `<Suspense>` loader through
  `getLocaleMessages()`, never through `getMessages(DEFAULT_LOCALE)` in the
  page. Server-only: client components keep receiving messages as props.
- On a full load, the header title and tab labels appear a moment after the
  shell. They used to be in the static HTML.
- An English user who creates their own "Other expenses" sees two entries
  with that name. Accepted.
- Amount **input** is still es-CO style in every locale (`parseAmount`,
  `formatAmountInput`, the pad's `,` key). Locale-aware input is a follow-up.
