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

  ApiClient(this._storage) {
    final baseUri = Uri.tryParse(AppConfig.apiBaseUrl);
    final isLocalTunnel = baseUri?.host.endsWith('.loca.lt') ?? false;

    _dio = Dio(
      BaseOptions(
        baseUrl: AppConfig.apiBaseUrl,
        connectTimeout: AppConfig.apiTimeout,
        receiveTimeout: AppConfig.apiTimeout,
        sendTimeout: AppConfig.apiTimeout,
        headers: {
          'Content-Type': 'application/json',
          if (isLocalTunnel) 'bypass-tunnel-reminder': 'true',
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
      final res = await Dio(
        BaseOptions(
          baseUrl: AppConfig.apiBaseUrl,
          connectTimeout: AppConfig.apiTimeout,
          receiveTimeout: AppConfig.apiTimeout,
        ),
      ).post(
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
      throw _mapError(e);
    }
  }

  Future<dynamic> post(String path, {Map<String, dynamic>? body}) async {
    try {
      final res = await _dio.post(path, data: body ?? {});
      return res.data['data'];
    } on DioException catch (e) {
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

  ApiException _mapError(DioException e) {
    final status = e.response?.statusCode;
    final data = e.response?.data;
    if (data is Map<String, dynamic>) {
      final err = data['error'] as Map<String, dynamic>?;
      if (err != null) {
        return ApiException(
          err['message']?.toString() ?? 'Request failed',
          code: err['code']?.toString() ?? 'API_ERROR',
          statusCode: status,
        );
      }
    }

    if (e.type == DioExceptionType.connectionTimeout ||
        e.type == DioExceptionType.receiveTimeout ||
        e.type == DioExceptionType.sendTimeout ||
        status == 408) {
      return ApiException(
        'Request timed out. Please check your internet connection and try again.',
        code: 'REQUEST_TIMEOUT',
        statusCode: status,
      );
    }
    if (e.type == DioExceptionType.connectionError) {
      return ApiException(
        'Unable to reach the server. Please check your internet connection.',
        code: 'NETWORK_ERROR',
        statusCode: status,
      );
    }
    switch (status) {
      case 400:
        return ApiException('Invalid request. Please check your details and try again.',
            code: 'BAD_REQUEST', statusCode: status);
      case 401:
      case 403:
        return ApiException('Authentication required or access denied.',
            code: 'AUTH_ERROR', statusCode: status);
      case 404:
        return ApiException('API endpoint not found on server.',
            code: 'NOT_FOUND', statusCode: status);
      case 429:
        return ApiException('Too many requests. Please wait a moment and try again.',
            code: 'RATE_LIMITED', statusCode: status);
      case 502:
      case 503:
      case 504:
        return ApiException('Our server is temporarily unavailable. Please try again shortly.',
            code: 'SERVICE_UNAVAILABLE', statusCode: status);
      default:
        return ApiException(
          'Unable to complete request (HTTP ${status ?? 'error'}). Please try again.',
          statusCode: status,
        );
    }
  }
}
