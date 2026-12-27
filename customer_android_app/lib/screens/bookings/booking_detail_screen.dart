import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:razorpay_flutter/razorpay_flutter.dart';
import '../../core/utils/formatters.dart';
import '../../models/srr_models.dart';
import '../../providers/app_providers.dart';
import '../tracking/live_tracking_screen.dart';

class BookingDetailScreen extends ConsumerStatefulWidget {
  final String bookingId;
  const BookingDetailScreen({super.key, required this.bookingId});

  @override
  ConsumerState<BookingDetailScreen> createState() => _BookingDetailScreenState();
}

class _BookingDetailScreenState extends ConsumerState<BookingDetailScreen> {
  Map<String, dynamic>? _detail;
  bool _loading = true;
  final _chatCtrl = TextEditingController();
  late final Razorpay _razorpay;

  @override
  void initState() {
    super.initState();
    _razorpay = Razorpay();
    _razorpay.on(Razorpay.EVENT_PAYMENT_SUCCESS, _onRazorpaySuccess);
    _razorpay.on(Razorpay.EVENT_PAYMENT_ERROR, _onRazorpayError);
    _load();
  }

  @override
  void dispose() {
    _razorpay.clear();
    _chatCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final data = await ref.read(apiClientProvider).get('/bookings/${widget.bookingId}')
          as Map<String, dynamic>;
      if (mounted) setState(() => _detail = data);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _startPayment() async {
    try {
      final order = await ref.read(apiClientProvider).post('/payments/orders', body: {
        'booking_id': widget.bookingId,
      }) as Map<String, dynamic>;

      if (order['is_fallback'] == true) {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Razorpay Order ${order['razorpay_order_id']} created (Test/Dev mode — configure RAZORPAY_KEY_ID for live checkout).')),
        );
        return;
      }

      _razorpay.open({
        'key': order['key_id'],
        'amount': order['amount_paise'],
        'name': 'Smart Return Ride',
        'order_id': order['razorpay_order_id'],
        'description': 'Booking ${order['booking_code']}',
        'prefill': {'contact': ref.read(authProvider).user?.phone ?? ''},
      });
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  Future<void> _onRazorpaySuccess(PaymentSuccessResponse res) async {
    await ref.read(apiClientProvider).post('/payments/verify', body: {
      'booking_id': widget.bookingId,
      'razorpay_order_id': res.orderId,
      'razorpay_payment_id': res.paymentId,
      'razorpay_signature': res.signature,
    });
    await _load();
  }

  void _onRazorpayError(PaymentFailureResponse res) {
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Payment failed: ${res.message ?? res.code}')),
      );
    }
  }

