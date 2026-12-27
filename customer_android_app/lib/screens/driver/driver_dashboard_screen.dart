import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/utils/formatters.dart';
import '../../providers/app_providers.dart';

class DriverDashboardScreen extends ConsumerStatefulWidget {
  const DriverDashboardScreen({super.key});

  @override
  ConsumerState<DriverDashboardScreen> createState() => _DriverDashboardScreenState();
}

class _DriverDashboardScreenState extends ConsumerState<DriverDashboardScreen> {
  int _tab = 0;
  List<Map<String, dynamic>> _bookings = [
    {
      'id': 'req-1',
      'booking_code': 'SRR-PUN-8921',
      'customer_name': 'Ramesh Kumar',
      'pickup_city': 'Pune (Swargate)',
      'drop_city': 'Mumbai (Dadar)',
      'travel_date': '2026-03-30',
      'travel_time': '05:00 PM',
      'details': '2 Passengers • 2 Bags',
      'driver_payout_inr': 950,
      'status': 'pending',
    },
    {
      'id': 'req-2',
      'booking_code': 'SRR-JAL-4410',
      'customer_name': 'Anita Deshmukh',
      'pickup_city': 'Ahmednagar Highway',
      'drop_city': 'Jalna Bypass',
      'travel_date': '2026-03-30',
      'travel_time': '06:30 PM',
      'details': '500 kg Hardware Boxes',
      'driver_payout_inr': 2400,
      'status': 'pending',
    },
  ];

  void _respond(String id, bool accept) {
    setState(() {
      _bookings.removeWhere((b) => b['id'] == id);
    });
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(accept ? '✅ Request Accepted! Booking Confirmed.' : '❌ Request Rejected.'),
        backgroundColor: accept ? Colors.green : Colors.red,
      ),
    );
  }

  void _showPostEmptyRideModal(BuildContext context) {
    final originCtrl = TextEditingController(text: 'Pune');
    final destCtrl = TextEditingController(text: 'Jalna');
    final priceCtrl = TextEditingController(text: '550');
    final capCtrl = TextEditingController(text: '4 Seats / 1000 kg');
    String mode = 'passenger';

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (context, setModalState) => Container(
          padding: EdgeInsets.fromLTRB(24, 24, 24, MediaQuery.of(ctx).viewInsets.bottom + 24),
          decoration: const BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  const Icon(Icons.add_circle, color: Color(0xFFFF6B00), size: 28),
                  const SizedBox(width: 8),
                  const Text('POST EMPTY RETURN RIDE', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                  const Spacer(),
                  IconButton(onPressed: () => Navigator.pop(ctx), icon: const Icon(Icons.close)),
                ],
              ),
              const SizedBox(height: 12),
              SegmentedButton<String>(
                segments: const [
                  ButtonSegment(value: 'passenger', label: Text('Passenger Mode')),
                  ButtonSegment(value: 'goods', label: Text('Goods Carrier')),
                ],
                selected: {mode},
                onSelectionChanged: (s) => setModalState(() => mode = s.first),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(child: TextField(controller: originCtrl, decoration: const InputDecoration(labelText: 'Starting City', prefixIcon: Icon(Icons.my_location)))),
                  const SizedBox(width: 10),
                  Expanded(child: TextField(controller: destCtrl, decoration: const InputDecoration(labelText: 'Destination', prefixIcon: Icon(Icons.location_on)))),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(child: TextField(controller: capCtrl, decoration: const InputDecoration(labelText: 'Capacity / Seats'))),
                  const SizedBox(width: 10),
                  Expanded(child: TextField(controller: priceCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Price (₹)'))),
                ],
              ),
              const SizedBox(height: 20),
              FilledButton(
                style: FilledButton.styleFrom(backgroundColor: const Color(0xFFFF6B00), padding: const EdgeInsets.all(14)),
                onPressed: () {
                  Navigator.pop(ctx);
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text('✅ Empty Return Ride Published for ${originCtrl.text} -> ${destCtrl.text}!'), backgroundColor: Colors.green),
                  );
                },
                child: const Text('PUBLISH EMPTY RIDE', style: TextStyle(fontWeight: FontWeight.bold)),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Driver Partner Dashboard', style: TextStyle(fontWeight: FontWeight.bold)),
        backgroundColor: const Color(0xFF0052CC),
        foregroundColor: Colors.white,
      ),
      body: _tab == 0
          ? ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(colors: [Color(0xFFFF6B00), Color(0xFFFF8C00)]),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('POST EMPTY RIDE', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 12)),
                      const SizedBox(height: 6),
                      const Text('Earn on Every Empty Return Journey', style: TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.bold)),
                      const SizedBox(height: 16),
                      SizedBox(
                        width: double.infinity,
                        child: ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(backgroundColor: Colors.white, foregroundColor: const Color(0xFFFF6B00)),
                          onPressed: () => _showPostEmptyRideModal(context),
                          icon: const Icon(Icons.add),
                          label: const Text('POST EMPTY RIDE NOW', style: TextStyle(fontWeight: FontWeight.bold)),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Expanded(
                      child: Card(
                        child: ListTile(
                          title: const Text('Active Requests', style: TextStyle(fontSize: 12, color: Colors.grey)),
                          subtitle: Text('${_bookings.length}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
                        ),
                      ),
                    ),
                    Expanded(
                      child: Card(
                        child: ListTile(
                          title: const Text('Rating', style: TextStyle(fontSize: 12, color: Colors.grey)),
                          subtitle: const Text('4.9 ★', style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            )
          : ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _bookings.length,
              itemBuilder: (ctx, idx) {
                final b = _bookings[idx];
                return Card(
                  margin: const EdgeInsets.only(bottom: 12),
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Customer: ${b['customer_name']}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                        const SizedBox(height: 4),
                        Text('${b['pickup_city']} -> ${b['drop_city']} • ₹${b['driver_payout_inr']}'),
                        Text('${b['travel_date']} @ ${b['travel_time']} • ${b['details']}', style: const TextStyle(color: Colors.grey, fontSize: 12)),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(
                              child: OutlinedButton(
                                onPressed: () => _respond(b['id'].toString(), false),
                                child: const Text('REJECT'),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: FilledButton(
                                style: FilledButton.styleFrom(backgroundColor: Colors.green),
                                onPressed: () => _respond(b['id'].toString(), true),
                                child: const Text('ACCEPT'),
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
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.dashboard), label: 'Dashboard'),
          NavigationDestination(icon: Icon(Icons.inbox), label: 'Requests'),
        ],
      ),
    );
  }
}
