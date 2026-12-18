# Preserve Gson serialized models and generic type signatures
-keepattributes Signature,InnerClasses,EnclosingMethod
-repackageclasses 'o'

-keepclassmembers class imker.android.Book { *; }
-keepclassmembers class imker.android.Journal { *; }
-keepclassmembers class imker.android.Hive { *; }
-keepclassmembers class imker.android.Note { *; }
-keepclassmembers class imker.android.Change { *; }
-keepclassmembers class imker.android.Site { *; }
-keepclassmembers class imker.android.Point { *; }
-keepclassmembers class imker.android.Draft { *; }

# Keep only OsmDroid reflection entrypoints instead of the entire 331-class library
-keep class org.osmdroid.config.DefaultConfigurationProvider { *; }
-dontwarn org.osmdroid.**

# Strip Kotlin parameter/expression null-check boilerplate strings & verbose logs in release
-assumenosideeffects class kotlin.jvm.internal.Intrinsics {
    public static void checkNotNullParameter(java.lang.Object, java.lang.String);
    public static void checkNotNullExpressionValue(java.lang.Object, java.lang.String);
    public static void checkParameterIsNotNull(java.lang.Object, java.lang.String);
    public static void checkExpressionValueIsNotNull(java.lang.Object, java.lang.String);
}

-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
    public static int i(...);
}
