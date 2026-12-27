import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../providers/app_providers.dart';

class SelectedPlace {
  final String placeId;
  final String name;
  final String city;
  final String address;
  final double lat;
  final double lng;

  const SelectedPlace({
    required this.placeId,
    required this.name,
    required this.city,
    required this.address,
    required this.lat,
    required this.lng,
  });
}

const List<Map<String, dynamic>> panIndiaCities = [
  {'name': 'Amravati', 'state': 'Maharashtra', 'lat': 20.9374, 'lng': 77.7796},
  {'name': 'Achalpur (Amravati Sub-City)', 'state': 'Maharashtra', 'lat': 21.2584, 'lng': 77.5118},
  {'name': 'Morshi (Amravati Taluka)', 'state': 'Maharashtra', 'lat': 21.3262, 'lng': 78.0055},
  {'name': 'Warud (Amravati Taluka)', 'state': 'Maharashtra', 'lat': 21.4551, 'lng': 78.1093},
  {'name': 'Akola', 'state': 'Maharashtra', 'lat': 20.7002, 'lng': 77.0082},
  {'name': 'Balapur (Akola Sub-City)', 'state': 'Maharashtra', 'lat': 20.6672, 'lng': 76.7645},
  {'name': 'Murtijapur (Akola Sub-City)', 'state': 'Maharashtra', 'lat': 20.7335, 'lng': 77.3756},
  {'name': 'Ahmednagar', 'state': 'Maharashtra', 'lat': 19.0948, 'lng': 74.7480},
  {'name': 'Shrirampur (Ahmednagar Sub-City)', 'state': 'Maharashtra', 'lat': 19.6277, 'lng': 74.6599},
  {'name': 'Kopargaon (Ahmednagar Sub-City)', 'state': 'Maharashtra', 'lat': 19.8977, 'lng': 74.4828},
  {'name': 'Sangamner (Ahmednagar Sub-City)', 'state': 'Maharashtra', 'lat': 19.5768, 'lng': 74.2120},
  {'name': 'Chhatrapati Sambhajinagar (Aurangabad)', 'state': 'Maharashtra', 'lat': 19.8762, 'lng': 75.3433},
  {'name': 'Sillod (Sambhajinagar Sub-City)', 'state': 'Maharashtra', 'lat': 20.3228, 'lng': 75.6558},
  {'name': 'Paithan (Sambhajinagar Sub-City)', 'state': 'Maharashtra', 'lat': 19.4754, 'lng': 75.3888},
  {'name': 'Gangapur (Sambhajinagar Sub-City)', 'state': 'Maharashtra', 'lat': 19.7042, 'lng': 75.0250},
  {'name': 'Jalna', 'state': 'Maharashtra', 'lat': 19.8347, 'lng': 75.8816},
  {'name': 'Bhokardan (Jalna Sub-City)', 'state': 'Maharashtra', 'lat': 20.2542, 'lng': 75.7761},
  {'name': 'Partur (Jalna Sub-City)', 'state': 'Maharashtra', 'lat': 19.2312, 'lng': 76.3985},
  {'name': 'Pune', 'state': 'Maharashtra', 'lat': 18.5204, 'lng': 73.8567},
  {'name': 'Pimpri-Chinchwad (Pune Sub-City)', 'state': 'Maharashtra', 'lat': 18.6298, 'lng': 73.7997},
  {'name': 'Baramati (Pune Sub-City)', 'state': 'Maharashtra', 'lat': 18.1508, 'lng': 74.5777},
  {'name': 'Daund (Pune Sub-City)', 'state': 'Maharashtra', 'lat': 18.4651, 'lng': 74.5826},
  {'name': 'Mumbai', 'state': 'Maharashtra', 'lat': 19.0760, 'lng': 72.8777},
  {'name': 'Thane (Mumbai Sub-City)', 'state': 'Maharashtra', 'lat': 19.2183, 'lng': 72.9781},
  {'name': 'Kalyan (Mumbai Sub-City)', 'state': 'Maharashtra', 'lat': 19.2437, 'lng': 73.1355},
  {'name': 'Navi Mumbai (Mumbai Sub-City)', 'state': 'Maharashtra', 'lat': 19.0330, 'lng': 73.0297},
  {'name': 'Nagpur', 'state': 'Maharashtra', 'lat': 21.1458, 'lng': 79.0882},
  {'name': 'Katol (Nagpur Sub-City)', 'state': 'Maharashtra', 'lat': 21.2687, 'lng': 78.5833},
  {'name': 'Nashik', 'state': 'Maharashtra', 'lat': 19.9975, 'lng': 73.7898},
  {'name': 'Malegaon (Nashik Sub-City)', 'state': 'Maharashtra', 'lat': 20.5532, 'lng': 74.5323},
  {'name': 'Manmad (Nashik Sub-City)', 'state': 'Maharashtra', 'lat': 20.2505, 'lng': 74.4442},
  {'name': 'Solapur', 'state': 'Maharashtra', 'lat': 17.6599, 'lng': 75.9064},
  {'name': 'Pandharpur (Solapur Sub-City)', 'state': 'Maharashtra', 'lat': 17.6787, 'lng': 75.3242},
  {'name': 'Kolhapur', 'state': 'Maharashtra', 'lat': 16.7050, 'lng': 74.2433},
  {'name': 'Ichalkaranji (Kolhapur Sub-City)', 'state': 'Maharashtra', 'lat': 16.6942, 'lng': 74.4571},
  {'name': 'Nanded', 'state': 'Maharashtra', 'lat': 19.1383, 'lng': 77.3210},
  {'name': 'Latur', 'state': 'Maharashtra', 'lat': 18.4088, 'lng': 76.5604},
  {'name': 'Dhule', 'state': 'Maharashtra', 'lat': 20.9042, 'lng': 74.7749},
  {'name': 'Jalgaon', 'state': 'Maharashtra', 'lat': 21.0077, 'lng': 75.5626},
  {'name': 'Bhusawal (Jalgaon Sub-City)', 'state': 'Maharashtra', 'lat': 21.0494, 'lng': 75.7891},
  {'name': 'Chandrapur', 'state': 'Maharashtra', 'lat': 19.9615, 'lng': 79.2961},
  {'name': 'Yavatmal', 'state': 'Maharashtra', 'lat': 20.3888, 'lng': 78.1204},
  {'name': 'Buldhana', 'state': 'Maharashtra', 'lat': 20.5293, 'lng': 76.1843},
  {'name': 'Satara', 'state': 'Maharashtra', 'lat': 17.6805, 'lng': 74.0183},
  {'name': 'Sangli', 'state': 'Maharashtra', 'lat': 16.8524, 'lng': 74.5815},
  {'name': 'Delhi NCR', 'state': 'Delhi', 'lat': 28.6139, 'lng': 77.2090},
  {'name': 'Bengaluru', 'state': 'Karnataka', 'lat': 12.9716, 'lng': 77.5946},
  {'name': 'Hyderabad', 'state': 'Telangana', 'lat': 17.3850, 'lng': 78.4867},
  {'name': 'Chennai', 'state': 'Tamil Nadu', 'lat': 13.0827, 'lng': 80.2707},
  {'name': 'Kolkata', 'state': 'West Bengal', 'lat': 22.5726, 'lng': 88.3639},
  {'name': 'Ahmedabad', 'state': 'Gujarat', 'lat': 23.0225, 'lng': 72.5714},
  {'name': 'Surat', 'state': 'Gujarat', 'lat': 21.1702, 'lng': 72.8311},
  {'name': 'Jaipur', 'state': 'Rajasthan', 'lat': 26.9124, 'lng': 75.7873},
  {'name': 'Lucknow', 'state': 'Uttar Pradesh', 'lat': 26.8467, 'lng': 80.9462},
  {'name': 'Kanpur', 'state': 'Uttar Pradesh', 'lat': 26.4499, 'lng': 80.3319},
  {'name': 'Indore', 'state': 'Madhya Pradesh', 'lat': 22.7196, 'lng': 75.8577},
  {'name': 'Bhopal', 'state': 'Madhya Pradesh', 'lat': 23.2599, 'lng': 77.4126},
  {'name': 'Patna', 'state': 'Bihar', 'lat': 25.5941, 'lng': 85.1376},
  {'name': 'Vadodara', 'state': 'Gujarat', 'lat': 22.3072, 'lng': 73.1812},
  {'name': 'Ludhiana', 'state': 'Punjab', 'lat': 30.9010, 'lng': 75.8573},
  {'name': 'Agra', 'state': 'Uttar Pradesh', 'lat': 27.1767, 'lng': 78.0081},
  {'name': 'Srinagar', 'state': 'Jammu and Kashmir', 'lat': 34.0837, 'lng': 74.7973},
  {'name': 'Amritsar', 'state': 'Punjab', 'lat': 31.6340, 'lng': 74.8723},
  {'name': 'Chandigarh', 'state': 'Chandigarh', 'lat': 30.7333, 'lng': 76.7794},
  {'name': 'Coimbatore', 'state': 'Tamil Nadu', 'lat': 11.0168, 'lng': 76.9558},
  {'name': 'Kochi', 'state': 'Kerala', 'lat': 9.9312, 'lng': 76.2673},
  {'name': 'Guwahati', 'state': 'Assam', 'lat': 26.1445, 'lng': 91.7362},
  {'name': 'Bhubaneswar', 'state': 'Odisha', 'lat': 20.2961, 'lng': 85.8245},
  {'name': 'Dehradun', 'state': 'Uttarakhand', 'lat': 30.3165, 'lng': 78.0322},
];

