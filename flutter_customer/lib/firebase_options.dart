import 'package:firebase_core/firebase_core.dart' show FirebaseOptions;
import 'package:flutter/foundation.dart' show defaultTargetPlatform, kIsWeb, TargetPlatform;

class DefaultFirebaseOptions {
  static FirebaseOptions get currentPlatform {
    if (kIsWeb) return web;
    switch (defaultTargetPlatform) {
      case TargetPlatform.android:
        return android;
      case TargetPlatform.iOS:
        return ios;
      default:
        throw UnsupportedError(
          'DefaultFirebaseOptions are not supported for this platform.',
        );
    }
  }

  static const FirebaseOptions web = FirebaseOptions(
    apiKey: 'YOUR_WEB_API_KEY',
    appId: '1:000000000000:web:xxxxxxxxxxxxxxxx',
    messagingSenderId: '000000000000',
    projectId: 'smart-return-ride',
    authDomain: 'smart-return-ride.firebaseapp.com',
    storageBucket: 'smart-return-ride.appspot.com',
  );

  static const FirebaseOptions android = FirebaseOptions(
    apiKey: 'YOUR_ANDROID_API_KEY',
    appId: '1:000000000000:android:xxxxxxxxxxxxxxxx',
    messagingSenderId: '000000000000',
    projectId: 'smart-return-ride',
    storageBucket: 'smart-return-ride.appspot.com',
  );

  static const FirebaseOptions ios = FirebaseOptions(
    apiKey: 'YOUR_IOS_API_KEY',
    appId: '1:000000000000:ios:xxxxxxxxxxxxxxxx',
    messagingSenderId: '000000000000',
    projectId: 'smart-return-ride',
    storageBucket: 'smart-return-ride.appspot.com',
    iosClientId: 'YOUR_IOS_CLIENT_ID',
    iosBundleId: 'com.smartreturnride.customer',
  );
}
