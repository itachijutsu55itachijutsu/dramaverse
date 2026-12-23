# Verification record · 28 November 2026

| Check | Observed outcome |
|---|---|
| Dependency install | Clean npm ci completed with the workspace lockfile. Expo's dependency compatibility check reported up-to-date native dependencies. |
| Static checks | TypeScript checked the Express API, MongoDB models, worker, policy and database tests, and the Expo mobile project. Next.js checked its own workspaces during production builds. |
| Policy and HTTP | 18 passing tests, covering release and expiration boundaries, locked access, territory restrictions, token expiry, invalid IDs, health/readiness, admin authentication and unsigned webhooks. |
| MongoDB integration | Three passing integration tests against a local MongoDB replica set. Catalog test drove the real HTTP API, real MongoDB and an ephemeral RSA key. A test fixture represented a provider-ready asset. Signature verification was local. |
| Verified email accounts | Cross-device wallet recovery, code/device binding, replay rejection, preservation of conflicting funded wallets and logout-all passed. The test captured the outbound provider request locally. |
| VIP access policy | Passed tests for store environment separation, expiration, grace periods, refunds and cancellation with remaining paid time. Apple, Google and RevenueCat sandbox transactions remain outstanding. |
| Wallet concurrency | Five simultaneous daily check-ins yielded one credit. Two distinct 4-coin unlock requests competed for a 5-coin balance. One succeeded, one returned HTTP 402, a repeated successful unlock added no debit and the ledger ended with two entries and one earned coin. |
| Web and studio | Both Next.js production builds completed. The smoke test started real web, studio and API processes. It created/published a staging series through the studio proxy, checked SSR output, opened a browser wallet, claimed a daily reward, checked the cookie-backed balance and confirmed a cross-origin write was rejected. The test unpublished its series afterward. |
| Queue | Started BullMQ against Redis 7.4.2 and verified the recurring reconciliation job registered, ran and scheduled its next run. The queue contained no live provider upload. |
| Native packaging | Expo exported Hermes bundles for Android and iOS. Expo prebuild generated native projects for both platforms. Development-client compilation, signing, installation and physical playback remain outstanding. |

The local MongoDB runtime that could start in this environment was 6.0.26. The supplied Compose definition uses 8.0 for development. Docker was unavailable here, so Compose and the GitHub Actions workflow await execution on a compatible host. Synthetic fixtures appear only inside tests and the explicitly invoked private staging smoke script. No production account, real purchase, real ad impression or real stream was used.

## Reproduce

Run the README commands for the API checks and database tests. Run both Next build scripts. From apps/mobile run npx expo install --check, npx expo prebuild --no-install --platform android, npx expo prebuild --no-install --platform ios and npx expo export --platform android --platform ios. On Linux, export supports both platforms. Building a signed iOS application requires compatible Apple build infrastructure.

For the full-stack smoke test, start both production Next servers, the API, MongoDB and Redis in a private test environment. Enable a positive DAILY_REWARD_COINS. Set WEB_ORIGIN on the viewer to its exact externally visible origin. Set SMOKE_WEB, SMOKE_STUDIO and ADMIN_TOKEN in the shell executing node scripts/smoke.ts. It creates an anonymous wallet and an unpublished staging record after testing. Do not run this against a live customer catalog.
