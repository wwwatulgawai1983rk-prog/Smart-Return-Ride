class AppConfig {
  AppConfig._();

  static const String appName = 'Smart Return Ride — Driver';

  /// Production backend HTTPS URL. Override with `--dart-define=API_BASE_URL=...`
  /// for local/emulator development (e.g. `http://10.0.2.2:4000/api/v1`).
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://smart-return-ride-backend.onrender.com/api/v1',
  );

  /// Production WebSocket WSS URL. Override with `--dart-define=WS_BASE_URL=...`
  /// for local/emulator development (e.g. `ws://10.0.2.2:4000/ws`).
  static const String wsBaseUrl = String.fromEnvironment(
    'WS_BASE_URL',
    defaultValue: 'wss://smart-return-ride-backend.onrender.com/ws',
  );

  static const String googleMapsApiKey = String.fromEnvironment(
    'GOOGLE_MAPS_API_KEY',
    defaultValue: '',
  );

  static const Duration apiTimeout = Duration(seconds: 45);
}
