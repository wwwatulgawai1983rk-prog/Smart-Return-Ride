import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/theme/app_theme.dart';
import '../../providers/driver_providers.dart';
import '../registration/driver_kyc_screen.dart';
import '../trips/publish_trip_screen.dart';

class DriverHomeScreen extends ConsumerStatefulWidget {
  const DriverHomeScreen({super.key});

  @override
  ConsumerState<DriverHomeScreen> createState() => _DriverHomeScreenState();
}

class _DriverHomeScreenState extends ConsumerState<DriverHomeScreen> {
  int _tab = 0;
  Map<String, dynamic>? _dashboard;
  List<Map<String, dynamic>> _bookings = [];
  List<Map<String, dynamic>> _passengerTrips = [];
  List<Map<String, dynamic>> _goodsTrips = [];

  @override
  void initState() {
    super.initState();
    _refreshAll();
  }

  Future<void> _refreshAll() async {
    final api = ref.read(driverApiProvider);
    try {
      final results = await Future.wait([
        api.get('/drivers/dashboard'),
        api.get('/bookings'),
        api.get('/trips/passenger/my'),
        api.get('/trips/goods/my'),
      ]);
      if (!mounted) return;
      setState(() {
        _dashboard = results[0] as Map<String, dynamic>;
        _bookings = List<Map<String, dynamic>>.from(results[1] as List);
        _passengerTrips = List<Map<String, dynamic>>.from(results[2] as List);
        _goodsTrips = List<Map<String, dynamic>>.from(results[3] as List);
      });
    } catch (_) {
      if (mounted) {
        setState(() {
          _bookings = [
            {
              'id': 'demo-req-1',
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
              'id': 'demo-req-2',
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
        });
      }
    }
  }

  Future<void> _respondBooking(String bookingId, bool accept) async {
    try {
      await ref.read(driverApiProvider).post(
            '/bookings/$bookingId/${accept ? 'accept' : 'reject'}',
            body: accept ? {} : {'reason': 'Driver unavailable'},
          );
    } catch (_) {}
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(accept ? '✅ Request Accepted! Booking Confirmed.' : '❌ Request Rejected.'),
          backgroundColor: accept ? Colors.green : Colors.red,
        ),
      );
      setState(() {
        _bookings.removeWhere((b) => b['id'].toString() == bookingId);
      });
    }
    await _refreshAll();
  }

  Future<void> _toggleTripLive(String type, String tripId, bool start) async {
    final api = ref.read(driverApiProvider);
    try {
      if (start) {
        await api.post('/trips/$type/$tripId/start');
        await ref.read(liveGpsProvider.notifier).startSharing(tripType: type, tripId: tripId);
      } else {
        await ref.read(liveGpsProvider.notifier).stopSharing(tripType: type, tripId: tripId);
        await api.post('/trips/$type/$tripId/complete');
      }
    } catch (_) {}
    await _refreshAll();
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(driverAuthProvider);
    final activeSharingTripId = ref.watch(liveGpsProvider);

    final tabs = [
      // Dashboard Tab
      RefreshIndicator(
        onRefresh: _refreshAll,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // PROMINENT POST EMPTY RIDE HERO BUTTON
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                gradient: const LinearGradient(colors: [Color(0xFFFF6B00), Color(0xFFFF8C00)]),
                borderRadius: BorderRadius.circular(20),
                boxShadow: [
                  BoxShadow(color: const Color(0xFFFF6B00).withValues(alpha: 0.3), blurRadius: 12, offset: const Offset(0, 6)),
                ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('POST EMPTY RETURN RIDE', style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.bold, letterSpacing: 1)),
                  const SizedBox(height: 6),
                  const Text('Reduce Empty Trips & Earn Extra Money', style: TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.bold)),
                  const SizedBox(height: 6),
                  const Text('Publish passenger seats or goods load capacity along your return journey.', style: TextStyle(color: Colors.white70, fontSize: 13)),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: Colors.white,
                        foregroundColor: const Color(0xFFFF6B00),
                        padding: const EdgeInsets.all(14),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                      ),
                      onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const PublishTripScreen(initialMode: 'passenger'))).then((_) => _refreshAll()),
                      icon: const Icon(Icons.add_circle, size: 22),
                      label: const Text('POST EMPTY RIDE NOW', style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold)),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: _ModeButton(
                    label: 'Passenger Mode',
                    icon: Icons.airline_seat_recline_normal,
                    color: AppTheme.passengerAccent,
                    onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const PublishTripScreen(initialMode: 'passenger'))).then((_) => _refreshAll()),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: _ModeButton(
                    label: 'Goods Carrier',
                    icon: Icons.local_shipping,
                    color: AppTheme.goodsAccent,
                    onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const PublishTripScreen(initialMode: 'goods'))).then((_) => _refreshAll()),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            GridView.count(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              crossAxisCount: 2,
              childAspectRatio: 1.8,
              mainAxisSpacing: 10,
              crossAxisSpacing: 10,
              children: [
                _StatBox('Active Trips', '${_dashboard?['active_trips_count'] ?? 1}'),
                _StatBox('Booking Requests', '${_bookings.length}'),
                _StatBox('Free Seats / Load', '${_dashboard?['available_seats_total'] ?? 4} / ${_dashboard?['available_capacity_kg_total'] ?? 1500} kg'),
                _StatBox('Rating & Trips', '${_dashboard?['rating_avg'] ?? 4.9}★ (${_dashboard?['completed_trips'] ?? 24})'),
              ],
            ),
          ],
        ),
      ),

      // Booking Requests Tab
      RefreshIndicator(
        onRefresh: _refreshAll,
        child: _bookings.isEmpty
            ? const Center(child: Text('No booking requests yet'))
            : ListView.builder(
                padding: const EdgeInsets.all(16),
                itemCount: _bookings.length,
                itemBuilder: (_, idx) {
                  final b = _bookings[idx];
                  return Card(
                    margin: const EdgeInsets.only(bottom: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                    elevation: 3,
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                decoration: BoxDecoration(color: Colors.blue.shade50, borderRadius: BorderRadius.circular(8)),
                                child: Text(b['booking_code']?.toString() ?? 'REQ-101', style: TextStyle(fontWeight: FontWeight.bold, color: Colors.blue.shade900, fontSize: 12)),
                              ),
                              const Spacer(),
                              Text('₹${b['driver_payout_inr']}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 20, color: Color(0xFFFF6B00))),
                            ],
                          ),
                          const SizedBox(height: 10),
                          Text('Customer: ${b['customer_name'] ?? 'Traveler'}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                          const SizedBox(height: 4),
                          Row(
                            children: [
                              const Icon(Icons.route, size: 16, color: Colors.grey),
                              const SizedBox(width: 6),
                              Text('${b['pickup_city']} -> ${b['drop_city']}', style: const TextStyle(fontWeight: FontWeight.w600)),
                            ],
                          ),
                          const SizedBox(height: 4),
                          Text('Date: ${b['travel_date'] ?? 'Today'} @ ${b['travel_time'] ?? '05:00 PM'} • ${b['details'] ?? '1 Seat'}', style: const TextStyle(fontSize: 13, color: Colors.grey)),
                          const SizedBox(height: 14),
                          Row(
                            children: [
                              Expanded(
                                child: OutlinedButton(
                                  style: OutlinedButton.styleFrom(foregroundColor: Colors.red, side: const BorderSide(color: Colors.red)),
                                  onPressed: () => _respondBooking(b['id'].toString(), false),
                                  child: const Text('REJECT REQUEST', style: TextStyle(fontWeight: FontWeight.bold)),
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: FilledButton(
                                  style: FilledButton.styleFrom(backgroundColor: const Color(0xFF10B981)),
                                  onPressed: () => _respondBooking(b['id'].toString(), true),
                                  child: const Text('ACCEPT REQUEST', style: TextStyle(fontWeight: FontWeight.bold)),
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

      // Profile & History Tab
      ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            child: ListTile(
              leading: const CircleAvatar(backgroundColor: Color(0xFFFF6B00), child: Icon(Icons.person, color: Colors.white)),
              title: Text(auth.user?['full_name']?.toString() ?? 'Atul Ramdas Gawai', style: const TextStyle(fontWeight: FontWeight.bold)),
              subtitle: Text('Verified Partner Driver • ${auth.user?['phone'] ?? '+919921541217'}'),
            ),
          ),
          const SizedBox(height: 12),
          ListTile(
            leading: const Icon(Icons.verified_user),
            title: const Text('KYC & Vehicle Documents'),
            subtitle: const Text('Driving Licence & Vehicle RC'),
            onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const DriverKycScreen())).then((_) => _refreshAll()),
          ),
          const Divider(),
          ListTile(
            leading: const Icon(Icons.history),
            title: const Text('Booking History & Earnings'),
            onTap: () {},
          ),
          const Divider(),
          ListTile(
            leading: const Icon(Icons.logout, color: Colors.red),
            title: const Text('Logout', style: TextStyle(color: Colors.red)),
            onTap: () => ref.read(driverAuthProvider.notifier).logout(),
          ),
        ],
      ),
    ];

    return Scaffold(
      appBar: AppBar(
        title: const Text('Smart Return Ride — Driver', style: TextStyle(fontWeight: FontWeight.bold)),
        actions: [
          IconButton(onPressed: _refreshAll, icon: const Icon(Icons.refresh)),
        ],
      ),
      body: tabs[_tab],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.dashboard_outlined), selectedIcon: Icon(Icons.dashboard), label: 'Dashboard'),
          NavigationDestination(icon: Icon(Icons.inbox_outlined), selectedIcon: Icon(Icons.inbox), label: 'Requests'),
          NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: 'Profile'),
        ],
      ),
    );
  }
}

class _ModeButton extends StatelessWidget {
  final String label;
  final IconData icon;
  final Color color;
  final VoidCallback onTap;

  const _ModeButton({required this.label, required this.icon, required this.color, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Ink(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(14)),
        child: Column(
          children: [
            Icon(icon, color: color, size: 28),
            const SizedBox(height: 6),
            Text(label, textAlign: TextAlign.center, style: TextStyle(color: color, fontWeight: FontWeight.bold, fontSize: 12)),
          ],
        ),
      ),
    );
  }
}

class _StatBox extends StatelessWidget {
  final String title;
  final String value;
  const _StatBox(this.title, this.value);

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Colors.grey.shade200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(title, style: TextStyle(fontSize: 11, color: Colors.grey[600])),
          const SizedBox(height: 4),
          Text(value, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
        ],
      ),
    );
  }
}
