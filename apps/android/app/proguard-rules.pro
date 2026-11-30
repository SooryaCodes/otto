# R8 rules for release builds (isMinifyEnabled and isShrinkResources are on).
#
# Most libraries ship their own rules inside the jar or AAR, and R8 applies them:
# kotlinx.serialization (META-INF/com.android.tools/r8), Retrofit (META-INF/proguard/retrofit2.pro),
# OkHttp, Room, WorkManager, CameraX, Coil and ML Kit (proguard.txt in each AAR).
# The rules below cover what this app itself needs on top, so a library update that changes its
# own rules cannot quietly break the release build.

# Readable crash traces: keep line numbers, hide the source file names.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# kotlinx.serialization
# Retrofit's converter finds a model's serializer from its Type at run time (Companion.serializer()),
# and the offline queue and list cache decode the same models. Keep the generated serializers and
# the companions that hand them out for every @Serializable class in the app (models and routes).
-keepattributes RuntimeVisibleAnnotations,AnnotationDefault,InnerClasses
-keepclassmembers @kotlinx.serialization.Serializable class com.zevoralabs.otto.** {
    static ** Companion;
    static ** INSTANCE;
    kotlinx.serialization.KSerializer serializer(...);
}
-keepclassmembers class com.zevoralabs.otto.**$Companion {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,allowobfuscation class com.zevoralabs.otto.**$$serializer { *; }

# Retrofit
# The service is a dynamic Proxy, so R8 sees no implementation. Keep the interface, its annotations
# and the generic signatures of its suspend methods (List<Party> etc. live in the Continuation type).
-keepattributes Signature,InnerClasses,EnclosingMethod,RuntimeVisibleParameterAnnotations
-keep interface com.zevoralabs.otto.data.api.OttoService { *; }
-keep,allowobfuscation,allowshrinking class kotlin.coroutines.Continuation
-keep,allowobfuscation,allowshrinking class retrofit2.Response

# Room
# Room creates the generated OttoDatabase_Impl by reflection from the database class name.
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class com.zevoralabs.otto.data.local.OttoDatabase_Impl { <init>(); }

# WorkManager creates the worker by reflection with (Context, WorkerParameters).
-keep class com.zevoralabs.otto.data.queue.SendWeighingsWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}

# ML Kit text recognition (bundled model)
# ML Kit finds its registrars (CommonComponentRegistrar, VisionCommonRegistrar, TextRegistrar) by
# name from manifest meta-data and creates them with their no-argument constructor. The library's
# own rule (`-keep class * implements ComponentRegistrar`) keeps only the class: in R8 full mode a
# keep rule without members no longer keeps the constructor, so TextRegistrar.<init>() was removed,
# no recogniser was registered, and opening Weigh crashed in the release build. Keep it explicitly.
-keep class * implements com.google.firebase.components.ComponentRegistrar { <init>(); }
# The recogniser runs in native code: native method names must survive, and its internal classes
# are reached through @UsedByReflection and @UsedByNative, which ML Kit's own rules keep.
-keepclasseswithmembernames class * {
    native <methods>;
}
-keep class com.google.android.apps.common.proguard.UsedBy*
-keep @com.google.android.apps.common.proguard.UsedBy* class * { <init>(); }
-keepclassmembers class * {
    @com.google.android.apps.common.proguard.UsedBy* *;
}
