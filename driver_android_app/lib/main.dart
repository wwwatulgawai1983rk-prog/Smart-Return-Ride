import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_core/firebase_core.dart';
import 'core/config/app_config.dart';
import 'core/theme/app_theme.dart';
import 'providers/driver_providers.dart';
import 'screens/auth/driver_auth_screen.dart';
import 'screens/home/driver_home_screen.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  try {
    if (Firebase.apps.isEmpty) {
      await Firebase.initializeApp();
    }
  } catch (e) {
    debugPrint('Firebase.initializeApp() warning: $e');
  }
  runApp(const ProviderScope(child: SmartReturnRideDriverApp()));
}

class SmartReturnRideDriverApp extends ConsumerStatefulWidget {
  const SmartReturnRideDriverApp({super.key});

  @override
  ConsumerState<SmartReturnRideDriverApp> createState() => _SmartReturnRideDriverAppState();
}

class _SmartReturnRideDriverAppState extends ConsumerState<SmartReturnRideDriverApp> {
  @override
  void initState() {
    super.initState();
    Future.microtask(() => ref.read(driverAuthProvider.notifier).restoreSession());
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(driverAuthProvider);
    final themeMode = ref.watch(driverThemeProvider);
    final locale = ref.watch(driverLocaleProvider);

    return MaterialApp(
      title: AppConfig.appName,
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      darkTheme: AppTheme.darkTheme,
      themeMode: themeMode,
      locale: locale,
      supportedLocales: const [Locale('en'), Locale('hi'), Locale('mr')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      home: !auth.initialized
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : auth.isAuthenticated
              ? const DriverHomeScreen()
              : const DriverAuthScreen(),
    );
  }
}
