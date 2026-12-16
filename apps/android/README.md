# Otto for Android

The owner's app: counter staff and the delivery person use it too. Karigars never do (they use WhatsApp and web links).

It photographs the scale display, reads it on the phone with ML Kit, hashes the photo, and sends both to the API, where the Checker decides. It shows what the API returns and nothing else: it never computes fine gold, losses, money or pass and fail (`docs/engineering/adr/0002-native-thin-apps.md`).

Spec: `docs/engineering/MOBILE-SPEC.md`. Look: `docs/engineering/DESIGN.md` (audit: `docs/engineering/DESIGN-AUDIT-ANDROID.md`). API contract: `docs/engineering/API.md`.

## Build and test

Needs JDK 17 and the Android SDK (platform 36.1, build tools 36 or newer). Gradle comes from the wrapper.

```sh
cd apps/android
echo "sdk.dir=$HOME/Library/Android/sdk" > local.properties   # once, if Android Studio has not made it
./gradlew :app:assembleDebug        # app/build/outputs/apk/debug/app-debug.apk
./gradlew :app:testDebugUnitTest    # JVM unit tests (112)
./gradlew :app:assembleRelease      # R8 release build, see "Release build"
./gradlew :app:assembleDemo         # small demo build on the sample workshop, see "Demo build"
```

## Release build

Release builds run R8 (`isMinifyEnabled` and `isShrinkResources`). The app's own keep rules are in `app/proguard-rules.pro` (kotlinx.serialization models and routes, the Retrofit service, Room's generated database, the WorkManager worker, ML Kit's registrar constructors, native and reflected classes); the libraries add their own. After changing R8 rules, open every screen of a release build, the camera included: an ML Kit rule gap only shows when Weigh opens.

Signing reads `apps/android/keystore.properties` when it exists:

```properties
storeFile=otto-release.jks      # relative to apps/android, or absolute
storePassword=...
keyAlias=otto
keyPassword=...
```

Without that file, release builds are signed with the debug key so they still build and install for testing, and Gradle prints a warning that says so. Such an APK is not for the Play Store.

To make the release key once:

```sh
cd apps/android
scripts/make-keystore.sh            # asks for the file name, alias and password; keytool asks for the certificate name
./gradlew :app:assembleRelease      # app/build/outputs/apk/release/app-release.apk, signed with the new key
```

The script runs `keytool` (from the JDK), asks for every password itself and never makes one up, then writes `keystore.properties` with mode 600. Both `keystore.properties` and `*.jks` are git-ignored: never commit them. Back up the keystore and its password somewhere safe; without them no update can be published under the same app.

A release build talks only to the real API (no sample data), and allows plain HTTP only to `10.0.2.2` and `localhost`.

### Demo build

A small build anyone can install to try Otto on a phone:

```sh
./gradlew :app:assembleDemo         # app/build/outputs/apk/demo/app-demo.apk, about 28 MB
```

