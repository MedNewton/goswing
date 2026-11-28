# Web preview (fake data)

Runs the real app in a browser with a fake signed-in user and fake API responses,
so screens can be checked and screenshotted without a device, Clerk or the API.
It is **off by default**: nothing here is bundled into the iOS/Android app.

```bash
npm run preview:web            # http://localhost:8099
node preview/shot.js out.png   # 390×844 screenshot (Playwright)
node preview/shot.js out.png Discover          # click visible text first
node preview/shot.js out.png "@Close"          # click by accessibility label
```

How it works (`GOSWING_PREVIEW=1`, see `metro.config.js`):

| Real module | Preview stand-in |
| ----------- | ---------------- |
| `@clerk/clerk-expo` | `mocks/clerk.tsx` — always signed in |
| `react-native-maps` | `mocks/maps.tsx` — drawn backdrop, markers projected from coordinates |
| `expo-location` | `mocks/location.ts` — fixed position in Paris 11e |
| `fetch` to the API | `api/mockFetch.ts` → handlers in `fixtures/*.ts` |
| `fetch` to the GoSwing web app | `api/mockFetch.ts` → `fixtures/web.ts` |

Add fake responses for your area in `fixtures/<area>.ts` (`map`, `discover`,
`bookings`, `profile`); they take precedence over `fixtures/core.ts`.
Dates in fixtures are relative to now (`fixtures/time.ts`) so "live now" and
"tonight" states always show.

## GoSwing web app routes and Clerk-only flags

`npm run preview:web` also sets two app variables:

- `EXPO_PUBLIC_GOSWING_WEB_URL=http://preview-web.local` — the goswing-admin
  mobile routes (Google venue details, photos, username availability, see
  `lib/api/web.ts`). Requests to that host are answered by `fixtures/web.ts`:
  Google details for the preview venues and OpenStreetMap places (Studio Neuf,
  Maison Sauvage, Café Charbon… — "The Frog Bastille" has none), an SVG
  placeholder for photos, and usernames (`mehdi.night` available, `goswing`
  reserved, `lina` taken). Add `?noWeb` to the URL to make those routes answer
  503 ("not configured").
- `EXPO_PUBLIC_CLERK_USERNAME=1` — usernames saved in Clerk. Open the preview
  with `?noPhase4` so the fake Odoo profile has no username / bio / date of
  birth and the Clerk path is used. The Clerk stand-in (`mocks/clerk.tsx`)
  saves `username` and `unsafeMetadata` in `localStorage`, so saved values
  survive a reload; `lina`, `goswing`… are rejected on save like real Clerk
  (`form_identifier_exists`).

To check the app without them (today's behaviour), start Expo without the two
variables and with `--clear` (they are inlined at build time):

```bash
GOSWING_PREVIEW=1 EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_preview npx expo start --web --port 8099 --clear
```
