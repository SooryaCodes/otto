# Learnings

Things that cost time to find out. Newest first.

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
