import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../providers/app_providers.dart';

class MyTravelRequestsScreen extends ConsumerStatefulWidget {
  const MyTravelRequestsScreen({super.key});

  @override
  ConsumerState<MyTravelRequestsScreen> createState() => _MyTravelRequestsScreenState();
}

class _MyTravelRequestsScreenState extends ConsumerState<MyTravelRequestsScreen> {
  List<dynamic> _requests = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _loadRequests();
  }

  Future<void> _loadRequests() async {
    setState(() => _loading = true);
    try {
      final data = await ref.read(apiClientProvider).get('/customers/travel-requests') as List;
      if (mounted) {
        setState(() => _requests = data);
      }
    } catch (_) {
      if (mounted) {
        setState(() => _requests = []);
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My Travel Requests')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _requests.isEmpty
              ? const Center(child: Text('No published travel requests yet. Plan your travel from home!'))
              : RefreshIndicator(
                  onRefresh: _loadRequests,
                  child: ListView.builder(
                    padding: const EdgeInsets.all(16),
                    itemCount: _requests.length,
                    itemBuilder: (_, idx) {
                      final req = _requests[idx] as Map<String, dynamic>;
                      return Card(
                        margin: const EdgeInsets.only(bottom: 12),
                        child: ListTile(
                          contentPadding: const EdgeInsets.all(16),
                          title: Text('${req['origin_city']} -> ${req['destination_city']}', style: const TextStyle(fontWeight: FontWeight.bold)),
                          subtitle: Text('Date: ${req['travel_date']} at ${req['travel_time']} • Passengers: ${req['passengers']}\nStatus: ${req['status'].toString().toUpperCase()}'),
                          trailing: const Icon(Icons.arrow_forward_ios, size: 16),
                        ),
                      );
                    },
                  ),
                ),
    );
  }
}
