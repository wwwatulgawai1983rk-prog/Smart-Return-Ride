import 'package:dio/dio.dart';
import '../config/app_config.dart';
import '../services/storage_service.dart';

class ApiException implements Exception {
  final String code;
  final String message;
  final int? statusCode;

  ApiException(this.message, {this.code = 'API_ERROR', this.statusCode});

  @override
  String toString() => message;
}

class DriverApiClient {
  final StorageService _storage;
  late final Dio _dio;

  DriverApiClient(this._storage) {
    final rawBase = AppConfig.apiBaseUrl;
    final base = rawBase.endsWith('/') ? rawBase : '$rawBase/';
    final baseUri = Uri.tryParse(base);
    final isLocalTunnel = baseUri?.host.endsWith('.loca.lt') ?? false;

    _dio = Dio(
      BaseOptions(
        baseUrl: base,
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
      ),
    );
  }

  String _normalizePath(String path) {
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    var clean = path.startsWith('/') ? path.substring(1) : path;
    if (clean.startsWith('api/v1/')) {
      clean = clean.substring(7);
    }
    return clean;
  }

  Future<dynamic> get(String path, {Map<String, dynamic>? query}) async {
    try {
      final res = await _dio.get(_normalizePath(path), queryParameters: query);
      return res.data['data'];
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<dynamic> post(String path, {Map<String, dynamic>? body}) async {
    try {
      final res = await _dio.post(_normalizePath(path), data: body ?? {});
      return res.data['data'];
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<dynamic> patch(String path, {Map<String, dynamic>? body}) async {
    try {
      final res = await _dio.patch(_normalizePath(path), data: body ?? {});
      return res.data['data'];
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<dynamic> delete(String path) async {
    try {
      final res = await _dio.delete(_normalizePath(path));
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
        return ApiException('Server is temporarily unavailable. Please try again shortly.',
            code: 'SERVICE_UNAVAILABLE', statusCode: status);
      default:
        return ApiException(
          'Unable to complete request (HTTP ${status ?? 'error'}). Please try again.',
          statusCode: status,
        );
    }
  }
}
