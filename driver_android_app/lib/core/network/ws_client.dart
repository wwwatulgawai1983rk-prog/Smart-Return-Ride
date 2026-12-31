import 'dart:async';
import 'dart:convert';
import 'package:web_socket_channel/web_socket_channel.dart';
import '../config/app_config.dart';

class DriverWsClient {
  WebSocketChannel? _channel;
  final _events = StreamController<Map<String, dynamic>>.broadcast();

  Stream<Map<String, dynamic>> get events => _events.stream;

  void connect(String accessToken) {
    disconnect();
    final uri = Uri.parse('${AppConfig.wsBaseUrl}?token=$accessToken');
    _channel = WebSocketChannel.connect(uri);
    _channel!.stream.listen(
      (raw) {
        try {
          _events.add(jsonDecode(raw.toString()) as Map<String, dynamic>);
        } catch (_) {}
      },
      onError: (_) {},
      onDone: () {},
    );
  }

  void sendLocationUpdate({
    required String tripType,
    required String tripId,
    required double lat,
    required double lng,
    double headingDeg = 0,
    double speedKmph = 0,
  }) {
    _channel?.sink.add(jsonEncode({
      'event': 'location:update',
      'data': {
        'trip_type': tripType,
        'trip_id': tripId,
        'lat': lat,
        'lng': lng,
        'heading_deg': headingDeg,
        'speed_kmph': speedKmph,
      },
    }));
  }

  void disconnect() {
    _channel?.sink.close();
    _channel = null;
  }
}
