import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import '../core/network/api_client.dart';
import '../core/network/ws_client.dart';
import '../core/services/storage_service.dart';

final driverStorageProvider = Provider((_) => StorageService());
final driverApiProvider = Provider((ref) => DriverApiClient(ref.read(driverStorageProvider)));
final driverWsProvider = Provider((_) => DriverWsClient());

class DriverAuthState {
  final Map<String, dynamic>? user;
  final Map<String, dynamic>? driverProfile;
  final bool initialized;
  final bool loading;
  final String? error;

  DriverAuthState({
    this.user,
    this.driverProfile,
    this.initialized = false,
    this.loading = false,
    this.error,
  });

  bool get isAuthenticated => user != null;
  String get kycStatus => driverProfile?['kyc_status']?.toString() ?? 'pending';
}

class DriverAuthNotifier extends StateNotifier<DriverAuthState> {
  final DriverApiClient _api;
  final StorageService _storage;
  final DriverWsClient _ws;

  DriverAuthNotifier(this._api, this._storage, this._ws) : super(DriverAuthState());

  Future<void> restoreSession() async {
    final token = await _storage.getAccessToken();
    if (token == null || token.isEmpty) {
      state = DriverAuthState(initialized: true);
      return;
    }
    try {
      final data = await _api.get('/auth/me') as Map<String, dynamic>;
      _ws.connect(token);
      state = DriverAuthState(
        user: data['user'] as Map<String, dynamic>?,
        driverProfile: data['driver_profile'] as Map<String, dynamic>?,
        initialized: true,
      );
    } catch (_) {
      await _storage.clearAuth();
      state = DriverAuthState(initialized: true);
    }
  }

  Future<String?> requestOtp(String phone) async {
    state = DriverAuthState(loading: true, initialized: true);
    try {
      final data = await _api.post('/auth/otp/request', body: {
        'phone': phone,
        'role': 'driver',
      }) as Map<String, dynamic>;
      state = DriverAuthState(loading: false, initialized: true);
      return data['dev_otp']?.toString();
    } catch (e) {
      state = DriverAuthState(loading: false, initialized: true, error: e.toString());
      return null;
    }
  }

  Future<bool> registerWithPassword({
    required String fullName,
    required String identifier,
    required String password,
  }) async {
    state = DriverAuthState(loading: true, initialized: true);
    try {
      final data = await _api.post('/auth/register', body: {
        'full_name': fullName,
        'identifier': identifier,
        'password': password,
        'role': 'driver',
      }) as Map<String, dynamic>;

      final access = data['access_token'].toString();
      await _storage.saveTokens(
        accessToken: access,
        refreshToken: data['refresh_token']?.toString(),
      );
      _ws.connect(access);
      final user = data['user'] as Map<String, dynamic>;
      state = DriverAuthState(
        user: user,
        driverProfile: user['driver_profile'] as Map<String, dynamic>?,
        initialized: true,
      );
      return true;
    } catch (e) {
      state = DriverAuthState(loading: false, initialized: true, error: e.toString());
      return false;
    }
  }

  Future<bool> loginWithPassword({
    required String identifier,
    required String password,
  }) async {
    state = DriverAuthState(loading: true, initialized: true);
    try {
      final data = await _api.post('/auth/login', body: {
        'identifier': identifier,
        'password': password,
        'role': 'driver',
      }) as Map<String, dynamic>;

      final access = data['access_token'].toString();
      await _storage.saveTokens(
        accessToken: access,
        refreshToken: data['refresh_token']?.toString(),
      );
      _ws.connect(access);
      final user = data['user'] as Map<String, dynamic>;
      state = DriverAuthState(
        user: user,
        driverProfile: user['driver_profile'] as Map<String, dynamic>?,
        initialized: true,
      );
      return true;
    } catch (e) {
      state = DriverAuthState(loading: false, initialized: true, error: e.toString());
      return false;
    }
  }

  Future<void> loginAsDemoDriver({required String phone, required String fullName}) async {
    if (!kDebugMode) {
      state = DriverAuthState(
        loading: false,
        initialized: true,
        error: 'Demo driver login is disabled in release builds.',
      );
      return;
    }
    state = DriverAuthState(
      user: {
        'id': 'demo-driver-001',
        'role': 'driver',
        'full_name': fullName.isEmpty ? 'Atul Gawai' : fullName,
        'phone': phone.isEmpty ? '+919921541217' : phone,
        'email': 'driver@smartreturnride.in',
        'driver_profile': {
          'kyc_status': 'verified',
          'is_available': true,
        }
      },
      driverProfile: {
        'kyc_status': 'verified',
        'is_available': true,
      },
      initialized: true,
    );
  }

  Future<void> logout() async {
    _ws.disconnect();
    await _storage.clearAuth();
    state = DriverAuthState(initialized: true);
  }
}

final driverAuthProvider = StateNotifierProvider<DriverAuthNotifier, DriverAuthState>(
  (ref) => DriverAuthNotifier(
    ref.read(driverApiProvider),
    ref.read(driverStorageProvider),
    ref.read(driverWsProvider),
  ),
);

class LiveGpsBroadcaster extends StateNotifier<String?> {
  final DriverApiClient _api;
  final DriverWsClient _ws;
  StreamSubscription<Position>? _sub;

  LiveGpsBroadcaster(this._api, this._ws) : super(null);

  Future<void> startSharing({required String tripType, required String tripId}) async {
    var perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) {
      perm = await Geolocator.requestPermission();
    }
    if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) {
      return;
    }

    await _sub?.cancel();
    state = tripId;
    _sub = Geolocator.getPositionStream(
      locationSettings: const LocationSettings(
        accuracy: LocationAccuracy.high,
        distanceFilter: 20,
      ),
    ).listen((pos) {
      final speedKmph = (pos.speed * 3.6).clamp(0.0, 180.0).toDouble();
      _ws.sendLocationUpdate(
        tripType: tripType,
        tripId: tripId,
        lat: pos.latitude,
        lng: pos.longitude,
        headingDeg: pos.heading,
        speedKmph: speedKmph,
      );
      _api.post('/tracking/location', body: {
        'trip_type': tripType,
        'trip_id': tripId,
        'lat': pos.latitude,
        'lng': pos.longitude,
        'heading_deg': pos.heading,
        'speed_kmph': speedKmph,
      }).catchError((_) {});
    });
  }

  Future<void> stopSharing({required String tripType, required String tripId}) async {
    await _sub?.cancel();
    _sub = null;
    state = null;
    await _api.post('/tracking/stop', body: {'trip_type': tripType, 'trip_id': tripId}).catchError((_) {});
  }
}

final liveGpsProvider = StateNotifierProvider<LiveGpsBroadcaster, String?>(
  (ref) => LiveGpsBroadcaster(ref.read(driverApiProvider), ref.read(driverWsProvider)),
);

final driverThemeProvider = StateProvider<ThemeMode>((_) => ThemeMode.system);
final driverLocaleProvider = StateProvider<Locale>((_) => const Locale('en'));