const List<Map<String, dynamic>> maharashtraDistricts = [
  {'name': 'Pune District', 'state': 'Maharashtra', 'lat': 18.5204, 'lng': 73.8567},
  {'name': 'Mumbai District', 'state': 'Maharashtra', 'lat': 19.0760, 'lng': 72.8777},
  {'name': 'Nagpur District', 'state': 'Maharashtra', 'lat': 21.1458, 'lng': 79.0882},
  {'name': 'Nashik District', 'state': 'Maharashtra', 'lat': 19.9975, 'lng': 73.7898},
  {'name': 'Ahmednagar District', 'state': 'Maharashtra', 'lat': 19.0948, 'lng': 74.7480},
  {'name': 'Jalna District', 'state': 'Maharashtra', 'lat': 19.8347, 'lng': 75.8816},
  {'name': 'Chhatrapati Sambhajinagar District', 'state': 'Maharashtra', 'lat': 19.8762, 'lng': 75.3433},
];

class PlacePickerField extends ConsumerStatefulWidget {
  final String label;
  final IconData icon;
  final SelectedPlace? value;
  final ValueChanged<SelectedPlace> onSelected;
  final String? selectedType;
  final VoidCallback? onTypeToggle;

  const PlacePickerField({
    super.key,
    required this.label,
    required this.icon,
    required this.value,
    required this.onSelected,
    this.selectedType,
    this.onTypeToggle,
  });