  void _showDynamicUpiQr() {
    final booking = BookingModel.fromJson(_detail!['booking'] as Map<String, dynamic>);
    final upiUri = 'upi://pay?pa=smartreturnride@upi&pn=SmartReturnRide&am=${booking.totalPayableInr}&tr=${booking.bookingCode}&cu=INR';

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('Dynamic UPI QR Code', style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
            const SizedBox(height: 6),
            Text('Scan with any UPI App (GPay, PhonePe, Paytm)', style: TextStyle(color: Colors.grey[600], fontSize: 13)),
            const SizedBox(height: 20),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                border: Border.all(color: Colors.grey.shade300),
                borderRadius: BorderRadius.circular(16),
              ),
              child: QrImageView(
                data: upiUri,
                version: QrVersions.auto,
                size: 220.0,
              ),
            ),
            const SizedBox(height: 16),
            Text('Booking Ref: ${booking.bookingCode}', style: const TextStyle(fontWeight: FontWeight.bold)),
            const SizedBox(height: 4),
            Text('Amount Payable: ${AppFormatters.inr(booking.totalPayableInr)}',
                style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: Color(0xFFFF6B00))),
            const SizedBox(height: 20),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text('Close'),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _cancelBooking() async {
    final res = await ref.read(apiClientProvider).post('/bookings/${widget.bookingId}/cancel', body: {
      'reason': 'Cancelled by customer',
    }) as Map<String, dynamic>;
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Booking cancelled. Refund: ${AppFormatters.inr((res['refund_amount_inr'] as num?) ?? 0)}')),
      );
      _load();
    }
  }

  Future<void> _sendChat() async {
    final text = _chatCtrl.text.trim();
    if (text.isEmpty) return;
    _chatCtrl.clear();
    await ref.read(apiClientProvider).post('/bookings/${widget.bookingId}/chat', body: {'message': text});
    _load();
  }

  Future<void> _rateDriver() async {
    int stars = 5;
    final commentCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (_) => StatefulBuilder(
        builder: (ctx, setDlg) => AlertDialog(
          title: const Text('Rate Driver'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: List.generate(
                  5,
                  (i) => IconButton(
                    icon: Icon(i < stars ? Icons.star : Icons.star_border, color: Colors.amber),
                    onPressed: () => setDlg(() => stars = i + 1),
                  ),
                ),
              ),
              TextField(controller: commentCtrl, decoration: const InputDecoration(labelText: 'Review (optional)')),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Submit')),
          ],
        ),
      ),
    );
    if (ok == true) {
      await ref.read(apiClientProvider).post('/bookings/${widget.bookingId}/rating', body: {
        'rating': stars,
        'comment': commentCtrl.text.trim(),
      });
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Thank you for your review!')));
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading || _detail == null) {
      return Scaffold(appBar: AppBar(title: const Text('Booking Details')), body: const Center(child: CircularProgressIndicator()));
    }
    final booking = BookingModel.fromJson(_detail!['booking'] as Map<String, dynamic>);
    final driver = _detail!['driver'] as Map<String, dynamic>?;
    final canTrack = ['accepted', 'confirmed', 'ongoing'].contains(booking.status);

    return Scaffold(
      appBar: AppBar(title: Text(booking.bookingCode), actions: [
        if (driver?['phone'] != null)
          IconButton(
            icon: const Icon(Icons.call),
            onPressed: () => ref.read(phoneLauncherProvider).callNumber(driver!['phone'].toString()),
          ),
      ]),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Chip(label: Text(booking.status.toUpperCase())),
                      Text(AppFormatters.inr(booking.totalPayableInr),
                          style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text('${booking.pickupCity} -> ${booking.dropCity}',
                      style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold)),
                  const SizedBox(height: 4),
                  Text('Distance: ${AppFormatters.distanceKm(booking.roadDistanceKm)}'),
                  if (booking.bookedSeatCodes.isNotEmpty)
                    Text('Seats: ${booking.bookedSeatCodes.join(', ')}'),
                  if (booking.goodsWeightKg != null)
                    Text('Goods: ${AppFormatters.weightKg(booking.goodsWeightKg!)} (${booking.goodsCategory})'),
                  if (driver != null) Text('Driver: ${driver['full_name']}'),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          if (['pending', 'accepted'].contains(booking.status)) ...[
            FilledButton.icon(
              onPressed: _startPayment,
              icon: const Icon(Icons.payment),
              label: const Text('Pay via Razorpay (UPI / Card / NetBanking)'),
            ),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFFFF6B00), side: const BorderSide(color: Color(0xFFFF6B00))),
              onPressed: _showDynamicUpiQr,
              icon: const Icon(Icons.qr_code_2),
              label: const Text('Show Dynamic UPI QR Code'),
            ),
          ],
          if (canTrack) ...[
            const SizedBox(height: 10),
            OutlinedButton.icon(
              onPressed: () => Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => LiveTrackingScreen(booking: booking)),
              ),
              icon: const Icon(Icons.my_location),
              label: const Text('Live Driver GPS Tracking'),
            ),
          ],
          if (['pending', 'accepted', 'confirmed'].contains(booking.status)) ...[
            const SizedBox(height: 10),
            TextButton.icon(
              onPressed: _cancelBooking,
              icon: const Icon(Icons.cancel_outlined, color: Colors.red),
              label: const Text('Cancel Booking', style: TextStyle(color: Colors.red)),
            ),
          ],
          if (booking.status == 'completed') ...[
            const SizedBox(height: 10),
            FilledButton.icon(
              onPressed: _rateDriver,
              icon: const Icon(Icons.star),
              label: const Text('Rate & Review Driver'),
            ),
          ],
          const SizedBox(height: 16),
          const Text('In-App Chat with Driver', style: TextStyle(fontWeight: FontWeight.bold)),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(child: TextField(controller: _chatCtrl, decoration: const InputDecoration(hintText: 'Message driver...'))),
              const SizedBox(width: 8),
              IconButton.filled(onPressed: _sendChat, icon: const Icon(Icons.send)),
            ],
          ),
        ],
      ),
    );
  }
}
