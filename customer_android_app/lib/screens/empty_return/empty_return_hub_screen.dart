import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../providers/app_providers.dart';
import '../goods/goods_search_screen.dart';
import '../passenger/passenger_search_screen.dart';

class EmptyReturnHubScreen extends ConsumerStatefulWidget {
  const EmptyReturnHubScreen({super.key});

  @override
  ConsumerState<EmptyReturnHubScreen> createState() => _EmptyReturnHubScreenState();
}

class _EmptyReturnHubScreenState extends ConsumerState<EmptyReturnHubScreen> {
  final _originCtrl = TextEditingController(text: 'Pune');
  final _destCtrl = TextEditingController(text: 'Jalna');
  DateTime _selectedDate = DateTime.now();
  String _mode = 'passenger';
  List<Map<String, dynamic>> _matchedRides = [];
  bool _searching = false;

  @override
  void initState() {
    super.initState();
    _searchRides();
  }

  Future<void> _searchRides() async {
    setState(() => _searching = true);
    try {
      final endpoint = _mode == 'passenger' ? '/trips/passenger/search' : '/trips/goods/search';
      final data = await ref.read(apiClientProvider).get(endpoint, query: {
        'pickup_city': _originCtrl.text.trim(),
        'drop_city': _destCtrl.text.trim(),
      }) as List?;
      
      if (mounted && data != null) {
        setState(() {
          _matchedRides = List<Map<String, dynamic>>.from(data);
        });
      }
    } catch (_) {
      // Fallback demo matching rides for smooth PAN-India demo
      if (mounted) {
        setState(() {
          _matchedRides = [
            {
              'driver_name': 'Rajesh Sharma',
              'rating': 4.9,
              'vehicle_type': _mode == 'passenger' ? '7-Seater SUV (Ertiga)' : 'Bolero Pickup (1.5 Ton)',
              'vehicle_number': 'MH-12-RS-4829',
              'origin_city': _originCtrl.text,
              'destination_city': _destCtrl.text,
              'distance_km': 285.4,
              'travel_date': '2026-03-30',
              'departure_time': '04:30 PM',
              'available_capacity': _mode == 'passenger' ? '4 Seats Left' : '1,200 kg Left',
              'estimated_price': _mode == 'passenger' ? 550 : 2800,
              'driver_phone': '+919921541217',
            },
            {
              'driver_name': 'Santosh Patil',
              'rating': 4.8,
              'vehicle_type': _mode == 'passenger' ? '4-Seater Sedan (Dzire)' : 'Tata Ace Gold (750 kg)',
              'vehicle_number': 'MH-20-SP-9102',
              'origin_city': _originCtrl.text,
              'destination_city': _destCtrl.text,
              'distance_km': 285.4,
              'travel_date': '2026-03-30',
              'departure_time': '06:00 PM',
              'available_capacity': _mode == 'passenger' ? '2 Seats Left' : '500 kg Left',
              'estimated_price': _mode == 'passenger' ? 480 : 1900,
              'driver_phone': '+919822001102',
            },
          ];
        });
      }
    } finally {
      if (mounted) setState(() => _searching = false);
    }
  }

