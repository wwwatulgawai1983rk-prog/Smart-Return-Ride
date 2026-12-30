import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/localization/app_localizations.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../models/srr_models.dart';
import '../../providers/app_providers.dart';
import '../bookings/booking_detail_screen.dart';
import '../empty_return/empty_return_hub_screen.dart';
import '../goods/goods_search_screen.dart';
import '../passenger/passenger_search_screen.dart';
import '../profile/profile_screen.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  int _tabIndex = 0;

  @override
  void initState() {
    super.initState();
    Future.microtask(() => ref.read(authProvider.notifier).restoreSession());
  }

  @override
  Widget build(BuildContext context) {
    final loc = AppLocalizations.of(context);
    final pages = [
      const _HomeDashboardTab(),
      const _MyBookingsTab(),
      const ProfileScreen(),
    ];

    return Scaffold(
      body: pages[_tabIndex],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        onDestinationSelected: (i) => setState(() => _tabIndex = i),
        destinations: [
          const NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Home'),
          NavigationDestination(icon: const Icon(Icons.receipt_long_outlined), selectedIcon: const Icon(Icons.receipt_long), label: loc.tr('my_bookings')),
          NavigationDestination(icon: const Icon(Icons.person_outline), selectedIcon: const Icon(Icons.person), label: loc.tr('profile')),
        ],
      ),
    );
  }
}

class _HomeDashboardTab extends StatelessWidget {
  const _HomeDashboardTab();

