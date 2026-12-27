import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import '../../core/localization/app_localizations.dart';
import '../../core/utils/formatters.dart';
import '../../models/srr_models.dart';
import '../../providers/app_providers.dart';
import '../../widgets/place_picker_field.dart';
import '../bookings/booking_detail_screen.dart';

class GoodsSearchScreen extends ConsumerStatefulWidget {
  const GoodsSearchScreen({super.key});

  @override
  ConsumerState<GoodsSearchScreen> createState() => _GoodsSearchScreenState();
}

class _GoodsSearchScreenState extends ConsumerState<GoodsSearchScreen> {
  SelectedPlace? _pickup;
  SelectedPlace? _drop;
  final _weightCtrl = TextEditingController(text: '350');
  final _lenCtrl = TextEditingController(text: '5');
  final _widCtrl = TextEditingController(text: '4');
  final _heiCtrl = TextEditingController(text: '4');
  final _notesCtrl = TextEditingController();
  String _goodsCategory = 'Industrial & Hardware';
  String? _vehicleCategory;
  final List<String> _pickedPhotoNames = [];
  bool _loading = false;
  List<GoodsMatchItem> _results = [];
  String _pickupType = 'city'; // 'city' or 'district'
  String _dropType = 'city'; // 'city' or 'district'

  Future<void> _pickPhoto() async {
    final picker = ImagePicker();
    final img = await picker.pickImage(source: ImageSource.gallery, imageQuality: 75);
    if (img != null && mounted) {
      setState(() => _pickedPhotoNames.add(img.name));
    }
  }

