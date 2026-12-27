import 'package:shared_preferences/shared_preferences.dart';

class StorageService {
  static const _accessTokenKey = 'srr_driver_access_token';
  static const _refreshTokenKey = 'srr_driver_refresh_token';
  static const _localeKey = 'srr_driver_locale';
  static const _themeKey = 'srr_driver_theme';

  Future<void> saveTokens({required String accessToken, String? refreshToken}) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_accessTokenKey, accessToken);
    if (refreshToken != null) {
      await prefs.setString(_refreshTokenKey, refreshToken);
    }
  }

  Future<String?> getAccessToken() async =>
      (await SharedPreferences.getInstance()).getString(_accessTokenKey);

  Future<String?> getRefreshToken() async =>
      (await SharedPreferences.getInstance()).getString(_refreshTokenKey);

  Future<void> clearAuth() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_accessTokenKey);
    await prefs.remove(_refreshTokenKey);
  }

  Future<void> saveLocale(String code) async =>
      (await SharedPreferences.getInstance()).setString(_localeKey, code);

  Future<String> getLocale() async =>
      (await SharedPreferences.getInstance()).getString(_localeKey) ?? 'en';

  Future<void> saveThemeMode(String mode) async =>
      (await SharedPreferences.getInstance()).setString(_themeKey, mode);

  Future<String> getThemeMode() async =>
      (await SharedPreferences.getInstance()).getString(_themeKey) ?? 'system';
}
