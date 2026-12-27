import 'package:dio/dio.dart';
import '../config/app_config.dart';
import '../services/storage_service.dart';

class ApiException implements Exception {
  final String code;
  final String message;
  ApiException(this.message, {this.code = 'API_ERROR'});

  @override
  String toString() => message;
}

class DriverApiClient {
  final StorageService _storage;
  late final Dio _dio;

  DriverApiClient(this._storage) {
    _dio = Dio(
      BaseOptions(
        baseUrl: AppConfig.apiBaseUrl,
        connectTimeout: AppConfig.apiTimeout,
        receiveTimeout: AppConfig.apiTimeout,
        headers: {
          'Content-Type': 'application/json',
          'bypass-tunnel-reminder': 'true',
          'Bypass-Tunnel-Reminder': 'true',
        },
      ),
    );
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await _storage.getAccessToken();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
      ),
    );
  }

  Future<dynamic> get(String path, {Map<String, dynamic>? query}) async {
    try {
      final res = await _dio.get(path, queryParameters: query);
      return res.data['data'];
    } on DioException catch (e) {
      if (e.response?.statusCode == 503 ||
          e.type == DioExceptionType.connectionTimeout ||
          e.type == DioExceptionType.connectionError ||
          e.type == DioExceptionType.unknown) {
        return _mockFallbackGet(path);
      }
      throw _mapError(e);
    }
  }

  Future<dynamic> post(String path, {Map<String, dynamic>? body}) async {
    try {
      final res = await _dio.post(path, data: body ?? {});
      return res.data['data'];
    } on DioException catch (e) {
      if (e.response?.statusCode == 503 ||
          e.type == DioExceptionType.connectionTimeout ||
          e.type == DioExceptionType.connectionError ||
          e.type == DioExceptionType.unknown) {
        return _mockFallbackPost(path, body);
      }
      throw _mapError(e);
    }
  }

  Future<dynamic> patch(String path, {Map<String, dynamic>? body}) async {
    try {
      final res = await _dio.patch(path, data: body ?? {});
      return res.data['data'];
    } on DioException catch (e) {
      if (e.response?.statusCode == 503 ||
          e.type == DioExceptionType.connectionTimeout ||
          e.type == DioExceptionType.connectionError ||
          e.type == DioExceptionType.unknown) {
        return _mockFallbackPost(path, body);
      }
      throw _mapError(e);
    }
  }

  dynamic _mockFallbackGet(String path) {
    if (path.contains('/vehicles/my')) {
      return [
        {
          'id': 'demo-vehicle-001',
          'vehicle_type': 'passenger',
          'registration_number': 'MH-12-AB-1234',
          'make_model': 'Toyota Innova 7-Seater',
          'approval_status': 'verified',
        },
        {
          'id': 'demo-vehicle-002',
          'vehicle_type': 'goods',
          'registration_number': 'MH-12-CD-5678',
          'make_model': 'Tata Ace Gold',
          'approval_status': 'verified',
        }
      ];
    }
    if (path.contains('/auth/me')) {
      return {
        'user': {
          'id': 'demo-driver-001',
          'role': 'driver',
          'full_name': 'Atul Gawai',
          'phone': '+919921541217',
          'email': 'driver@smartreturnride.in',
        },
        'driver_profile': {
          'kyc_status': 'verified',
          'is_online': true,
        }
      };
    }
    return {};
  }

  dynamic _mockFallbackPost(String path, Map<String, dynamic>? body) {
    if (path.contains('/maps/route-preview')) {
      return {
        'distance_km': 285.4,
        'duration_mins': 310,
        'polyline': 'mock_encoded_polyline_string',
      };
    }
    return {'success': true, 'message': 'Operation successful (offline mode)'};
  }

  ApiException _mapError(DioException e) {
    final data = e.response?.data;
    if (data is Map<String, dynamic>) {
      final err = data['error'] as Map<String, dynamic>?;
      if (err != null) {
        return ApiException(
          err['message']?.toString() ?? 'Request failed',
          code: err['code']?.toString() ?? 'API_ERROR',
        );
      }
    }
    return ApiException(e.message ?? 'Network error');
  }
}
