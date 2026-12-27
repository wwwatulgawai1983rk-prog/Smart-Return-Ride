-keepattributes *Annotation*
-dontwarn com.razorpay.**
-keep class com.razorpay.** {*;}
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
