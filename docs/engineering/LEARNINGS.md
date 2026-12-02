# Learnings

Things that cost time to find out. Newest first.

## 2026-12-02 (trust, web design)
- **The reply intent eval found a real safety bug on its first run.** In Bengali, "not right" (ঠিক নেই, thik nei) was read as OK and could have locked a weighing. An OK word with a negation beside it is now a problem. On the held-out set every language is 80 to 100% right with zero false OKs, and every miss goes to unclear.
- **A colon after a word hid it from the reply classifier.** Tokens now strip `:` and `;` too.
- **New code must send through `OutboxService.toParty`,** never `messenger.send*` directly, or it skips the opt-in and 24-hour window rules.
- **The `otto` database role cannot create databases.** Make a test database as the local superuser: `createdb -h localhost -O otto <name>`.
- **(web) A button whose `formAction` is a server action loses its own name and value:** React renames it `$ACTION_REF_n`. The HUID Mark sold, melted and returned buttons never sent their status because of it. Bind the value into the action.
- **(web) CSS outside a cascade layer beats Tailwind v4 utilities.** Put component CSS in `@layer components`.
- **(web) Next 16's dev badge sits bottom-left, over the sidebar's user row.** `devIndicators: false` in `next.config.ts`.
- **(web) Full-page CDP screenshots show entrance-animated parts blank.** Capture with reduced motion.
- **The space before a unit is a special character.** The web puts a thin space (U+2009) in JSX and Android a narrow no-break space (U+202F). A find and replace typed with a normal space silently misses both.

## 2026-12-01 (planner, papers)
- **Drizzle's migrator skips any migration whose journal `when` is older than the newest one already applied,** without an error. It came up on three branches as they merged: once 0008 ran on a shared database, 0004 and 0005 were skipped. Merge migrations in `when` order, give every new migration a later `when` than any already merged, and never apply a later migration to a shared database first. A shared database must get 0004 to 0007 before 0008. Fresh databases are fine.
- **Parallel builders picked the same table name.** Agree table and route names before work runs in parallel.
- **The scratchpad was shared between builders and a helper script was overwritten.** Keep scripts in a private subfolder.
- **Sarvam text to speech:** `bulbul:v4-flash` needs persona speakers and has none for `ml-IN`; `bulbul:v3` with `shubh` covers all five languages. Opus was refused at the default 22050 Hz, so ask for 16 kHz. WhatsApp shows only Ogg Opus as a voice note, so check for the Ogg header (`OggS`) and fall back to MP3.
- **(web) Lint's `react-hooks/purity` rejects `Date.now()` in render,** server components included. Use a helper.
- **The ITC-04 offline tool is an Excel workbook that reads and writes JSON only.** Otto's CSV follows the sheet's column order, for pasting from row 7.
- **BIS prescribes no fixed sentence for the purity line on a sale bill;** clause 7.4 names the four HUID states. Otto's line follows the BIS jeweller FAQ, question 19.
- **The BSA Schedule text for the Section 63(4) certificate** comes from the Gazette (the PRS copy), cross-checked with AdvocateKhoj. The Gazette's colon and dash after a heading is printed as a colon and a hyphen (`:-`), to keep the no-dash rule.

## 2026-11-30 (touch, advances)
- **The API and the web read `@otto/domain` from `dist`.** Run `pnpm -F @otto/domain build` after a domain change, or the e2e tests fail to import.
- **A Drizzle `text` enum is TypeScript only.** The new dispute stage `assay` needed no SQL.
- **Android's `OttoJson` has `explicitNulls = false`:** optional fields are left out, which Zod's `.optional()` needs (it rejects null).
- **A Room version bump needs a `Migration`,** and ksp writes `app/schemas/.../N.json`. Commit it.
- **`pnpm typecheck` in `apps/api` takes about 2 minutes,** longer than a 120 second tool timeout.
- **(web) The settlement page expected fields the API never sent** (period and a pending status). One adapter in `client.ts` now maps them.

