import 'package:flutter/foundation.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:google_sign_in/google_sign_in.dart';

/// Manages real Firebase Phone Authentication and Google Sign-In with safe initialization
class FirebaseAuthService {
  FirebaseAuth? _auth;
  final GoogleSignIn _googleSignIn = GoogleSignIn();

  Future<FirebaseAuth?> _getAuthInstance() async {
    if (_auth != null) return _auth;
    try {
      if (Firebase.apps.isEmpty) {
        await Firebase.initializeApp();
      }
      _auth = FirebaseAuth.instance;
      return _auth;
    } catch (e) {
      debugPrint('Firebase instance initialization warning: $e');
      return null;
    }
  }

  /// Send real OTP to phone number using Google Firebase Authentication Service
  Future<void> sendPhoneOtp({
    required String phoneNumber,
    required Function(String verificationId, int? resendToken) onCodeSent,
    required Function(FirebaseAuthException e) onVerificationFailed,
    required Function(PhoneAuthCredential credential) onAutoVerified,
    required Function(String verificationId) onCodeAutoRetrievalTimeout,
  }) async {
    final auth = await _getAuthInstance();
    if (auth == null) {
      onVerificationFailed(FirebaseAuthException(
        code: 'firebase_not_initialized',
        message: 'Firebase is initializing. Please ensure google-services.json is configured.',
      ));
      return;
    }

    await auth.verifyPhoneNumber(
      phoneNumber: phoneNumber,
      timeout: const Duration(seconds: 60),
      verificationCompleted: onAutoVerified,
      verificationFailed: onVerificationFailed,
      codeSent: onCodeSent,
      codeAutoRetrievalTimeout: onCodeAutoRetrievalTimeout,
    );
  }

  /// Verify entered OTP code with Firebase
  Future<UserCredential?> verifyOtpCode({
    required String verificationId,
    required String smsCode,
  }) async {
    final auth = await _getAuthInstance();
    if (auth == null) return null;

    final credential = PhoneAuthProvider.credential(
      verificationId: verificationId,
      smsCode: smsCode,
    );
    return await auth.signInWithCredential(credential);
  }

  /// Sign in using Google Sign-In
  Future<UserCredential?> signInWithGoogle() async {
    try {
      final GoogleSignInAccount? googleUser = await _googleSignIn.signIn();
      if (googleUser == null) return null;

      final GoogleSignInAuthentication googleAuth = await googleUser.authentication;
      final OAuthCredential credential = GoogleAuthProvider.credential(
        accessToken: googleAuth.accessToken,
        idToken: googleAuth.idToken,
      );

      final auth = await _getAuthInstance();
      if (auth == null) return null;
      return await auth.signInWithCredential(credential);
    } catch (e) {
      debugPrint('Google Sign-In error: $e');
      return null;
    }
  }

  /// Get currently authenticated Firebase user
  Future<User?> getCurrentUser() async {
    final auth = await _getAuthInstance();
    return auth?.currentUser;
  }

  /// Sign out
  Future<void> signOut() async {
    try {
      await _googleSignIn.signOut();
      final auth = await _getAuthInstance();
      await auth?.signOut();
    } catch (_) {}
  }
}
