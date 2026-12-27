// lib/core/constants/app_constants.dart
class AppConstants {
  AppConstants._();

  // API
  static const String baseUrl = String.fromEnvironment(
    'BASE_URL',
    defaultValue: 'https://api.smartreturnride.com/v1',
  );
  static const String socketUrl = String.fromEnvironment(
    'SOCKET_URL',
    defaultValue: 'wss://socket.smartreturnride.com',
  );

  // Storage keys
  static const String accessTokenKey = 'srr_driver_access_token';
  static const String refreshTokenKey = 'srr_driver_refresh_token';
  static const String driverIdKey = 'srr_driver_id';
  static const String onboardingCompleteKey = 'srr_onboarding_complete';

  // Timeouts
  static const Duration connectTimeout = Duration(seconds: 15);
  static const Duration receiveTimeout = Duration(seconds: 30);
  static const Duration locationUpdateInterval = Duration(seconds: 5);

  // Maps
  static const double defaultZoom = 15.0;
  static const double routeZoom = 12.0;
  static const int polylineWidth = 5;

  // Ride states
  static const String rideStatusPending = 'pending';
  static const String rideStatusAccepted = 'accepted';
  static const String rideStatusEnRoute = 'en_route';
  static const String rideStatusArrived = 'arrived';
  static const String rideStatusInProgress = 'in_progress';
  static const String rideStatusCompleted = 'completed';
  static const String rideStatusCancelled = 'cancelled';

  // Driver statuses
  static const String driverStatusOnline = 'online';
  static const String driverStatusOffline = 'offline';
  static const String driverStatusBusy = 'busy';

  // Return ride discount
  static const double returnRideDiscountPercent = 20.0;
  static const double returnRideDriverBonusPercent = 10.0;

  // Pagination
  static const int pageSize = 20;

  // Notification channels
  static const String rideRequestChannelId = 'ride_requests';
  static const String rideRequestChannelName = 'Ride Requests';
  static const String generalChannelId = 'general';
  static const String generalChannelName = 'General';
}