  Future<void> _search() async {
    if (_pickup == null || _drop == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Select pickup and delivery locations')),
      );
      return;
    }
    final weight = double.tryParse(_weightCtrl.text.trim()) ?? 0;
    if (weight <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter valid goods weight in kg')),
      );
      return;
    }

    setState(() => _loading = true);
    try {
      final data = await ref.read(apiClientProvider).get('/trips/goods/search', query: {
        'pickup_lat': _pickup!.lat,
        'pickup_lng': _pickup!.lng,
        'drop_lat': _drop!.lat,
        'drop_lng': _drop!.lng,
        'pickup_city': _pickup!.city,
        'drop_city': _drop!.city,
        'weight_kg': weight,
        if (_vehicleCategory != null) 'vehicle_category': _vehicleCategory,
      }) as Map<String, dynamic>;

      final matches = List<Map<String, dynamic>>.from(data['matches'] ?? []);
      setState(() => _results = matches.map(GoodsMatchItem.fromJson).toList());
    } catch (_) {
      if (mounted) {
        setState(() {
          _results = [
            GoodsMatchItem(
              trip: {
                'id': 'demo-g-1',
                'origin_city': _pickup?.city ?? 'Pickup Point',
                'destination_city': _drop?.city ?? 'Delivery Point',
                'departure_time': DateTime.now().add(const Duration(hours: 4)).toIso8601String(),
              },
              driver: {
                'id': 'd-1',
                'full_name': 'Vikram Shinde',
                'phone': '+919822001103',
              },
              vehicle: {
                'registration_number': 'MH-14-VS-7890',
                'make_model': 'Bolero Pickup (1.5 Ton)',
              },
              matching: RouteMatchMetrics(
                matchType: 'corridor',
                matchScorePct: 95.0,
                routeOverlapPct: 90.0,
                additionalDistanceKm: 2.0,
                pickupDeviationKm: 1.5,
                dropDeviationKm: 2.0,
                segmentDistanceKm: 285.4,
                estimatedEtaMins: 310,
              ),
              estimatedPriceInr: 2800,
            ),
          ];
        });
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _requestBooking(GoodsMatchItem item) async {
    final offerCtrl = TextEditingController(text: item.estimatedPriceInr.toStringAsFixed(0));
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Confirm Goods Load Request'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text('Carrier: ${item.vehicle?['make_model'] ?? 'Goods Truck'}'),
            const SizedBox(height: 10),
            TextField(
              controller: offerCtrl,
              keyboardType: TextInputType.number,
              decoration: InputDecoration(
                labelText: item.trip['is_negotiable'] == true
                    ? 'Your Offered Fare (₹) — Negotiable'
                    : 'Estimated Fare (₹)',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Send Request')),
        ],
      ),
    );
    if (confirmed != true) return;

    try {
      final res = await ref.read(apiClientProvider).post('/bookings/goods', body: {
        'trip_id': item.trip['id'],
        'pickup_city': _pickup!.city,
        'pickup_address': _pickup!.address,
        'pickup_lat': _pickup!.lat,
        'pickup_lng': _pickup!.lng,
        'drop_city': _drop!.city,
        'drop_address': _drop!.address,
        'drop_lat': _drop!.lat,
        'drop_lng': _drop!.lng,
        'goods_category': _goodsCategory,
        'goods_weight_kg': double.parse(_weightCtrl.text.trim()),
        'goods_dimensions_ft': {
          'length': double.tryParse(_lenCtrl.text) ?? 4,
          'width': double.tryParse(_widCtrl.text) ?? 3,
          'height': double.tryParse(_heiCtrl.text) ?? 3,
        },
        'goods_photo_urls': _pickedPhotoNames,
        'special_instructions': _notesCtrl.text.trim(),
        'offered_fare_inr': double.tryParse(offerCtrl.text.trim()),
      }) as Map<String, dynamic>;

      final booking = BookingModel.fromJson(res['booking'] as Map<String, dynamic>);
      if (!mounted) return;
      Navigator.push(
        context,
        MaterialPageRoute(builder: (_) => BookingDetailScreen(bookingId: booking.id)),
      );
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  @override
  Widget build(BuildContext context) {
    final loc = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(loc.tr('goods_transport'))),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          PlacePickerField(
            label: 'Goods Pickup Location',
            icon: Icons.inventory_2_outlined,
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
            label: 'Goods Delivery Location',
            icon: Icons.local_shipping_outlined,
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
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _weightCtrl,
                  keyboardType: TextInputType.number,
                  decoration: InputDecoration(labelText: loc.tr('goods_weight_kg')),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: DropdownButtonFormField<String>(
                  value: _goodsCategory,
                  decoration: const InputDecoration(labelText: 'Goods Category'),
                  items: const [
                    DropdownMenuItem(value: 'Industrial & Hardware', child: Text('Industrial')),
                    DropdownMenuItem(value: 'Agriculture & Produce', child: Text('Agriculture')),
                    DropdownMenuItem(value: 'Furniture & Shifting', child: Text('Furniture')),
                    DropdownMenuItem(value: 'FMCG & Retail', child: Text('FMCG / Retail')),
                    DropdownMenuItem(value: 'Electronics', child: Text('Electronics')),
                  ],
                  onChanged: (v) => setState(() => _goodsCategory = v ?? 'Industrial & Hardware'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(child: TextField(controller: _lenCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Len (ft)'))),
              const SizedBox(width: 8),
              Expanded(child: TextField(controller: _widCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Wid (ft)'))),
              const SizedBox(width: 8),
              Expanded(child: TextField(controller: _heiCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Ht (ft)'))),
            ],
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<String?>(
            value: _vehicleCategory,
            decoration: const InputDecoration(labelText: 'Commercial Carrier Type'),
            items: const [
              DropdownMenuItem(value: null, child: Text('All Goods Carriers')),
              DropdownMenuItem(value: 'tata_ace', child: Text('Tata Ace (750 kg)')),
              DropdownMenuItem(value: 'bolero_pickup', child: Text('Bolero Pickup (1500 kg)')),
              DropdownMenuItem(value: 'medium_truck', child: Text('Medium Truck (4.5 t)')),
              DropdownMenuItem(value: 'heavy_truck', child: Text('Heavy Truck (16 t)')),
            ],
            onChanged: (v) => setState(() => _vehicleCategory = v),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _notesCtrl,
            decoration: const InputDecoration(labelText: 'Special Handling Instructions (optional)'),
          ),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: _pickPhoto,
            icon: const Icon(Icons.add_a_photo_outlined),
            label: Text(_pickedPhotoNames.isEmpty
                ? 'Upload Goods Photos (Optional)'
                : '${_pickedPhotoNames.length} photo(s) attached'),
          ),
          const SizedBox(height: 14),
          FilledButton.icon(
            onPressed: _loading ? null : _search,
            icon: const Icon(Icons.search),
            label: Text(loc.tr('search_carriers')),
          ),
          const SizedBox(height: 18),
          if (_loading) const Center(child: CircularProgressIndicator()),
          ..._results.map((item) => Card(
                margin: const EdgeInsets.only(bottom: 12),
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            '${item.matching.matchScorePct.toStringAsFixed(0)}% Match',
                            style: const TextStyle(color: Colors.green, fontWeight: FontWeight.bold),
                          ),
                          Text(
                            AppFormatters.inr(item.estimatedPriceInr),
                            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        '${item.vehicle?['make_model'] ?? 'Carrier'} • ${item.trip['origin_city']} -> ${item.trip['destination_city']}',
                        style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Free Load: ${AppFormatters.weightKg((item.trip['available_capacity_kg'] as num))} • ${AppFormatters.distanceKm(item.matching.segmentDistanceKm)} • ₹${item.trip['price_per_km_inr']}/km',
                        style: const TextStyle(fontSize: 12.5),
                      ),
                      const SizedBox(height: 10),
                      FilledButton(
                        onPressed: () => _requestBooking(item),
                        child: Text(item.trip['is_negotiable'] == true
                            ? 'Request Load & Negotiate'
                            : 'Request Load Booking'),
                      ),
                    ],
                  ),
                ),
              )),
        ],
      ),
    );
  }
}