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

  List<SeatSlotModel> _generateFallbackSeats() {
    final cat = widget.matchItem.vehicle?['category_code']?.toString() ?? 'sedan_4';
    final price = widget.matchItem.pricePerSeatInr;

    if (cat.contains('7') || cat.contains('suv')) {
      // 7-Seater Layout (SUV)
      return [
        SeatSlotModel(id: 's_drv', seatCode: 'DRV', seatLabel: 'Driver', rowIndex: 0, colIndex: 0, isBookable: false, seatType: 'driver', status: 'booked', priceInr: 0),
        SeatSlotModel(id: 's_f1', seatCode: 'F1', seatLabel: 'Front 1', rowIndex: 0, colIndex: 1, isBookable: true, seatType: 'front', status: 'available', priceInr: price),
        SeatSlotModel(id: 's_m1', seatCode: 'M1', seatLabel: 'Middle 1', rowIndex: 1, colIndex: 0, isBookable: true, seatType: 'middle', status: 'available', priceInr: price),
        SeatSlotModel(id: 's_m2', seatCode: 'M2', seatLabel: 'Middle 2', rowIndex: 1, colIndex: 1, isBookable: true, seatType: 'middle', status: 'available', priceInr: price),
        SeatSlotModel(id: 's_m3', seatCode: 'M3', seatLabel: 'Middle 3', rowIndex: 1, colIndex: 2, isBookable: true, seatType: 'middle', status: 'available', priceInr: price),
        SeatSlotModel(id: 's_b1', seatCode: 'B1', seatLabel: 'Back 1', rowIndex: 2, colIndex: 0, isBookable: true, seatType: 'back', status: 'available', priceInr: price),
        SeatSlotModel(id: 's_b2', seatCode: 'B2', seatLabel: 'Back 2', rowIndex: 2, colIndex: 2, isBookable: true, seatType: 'back', status: 'available', priceInr: price),
      ];
    } else {
      // 4-Seater / 5-Seater Layout (Sedan)
      return [
        SeatSlotModel(id: 's_drv', seatCode: 'DRV', seatLabel: 'Driver', rowIndex: 0, colIndex: 0, isBookable: false, seatType: 'driver', status: 'booked', priceInr: 0),
        SeatSlotModel(id: 's_f1', seatCode: 'F1', seatLabel: 'Front 1', rowIndex: 0, colIndex: 1, isBookable: true, seatType: 'front', status: 'available', priceInr: price),
        SeatSlotModel(id: 's_r1', seatCode: 'R1', seatLabel: 'Rear 1', rowIndex: 1, colIndex: 0, isBookable: true, seatType: 'rear', status: 'available', priceInr: price),
        SeatSlotModel(id: 's_r2', seatCode: 'R2', seatLabel: 'Rear 2', rowIndex: 1, colIndex: 1, isBookable: true, seatType: 'rear', status: 'available', priceInr: price),
        SeatSlotModel(id: 's_r3', seatCode: 'R3', seatLabel: 'Rear 3', rowIndex: 1, colIndex: 2, isBookable: true, seatType: 'rear', status: 'available', priceInr: price),
      ];
    }
  }

  Future<void> _loadTripSeats() async {
    setState(() => _loading = true);
    try {
      final data = await ref.read(apiClientProvider).get('/trips/passenger/${widget.tripId}')
          as Map<String, dynamic>;
      final rawSeats = List<Map<String, dynamic>>.from(data['seats'] ?? []);
      setState(() {
        _seats = rawSeats.isNotEmpty
            ? rawSeats.map(SeatSlotModel.fromJson).toList()
            : _generateFallbackSeats();
      });
    } catch (_) {
      if (mounted) {
        setState(() {
          _seats = _generateFallbackSeats();
        });
      }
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
    final activeSeats = _seats.isEmpty ? _generateFallbackSeats() : _seats;
    final maxRow = activeSeats.map((s) => s.rowIndex).reduce(max);
    final maxCol = activeSeats.map((s) => s.colIndex).reduce(max);
    final totalSelectedFare = activeSeats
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
                      _Legend(color: Color(0xFFFF6B00), label: 'Selected'),
                      _Legend(color: Colors.grey, label: 'Booked / Driver'),
                    ],
                  ),
                ),
                Expanded(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.all(16),
                    child: Card(
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                      child: Padding(
                        padding: const EdgeInsets.all(18),
                        child: Column(
                          children: [
                            Text(
                              widget.matchItem.vehicle?['make_model']?.toString() ?? 'Vehicle RC Seat Map',
                              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                            ),
                            const SizedBox(height: 6),
                            const Text('Tap available seats to select', style: TextStyle(fontSize: 12, color: Colors.grey)),
                            const SizedBox(height: 20),
                            for (int r = 0; r <= maxRow; r++)
                              Padding(
                                padding: const EdgeInsets.only(bottom: 14),
                                child: Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    for (int c = 0; c <= maxCol; c++)
                                      Padding(
                                        padding: const EdgeInsets.symmetric(horizontal: 6),
                                        child: _buildCell(activeSeats, r, c),
                                      ),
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
                    boxShadow: [
                      BoxShadow(color: Colors.black.withOpacity(0.06), blurRadius: 10, offset: const Offset(0, -4)),
                    ],
                    border: Border(top: BorderSide(color: Theme.of(context).dividerColor)),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              _selectedCodes.isEmpty
                                  ? 'No seat selected'
                                  : '${_selectedCodes.length} seat(s): ${_selectedCodes.join(', ')}',
                              style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
                            ),
                            Text(
                              AppFormatters.inr(totalSelectedFare),
                              style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: Color(0xFFFF6B00)),
                            ),
                          ],
                        ),
                      ),
                      Expanded(
                        child: FilledButton(
                          style: FilledButton.styleFrom(
                            padding: const EdgeInsets.symmetric(vertical: 14),
                            backgroundColor: const Color(0xFFFF6B00),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                          ),
                          onPressed: _selectedCodes.isEmpty || _submitting ? null : _bookSeats,
                          child: _submitting
                              ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                              : const Text('Confirm Seats & Continue', style: TextStyle(fontWeight: FontWeight.bold)),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
    );
  }

  Widget _buildCell(List<SeatSlotModel> activeSeats, int row, int col) {
    final seat = activeSeats.where((s) => s.rowIndex == row && s.colIndex == col).firstOrNull;
    if (seat == null) {
      return const SizedBox(width: 72, height: 68);
    }
    final isSelected = _selectedCodes.contains(seat.seatCode);
    final isAvailable = seat.isBookable && seat.status == 'available';
    final bg = !seat.isBookable || seat.status == 'booked' || seat.status == 'locked'
        ? Colors.grey.shade300
        : isSelected
            ? const Color(0xFFFF6B00)
            : Colors.white;
    final fg = isSelected ? Colors.white : (seat.isBookable ? Colors.black87 : Colors.grey.shade700);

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
        width: 76,
        height: 68,
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: isSelected ? const Color(0xFFFF6B00) : Colors.grey.shade400),
          boxShadow: isSelected
              ? [BoxShadow(color: const Color(0xFFFF6B00).withOpacity(0.3), blurRadius: 6)]
              : [],
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              seat.seatType == 'driver' ? Icons.directions_car : Icons.event_seat,
              size: 20,
              color: fg,
            ),
            const SizedBox(height: 2),
            Text(
              seat.seatType == 'driver' ? 'Driver' : seat.seatCode,
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 11, color: fg),
            ),
            if (seat.isBookable)
              Text(
                AppFormatters.inr(seat.priceInr),
                style: TextStyle(fontSize: 10, color: fg, fontWeight: FontWeight.w500),
              ),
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
            border: Border.all(color: Colors.grey.shade400),
          ),
        ),
        const SizedBox(width: 6),
        Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500)),
      ],
    );
  }
}
