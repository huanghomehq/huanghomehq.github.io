plugins {
    id("com.android.application")
}

android {
    namespace = "com.huanghome.kiwiplay"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.huanghome.kiwiplay"
        minSdk = 22          // Fire OS 5+ ; the Fire HD 8 runs Fire OS 7/8 (Android 9/11)
        targetSdk = 34
        // CI passes the run number so every build installs as an update over the last one.
        versionCode = (System.getenv("KIWI_VERSION_CODE") ?: "1").toInt()
        versionName = "1." + (System.getenv("KIWI_VERSION_CODE") ?: "1")
    }

    // Signed with the family's private key, supplied by GitHub secrets at build time (never stored in
    // the repo). The same key every time, so each new APK installs over the old one and keeps his
    // name, settings, drawings and progress.
    signingConfigs {
        create("family") {
            storeFile = file(System.getenv("KIWI_KEYSTORE_FILE") ?: "missing.keystore")
            storePassword = System.getenv("KIWI_KEYSTORE_PASSWORD") ?: ""
            keyAlias = "kiwiplay"
            keyPassword = System.getenv("KIWI_KEYSTORE_PASSWORD") ?: ""
        }
    }

    buildTypes {
        getByName("release") {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("family")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.11.0")
}