## 2026-11-30 (android, settings, recent list, release)
- **R8 full mode broke ML Kit in the release build, and only on the Weigh screen.** ML Kit creates its registrars (`TextRegistrar`, `VisionCommonRegistrar`) by name from manifest meta-data. firebase-components ships `-keep class * implements ComponentRegistrar`, but in R8 full mode (AGP 8+ default) a keep rule without members no longer keeps the no-argument constructor, so logcat showed `NoSuchMethodException: TextRegistrar.<init> []` at start (as a warning) and the app crashed later with an obfuscated NPE when `TextRecognition.getClient` ran. Fix in `proguard-rules.pro`: `-keep class * implements com.google.firebase.components.ComponentRegistrar { <init>(); }`. The release build compiled and Today worked, so open every screen of a release build, the camera included; R8's class merging also made the crash's mapping point at a CameraX class.
- **Port 4000 is not always Otto's API.** Another local server can hold it (every route then says `Cannot GET`). Check that `GET /v1/health` returns `{"ok":true,...}` before blaming the app, and run Otto on another port with `PORT=4010` if needed (from the emulator: `http://10.0.2.2:4010/v1`). In the app, change the server with a long-press on the Sign in logo.
- **`uiautomator dump` never returns while the CameraX preview is on screen.** It waits for the UI to go idle, and a live preview never does, so a scripted tap by text hangs on the Weigh camera. Tap the shutter by coordinates (`adb shell input tap 540 2100` on Pixel_9) and check with `screencap`.
- **Under host load in the hundreds the emulator's `system_server` dies** (`DeadSystemException`, then `Can't find service: activity`) and Android restarts inside the running emulator. Wait for `adb shell service check activity` to say found, then relaunch the app; anything in flight (a capture) is lost.
- **A release build with R8 and lint vital took 12.5 minutes** on the loaded Mac (debug plus tests about 4). Build once, then test, rather than iterating on the release variant.
- **The release key needs one password, not two.** The JDK's default keystore type is PKCS12, which ignores a separate key password, so `scripts/make-keystore.sh` asks once and passes it to `keytool` through the environment (`-storepass:env`), never on the command line.
- **Sign-out now forgets the cached workshop name and scale.** They belong to the signed-in workshop; Today asks `GET /workshop` again after the next sign in.

## 2026-11-30 (web, redesign)
- **A long-running `next dev` (Turbopack with its filesystem cache) kept serving stale modules** after a batch of file rewrites: the old `board-view.tsx` and the old `globals.css` stayed live even after touching the files, while new files were picked up. Restart the dev server after a large refactor, or check with `OTTO_FAKE_API=1 next build` and `next start` on another port.
- **Renaming a `next/font` variable drops the page to Times without an error.** `--font-sans` is a list of `var()`s; if one is undefined, the whole `font-family` is invalid at computed time. Every font variable must be on `<html>`.
- **The running API's `GET /records/:token` returns a summary** (`goldHandled`, `onTimePercent`, `wastage`, `disputes`, `since`, `consent`), not the balance, lots and entries the web type assumed, so the lender page threw a 500 on the real API. `RecordView` and the fixture now follow the API.
- **The real API's sample photos are 1x1 PNGs,** so photo tiles look empty against it; fixtures mode draws a scale (`/sample-photo`). Use fixtures for screenshots that show photos.

## 2026-11-30 (Android)
- **The newest AndroidX releases need compileSdk 37.** Compose BOM 2026.08 and later (UI 1.12+, Material3 1.5), core 1.19, lifecycle 2.11, navigation 2.10, OkHttp 5.5 and Coil 3.6 all declare `minCompileSdk=37`; with only platform 36.1 installed, `checkAarMetadata` fails with 23 issues. The app pins BOM 2026.06.01, core 1.18.0, lifecycle 2.10.0, navigation 2.9.8, OkHttp 5.4.0 and Coil 3.5.0 until platform 37 is installed. To check a version without a build: unzip the AAR and read `META-INF/com/android/build/gradle/aar-metadata.properties`.
- **AGP 9.5 needs Gradle 9.6 or newer and compiles Kotlin itself.** Do not apply `org.jetbrains.kotlin.android`; declaring the compose and serialization plugins at the root aligns the Kotlin Gradle plugin to their version (2.4.21 here). Set `buildFeatures.buildConfig = true` for BuildConfig fields.
- **The emulator stalls when the Mac is overloaded.** A windowed `Pixel_9` froze at 0% CPU during a Gradle build (adb hung, `adb protocol fault`); restarting it with `-no-window` (a cold boot, since the renderer changes) brought it back. With the host load average in the hundreds, even system apps hit ANRs and our app took 87 s to start, so take emulator screenshots with Gradle stopped (`./gradlew --stop`).
- **Compose `statusBarsPadding()` consumes the inset.** Putting it once around the `NavHost` stops scrolled content drawing under the status bar and makes the per-screen paddings no-ops.

## 2026-11-30
- **Sarvam marks `saarika:v2.5` deprecated.** The default is `saaras:v4` on the same `/speech-to-text` endpoint, with `mode=transcribe` (original language, numbers as digits). Independent benchmarks put word error rates for Malayalam, Tamil and Bengali at 20 to 35%, so a voice reply is read back and only a tap locks.
- **Puppeteer's own Chrome did not launch in the arm64 API image** ("Could not find Chrome" even with the cache copied). The image now installs Debian's `chromium` and sets `PUPPETEER_EXECUTABLE_PATH`, with `PUPPETEER_SKIP_DOWNLOAD=true` at build time; it works on amd64 and arm64 and the build is faster.
- **(web) `create-next-app` 16.4 turns on Cache Components and Partial Prefetching by default.** Every request-time read then needs a Suspense boundary. The web turns both off (`next.config.ts`) because all its pages are per request.
- **(web) `next dev` writes `AGENTS.md` when it detects a coding agent,** and its text has em dashes. `agentRules: false` in `next.config.ts` stops it and removes the file.
- **(web) A lot's events are a slice of the workshop chain,** so `verifyChain` on them fails (seq has gaps). The replay re-hashes each event with `eventHash` and checks links only where seq is consecutive; the API's `verify` covers the whole chain.
- **(web) shadcn 4.23 `init` takes `-b radix -p nova`** (not `radix-nova`) and adds the `cn` package in place of clsx plus tailwind-merge.
- **(web) `revalidatePath` inside a `useActionState` action re-renders the page** and can drop the client state that shows the result (the bench "Locked" message vanished). The bench action does not revalidate.
- **NestJS 12 is ESM-only** and its CLI (`nest new`, `nest generate`) needs Node 22.22.3+, 24.15+ or 26+. New projects default to Vitest. Running an app needs Node 20.19+ (for `require(esm)`).
- **Prisma's `latest` npm tag pointed at an 8.0 release candidate** on this date (7.10.1 was tagged `prev`). We use Drizzle instead.
- **`@noble/hashes` v2 needs explicit `.js` subpaths:** `@noble/hashes/sha2.js`, `@noble/hashes/utils.js`.
- **Homebrew Node broke after a simdjson upgrade** (`Library not loaded: libsimdjson.27.dylib`). `brew upgrade node` fixed it.
- **Fine gold rounding must be fixed in one place.** Rounding each weighing separately and rounding a sum differ by a milligram; balances round per weighing (`fineMg` on each locked weighing, gross plus scrap for returns).
- **Zod 4 applies `.default()` values inside `.partial()`.** `createSchema.partial()` for a PATCH silently filled every missing field with its default, so changing a person's number reset their language and terms. Write PATCH schemas out with `.optional()` and no defaults.
