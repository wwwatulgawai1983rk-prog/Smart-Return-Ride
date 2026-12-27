import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../providers/driver_providers.dart';

class DriverKycScreen extends ConsumerStatefulWidget {
  const DriverKycScreen({super.key});

  @override
  ConsumerState<DriverKycScreen> createState() => _DriverKycScreenState();
}

class _DriverKycScreenState extends ConsumerState<DriverKycScreen> {
  final _dlCtrl = TextEditingController();
  final _aadhaarCtrl = TextEditingController();
  final _regCtrl = TextEditingController();
  final _modelCtrl = TextEditingController();
  final _seatsCtrl = TextEditingController(text: '4');
  final _loadCtrl = TextEditingController(text: '1500');

  List<Map<String, dynamic>> _categories = [];
  String? _selectedCategoryId;
  String _vehicleType = 'passenger';
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _loadCategories();
  }

  Future<void> _loadCategories() async {
    final cats = await ref.read(driverApiProvider).get('/vehicles/categories') as List;
    if (mounted) {
      setState(() {
        _categories = List<Map<String, dynamic>>.from(cats);
        final match = _categories.where((c) => c['category_type'] == _vehicleType).firstOrNull;
        _selectedCategoryId = match?['id']?.toString();
      });
    }
  }

  Future<void> _submitKycAndVehicle() async {
    if (_dlCtrl.text.trim().isEmpty || _aadhaarCtrl.text.trim().length != 4) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter Driving Licence number and Aadhaar last 4 digits')),
      );
      return;
    }
    setState(() => _saving = true);
    try {
      await ref.read(driverApiProvider).post('/drivers/kyc', body: {
        'driving_licence_number': _dlCtrl.text.trim(),
        'driving_licence_url': 'https://uploads.smartreturnride.in/kyc/${_dlCtrl.text.trim()}.jpg',
        'aadhaar_last4': _aadhaarCtrl.text.trim(),
      });

      if (_regCtrl.text.trim().isNotEmpty && _selectedCategoryId != null) {
        await ref.read(driverApiProvider).post('/vehicles', body: {
          'category_id': _selectedCategoryId,
          'registration_number': _regCtrl.text.trim().toUpperCase(),
          'make_model': _modelCtrl.text.trim().isEmpty ? 'Commercial Vehicle' : _modelCtrl.text.trim(),
          'vehicle_type': _vehicleType,
          'rc_document_url': 'https://uploads.smartreturnride.in/rc/${_regCtrl.text.trim()}.pdf',
          if (_vehicleType == 'passenger')
            'total_passenger_seats': int.tryParse(_seatsCtrl.text.trim()) ?? 4,
          if (_vehicleType == 'goods')
            'max_load_capacity_kg': double.tryParse(_loadCtrl.text.trim()) ?? 1500,
        });
      }

      await ref.read(driverAuthProvider.notifier).restoreSession();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('KYC & Vehicle submitted for Admin verification!')),
      );
      Navigator.pop(context);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final filteredCats = _categories.where((c) => c['category_type'] == _vehicleType).toList();

    return Scaffold(
      appBar: AppBar(title: const Text('Driver KYC & Vehicle RC Setup')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Text('1. Driver Identity & Licence', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
          const SizedBox(height: 10),
          TextField(controller: _dlCtrl, decoration: const InputDecoration(labelText: 'Driving Licence Number (e.g. MH12 20190045120)')),
          const SizedBox(height: 10),
          TextField(controller: _aadhaarCtrl, maxLength: 4, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Aadhaar Last 4 Digits')),
          const SizedBox(height: 16),
          const Text('2. Register Vehicle (RC Capacity Verification)', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
          const SizedBox(height: 10),
          SegmentedButton<String>(
            segments: const [
              ButtonSegment(value: 'passenger', label: Text('Passenger'), icon: Icon(Icons.airline_seat_recline_normal)),
              ButtonSegment(value: 'goods', label: Text('Goods Carrier'), icon: Icon(Icons.local_shipping)),
            ],
            selected: {_vehicleType},
            onSelectionChanged: (s) {
              setState(() {
                _vehicleType = s.first;
                _selectedCategoryId = _categories.where((c) => c['category_type'] == _vehicleType).firstOrNull?['id']?.toString();
              });
            },
          ),
          const SizedBox(height: 12),
          if (filteredCats.isNotEmpty)
            DropdownButtonFormField<String>(
              value: _selectedCategoryId,
              decoration: const InputDecoration(labelText: 'Vehicle Category'),
              items: filteredCats
                  .map((c) => DropdownMenuItem(value: c['id'].toString(), child: Text(c['name_en'].toString())))
                  .toList(),
              onChanged: (v) => setState(() => _selectedCategoryId = v),
            ),
          const SizedBox(height: 10),
          TextField(controller: _regCtrl, decoration: const InputDecoration(labelText: 'RC Registration No. (e.g. MH12AB1234)')),
          const SizedBox(height: 10),
          TextField(controller: _modelCtrl, decoration: const InputDecoration(labelText: 'Make & Model (e.g. Innova Crysta / Bolero Pickup)')),
          const SizedBox(height: 10),
          if (_vehicleType == 'passenger')
            TextField(controller: _seatsCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Legal Bookable Seats as per RC'))
          else
            TextField(controller: _loadCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Max Load Capacity (kg) as per RC')),
          const SizedBox(height: 20),
          FilledButton(
            onPressed: _saving ? null : _submitKycAndVehicle,
            child: _saving
                ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))
                : const Text('Submit KYC & Vehicle for Admin Verification'),
          ),
        ],
      ),
    );
  }
}