  @override
  ConsumerState<PlacePickerField> createState() => _PlacePickerFieldState();
}

class _PlacePickerFieldState extends ConsumerState<PlacePickerField> {
  Future<void> _openPicker() async {
    final result = await showModalBottomSheet<SelectedPlace>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => _PlaceSearchSheet(initialType: widget.selectedType ?? 'city'),
    );
    if (result != null) {
      widget.onSelected(result);
    }
  }

  @override
  Widget build(BuildContext context) {
    final type = widget.selectedType ?? 'city';
    return InkWell(
      onTap: _openPicker,
      borderRadius: BorderRadius.circular(12),
      child: InputDecorator(
        decoration: InputDecoration(
          labelText: widget.label,
          prefixIcon: Icon(widget.icon),
          suffixIcon: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (widget.onTypeToggle != null)
                TextButton(
                  onPressed: widget.onTypeToggle,
                  child: Text(type == 'city' ? 'District?' : 'City?', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                ),
              const Icon(Icons.search),
            ],
          ),
        ),
        child: Text(
          widget.value?.name ?? 'Tap to search ${type == 'city' ? 'city/sub-city' : 'district'} (PAN India)',
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(
            color: widget.value == null
                ? Theme.of(context).hintColor
                : Theme.of(context).textTheme.bodyLarge?.color,
          ),
        ),
      ),
    );
  }
}

class _PlaceSearchSheet extends ConsumerStatefulWidget {
  final String initialType;
  const _PlaceSearchSheet({required this.initialType});

  @override
  ConsumerState<_PlaceSearchSheet> createState() => _PlaceSearchSheetState();
}

class _PlaceSearchSheetState extends ConsumerState<_PlaceSearchSheet> {
  final _ctrl = TextEditingController();
  List<Map<String, dynamic>> _suggestions = [];
  bool _loading = false;
  late String _currentType;

  @override
  void initState() {
    super.initState();
    _currentType = widget.initialType;
    _filterLocations('');
  }

  void _filterLocations(String query) {
    final q = query.toLowerCase().trim();
    final dataSource = _currentType == 'city' ? panIndiaCities : maharashtraDistricts;

    final localMatches = dataSource.where((c) {
      if (q.isEmpty) return true;
      final name = c['name'].toString().toLowerCase();
      final state = c['state'].toString().toLowerCase();
      return name.contains(q) || state.contains(q);
    }).map((c) => {
      'placeId': 'loc_${c['name']}',
      'mainText': c['name'],
      'secondaryText': '${c['state']}, India',
      'city': c['name'],
      'lat': c['lat'],
      'lng': c['lng'],
    }).toList();

    setState(() {
      _suggestions = localMatches;
      _loading = false;
    });

    if (q.isNotEmpty) {
      _searchOnline(q);
    }
  }

