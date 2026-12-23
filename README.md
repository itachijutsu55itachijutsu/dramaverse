# DramaVerse

A short-drama streaming monorepo for private development and staging. A publisher can create a series, upload an episode directly to Mux, publish it after processing, and expose it through a signed HLS stream. Viewers can browse without registering, save a series, resume playback, and unlock coin-priced episodes with earned coins. The release checklist records outstanding commercial features.

Email-verified accounts retain wallet and episode entitlements across devices. Native VIP plans load from RevenueCat, and the server checks membership for protected episodes. See [account setup and store sandbox testing](docs/ACCOUNTS_AND_VIP.md).

## Start on your computer

1. Install Node 24, npm and Docker with Compose. Extract this archive and open a terminal in the directory containing package.json.
2. Run the following commands. The database needs replica-set transactions even for a single-machine development setup.

   ```sh
   npm ci
   cp .env.example .env
   docker compose up -d --wait
   npm run check
   npm test
   TEST_MONGO_URI='mongodb://127.0.0.1:27017/?replicaSet=dv' npm run test:db
   ```

3. Generate an operator credential with the command below. Put the output in ADMIN_TOKEN in the root .env. The studio asks for this credential when opened. Keep it server-side except when entering it in your own operator browser. Keep the studio private during staging.

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

4. Start the API, worker, website and studio in four terminals at the repository root.

   ```sh
   npm run api
   npm run worker
   npm run web
   npm run admin
   ```

   Open http://localhost:3000 for the viewer and http://localhost:3001 for the studio. The API status is at http://localhost:4000/ready. A fresh database contains no series. The public homepage shows its empty state until a series is published.

5. For mobile, copy apps/mobile/.env.example to apps/mobile/.env. Set EXPO_PUBLIC_API_URL to an HTTPS staging API reachable from the phone and EXPO_PUBLIC_WEB_URL to the corresponding viewer website. A phone's localhost points to the phone. Run development builds from apps/mobile using the steps below. Keep all provider secrets out of EXPO_PUBLIC variables.

   ```sh
   cd apps/mobile
   npx eas-cli login
   npx eas-cli init
   npx eas-cli build --profile development --platform android
   # On iOS, configure your Apple team and device signing first.
   npx eas-cli build --profile development --platform ios
   npx expo start --dev-client
   ```

   Install the resulting development build on your registered device and connect it to Metro. The account owner chooses the final app identifiers before store registration. Update app.config.js and the EAS project ID from init. With dynamic Expo config, apply the exact project ID from EAS when prompted.

## Configure a video and publish a series

Use the same Mux environment for access tokens, signing keys and webhooks. In that environment, create API credentials with the required video read/write permissions. Set MUX_TOKEN_ID and MUX_TOKEN_SECRET on the API and worker. Create a video signing key, set MUX_SIGNING_KEY_ID and the base64-encoded private key from Mux in MUX_PRIVATE_KEY on the API. Set ADMIN_ORIGIN to the exact browser origin of the studio, including scheme and port. The provider uses this for direct browser uploads.

Register a Mux webhook at the public HTTPS API URL followed by /webhooks/mux. Save its signing secret as MUX_WEBHOOK_SECRET on the API. Subscribe to video upload and asset events. Restart the processes after editing environment variables. Localhost cannot receive remote events; use a staging endpoint or the included worker and manual sync while developing.

1. Open the studio, enter the operator token, and create a draft with an original title, slug, summary, language, genres and an HTTPS poster you own or license.
2. Add an episode, choose a season and episode number, set its release time, and select free or coins. Upload a licensed video file. Keep the studio open until upload completion.
3. Refresh the studio or select Sync status. The server reads provider state. Processing must finish and a signed playback ID must exist before publishing.
4. Publish the episode and series. Open its public series page and watch the episode on a supported browser and physical phone. Videos travel from Mux's CDN to the viewer.
5. For a coin test, set DAILY_REWARD_COINS to 5 and restart the API. Create a second episode priced at 4, check in under Profile, and unlock it. Refresh and retry. The balance should stay at 1. This is earned currency. These steps perform no store purchase.
6. To curate Home, enter the series slugs in display order under Homepage collections. Set the collection's position and optional start/end window, language and sponsorship label. Browser and native clients currently request the default English collection set.

The app signs short-lived playback tokens only after checking series visibility, episode readiness, publication, release date, license expiry and eligibility. Token expiry is bounded by the license end. An already issued bearer token can remain valid until expiry after unpublishing. Geo-restricted items are denied until a trusted territory resolver is configured in code. Protected offline viewing requires a native download manager, encrypted storage, persistent-license acquisition, renewal and deletion. Mux supports persistent licenses; the clients in this archive do not implement them. DRM reduces copying risk and cannot guarantee prevention of recording.

## Private staging deployment

| Target | Directory / command | Configuration |
|---|---|---|
| Atlas | Dedicated staging database user and replica set | MONGO_URI with least-privilege read/write access to the app database. Restrict network access to your deployment. |
| Redis | Private Redis on Railway | REDIS_URL on the worker, persistence enabled, noeviction. |
| Railway API | Repository root; install npm ci; start npm run api | Root .env.example server variables. Use Railway's assigned PORT. Health path /ready. Expose HTTPS only. |
| Railway worker | Same repository and install; start npm run worker | MONGO_URI, REDIS_URL, MUX_TOKEN_ID and MUX_TOKEN_SECRET. No public domain required. |
| Vercel viewer | Separate project rooted at apps/web, Next.js preset | Include source outside the root directory so shared brand config is available. API_ORIGIN points to the HTTPS API and is read server-side. Set WEB_ORIGIN to the exact public HTTPS viewer origin for cookie security and origin checks. |
| Vercel studio | Separate project rooted at apps/admin, Next.js preset | Same shared-source setting and API_ORIGIN. Apply deployment access controls. Put the studio HTTPS origin in the API's ADMIN_ORIGIN. |
| EAS | apps/mobile, development or preview profiles | EXPO_PUBLIC_API_URL and EXPO_PUBLIC_WEB_URL set for the build environment. Store builds and submission are outstanding. |

Use a private Git repository for this source. Commit source, the lockfile and environment templates. Keep actual .env files, credentials and signing materials outside Git. No external repository or deployment was created in this checkpoint.

## Code map

| Location | Responsibility |
|---|---|
| apps/api/src | Catalog, editorial campaigns, Mux provider adapter, playback decisions and guest wallet. |
| apps/worker/src | BullMQ scheduled reconciliation and recovery of interrupted upload allocation. |
| apps/web/app | Server-rendered viewer, same-origin playback and wallet routes, browser player. |
| apps/admin/app | Private staging operator interface and bearer-authenticated API forwarding. |
| apps/mobile | Native viewer, local library, player, guest wallet and EAS profiles. |
| packages/config | Brand name, core colors, optional logo, domain and contact fields. Some store identifiers and screen styles still require separate configuration. |
| packages/policy | Shared release and rights policy with boundary tests. |
| tests | Policy, HTTP, MongoDB integration and concurrent wallet tests. |
| docs | Research, verification record and feature-by-feature continuation manifest. |

## Provider references

[Mux signed playback](https://www.mux.com/docs/guides/secure-video-playback) · [Mux DRM](https://www.mux.com/docs/guides/protect-videos-with-drm) · [Mux Node SDK](https://github.com/muxinc/mux-ts) · [Expo Video](https://docs.expo.dev/versions/latest/sdk/video/) · [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/) · [RevenueCat webhooks](https://www.revenuecat.com/docs/integrations/webhooks) · [AdMob rewarded SSV](https://developers.google.com/admob/android/ssv)
