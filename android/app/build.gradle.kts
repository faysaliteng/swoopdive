import java.util.Properties

plugins { id("com.android.application") }

// The key that signs the real app is its owner's alone. Where it lies and its passwords stand in android/keystore.properties (storeFile, storePassword, keyAlias,
// keyPassword), a file that git leaves out. Without it the release is built unsigned.
val signing = rootProject.file("keystore.properties").takeIf { it.exists() }?.let { f -> Properties().apply { f.inputStream().use { load(it) } } }

android {
    namespace = "com.swoopdive.app"
    compileSdk = 36
    buildToolsVersion = "36.0.0"

    defaultConfig {
        minSdk = 30 // AccessibilityService.takeScreenshot and "Enter" as an action of a field came with Android 11
        targetSdk = 36
        versionCode = 2
        versionName = "0.2.0"
    }
    // Two versions from one source. Neither is a part of the other: what only one of them has lies in its own folder, src/play or src/full, and never in src/main.
    flavorDimensions += "way"
    productFlavors {
        // For Google Play: no accessibility service, not even one that is switched off. It works in its own browser. tools/check-play.sh reads the finished build.
        create("play") { dimension = "way"; applicationId = "com.swoopdive.app" }
        // An APK outside the store, with a name of its own, so that both can stand side by side: it works in every app, through Android's accessibility service.
        create("full") { dimension = "way"; applicationId = "com.swoopdive.full" }
    }
    if (signing != null) signingConfigs.create("owner") {
        storeFile = rootProject.file(signing.getProperty("storeFile")); storePassword = signing.getProperty("storePassword"); keyAlias = signing.getProperty("keyAlias"); keyPassword = signing.getProperty("keyPassword")
    }
    buildTypes {
        // The test build has a name of its own, so it stands beside the real one. The AI that only reads from a script is in src/debug and in no other build.
        debug { applicationIdSuffix = ".debug"; versionNameSuffix = "-test" }
        release { isMinifyEnabled = false; signingConfig = signingConfigs.findByName("owner") }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    buildFeatures { buildConfig = true }
    lint { abortOnError = true; checkReleaseBuilds = false; warningsAsErrors = false }
    testOptions { unitTests.isReturnDefaultValues = false; unitTests.isIncludeAndroidResources = true; unitTests.all { it.systemProperty("maven.repo.local", gradle.gradleUserHomeDir.resolve("caches/robolectric").path); it.maxHeapSize = "2g"; it.testLogging { events("failed", "skipped"); showStandardStreams = true; exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL } } }
    packaging { resources.excludes += setOf("META-INF/*.kotlin_module", "kotlin/**", "DebugProbesKt.bin") }
}

// What both phones share (the folder phones at the top of the repository) goes into the app as it is: the computer's rules for sending, the reader of web pages, the actions on them.
// The test build also has their cases and pages.
abstract class Shared : DefaultTask() {
    @get:InputFiles abstract val from: ConfigurableFileCollection
    @get:OutputDirectory abstract val into: DirectoryProperty
    @TaskAction fun copy() { val d = into.get().asFile; d.deleteRecursively(); d.mkdirs(); from.files.forEach { it.copyTo(d.resolve(if (it.extension == "html") "pages/${it.name}" else it.name)) } }
}
androidComponents {
    onVariants { v ->
        val task = tasks.register<Shared>("shared" + v.name.replaceFirstChar { it.uppercase() }) { from.from(listOf("rules.js", "page.js", "act.js").map { rootProject.file("../phones/$it") }); if (v.buildType == "debug") from.from(rootProject.file("../phones/cases/cases.json"), rootProject.fileTree("../phones/pages")) }
        v.sources.assets?.addGeneratedSourceDirectory(task, Shared::into)
    }
}

// The app itself needs nothing but Android and Kotlin's own library.
dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20250517") // on the phone this is a part of Android
    testImplementation("org.robolectric:robolectric:4.18.1") // Android's own code on the computer, for the service, the box and the pointer
}
