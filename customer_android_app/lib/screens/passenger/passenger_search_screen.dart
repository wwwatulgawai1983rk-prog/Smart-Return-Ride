import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/localization/app_localizations.dart';
import '../../core/utils/formatters.dart';
import '../../models/srr_models.dart';
import '../../providers/app_providers.dart';
import '../../widgets/place_picker_field.dart';
import 'publish_travel_request_screen.dart';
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
  bool _searched = false;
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

    setState(() {
      _loading = true;
      _searched = true;
    });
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
          _results = [];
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
      appBar: AppBar(
        title: Text(loc.tr('passenger_travel')),
        actions: [
          IconButton(
            tooltip: 'Publish Travel Request',
            icon: const Icon(Icons.add_location_alt_outlined),
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => const PublishTravelRequestScreen()),
              );
            },
          ),
        ],
      ),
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

          if (_searched && !_loading && _results.isEmpty) ...[
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: Colors.grey.shade100,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: Colors.grey.shade300),
              ),
              child: Column(
                children: [
                  const Icon(Icons.search_off_rounded, size: 48, color: Colors.grey),
                  const SizedBox(height: 12),
                  const Text(
                    'No matching rides found for this route in database.',
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'You can publish your planned travel request and receive custom offers from verified drivers across India!',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 12.5, color: Colors.grey),
                  ),
                  const SizedBox(height: 16),
                  FilledButton.icon(
                    style: FilledButton.styleFrom(
                      backgroundColor: const Color(0xFF7C3AED),
                      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
                    ),
                    onPressed: () {
                      Navigator.push(
                        context,
                        MaterialPageRoute(builder: (_) => const PublishTravelRequestScreen()),
                      );
                    },
                    icon: const Icon(Icons.add_location_alt_outlined),
                    label: const Text('Publish Travel Request Now', style: TextStyle(fontWeight: FontWeight.bold)),
                  ),
                ],
              ),
            ),
          ],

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
