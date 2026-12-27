import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Manages encrypted JWT storage (Android Keystore via FlutterSecureStorage)
/// and lightweight user preferences (theme mode, locale).
class SecureStorageService {
  static const _accessTokenKey = 'srr_customer_access_token';
  static const _refreshTokenKey = 'srr_customer_refresh_token';
  static const _userJsonKey = 'srr_customer_user_json';
  static const _localeKey = 'srr_customer_locale';
  static const _themeModeKey = 'srr_customer_theme_mode';

  final FlutterSecureStorage _secure = const FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );

  Future<void> saveTokens({
    required String accessToken,
    String? refreshToken,
  }) async {
    await _secure.write(key: _accessTokenKey, value: accessToken);
    if (refreshToken != null && refreshToken.isNotEmpty) {
      await _secure.write(key: _refreshTokenKey, value: refreshToken);
    }
  }

  Future<String?> getAccessToken() => _secure.read(key: _accessTokenKey);

  Future<String?> getRefreshToken() => _secure.read(key: _refreshTokenKey);

  Future<void> saveUserJson(String jsonString) =>
      _secure.write(key: _userJsonKey, value: jsonString);

  Future<String?> getUserJson() => _secure.read(key: _userJsonKey);

  Future<void> clearAuth() async {
    await _secure.delete(key: _accessTokenKey);
    await _secure.delete(key: _refreshTokenKey);
    await _secure.delete(key: _userJsonKey);
  }

  Future<void> saveLocaleCode(String code) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_localeKey, code);
  }

  Future<String> getLocaleCode() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_localeKey) ?? 'en';
  }

  Future<void> saveThemeMode(String mode) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_themeModeKey, mode);
  }

  Future<String> getThemeMode() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_themeModeKey) ?? 'system';
  }
}
