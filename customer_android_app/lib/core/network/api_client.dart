import 'package:dio/dio.dart';
import '../config/app_config.dart';
import '../services/secure_storage_service.dart';

class ApiException implements Exception {
  final String code;
  final String message;
  final int? statusCode;

  ApiException(this.message, {this.code = 'API_ERROR', this.statusCode});

  @override
  String toString() => message;
}

class ApiClient {
  final SecureStorageService _storage;
  late final Dio _dio;
  static const String fallbackLocalWifiUrl =
      'https://smart-return-ride-backend.onrender.com/api/v1';

  ApiClient(this._storage) {
    _dio = Dio(
      BaseOptions(
        baseUrl: AppConfig.apiBaseUrl,
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 15),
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
        onError: (err, handler) async {
          if (err.response?.statusCode == 401 &&
              !err.requestOptions.path.contains('/auth/refresh')) {
            final refreshed = await _tryRefresh();
            if (refreshed) {
              final token = await _storage.getAccessToken();
              err.requestOptions.headers['Authorization'] = 'Bearer $token';
              final clone = await _dio.fetch(err.requestOptions);
              return handler.resolve(clone);
            }
          }
          handler.next(err);
        },
      ),
    );
  }

  Future<bool> _tryRefresh() async {
    final refreshToken = await _storage.getRefreshToken();
    if (refreshToken == null || refreshToken.isEmpty) return false;
    try {
      final res = await Dio(BaseOptions(baseUrl: AppConfig.apiBaseUrl)).post(
        '/auth/refresh',
        data: {'refresh_token': refreshToken},
      );
      final data = res.data['data'] as Map<String, dynamic>;
      await _storage.saveTokens(
        accessToken: data['access_token'] as String,
        refreshToken: data['refresh_token'] as String?,
      );
      return true;
    } catch (_) {
      await _storage.clearAuth();
      return false;
    }
  }

  Future<dynamic> get(String path, {Map<String, dynamic>? query}) async {
    try {
      final res = await _dio.get(path, queryParameters: query);
      return res.data['data'];
    } on DioException catch (e) {
      if (_isTimeoutOrNetworkError(e)) {
        try {
          final fallbackDio = Dio(BaseOptions(
            baseUrl: fallbackLocalWifiUrl,
            connectTimeout: const Duration(seconds: 5),
            receiveTimeout: const Duration(seconds: 5),
            headers: {'Content-Type': 'application/json'},
          ));
          final res = await fallbackDio.get(path, queryParameters: query);
          return res.data['data'];
        } catch (_) {}
      }
      throw _mapError(e);
    }
  }

  Future<dynamic> post(String path, {Map<String, dynamic>? body}) async {
    try {
      final res = await _dio.post(path, data: body ?? {});
      return res.data['data'];
    } on DioException catch (e) {
      if (_isTimeoutOrNetworkError(e)) {
        try {
          final fallbackDio = Dio(BaseOptions(
            baseUrl: fallbackLocalWifiUrl,
            connectTimeout: const Duration(seconds: 5),
            receiveTimeout: const Duration(seconds: 5),
            headers: {'Content-Type': 'application/json'},
          ));
          final res = await fallbackDio.post(path, data: body ?? {});
          return res.data['data'];
        } catch (_) {}
      }
      throw _mapError(e);
    }
  }

  Future<dynamic> patch(String path, {Map<String, dynamic>? body}) async {
    try {
      final res = await _dio.patch(path, data: body ?? {});
      return res.data['data'];
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<dynamic> delete(String path) async {
    try {
      final res = await _dio.delete(path);
      return res.data['data'];
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  bool _isTimeoutOrNetworkError(DioException e) {
    return e.type == DioExceptionType.connectionTimeout ||
        e.type == DioExceptionType.receiveTimeout ||
        e.type == DioExceptionType.sendTimeout ||
        e.type == DioExceptionType.connectionError ||
        e.response?.statusCode == 408 ||
        e.response?.statusCode == 503 ||
        e.response?.statusCode == 502;
  }

  ApiException _mapError(DioException e) {
    final data = e.response?.data;
    if (data is Map<String, dynamic>) {
      final err = data['error'] as Map<String, dynamic>?;
      if (err != null) {
        return ApiException(
          err['message']?.toString() ?? 'Request failed',
          code: err['code']?.toString() ?? 'API_ERROR',
          statusCode: e.response?.statusCode,
        );
      }
    }
    final status = e.response?.statusCode;
    if (status == 408) {
      return ApiException(
        'Please check your internet connection.',
        code: 'REQUEST_TIMEOUT',
        statusCode: status,
      );
    }
    if (status == 503 || status == 502 || status == 504) {
      return ApiException(
        'Our server is temporarily unavailable. Please try again shortly.',
        code: 'SERVICE_UNAVAILABLE',
        statusCode: status,
      );
    }
    if (e.type == DioExceptionType.connectionTimeout ||
        e.type == DioExceptionType.receiveTimeout ||
        e.type == DioExceptionType.connectionError) {
      return ApiException(
        'Please check your internet connection.',
        code: 'NETWORK_ERROR',
        statusCode: status,
      );
    }
    return ApiException(
      'Unable to complete request (HTTP ${status ?? 'error'}). Please try again.',
      statusCode: status,
    );
  }
}