- Optimised by R8 like release, from the same keep rules.
- Talks to the live API (`DEFAULT_BASE_URL`): **Use the sample workshop** signs in to the same sample workshop as [otto.zevora.io/demo](https://otto.zevora.io/demo), so a weighing made on the phone shows on the board. The offline sample and the other controls of a debug build stay one switch away (`ALLOW_SAMPLE`).
- Native code for arm64 and armv7 only.
- Installs next to the real app as `com.zevoralabs.otto.demo` (version name ends in `-demo`).
- Signed with the debug key, so it is for sharing and testing, never for the Play Store.

Sample data controls (the sample switch, "Use the sample workshop", Settings > Developer) follow `BuildConfig.ALLOW_SAMPLE`: on in debug and demo builds, off in release.

## Run on the emulator

```sh
~/Library/Android/sdk/emulator/emulator -avd Pixel_9 &
./gradlew :app:installDebug
adb shell am start -n com.zevoralabs.otto/.MainActivity
```

Or open `apps/android` in Android Studio and press Run.

## Fake API and real API

Debug builds start on **sample data**: `FakeOttoApi` keeps a sample workshop in memory (placeholder names such as Ravi, Biswajit, Manoj and Ruby Jewellers, numbers such as `+911000000000`) and plays the server's part, including a small imitation of the Checker, a simulated karigar tapping OK about 8 seconds after a weighing passes (`via: demo`), and the lot closing when its scrap is confirmed. Any phone and password sign in.

Switch it in either place (debug and demo builds):

- **Settings > Server > Switch to the real server** (or **Switch to sample data**), with a short confirmation.
- **Sign in screen: long-press the logo** for the server URL and the same switch.

Switching clears everything on the phone that belongs to the other side, so nothing from the sample ever shows against a real server: queued weighings and their photos (they were made against the other API), cached lists, the cached workshop, the fake's own in-memory data, and the session (a sample token means nothing to a real server, so you sign in again). The confirmation says how many weighings waiting to send will be deleted. `DataSourceSwitch` does this; `DataSourceSwitchTest` checks it.

With the switch off the app calls the real API at the **Server URL** (default `http://10.0.2.2:4000/v1`, which is the host machine as seen from the emulator). On a phone, use the laptop's LAN address; debug builds allow plain HTTP to any host, release builds only to `10.0.2.2` and `localhost`. **Use the sample workshop** on the sign in screen calls `POST /v1/demo/session` (debug and demo builds). Photo URLs the API returns on `localhost` are pointed at the configured server's host, since `localhost` on the emulator is the emulator itself.

Sample data extras in Settings > Developer (shown while sample data is on):

- **Sample checker result**: Pass, Readings disagree (the fake cloud reading turns `62.000` into `68.000`) or Warning (scales differ more than usual).
- **Demo display text**: the emulator camera shows no scale, so when ML Kit reads nothing and the fake API is on, this text is sent as the phone reading. The result screen says so. This never happens with the real API.

## Structure

```
app/src/main/java/com/zevoralabs/otto/
  OttoApp.kt, AppContainer.kt     hand-wired dependencies, one per process
  MainActivity.kt                 AppCompatActivity (per-app languages back to Android 8)
  data/
    model/Models.kt               API.md shapes (kotlinx.serialization)
    api/OttoApi.kt                the interface every screen goes through
    api/RetrofitOttoApi.kt        real client; errors become ApiException or OfflineException
    api/WeighingMultipart.kt      the multipart body of POST /weighings
    fake/FakeOttoApi.kt           in-memory sample workshop (debug setting)
    settings/SettingsStore.kt     DataStore: token, server URL, fake switch, last copy of the workshop name and scale
    local/OttoDatabase.kt         Room: offline queue and list cache
    queue/WeighingQueue.kt        ordered sending, safe retries by clientId
    queue/SendWeighingsWorker.kt  WorkManager job that drains the queue when online
    OttoRepository.kt             lists with an offline cache, workshop settings, weighings through the queue
    RecentWeighings.kt            Today's list: the API's recent weighings, with ones still on the phone on top
    DataSourceSwitch.kt           sample data on or off, clearing what belongs to the other side
    Connectivity.kt               online or offline, for the sync status
  camera/
    PhotoHash.kt                  SHA-256 of the JPEG bytes
    GuideFrame.kt                 guide frame in the preview and in the captured image
    ScaleTextReader.kt            ML Kit text recognition (Latin, bundled model)
  ui/
    theme/                        DESIGN.md tokens; Anek for titles and the big figure, Geist (tabular figures) for the rest
    format/WeightText.kt          "62.000" -> "62.000 g" (narrow no-break space), padding only, never rounding
    format/PhotoUrls.kt           points localhost photo URLs at the configured server
    format/Units.kt               form input to integers (bp, paise, mg) without floats
    components/                   cards, list rows, chips, status dots, buttons, Why? disclosures
    nav/                          type-safe routes, bottom bar (Today, Lots, Needs you, People); tabs pop back to Today
    help/                         the "?" that speaks a short explanation (TextToSpeech)
    signin/ home/ parties/ lots/ weigh/ needsyou/ papers/ settings/
app/src/main/res/values*/strings.xml   en, plus draft ml, hi, bn, ta (need native review)
app/src/main/res/font/                 Geist and Anek (Latin, Malayalam, Tamil, Bangla, Devanagari; OFL, see third_party/fonts)
app/src/test/                          unit tests
```

## Workshop settings and Today

- **Settings > Workshop** reads the name and the scale profile (2 or 3 decimals, capacity in grams) from `GET /v1/workshop` and saves both with one `PATCH /v1/workshop`. Only the owner can change them; others see them read-only. The API's copy is cached (Room, plus the name and scale in DataStore), so Settings and Today still show them offline, marked "Offline · saved 10:42".
- **Today** shows the workshop name from the API, and its **Recent weighings** come from `GET /v1/weighings?limit=20&mine=false` (every phone in the workshop, newest first), with any weighing still queued on this phone on top as "Waiting to send" (or "Not sent" if the API refused it). The list refreshes when the queue sends something.

## How a weighing travels

1. Weigh: choose the step (give, take back, deliver, metal in) and the lot. Take back is the piece first; its result offers "Weigh the scrap" next, and confirming the scrap closes the lot.
2. Camera: CameraX preview with a guide frame; ML Kit reads the text inside the frame live.
3. Capture: one JPEG in memory. The app hashes exactly those bytes (SHA-256), records the capture time, makes a `clientId` (UUID), crops the photo to the guide and reads it once more on the phone. The raw text is the `phoneReading`.
4. The photo is written to app storage and the weighing goes into the Room queue. The queue sends the oldest waiting weighing first; if it cannot be sent, nothing after it is sent either. Every retry uses the same `clientId`, so the API returns the first result instead of a duplicate.
5. Online, the result shows straight away. Offline, it says "Will send when online" and WorkManager sends it later with backoff.
6. While a weighing waits for the other side, the result screen asks `GET /weighings/:id` every 4 seconds and shows pending, locked or disputed.

## Rules the app keeps

- Weights are shown as the API sends them, three decimals, a narrow no-break space and `g`, with tabular figures (no monospace, per DESIGN.md).
- Numbers never change with the language: counts are passed into strings as text, and dates keep ASCII digits.
- Every string comes from `strings.xml`. The four translations are drafts marked for native-speaker review.
- No real names, phone numbers or photos in code, sample data, tests or screenshots.

## Screenshots

In `apps/android/docs/screenshots/`, taken on the `Pixel_9` emulator (sample data only), before Anek and the design audit. Screenshots after both are `docs/screenshots/android-*.jpg` at the repo root (`-ml` for Malayalam).

| File | Screen |
|---|---|
| `sign-in.png` | Sign in |
| `home.png`, `home-lists.png` | Home: gold out, Weigh, needs you, lots at risk, recent weighings (from the API), karigars |
| `lots.png` | Lots (open) |
| `lot-detail.png` | An open lot: given, back so far, steps, chain check |
| `lot-detail-closed.png` | A closed lot: final loss, steps, chain events behind Details |
| `weigh-choose.png`, `weigh-camera.png` | Weigh: step and lot, then the camera with the guide frame and live reading |
| `weigh-passed.png`, `weigh-locked.png` | Accepted, waiting for the other side; then locked after the (simulated) OK |
| `weigh-blocked.png` | Not accepted: the readings disagree, with the API's own text behind Why? |
| `needs-you.png` | Otto AI's next draft with Approve, Edit, Don't send and the reason behind Why? |
| `people.png` | Karigars and what each holds |
| `settings.png` | Settings: workshop name and scale (from the API), language, queue, server and the sample data switch |
| `real-api-home.png`, `real-api-lot-detail.png` | The same app against the running API (`POST /v1/demo/session`, sample workshop) |
