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
    final rawBase = AppConfig.apiBaseUrl;
    final base = rawBase.endsWith('/') ? rawBase : '$rawBase/';

    _dio = Dio(
      BaseOptions(
        baseUrl: base,
        connectTimeout: const Duration(seconds: 45),
        receiveTimeout: const Duration(seconds: 45),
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
          print('[ApiClient][REQUEST] method=${options.method} uri=${options.uri} data=${options.data}');
          handler.next(options);
        },
        onResponse: (response, handler) {
          print('[ApiClient][RESPONSE] uri=${response.requestOptions.uri} status=${response.statusCode} data=${response.data}');
          handler.next(response);
        },
        onError: (err, handler) async {
          print('[ApiClient][ERROR] uri=${err.requestOptions.uri} status=${err.response?.statusCode} error=${err.response?.data} message=${err.message}');
          if (err.response?.statusCode == 401 &&
              !err.requestOptions.path.contains('auth/refresh')) {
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

  String _normalizePath(String path) {
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    var clean = path.startsWith('/') ? path.substring(1) : path;
    if (clean.startsWith('api/v1/')) {
      clean = clean.substring(7);
    }
    return clean;
  }

  Future<bool> _tryRefresh() async {
    final refreshToken = await _storage.getRefreshToken();
    if (refreshToken == null || refreshToken.isEmpty) return false;
    try {
      final res = await Dio(BaseOptions(
        baseUrl: _dio.options.baseUrl,
      )).post(
        'auth/refresh',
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
      final res = await _dio.get(_normalizePath(path), queryParameters: query);
      return res.data['data'];
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<dynamic> post(String path, {Map<String, dynamic>? body}) async {
    try {
      final normalized = _normalizePath(path);
      final fullUri = _dio.options.baseUrl + normalized;
      print('[ApiClient] POST request -> Full URI: $fullUri | body: $body');
      final res = await _dio.post(normalized, data: body ?? {});
      print('[ApiClient] POST response -> Status: ${res.statusCode} | data: ${res.data}');
      return res.data['data'];
    } on DioException catch (e) {
      print('[ApiClient] POST error -> Status: ${e.response?.statusCode} | data: ${e.response?.data} | message: ${e.message}');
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
    if (status == 404) {
      return ApiException(
        'The requested backend API route was not found on server.',
        code: 'NOT_FOUND',
        statusCode: status,
      );
    }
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
    return ApiException(
      'Unable to complete request (HTTP ${status ?? 'error'}). Please try again.',
      statusCode: status,
    );
  }
}