  Future<void> _searchOnline(String q) async {
    try {
      final api = ref.read(apiClientProvider);
      final data = await api.get('/maps/autocomplete', query: {'input': q})
          as Map<String, dynamic>?;
      if (data != null && mounted) {
        final onlineList = List<Map<String, dynamic>>.from(data['suggestions'] ?? []);
        if (onlineList.isNotEmpty) {
          setState(() {
            _suggestions = [...onlineList, ..._suggestions];
          });
        }
      }
    } catch (_) {}
  }

  void _selectPlace(Map<String, dynamic> item) {
    if (item['lat'] != null && item['lng'] != null) {
      Navigator.pop(
        context,
        SelectedPlace(
          placeId: item['placeId'].toString(),
          name: item['mainText'].toString(),
          city: item['city']?.toString() ?? item['mainText'].toString(),
          address: item['secondaryText']?.toString() ?? '${item['mainText']}, India',
          lat: (item['lat'] as num).toDouble(),
          lng: (item['lng'] as num).toDouble(),
        ),
      );
      return;
    }

    _fetchDetails(item);
  }

  Future<void> _fetchDetails(Map<String, dynamic> item) async {
    try {
      final api = ref.read(apiClientProvider);
      final details = await api.get('/maps/place-details',
          query: {'place_id': item['placeId'].toString()}) as Map<String, dynamic>;
      if (!mounted) return;
      Navigator.pop(
        context,
        SelectedPlace(
          placeId: details['placeId'].toString(),
          name: details['name'].toString(),
          city: details['city']?.toString() ?? details['name'].toString(),
          address: details['formattedAddress']?.toString() ?? details['name'].toString(),
          lat: (details['lat'] as num).toDouble(),
          lng: (details['lng'] as num).toDouble(),
        ),
      );
    } catch (_) {
      Navigator.pop(
        context,
        SelectedPlace(
          placeId: item['placeId'].toString(),
          name: item['mainText'].toString(),
          city: item['mainText'].toString(),
          address: item['secondaryText']?.toString() ?? '${item['mainText']}, India',
          lat: 19.0760,
          lng: 72.8777,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(
        left: 16,
        right: 16,
        top: 16,
        bottom: MediaQuery.of(context).viewInsets.bottom + 16,
      ),
      child: SizedBox(
        height: 520,
        child: Column(
          children: [
            Row(
              children: [
                const Icon(Icons.search, color: Color(0xFFFF6B00)),
                const SizedBox(width: 8),
                Text('Search ${_currentType == 'city' ? 'City / Sub-City' : 'District'} (PAN India)', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                const Spacer(),
                SegmentedButton<String>(
                  segments: const [
                    ButtonSegment(value: 'city', label: Text('Cities')),
                    ButtonSegment(value: 'district', label: Text('Districts')),
                  ],
                  selected: {_currentType},
                  onSelectionChanged: (s) {
                    setState(() {
                      _currentType = s.first;
                    });
                    _filterLocations(_ctrl.text);
                  },
                ),
                IconButton(onPressed: () => Navigator.pop(context), icon: const Icon(Icons.close)),
              ],
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _ctrl,
              autofocus: true,
              decoration: InputDecoration(
                hintText: _currentType == 'city' ? 'Type Amravati, Akola, Pune, Jalna...' : 'Type Pune District, Nagpur District...',
                prefixIcon: const Icon(Icons.location_searching),
              ),
              onChanged: _filterLocations,
            ),
            const SizedBox(height: 12),
            if (_loading) const LinearProgressIndicator(),
            Expanded(
              child: ListView.separated(
                itemCount: _suggestions.length,
                separatorBuilder: (_, __) => const Divider(height: 1),
                itemBuilder: (_, idx) {
                  final s = _suggestions[idx];
                  return ListTile(
                    leading: const Icon(Icons.location_on_outlined, color: Color(0xFF0052CC)),
                    title: Text(s['mainText']?.toString() ?? s['description'].toString(), style: const TextStyle(fontWeight: FontWeight.w600)),
                    subtitle: Text(s['secondaryText']?.toString() ?? ''),
                    onTap: () => _selectPlace(s),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}
