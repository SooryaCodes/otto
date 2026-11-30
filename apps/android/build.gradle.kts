// Top-level build file. AGP 9 compiles Kotlin itself (built-in Kotlin), so there is no
// kotlin-android plugin here. Declaring the compose and serialization plugins aligns the
// Kotlin Gradle plugin to the version in libs.versions.toml.
plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.kotlin.serialization) apply false
    alias(libs.plugins.ksp) apply false
}