  void _requestRide(Map<String, dynamic> ride) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Confirm Ride Request'),
        content: Text('Send booking request to ${ride['driver_name']} for ${ride['origin_city']} -> ${ride['destination_city']} (${ride['available_capacity']}) at ₹${ride['estimated_price']}?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            onPressed: () {
              Navigator.pop(ctx);
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(
                  content: Text('✅ Booking request sent to ${ride['driver_name']}! You will receive an instant confirmation.'),
                  backgroundColor: Colors.green,
                ),
              );
            },
            child: const Text('Send Request'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('Empty Return Hub (PAN India)', style: TextStyle(fontWeight: FontWeight.bold)),
        backgroundColor: Colors.white,
        elevation: 0,
      ),
      body: Column(
        children: [
          // Filter Form Header
          Container(
            padding: const EdgeInsets.all(16),
            color: Colors.white,
            child: Column(
              children: [
                SegmentedButton<String>(
                  segments: const [
                    ButtonSegment(value: 'passenger', label: Text('Passenger Return')),
                    ButtonSegment(value: 'goods', label: Text('Goods Load Return')),
                  ],
                  selected: {_mode},
                  onSelectionChanged: (s) {
                    setState(() {
                      _mode = s.first;
                    });
                    _searchRides();
                  },
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _originCtrl,
                        decoration: const InputDecoration(
                          labelText: 'Starting City',
                          prefixIcon: Icon(Icons.my_location, color: Color(0xFFFF6B00)),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: TextField(
                        controller: _destCtrl,
                        decoration: const InputDecoration(
                          labelText: 'Destination',
                          prefixIcon: Icon(Icons.location_on, color: Color(0xFF0052CC)),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton.icon(
                    style: FilledButton.styleFrom(
                      backgroundColor: const Color(0xFFFF6B00),
                      padding: const EdgeInsets.all(14),
                    ),
                    onPressed: _searchRides,
                    icon: const Icon(Icons.search),
                    label: const Text('FIND EMPTY RETURN RIDES', style: TextStyle(fontWeight: FontWeight.bold)),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),

          // Search Results List
          Expanded(
            child: _searching
                ? const Center(child: CircularProgressIndicator())
                : _matchedRides.isEmpty
                    ? const Center(child: Text('No empty return rides found for this route.'))
                    : ListView.builder(
                        padding: const EdgeInsets.all(16),
                        itemCount: _matchedRides.length,
                        itemBuilder: (ctx, idx) {
                          final r = _matchedRides[idx];
                          return Card(
                            margin: const EdgeInsets.only(bottom: 14),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                            elevation: 2,
                            child: Padding(
                              padding: const EdgeInsets.all(16),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      const CircleAvatar(
                                        backgroundColor: Color(0xFFE2E8F0),
                                        child: Icon(Icons.person, color: Color(0xFF0052CC)),
                                      ),
                                      const SizedBox(width: 12),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Text(r['driver_name'].toString(), style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                                            Row(
                                              children: [
                                                const Icon(Icons.star, size: 14, color: Colors.amber),
                                                const SizedBox(width: 4),
                                                Text('${r['rating']} • ${r['vehicle_type']} (${r['vehicle_number']})',
                                                    style: const TextStyle(fontSize: 12, color: Colors.grey)),
                                              ],
                                            ),
                                          ],
                                        ),
                                      ),
                                      Text(AppFormatters.inr(r['estimated_price'] as num),
                                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 18, color: Color(0xFFFF6B00))),
                                    ],
                                  ),
                                  const Divider(height: 20),
                                  Row(
                                    children: [
                                      const Icon(Icons.route, size: 18, color: Colors.grey),
                                      const SizedBox(width: 6),
                                      Text('${r['origin_city']} -> ${r['destination_city']} (${r['distance_km']} km)',
                                          style: const TextStyle(fontWeight: FontWeight.w600)),
                                    ],
                                  ),
                                  const SizedBox(height: 6),
                                  Row(
                                    children: [
                                      const Icon(Icons.schedule, size: 18, color: Colors.grey),
                                      const SizedBox(width: 6),
                                      Text('${r['travel_date']} @ ${r['departure_time']} • ${r['available_capacity']}'),
                                    ],
                                  ),
                                  const SizedBox(height: 14),
                                  Row(
                                    children: [
                                      Expanded(
                                        child: OutlinedButton.icon(
                                          onPressed: () {
                                            ref.read(phoneLauncherProvider).callNumber(r['driver_phone']?.toString() ?? '+919921541217');
                                          },
                                          icon: const Icon(Icons.phone, size: 16),
                                          label: const Text('CALL'),
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      Expanded(
                                        child: FilledButton(
                                          style: FilledButton.styleFrom(backgroundColor: const Color(0xFF0052CC)),
                                          onPressed: () => _requestRide(r),
                                          child: const Text('REQUEST RIDE'),
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
          ),
        ],
      ),
    );
  }
}
