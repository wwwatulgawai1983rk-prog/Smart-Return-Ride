import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../providers/app_providers.dart';
import '../../widgets/place_picker_field.dart';
import 'my_travel_requests_screen.dart';

class PublishTravelRequestScreen extends ConsumerStatefulWidget {
  const PublishTravelRequestScreen({super.key});

  @override
  ConsumerState<PublishTravelRequestScreen> createState() => _PublishTravelRequestScreenState();
}

class _PublishTravelRequestScreenState extends ConsumerState<PublishTravelRequestScreen> {
  SelectedPlace? _pickup;
  SelectedPlace? _drop;
  final _pickupLandmarkCtrl = TextEditingController();
  final _dropLandmarkCtrl = TextEditingController();
  final _intermediateCtrl = TextEditingController();
  final _budgetCtrl = TextEditingController();
  final _notesCtrl = TextEditingController();

  DateTime _selectedDate = DateTime.now();
  TimeOfDay _selectedTime = TimeOfDay.now();
  int _passengers = 1;
  int _bags = 1;
  String _vehicleCategory = 'sedan_4';
  bool _submitting = false;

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

  Future<void> _publishRequest() async {
    if (_pickup == null || _drop == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please select pickup and destination cities')),
      );
      return;
    }

    final dateStr =
        '${_selectedDate.day.toString().padLeft(2, '0')}-${_selectedDate.month.toString().padLeft(2, '0')}-${_selectedDate.year}';
    final timeStr = _formatTime(_selectedTime);

    setState(() => _submitting = true);
    try {
      final budget = double.tryParse(_budgetCtrl.text.trim());
      await ref.read(apiClientProvider).post('/customers/travel-requests', body: {
        'origin_city': _pickup!.city,
        'destination_city': _drop!.city,
        'travel_date': dateStr,
        'travel_time': timeStr,
        'passengers': _passengers,
        'bags': _bags,
        'vehicle_category': _vehicleCategory,
        'requirement_type': 'passenger',
        'max_budget_inr': budget,
        'pickup_landmark': _pickupLandmarkCtrl.text.trim(),
        'drop_landmark': _dropLandmarkCtrl.text.trim(),
        'intermediate_stops': _intermediateCtrl.text.trim(),
        'notes': _notesCtrl.text.trim(),
      });

      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Travel request published successfully to PostgreSQL!')),
      );
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => const MyTravelRequestsScreen()),
      );
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final dateStr =
        '${_selectedDate.day.toString().padLeft(2, '0')}-${_selectedDate.month.toString().padLeft(2, '0')}-${_selectedDate.year}';
    final timeStr = _formatTime(_selectedTime);

    return Scaffold(
      appBar: AppBar(title: const Text('Plan Your Travel & Publish Request')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: const Color(0xFFF3E8FF),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: const Color(0xFFD8B4FE)),
              ),
              child: Row(
                children: const [
                  Icon(Icons.directions_car_filled_outlined, color: Color(0xFF7C3AED), size: 32),
                  SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('No Vehicle Needed!', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: Color(0xFF5B21B6))),
                        Text('Publish your travel plan & receive custom offers from verified drivers.', style: TextStyle(fontSize: 12, color: Color(0xFF6B21A8))),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 18),

            PlacePickerField(
              label: 'Starting City (Pickup)',
              icon: Icons.trip_origin,
              value: _pickup,
              onSelected: (p) => setState(() => _pickup = p),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _pickupLandmarkCtrl,
              decoration: const InputDecoration(labelText: 'Pickup Point / Landmark (optional)', prefixIcon: Icon(Icons.pin_drop_outlined)),
            ),
            const SizedBox(height: 12),

            PlacePickerField(
              label: 'Destination City (Drop)',
              icon: Icons.location_on,
              value: _drop,
              onSelected: (p) => setState(() => _drop = p),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _dropLandmarkCtrl,
              decoration: const InputDecoration(labelText: 'Drop Point / Landmark (optional)', prefixIcon: Icon(Icons.place_outlined)),
            ),
            const SizedBox(height: 12),

            TextField(
              controller: _intermediateCtrl,
              decoration: const InputDecoration(labelText: 'Intermediate Stops / Via Cities (optional)', prefixIcon: Icon(Icons.alt_route)),
            ),
            const SizedBox(height: 12),

            Row(
              children: [
                Expanded(
                  child: InkWell(
                    onTap: _pickDate,
                    child: InputDecorator(
                      decoration: const InputDecoration(labelText: 'Travel Date', prefixIcon: Icon(Icons.calendar_today)),
                      child: Text(dateStr, style: const TextStyle(fontWeight: FontWeight.bold)),
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: InkWell(
                    onTap: _pickTime,
                    child: InputDecorator(
                      decoration: const InputDecoration(labelText: 'Departure Time', prefixIcon: Icon(Icons.access_time)),
                      child: Text(timeStr, style: const TextStyle(fontWeight: FontWeight.bold)),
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
                    decoration: const InputDecoration(labelText: 'Passengers'),
                    items: [1, 2, 3, 4, 5, 6].map((n) => DropdownMenuItem(value: n, child: Text('$n Passenger(s)'))).toList(),
                    onChanged: (v) => setState(() => _passengers = v ?? 1),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: DropdownButtonFormField<int>(
                    value: _bags,
                    decoration: const InputDecoration(labelText: 'Luggage Bags'),
                    items: [0, 1, 2, 3, 4, 5, 6].map((n) => DropdownMenuItem(value: n, child: Text('$n Bag(s)'))).toList(),
                    onChanged: (v) => setState(() => _bags = v ?? 1),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),

            DropdownButtonFormField<String>(
              value: _vehicleCategory,
              decoration: const InputDecoration(labelText: 'Vehicle Preference'),
              items: const [
                DropdownMenuItem(value: 'sedan_4', child: Text('4-Seater Cab / Sedan')),
                DropdownMenuItem(value: 'suv_7', child: Text('7-Seater SUV (Ertiga / Innova)')),
                DropdownMenuItem(value: 'tempo_12', child: Text('Tempo Traveller (12-Seater)')),
                DropdownMenuItem(value: 'any', child: Text('Any Verified Vehicle')),
              ],
              onChanged: (v) => setState(() => _vehicleCategory = v ?? 'sedan_4'),
            ),
            const SizedBox(height: 12),

            TextField(
              controller: _budgetCtrl,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'Maximum Travel Budget (₹)',
                prefixText: '₹ ',
                prefixIcon: Icon(Icons.account_balance_wallet_outlined),
              ),
            ),
            const SizedBox(height: 12),

            TextField(
              controller: _notesCtrl,
              maxLines: 2,
              decoration: const InputDecoration(
                labelText: 'Additional Notes / Instructions (optional)',
                hintText: 'e.g. Need AC cab, flexible with pickup by 30 mins',
              ),
            ),
            const SizedBox(height: 20),

            FilledButton.icon(
              style: FilledButton.styleFrom(
                padding: const EdgeInsets.symmetric(vertical: 16),
                backgroundColor: const Color(0xFF7C3AED),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              ),
              onPressed: _submitting ? null : _publishRequest,
              icon: const Icon(Icons.send_rounded),
              label: _submitting
                  ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                  : const Text('PUBLISH TRAVEL REQUEST', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
            ),
          ],
        ),
      ),
    );
  }
}
