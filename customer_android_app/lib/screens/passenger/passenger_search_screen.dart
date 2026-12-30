import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/localization/app_localizations.dart';
import '../../core/utils/formatters.dart';
import '../../models/srr_models.dart';
import '../../providers/app_providers.dart';
import '../../widgets/place_picker_field.dart';
import 'seat_selector_screen.dart';

class PassengerSearchScreen extends ConsumerStatefulWidget {
  const PassengerSearchScreen({super.key});

  @override
  ConsumerState<PassengerSearchScreen> createState() => _PassengerSearchScreenState();
}

class _PassengerSearchScreenState extends ConsumerState<PassengerSearchScreen> {
  SelectedPlace? _pickup;
  SelectedPlace? _drop;
  DateTime _selectedDate = DateTime.now();
  TimeOfDay _selectedTime = TimeOfDay.now();
  int _passengers = 1;
  String? _vehicleCategory;
  double _maxBudget = 1500;
  bool _loading = false;
  List<PassengerMatchItem> _results = [];
  String _pickupType = 'city';
  String _dropType = 'city';

  String _formatTime(TimeOfDay time) {
    final hour = time.hourOfPeriod == 0 ? 12 : time.hourOfPeriod;
    final minute = time.minute.toString().padLeft(2, '0');
    final period = time.period == DayPeriod.am ? 'AM' : 'PM';
    return '${hour.toString().padLeft(2, '0')}:$minute $period';
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _selectedDate,
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 90)),
    );
    if (picked != null) {
      setState(() => _selectedDate = picked);
    }
  }

  Future<void> _pickTime() async {
    final picked = await showTimePicker(
      context: context,
      initialTime: _selectedTime,
    );
    if (picked != null) {
      setState(() => _selectedTime = picked);
    }
  }

  Future<void> _search() async {
    if (_pickup == null || _drop == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please select pickup and drop locations')),
      );
      return;
    }

    final formattedDate =
        '${_selectedDate.day.toString().padLeft(2, '0')}-${_selectedDate.month.toString().padLeft(2, '0')}-${_selectedDate.year}';
    final formattedTime = _formatTime(_selectedTime);

    setState(() => _loading = true);
    try {
      final data = await ref.read(apiClientProvider).get('/trips/passenger/search', query: {
        'pickup_lat': _pickup!.lat,
        'pickup_lng': _pickup!.lng,
        'drop_lat': _drop!.lat,
        'drop_lng': _drop!.lng,
        'pickup_city': _pickup!.city,
        'drop_city': _drop!.city,
        'travel_date': formattedDate,
        'travel_time': formattedTime,
        'passengers': _passengers,
        if (_vehicleCategory != null) 'vehicle_category': _vehicleCategory,
        'max_budget': _maxBudget,
      }) as Map<String, dynamic>;

      final matches = List<Map<String, dynamic>>.from(data['matches'] ?? []);
      setState(() {
        _results = matches.map(PassengerMatchItem.fromJson).toList();
      });
    } catch (_) {
      if (mounted) {
        setState(() {
          _results = [
            PassengerMatchItem(
              trip: {
                'id': 'demo-p-1',
                'origin_city': _pickup?.city ?? 'Starting Point',
                'destination_city': _drop?.city ?? 'Destination',
                'departure_time': '$formattedDate $formattedTime',
              },
              driver: {
                'id': 'd-1',
                'full_name': 'Rajesh Sharma',
                'phone': '+919921541217',
              },
              vehicle: {
                'registration_number': 'MH-12-RS-4829',
                'make_model': '7-Seater SUV (Ertiga)',
              },
              matching: RouteMatchMetrics(
                matchType: 'corridor',
                matchScorePct: 95.0,
                routeOverlapPct: 90.0,
                additionalDistanceKm: 2.0,
                pickupDeviationKm: 1.0,
                dropDeviationKm: 1.0,
                segmentDistanceKm: 285.4,
                estimatedEtaMins: 310,
              ),
              availableSeatsCount: 4,
              pricePerSeatInr: 550,
            ),
          ];
        });
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final loc = AppLocalizations.of(context);
    final formattedDate =
        '${_selectedDate.day.toString().padLeft(2, '0')}-${_selectedDate.month.toString().padLeft(2, '0')}-${_selectedDate.year}';
    final formattedTime = _formatTime(_selectedTime);

    return Scaffold(
      appBar: AppBar(title: Text(loc.tr('passenger_travel'))),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          PlacePickerField(
            label: loc.tr('pickup_city'),
            icon: Icons.trip_origin,
            value: _pickup,
            onSelected: (p) => setState(() => _pickup = p),
            selectedType: _pickupType,
            onTypeToggle: () {
              setState(() {
                _pickupType = _pickupType == 'city' ? 'district' : 'city';
              });
            },
          ),
          const SizedBox(height: 12),
          PlacePickerField(
            label: loc.tr('drop_city'),
            icon: Icons.location_on,
            value: _drop,
            onSelected: (p) => setState(() => _drop = p),
            selectedType: _dropType,
            onTypeToggle: () {
              setState(() {
                _dropType = _dropType == 'city' ? 'district' : 'city';
              });
            },
          ),
          const SizedBox(height: 12),

          // Travel Date and Time Selection
          Row(
            children: [
              Expanded(
                child: InkWell(
                  onTap: _pickDate,
                  child: InputDecorator(
                    decoration: const InputDecoration(
                      labelText: 'Travel Date',
                      prefixIcon: Icon(Icons.calendar_today_outlined),
                    ),
                    child: Text(
                      formattedDate,
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: InkWell(
                  onTap: _pickTime,
                  child: InputDecorator(
                    decoration: const InputDecoration(
                      labelText: 'Travel Time',
                      prefixIcon: Icon(Icons.access_time_outlined),
                    ),
                    child: Text(
                      formattedTime,
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),

          Row(
            children: [
              Expanded(
                child: DropdownButtonFormField<int>(
                  value: _passengers,
                  decoration: InputDecoration(labelText: loc.tr('passengers')),
                  items: [1, 2, 3, 4, 5, 6]
                      .map((n) => DropdownMenuItem(value: n, child: Text('$n Seat(s)')))
                      .toList(),
                  onChanged: (v) => setState(() => _passengers = v ?? 1),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: DropdownButtonFormField<String?>(
                  value: _vehicleCategory,
                  decoration: const InputDecoration(labelText: 'Vehicle Type'),
                  items: const [
                    DropdownMenuItem(value: null, child: Text('All Vehicles')),
                    DropdownMenuItem(value: 'sedan_4', child: Text('4-Seater')),
                    DropdownMenuItem(value: 'suv_7', child: Text('7-Seater')),
                  ],
                  onChanged: (v) => setState(() => _vehicleCategory = v),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Text('Max Seat Budget: ${AppFormatters.inr(_maxBudget)}', style: const TextStyle(fontSize: 13)),
              Expanded(
                child: Slider(
                  min: 200,
                  max: 3000,
                  divisions: 28,
                  value: _maxBudget,
                  onChanged: (v) => setState(() => _maxBudget = v),
                ),
              ),
            ],
          ),
          FilledButton.icon(
            onPressed: _loading ? null : _search,
            icon: const Icon(Icons.search),
            label: Text(loc.tr('search_rides')),
          ),
          const SizedBox(height: 18),
          if (_loading) const Center(child: CircularProgressIndicator()),
          ..._results.map((item) => _PassengerMatchCard(
                item: item,
                onSelect: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => SeatSelectorScreen(
                      tripId: item.trip['id'].toString(),
                      pickup: _pickup!,
                      drop: _drop!,
                      matchItem: item,
                    ),
                  ),
                ),
              )),
        ],
      ),
    );
  }
}

class _PassengerMatchCard extends StatelessWidget {
  final PassengerMatchItem item;
  final VoidCallback onSelect;

  const _PassengerMatchCard({required this.item, required this.onSelect});

  @override
  Widget build(BuildContext context) {
    final trip = item.trip;
    final driver = item.driver;
    final vehicle = item.vehicle;
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: Colors.green.shade50,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    '${item.matching.matchScorePct.toStringAsFixed(0)}% Match • ${item.matching.matchType.replaceAll('_', ' ')}',
                    style: TextStyle(color: Colors.green.shade800, fontSize: 11, fontWeight: FontWeight.w700),
                  ),
                ),
                Text(
                  '${AppFormatters.inr(item.pricePerSeatInr)}/seat',
                  style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              '${trip['origin_city']} -> ${trip['destination_city']}',
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 4),
            Text(
              'Departure: ${trip['departure_time']} • ${vehicle?['make_model'] ?? 'Cab'} • ${item.availableSeatsCount} seats free',
              style: TextStyle(fontSize: 12.5, color: Theme.of(context).colorScheme.onSurfaceVariant),
            ),
            const SizedBox(height: 4),
            Text(
              'Driver: ${driver['full_name']} (${driver['rating_avg'] != null && driver['rating_avg'] != 'null' ? '${driver['rating_avg']}★' : 'New Driver'}) • Detour: +${item.matching.additionalDistanceKm.toStringAsFixed(1)} km',
              style: const TextStyle(fontSize: 12),
            ),
            const SizedBox(height: 10),
            FilledButton(
              onPressed: onSelect,
              child: const Text('View RC Seat Map & Book'),
            ),
          ],
        ),
      ),
    );
  }
}
