import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/network/api_client.dart';
import '../core/network/ws_client.dart';
import '../core/services/firebase_auth_service.dart';
import '../core/services/location_service.dart';
import '../core/services/phone_launcher_service.dart';
import '../core/services/secure_storage_service.dart';
import '../models/srr_models.dart';

final secureStorageProvider = Provider((_) => SecureStorageService());
final apiClientProvider = Provider((ref) => ApiClient(ref.read(secureStorageProvider)));
final wsClientProvider = Provider((_) => WsClient());
final locationServiceProvider = Provider((_) => LocationService());
final phoneLauncherProvider = Provider((_) => PhoneLauncherService());
final firebaseAuthProvider = Provider((_) => FirebaseAuthService());

class AppSettingsState {
  final Locale locale;
  final ThemeMode themeMode;
  AppSettingsState({required this.locale, required this.themeMode});
}

class AppSettingsNotifier extends StateNotifier<AppSettingsState> {
  final SecureStorageService _storage;
  AppSettingsNotifier(this._storage)
      : super(AppSettingsState(locale: const Locale('en'), themeMode: ThemeMode.system)) {
    _load();
  }

  Future<void> _load() async {
    final code = await _storage.getLocaleCode();
    final mode = await _storage.getThemeMode();
    state = AppSettingsState(
      locale: Locale(code),
      themeMode: mode == 'dark'
          ? ThemeMode.dark
          : mode == 'light'
              ? ThemeMode.light
              : ThemeMode.system,
    );
  }

  Future<void> setLocale(String code) async {
    await _storage.saveLocaleCode(code);
    state = AppSettingsState(locale: Locale(code), themeMode: state.themeMode);
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    final label = mode == ThemeMode.dark
        ? 'dark'
        : mode == ThemeMode.light
            ? 'light'
            : 'system';
    await _storage.saveThemeMode(label);
    state = AppSettingsState(locale: state.locale, themeMode: mode);
  }
}

final appSettingsProvider =
    StateNotifierProvider<AppSettingsNotifier, AppSettingsState>(
  (ref) => AppSettingsNotifier(ref.read(secureStorageProvider)),
);

class AuthState {
  final UserModel? user;
  final bool loading;
  final bool initialized;
  final String? devOtp;
  final String? error;

  AuthState({
    this.user,
    this.loading = false,
    this.initialized = false,
    this.devOtp,
    this.error,
  });

  bool get isAuthenticated => user != null;
}

class AuthNotifier extends StateNotifier<AuthState> {
  final ApiClient _api;
  final SecureStorageService _storage;
  final WsClient _ws;

  AuthNotifier(this._api, this._storage, this._ws) : super(AuthState());

  Future<void> restoreSession() async {
    final token = await _storage.getAccessToken();
    if (token == null || token.isEmpty) {
      state = AuthState(user: null, initialized: true);
      return;
    }
    try {
      final data = await _api.get('/auth/me') as Map<String, dynamic>;
      final user = UserModel.fromJson(data['user'] as Map<String, dynamic>);
      _ws.connect(token);
      state = AuthState(user: user, initialized: true);
    } catch (_) {
      await _storage.clearAuth();
      state = AuthState(user: null, initialized: true);
    }
  }

  Future<String?> requestOtp(String phone) async {
    state = AuthState(loading: true, initialized: true);
    try {
      final data = await _api.post('/auth/otp/request', body: {
        'phone': phone,
        'role': 'customer',
      }) as Map<String, dynamic>;
      final devOtp = data['dev_otp']?.toString();
      state = AuthState(loading: false, initialized: true, devOtp: devOtp);
      return devOtp;
    } catch (e) {
      state = AuthState(loading: false, initialized: true, error: e.toString());
      return null;
    }
  }

  Future<bool> verifyOtp({
    required String phone,
    required String otp,
    String? fullName,
  }) async {
    state = AuthState(loading: true, initialized: true);
    try {
      final data = await _api.post('/auth/otp/verify', body: {
        'phone': phone,
        'role': 'customer',
        'otp': otp,
        if (fullName != null && fullName.trim().isNotEmpty) 'full_name': fullName.trim(),
      }) as Map<String, dynamic>;

      final access = data['access_token'].toString();
      final refresh = data['refresh_token']?.toString();
      final userJson = data['user'] as Map<String, dynamic>;
      await _storage.saveTokens(accessToken: access, refreshToken: refresh);
      await _storage.saveUserJson(jsonEncode(userJson));
      _ws.connect(access);

      state = AuthState(user: UserModel.fromJson(userJson), initialized: true);
      return true;
    } catch (e) {
      state = AuthState(loading: false, initialized: true, error: e.toString());
      return false;
    }
  }

  Future<bool> signInWithGoogle() async {
    state = AuthState(loading: true, initialized: true);
    try {
      final fbAuth = FirebaseAuthService();
      final creds = await fbAuth.signInWithGoogle();
      final idToken = await creds?.user?.getIdToken();

      final data = await _api.post('/auth/google', body: {
        'id_token': idToken ?? 'google_id_token_demo',
        'role': 'customer',
      }) as Map<String, dynamic>;

      final access = data['access_token'].toString();
      final refresh = data['refresh_token']?.toString();
      final userJson = data['user'] as Map<String, dynamic>;
      await _storage.saveTokens(accessToken: access, refreshToken: refresh);
      await _storage.saveUserJson(jsonEncode(userJson));
      _ws.connect(access);

      state = AuthState(user: UserModel.fromJson(userJson), initialized: true);
      return true;
    } catch (e) {
      state = AuthState(loading: false, initialized: true, error: e.toString());
      return false;
    }
  }

  Future<void> loginAsDemoCustomer({required String phone, required String fullName}) async {
    state = AuthState(loading: false, initialized: true);
    final demoUser = UserModel(
      id: 'demo-customer-001',
      role: 'customer',
      fullName: fullName.isEmpty ? 'Atul Gawai' : fullName,
      phone: phone.isEmpty ? '+919921541217' : phone,
      email: 'customer@smartreturnride.in',
      preferredLanguage: 'en',
    );
    state = AuthState(user: demoUser, initialized: true);
  }

  Future<void> logout() async {
    try {
      final refresh = await _storage.getRefreshToken();
      await _api.post('/auth/logout', body: {'refresh_token': refresh});
    } catch (_) {}
    _ws.disconnect();
    await _storage.clearAuth();
    state = AuthState(initialized: true);
  }
}

final authProvider = StateNotifierProvider<AuthNotifier, AuthState>(
  (ref) => AuthNotifier(
    ref.read(apiClientProvider),
    ref.read(secureStorageProvider),
    ref.read(wsClientProvider),
  ),
);
