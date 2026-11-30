# 0002. Native Android now, Swift iOS later, both thin clients

Date: 2026-11-30. Status: accepted.

## Context
The owner app needs a good camera and an on-device reading of the scale display. Workers and karigars mostly use entry-level Android phones. There is no Apple Developer account yet, so an iOS app cannot be distributed. We may need iOS quickly later.

## Decision
- Android app in Kotlin with Jetpack Compose, CameraX and ML Kit text recognition.
- No cross-platform framework.
- All rules live in the API and `packages/domain`. The app shows data, takes photos and queues them offline.
- The app's API client is generated from the API's OpenAPI spec; strings live in shared translation files; screens are written down in `docs/engineering/MOBILE-SPEC.md`.

## Consequences
An iOS app in Swift and SwiftUI is mostly screens: the same spec, a generated Swift client, Apple Vision for the on-phone reading. No backend change.
