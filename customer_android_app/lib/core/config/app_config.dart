/// Central runtime configuration for Smart Return Ride Customer App.
/// Values are injected via `--dart-define` at build time so zero secrets
/// are ever hardcoded in source control.
class AppConfig {
  AppConfig._();

  static const String appName = 'Smart Return Ride';

  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://smart-return-ride-backend.onrender.com/api/v1',
  );

  static const String wsBaseUrl = String.fromEnvironment(
    'WS_BASE_URL',
    defaultValue: 'wss://smart-return-ride-backend.onrender.com/ws',
  );

  static const String googleMapsApiKey = String.fromEnvironment(
    'GOOGLE_MAPS_API_KEY',
    defaultValue: '',
  );

  static const String razorpayKeyId = String.fromEnvironment(
    'RAZORPAY_KEY_ID',
    defaultValue: '',
  );

  static const Duration apiTimeout = Duration(seconds: 45);
  static const Duration wsReconnectDelay = Duration(seconds: 4);
}
