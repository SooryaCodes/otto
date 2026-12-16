import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.ksp)
}

// Release signing. apps/android/keystore.properties (git-ignored, made by scripts/make-keystore.sh)
// holds storeFile, storePassword, keyAlias and keyPassword. Without it, release builds are signed
// with the debug key so they still build and install for testing, and Gradle says so.
val keystorePropsFile: File = rootProject.file("keystore.properties")
val keystoreProps = Properties().apply {
    if (keystorePropsFile.exists()) keystorePropsFile.inputStream().use { load(it) }
}
val hasReleaseKey = keystorePropsFile.exists()
if (hasReleaseKey) {
    val missing = listOf("storeFile", "storePassword", "keyAlias", "keyPassword").filter { keystoreProps.getProperty(it).isNullOrBlank() }
    if (missing.isNotEmpty()) throw GradleException("keystore.properties is missing: ${missing.joinToString()}")
    val store = rootProject.file(keystoreProps.getProperty("storeFile"))
    if (!store.exists()) throw GradleException("keystore.properties points at ${store.path}, which does not exist")
} else if (gradle.startParameter.taskNames.any { it.contains("Release", ignoreCase = true) || it.contains("bundle", ignoreCase = true) }) {
    logger.warn(
        "WARNING: apps/android/keystore.properties not found. This release build is signed with the DEBUG key: " +
            "fine for testing, not for the Play Store. Run scripts/make-keystore.sh to make a release key.",
    )
}

android {
    namespace = "com.zevoralabs.otto"
    compileSdk {
        version = release(36) {
            minorApiLevel = 1
        }
    }

    defaultConfig {
        applicationId = "com.zevoralabs.otto"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
        // Default server for the emulator (10.0.2.2 is the host machine). Changeable in Settings.
        buildConfigField("String", "DEFAULT_BASE_URL", "\"http://10.0.2.2:4000/v1\"")
    }

    signingConfigs {
        if (hasReleaseKey) {
            create("release") {
                // storeFile is relative to apps/android (or absolute).
                storeFile = rootProject.file(keystoreProps.getProperty("storeFile"))
                storePassword = keystoreProps.getProperty("storePassword")
                keyAlias = keystoreProps.getProperty("keyAlias")
                keyPassword = keystoreProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        debug {
            // Debug builds start on the in-memory sample workshop; Settings switches to a real server.
            buildConfigField("boolean", "DEFAULT_USE_FAKE", "true")
            buildConfigField("boolean", "ALLOW_SAMPLE", "true")
        }
        release {
            buildConfigField("boolean", "DEFAULT_USE_FAKE", "false")
            buildConfigField("boolean", "ALLOW_SAMPLE", "false")
            // R8: shrink, optimise and obfuscate code, then drop unused resources.
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.getByName(if (hasReleaseKey) "release" else "debug")
        }
        // A small build anyone can install to try Otto: optimised like release, talks to the live API
        // (the sample workshop there is the one on otto.zevora.io/demo), keeps the offline sample one
        // switch away, is signed with the debug key, and installs next to the real app.
        create("demo") {
            initWith(getByName("release"))
            buildConfigField("String", "DEFAULT_BASE_URL", "\"https://api-production-b43a060e.up.railway.app/v1\"")
            buildConfigField("boolean", "DEFAULT_USE_FAKE", "false")
            buildConfigField("boolean", "ALLOW_SAMPLE", "true")
            applicationIdSuffix = ".demo"
            versionNameSuffix = "-demo"
            signingConfig = signingConfigs.getByName("debug")
            matchingFallbacks += listOf("release")
            ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a") }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    androidResources {
        // Per-app language picker (Android 13+) reads res/xml/locales_config.xml.
        generateLocaleConfig = false
    }

    testOptions {
        unitTests {
            // android.util.Log and friends return defaults in JVM unit tests.
            isReturnDefaultValues = true
        }
    }
}

ksp {
    arg("room.schemaLocation", "$projectDir/schemas")
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.appcompat)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.process)
    implementation(libs.androidx.navigation.compose)

    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons.core)
    debugImplementation(libs.androidx.compose.ui.tooling)

    implementation(libs.androidx.camera.core)
    implementation(libs.androidx.camera.camera2)
    implementation(libs.androidx.camera.lifecycle)
    implementation(libs.androidx.camera.view)
    implementation(libs.androidx.camera.mlkit.vision)
    implementation(libs.mlkit.text.recognition)

    implementation(libs.androidx.room.runtime)
    implementation(libs.androidx.room.ktx)
    ksp(libs.androidx.room.compiler)
    implementation(libs.androidx.work.runtime.ktx)
    implementation(libs.androidx.datastore.preferences)

    implementation(libs.retrofit)
    implementation(libs.retrofit.kotlinx.serialization)
    implementation(libs.okhttp)
    implementation(libs.okhttp.logging)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.coil.compose)
    implementation(libs.coil.network.okhttp)
    implementation(libs.coil.svg)

    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.okhttp.mockwebserver)
}