  @override
  Widget build(BuildContext context) {
    return Container(
      color: const Color(0xFFF8FAFC),
      child: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            // Header Bar
            Row(
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Smart Return Ride Customer', style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
                    Text('PAN India Transport & Empty Return Network', style: TextStyle(fontSize: 12, color: Colors.grey[600])),
                  ],
                ),
                const Spacer(),
                CircleAvatar(
                  backgroundColor: Colors.white,
                  child: Icon(Icons.notifications_none, color: Colors.grey[800]),
                ),
              ],
            ),
            const SizedBox(height: 14),

            // 24/7 Customer Support Hotline Bar
            Consumer(
              builder: (ctx, ref, _) => Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: BoxDecoration(
                  color: const Color(0xFFEFF6FF),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: const Color(0xFFBFDBFE)),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.support_agent_rounded, color: Color(0xFF0052CC), size: 22),
                    const SizedBox(width: 10),
                    const Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('24/7 Customer Support Helpline', style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Colors.grey)),
                          Text('+91 9284790415', style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF0052CC))),
                        ],
                      ),
                    ),
                    InkWell(
                      onTap: () => ref.read(phoneLauncherProvider).callNumber('+919284790415'),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                        decoration: BoxDecoration(color: const Color(0xFF0052CC), borderRadius: BorderRadius.circular(8)),
                        child: const Row(
                          children: [
                            Icon(Icons.call, size: 14, color: Colors.white),
                            SizedBox(width: 4),
                            Text('CALL', style: TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.bold)),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),

            // Stay Safe with Smart Return Banner
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFF0F172A), Color(0xFF1E293B)],
                ),
                borderRadius: BorderRadius.circular(14),
              ),
              child: Row(
                children: [
                  const Icon(Icons.shield_outlined, color: Color(0xFF10B981), size: 22),
                  const SizedBox(width: 10),
                  const Expanded(
                    child: Text(
                      'Stay Safe with Smart Return',
                      style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 13, letterSpacing: 0.3),
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(color: const Color(0xFF10B981), borderRadius: BorderRadius.circular(6)),
                    child: const Text('Verified', style: TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.bold)),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),

            // OPTION 1: CUSTOMER BOOKING PORTAL
            _PorterOptionCard(
              optionTag: 'OPTION 1: CUSTOMER',
              title: 'Customer Booking Portal',
              subtitle: 'Book passenger 4/7-seaters or goods carriers (Tata Ace, Bolero Pickup, Trucks) across India.',
              buttonText: 'BOOK A RIDE',
              headerColor: const Color(0xFFFF6B00),
              icon: Icons.person_pin_circle_rounded,
              onTap: () {
                showModalBottomSheet(
                  context: context,
                  builder: (ctx) => Container(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Text('Select Booking Category', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                        const SizedBox(height: 16),
                        ListTile(
                          leading: const CircleAvatar(backgroundColor: Color(0xFFFF6B00), child: Icon(Icons.airline_seat_recline_extra, color: Colors.white)),
                          title: const Text('Passenger Booking', style: TextStyle(fontWeight: FontWeight.bold)),
                          subtitle: const Text('4-Seater, 7-Seater & Tempo Traveller'),
                          onTap: () {
                            Navigator.pop(ctx);
                            Navigator.push(context, MaterialPageRoute(builder: (_) => const PassengerSearchScreen()));
                          },
                        ),
                        const Divider(),
                        ListTile(
                          leading: const CircleAvatar(backgroundColor: Color(0xFF0052CC), child: Icon(Icons.local_shipping, color: Colors.white)),
                          title: const Text('Goods Transport Booking', style: TextStyle(fontWeight: FontWeight.bold)),
                          subtitle: const Text('Tata Ace, Bolero Pickup, Mini & Heavy Trucks'),
                          onTap: () {
                            Navigator.pop(ctx);
                            Navigator.push(context, MaterialPageRoute(builder: (_) => const GoodsSearchScreen()));
                          },
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
            const SizedBox(height: 16),

            // OPTION 2: PLAN YOUR TRAVEL / PUBLISH TRAVEL REQUEST
            _PorterOptionCard(
              optionTag: 'OPTION 2: TRAVEL PLANNING',
              title: 'Plan Your Travel & Publish Request',
              subtitle: 'Publish your planned travel schedule to receive custom competitive offers from verified drivers across India.',
              buttonText: 'PUBLISH TRAVEL REQUEST',
              headerColor: const Color(0xFF7C3AED),
              icon: Icons.calendar_month_rounded,
              onTap: () {
                // Navigate to Passenger search with request publishing tab or dedicated travel request screen
                Navigator.push(context, MaterialPageRoute(builder: (_) => const PassengerSearchScreen()));
              },
            ),
            const SizedBox(height: 16),

            // OPTION 3: EMPTY RETURN MARKETPLACE
            _PorterOptionCard(
              optionTag: 'OPTION 3: EMPTY RETURN',
              title: 'Empty Return Marketplace',
              subtitle: 'Reduce empty journeys! Connect drivers & customers travelling on the same return route.',
              buttonText: 'FIND EMPTY RETURN / POST EMPTY RIDE',
              headerColor: const Color(0xFF10B981),
              icon: Icons.alt_route_rounded,
              onTap: () {
                Navigator.push(context, MaterialPageRoute(builder: (_) => const EmptyReturnHubScreen()));
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _PorterOptionCard extends StatelessWidget {
  final String optionTag;
  final String title;
  final String subtitle;
  final String buttonText;
  final Color headerColor;
  final IconData icon;
  final VoidCallback onTap;

  const _PorterOptionCard({
    required this.optionTag,
    required this.title,
    required this.subtitle,
    required this.buttonText,
    required this.headerColor,
    required this.icon,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: Colors.grey.shade200),
        boxShadow: [
          BoxShadow(color: Colors.black.withValues(alpha: 0.04), blurRadius: 10, offset: const Offset(0, 4)),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            decoration: BoxDecoration(
              color: headerColor,
              borderRadius: const BorderRadius.vertical(top: Radius.circular(19)),
            ),
            child: Text(optionTag, style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.bold, letterSpacing: 0.8)),
          ),
          Padding(
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    CircleAvatar(
                      backgroundColor: headerColor.withValues(alpha: 0.1),
                      child: Icon(icon, color: headerColor),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Text(subtitle, style: TextStyle(fontSize: 13, color: Colors.grey[700], height: 1.3)),
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    style: FilledButton.styleFrom(
                      backgroundColor: headerColor,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                    onPressed: onTap,
                    child: Text(buttonText, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _MyBookingsTab extends ConsumerStatefulWidget {
  const _MyBookingsTab();

  @override
  ConsumerState<_MyBookingsTab> createState() => _MyBookingsTabState();
}

class _MyBookingsTabState extends ConsumerState<_MyBookingsTab> {
  List<BookingModel> _bookings = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final data = await ref.read(apiClientProvider).get('/bookings') as List;
      if (mounted) {
        setState(() {
          _bookings = data.map((e) => BookingModel.fromJson(e as Map<String, dynamic>)).toList();
        });
      }
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My Bookings'), actions: [
        IconButton(onPressed: _load, icon: const Icon(Icons.refresh)),
      ]),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _bookings.isEmpty
              ? const Center(child: Text('No bookings yet. Search Passenger or Goods rides!'))
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView.separated(
                    padding: const EdgeInsets.all(16),
                    itemCount: _bookings.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 12),
                    itemBuilder: (_, idx) {
                      final b = _bookings[idx];
                      return Card(
                        child: ListTile(
                          contentPadding: const EdgeInsets.all(14),
                          leading: CircleAvatar(
                            backgroundColor: b.bookingType == 'passenger'
                                ? AppTheme.passengerAccent.withValues(alpha: 0.14)
                                : AppTheme.goodsAccent.withValues(alpha: 0.14),
                            child: Icon(
                              b.bookingType == 'passenger' ? Icons.person : Icons.local_shipping,
                              color: b.bookingType == 'passenger'
                                  ? AppTheme.passengerAccent
                                  : AppTheme.goodsAccent,
                            ),
                          ),
                          title: Text('${b.pickupCity} -> ${b.dropCity}', style: const TextStyle(fontWeight: FontWeight.w700)),
                          subtitle: Text('${b.bookingCode} • ${b.status.toUpperCase()} • ${AppFormatters.distanceKm(b.roadDistanceKm)}'),
                          trailing: Text(AppFormatters.inr(b.totalPayableInr), style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                          onTap: () => Navigator.push(
                            context,
                            MaterialPageRoute(builder: (_) => BookingDetailScreen(bookingId: b.id)),
                          ).then((_) => _load()),
                        ),
                      );
                    },
                  ),
                ),
    );
  }
}
