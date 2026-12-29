import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:geolocator/geolocator.dart';
import '../../core/utils/formatters.dart';
import '../../models/srr_models.dart';
import '../../providers/app_providers.dart';

class LiveTrackingScreen extends ConsumerStatefulWidget {
  final BookingModel booking;
  const LiveTrackingScreen({super.key, required this.booking});

  @override
  ConsumerState<LiveTrackingScreen> createState() => _LiveTrackingScreenState();
}

class _LiveTrackingScreenState extends ConsumerState<LiveTrackingScreen> {
  LatLng? _driverPos;
  int? _etaMins;
  double? _remainingKm;
  bool _isSharing = false;
  bool _hasPermission = false;
  Timer? _pollTimer;
  StreamSubscription? _wsSub;

  @override
  void initState() {
    super.initState();
    _checkPermissionAndInit();
  }

  Future<void> _checkPermissionAndInit() async {
    LocationPermission perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) {
      perm = await Geolocator.requestPermission();
    }
    if (mounted) {
      setState(() {
        _hasPermission = perm == LocationPermission.whileInUse || perm == LocationPermission.always;
      });
    }

    final ws = ref.read(wsClientProvider);
    ws.subscribeBookingTracking(widget.booking.id);
    _wsSub = ws.events.listen((event) {
      if (event['event'] == 'location:broadcast') {
        final data = event['data'] as Map<String, dynamic>;
        if (mounted) {
          setState(() {
            _isSharing = true;
            _driverPos = LatLng(
              (data['lat'] as num).toDouble(),
              (data['lng'] as num).toDouble(),
            );
          });
        }
      } else if (event['event'] == 'tracking:stopped') {
        if (mounted) setState(() => _isSharing = false);
      }
    });
    _fetchLive();
    _pollTimer = Timer.periodic(const Duration(seconds: 10), (_) => _fetchLive());
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _wsSub?.cancel();
    ref.read(wsClientProvider).unsubscribeBookingTracking(widget.booking.id);
    super.dispose();
  }

  Future<void> _fetchLive() async {
    try {
      final data = await ref.read(apiClientProvider).get('/tracking/bookings/${widget.booking.id}/live')
          as Map<String, dynamic>;
      if (!mounted) return;
      setState(() {
        _isSharing = data['is_sharing'] == true;
        if (data['lat'] != null && data['lng'] != null) {
          _driverPos = LatLng((data['lat'] as num).toDouble(), (data['lng'] as num).toDouble());
        }
        _etaMins = (data['eta_mins'] as num?)?.toInt();
        _remainingKm = (data['remaining_distance_km'] as num?)?.toDouble();
      });
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final pickup = LatLng(widget.booking.pickupLat, widget.booking.pickupLng);
    final drop = LatLng(widget.booking.dropLat, widget.booking.dropLng);

    final markers = <Marker>{
      Marker(markerId: const MarkerId('pickup'), position: pickup, infoWindow: InfoWindow(title: 'Pickup: ${widget.booking.pickupCity}')),
      Marker(markerId: const MarkerId('drop'), position: drop, infoWindow: InfoWindow(title: 'Drop: ${widget.booking.dropCity}')),
      if (_driverPos != null)
        Marker(
          markerId: const MarkerId('driver'),
          position: _driverPos!,
          icon: BitmapDescriptor.defaultMarkerWithHue(BitmapDescriptor.hueAzure),
          infoWindow: const InfoWindow(title: 'Driver Live Location'),
        ),
    };

    return Scaffold(
      appBar: AppBar(title: Text('Track ${widget.booking.bookingCode}')),
      body: Column(
        children: [
          Expanded(
            child: GoogleMap(
              initialCameraPosition: CameraPosition(target: _driverPos ?? pickup, zoom: 9),
              markers: markers,
              polylines: {
                Polyline(
                  polylineId: const PolylineId('corridor'),
                  points: [pickup, if (_driverPos != null) _driverPos!, drop],
                  color: Colors.teal,
                  width: 5,
                ),
              },
            ),
          ),
          Container(
            padding: const EdgeInsets.all(16),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(_isSharing ? 'Driver GPS Sharing Active' : 'Waiting for driver to start GPS sharing',
                        style: const TextStyle(fontWeight: FontWeight.bold)),
                    if (_remainingKm != null && _etaMins != null)
                      Text('Remaining: ${AppFormatters.distanceKm(_remainingKm!)} • ETA: ${AppFormatters.etaMinutes(_etaMins!)}'),
                  ],
                ),
                IconButton(onPressed: _fetchLive, icon: const Icon(Icons.refresh)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
