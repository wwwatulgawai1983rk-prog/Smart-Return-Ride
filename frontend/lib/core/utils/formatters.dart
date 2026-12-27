import 'package:intl/intl.dart';

/// Indian Rupee (INR) & date/time/distance formatters.
class AppFormatters {
  AppFormatters._();

  static final NumberFormat _inrFormat = NumberFormat.currency(
    locale: 'en_IN',
    symbol: '₹',
    decimalDigits: 0,
  );

  static final NumberFormat _inrDecimalFormat = NumberFormat.currency(
    locale: 'en_IN',
    symbol: '₹',
    decimalDigits: 2,
  );

  static String inr(num amount, {bool showDecimals = false}) {
    if (showDecimals && amount % 1 != 0) {
      return _inrDecimalFormat.format(amount);
    }
    return _inrFormat.format(amount);
  }

  static String date(DateTime? dt) {
    if (dt == null) return '--';
    return DateFormat('dd MMM yyyy').format(dt.toLocal());
  }

  static String dateTime(DateTime? dt) {
    if (dt == null) return '--';
    return DateFormat('dd MMM, hh:mm a').format(dt.toLocal());
  }

  static String time(DateTime? dt) {
    if (dt == null) return '--';
    return DateFormat('hh:mm a').format(dt.toLocal());
  }

  static String distanceKm(num km) {
    if (km < 1) {
      return '${(km * 1000).round()} m';
    }
    return '${km.toStringAsFixed(1)} km';
  }

  static String weightKg(num kg) {
    if (kg >= 1000) {
      return '${(kg / 1000).toStringAsFixed(2)} t (${kg.toStringAsFixed(0)} kg)';
    }
    return '${kg.toStringAsFixed(0)} kg';
  }

  static String etaMinutes(int minutes) {
    if (minutes < 60) return '$minutes min';
    final hours = minutes ~/ 60;
    final mins = minutes % 60;
    return mins == 0 ? '${hours}h' : '${hours}h ${mins}m';
  }
}
