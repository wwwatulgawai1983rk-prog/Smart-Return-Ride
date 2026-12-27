import 'dart:math';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/utils/formatters.dart';
import '../../models/srr_models.dart';
import '../../providers/app_providers.dart';
import '../../widgets/place_picker_field.dart';
import '../bookings/booking_detail_screen.dart';

class SeatSelectorScreen extends ConsumerStatefulWidget {
  final String tripId;
  final SelectedPlace pickup;
  final SelectedPlace drop;
  final PassengerMatchItem matchItem;

  const SeatSelectorScreen({
    super.key,
    required this.tripId,
    required this.pickup,
    required this.drop,
    required this.matchItem,
  });

  @override
  ConsumerState<SeatSelectorScreen> createState() => _SeatSelectorScreenState();
}

class _SeatSelectorScreenState extends ConsumerState<SeatSelectorScreen> {
  List<SeatSlotModel> _seats = [];
  final Set<String> _selectedCodes = {};
  bool _loading = true;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _loadTripSeats();
  }

  Future<void> _loadTripSeats() async {
    setState(() => _loading = true);
    try {
      final data = await ref.read(apiClientProvider).get('/trips/passenger/${widget.tripId}')
          as Map<String, dynamic>;
      final rawSeats = List<Map<String, dynamic>>.from(data['seats'] ?? []);
      setState(() {
        _seats = rawSeats.map(SeatSlotModel.fromJson).toList();
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _bookSeats() async {
    if (_selectedCodes.isEmpty) return;
    setState(() => _submitting = true);
    try {
      await ref.read(apiClientProvider).post(
        '/trips/passenger/${widget.tripId}/seats/lock',
        body: {'seat_codes': _selectedCodes.toList()},
      );

      final res = await ref.read(apiClientProvider).post('/bookings/passenger', body: {
        'trip_id': widget.tripId,
        'seat_codes': _selectedCodes.toList(),
        'pickup_city': widget.pickup.city,
        'pickup_address': widget.pickup.address,
        'pickup_lat': widget.pickup.lat,
        'pickup_lng': widget.pickup.lng,
        'drop_city': widget.drop.city,
        'drop_address': widget.drop.address,
        'drop_lat': widget.drop.lat,
        'drop_lng': widget.drop.lng,
      }) as Map<String, dynamic>;

      final booking = BookingModel.fromJson(res['booking'] as Map<String, dynamic>);
      if (!mounted) return;
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => BookingDetailScreen(bookingId: booking.id)),
      );
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
        _loadTripSeats();
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final maxRow = _seats.isEmpty ? 0 : _seats.map((s) => s.rowIndex).reduce(max);
    final maxCol = _seats.isEmpty ? 0 : _seats.map((s) => s.colIndex).reduce(max);
    final totalSelectedFare = _seats
        .where((s) => _selectedCodes.contains(s.seatCode))
        .fold<double>(0, (sum, s) => sum + s.priceInr);

    return Scaffold(
      appBar: AppBar(title: const Text('Select Seats (RC Configuration)')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : Column(
              children: [
                Padding(
                  padding: const EdgeInsets.all(14),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                    children: const [
                      _Legend(color: Colors.white, label: 'Available'),
                      _Legend(color: Colors.teal, label: 'Selected'),
                      _Legend(color: Colors.grey, label: 'Booked / Driver'),
                    ],
                  ),
                ),
                Expanded(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.all(16),
                    child: Card(
                      child: Padding(
                        padding: const EdgeInsets.all(18),
                        child: Column(
                          children: [
                            Text(
                              widget.matchItem.vehicle?['make_model']?.toString() ?? 'Vehicle RC Seat Map',
                              style: const TextStyle(fontWeight: FontWeight.bold),
                            ),
                            const SizedBox(height: 16),
                            for (int r = 0; r <= maxRow; r++)
                              Padding(
                                padding: const EdgeInsets.only(bottom: 12),
                                child: Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                                  children: [
                                    for (int c = 0; c <= maxCol; c++)
                                      _buildCell(r, c),
                                  ],
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Theme.of(context).colorScheme.surface,
                    border: Border(top: BorderSide(color: Theme.of(context).dividerColor)),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text('${_selectedCodes.length} seat(s): ${_selectedCodes.join(', ')}',
                                style: const TextStyle(fontWeight: FontWeight.w600)),
                            Text(AppFormatters.inr(totalSelectedFare),
                                style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                          ],
                        ),
                      ),
                      Expanded(
                        child: FilledButton(
                          onPressed: _selectedCodes.isEmpty || _submitting ? null : _bookSeats,
                          child: _submitting
                              ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))
                              : const Text('Confirm Seats'),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
    );
  }

  Widget _buildCell(int row, int col) {
    final seat = _seats.where((s) => s.rowIndex == row && s.colIndex == col).firstOrNull;
    if (seat == null) {
      return const SizedBox(width: 78, height: 68);
    }
    final isSelected = _selectedCodes.contains(seat.seatCode);
    final isAvailable = seat.isBookable && seat.status == 'available';
    final bg = !seat.isBookable || seat.status == 'booked' || seat.status == 'locked'
        ? Colors.grey.shade300
        : isSelected
            ? Colors.teal
            : Colors.white;
    final fg = isSelected ? Colors.white : Colors.black87;

    return InkWell(
      onTap: isAvailable
          ? () => setState(() {
                if (isSelected) {
                  _selectedCodes.remove(seat.seatCode);
                } else {
                  _selectedCodes.add(seat.seatCode);
                }
              })
          : null,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        width: 82,
        height: 70,
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: isSelected ? Colors.teal.shade800 : Colors.grey.shade400),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              seat.seatType == 'driver' ? Icons.directions_car : Icons.event_seat,
              size: 20,
              color: fg,
            ),
            Text(seat.seatCode, style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: fg)),
            if (seat.isBookable)
              Text(AppFormatters.inr(seat.priceInr), style: TextStyle(fontSize: 10, color: fg)),
          ],
        ),
      ),
    );
  }
}

class _Legend extends StatelessWidget {
  final Color color;
  final String label;
  const _Legend({required this.color, required this.label});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Container(
          width: 16,
          height: 16,
          decoration: BoxDecoration(
            color: color,
            borderRadius: BorderRadius.circular(4),
            border: Border.all(color: Colors.grey),
          ),
        ),
        const SizedBox(width: 6),
        Text(label, style: const TextStyle(fontSize: 12)),
      ],
    );
  }
}
