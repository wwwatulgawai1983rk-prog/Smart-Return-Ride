import 'dart:async';
import 'dart:convert';
import 'package:web_socket_channel/web_socket_channel.dart';
import '../config/app_config.dart';

class WsClient {
  WebSocketChannel? _channel;
  final _controller = StreamController<Map<String, dynamic>>.broadcast();

  Stream<Map<String, dynamic>> get events => _controller.stream;

  void connect(String accessToken) {
    disconnect();
    final uri = Uri.parse('${AppConfig.wsBaseUrl}?token=$accessToken');
    _channel = WebSocketChannel.connect(uri);
    _channel!.stream.listen(
      (raw) {
        try {
          final decoded = jsonDecode(raw.toString()) as Map<String, dynamic>;
          _controller.add(decoded);
        } catch (_) {}
      },
      onError: (_) {},
      onDone: () {},
    );
  }

  void send(String event, Map<String, dynamic> data) {
    _channel?.sink.add(jsonEncode({'event': event, 'data': data}));
  }

  void subscribeBookingTracking(String bookingId) {
    send('tracking:subscribe', {'booking_id': bookingId});
  }

  void unsubscribeBookingTracking(String bookingId) {
    send('tracking:unsubscribe', {'booking_id': bookingId});
  }

  void sendChatMessage(String bookingId, String message) {
    send('chat:send', {'booking_id': bookingId, 'message': message});
  }

  void disconnect() {
    _channel?.sink.close();
    _channel = null;
  }

  void dispose() {
    disconnect();
    _controller.close();
  }
}
