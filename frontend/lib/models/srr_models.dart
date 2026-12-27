class UserModel {
  final String id;
  final String role;
  final String fullName;
  final String? phone;
  final String? email;
  final String preferredLanguage;

  UserModel({
    required this.id,
    required this.role,
    required this.fullName,
    this.phone,
    this.email,
    this.preferredLanguage = 'en',
  });

  factory UserModel.fromJson(Map<String, dynamic> json) => UserModel(
        id: json['id'].toString(),
        role: json['role'].toString(),
        fullName: json['full_name']?.toString() ?? 'User',
        phone: json['phone']?.toString(),
        email: json['email']?.toString(),
        preferredLanguage: json['preferred_language']?.toString() ?? 'en',
      );
}

class SavedAddressModel {
  final String id;
  final String label;
  final String addressText;
  final String city;
  final String state;
  final double lat;
  final double lng;

  SavedAddressModel({
    required this.id,
    required this.label,
    required this.addressText,
    required this.city,
    required this.state,
    required this.lat,
    required this.lng,
  });

  factory SavedAddressModel.fromJson(Map<String, dynamic> json) =>
      SavedAddressModel(
        id: json['id'].toString(),
        label: json['label'].toString(),
        addressText: json['address_text'].toString(),
        city: json['city'].toString(),
        state: json['state']?.toString() ?? 'Maharashtra',
        lat: (json['lat'] as num).toDouble(),
        lng: (json['lng'] as num).toDouble(),
      );
}

class SeatSlotModel {
  final String id;
  final String seatCode;
  final String seatLabel;
  final int rowIndex;
  final int colIndex;
  final String seatType;
  final bool isBookable;
  final String status;
  final double priceInr;

  SeatSlotModel({
    required this.id,
    required this.seatCode,
    required this.seatLabel,
    required this.rowIndex,
    required this.colIndex,
    required this.seatType,
    required this.isBookable,
    required this.status,
    required this.priceInr,
  });

  factory SeatSlotModel.fromJson(Map<String, dynamic> json) => SeatSlotModel(
        id: json['id']?.toString() ?? '',
        seatCode: json['seat_code']?.toString() ?? json['code'].toString(),
        seatLabel: json['seat_label']?.toString() ?? json['label'].toString(),
        rowIndex: (json['row_index'] ?? json['row'] ?? 0) as int,
        colIndex: (json['col_index'] ?? json['col'] ?? 0) as int,
        seatType: json['seat_type']?.toString() ?? json['type']?.toString() ?? 'window',
        isBookable: (json['is_bookable'] ?? json['bookable'] ?? true) as bool,
        status: json['status']?.toString() ?? 'available',
        priceInr: ((json['price_inr'] ?? 0) as num).toDouble(),
      );
}

class RouteMatchMetrics {
  final String matchType;
  final double matchScorePct;
  final double routeOverlapPct;
  final double additionalDistanceKm;
  final double pickupDeviationKm;
  final double dropDeviationKm;
  final double segmentDistanceKm;
  final int estimatedEtaMins;
  final String? estimatedPickupTime;
  final String? estimatedDropTime;

  RouteMatchMetrics({
    required this.matchType,
    required this.matchScorePct,
    required this.routeOverlapPct,
    required this.additionalDistanceKm,
    required this.pickupDeviationKm,
    required this.dropDeviationKm,
    required this.segmentDistanceKm,
    required this.estimatedEtaMins,
    this.estimatedPickupTime,
    this.estimatedDropTime,
  });

  factory RouteMatchMetrics.fromJson(Map<String, dynamic> json) =>
      RouteMatchMetrics(
        matchType: json['match_type']?.toString() ?? 'corridor',
        matchScorePct: ((json['match_score_pct'] ?? 0) as num).toDouble(),
        routeOverlapPct: ((json['route_overlap_pct'] ?? 0) as num).toDouble(),
        additionalDistanceKm:
            ((json['additional_distance_km'] ?? 0) as num).toDouble(),
        pickupDeviationKm: ((json['pickup_deviation_km'] ?? 0) as num).toDouble(),
        dropDeviationKm: ((json['drop_deviation_km'] ?? 0) as num).toDouble(),
        segmentDistanceKm: ((json['segment_distance_km'] ?? 0) as num).toDouble(),
        estimatedEtaMins: ((json['estimated_eta_mins'] ?? 0) as num).toInt(),
        estimatedPickupTime: json['estimated_pickup_time']?.toString(),
        estimatedDropTime: json['estimated_drop_time']?.toString(),
      );
}

class PassengerMatchItem {
  final Map<String, dynamic> trip;
  final Map<String, dynamic> driver;
  final Map<String, dynamic>? vehicle;
  final RouteMatchMetrics matching;
  final int availableSeatsCount;
  final double pricePerSeatInr;

  PassengerMatchItem({
    required this.trip,
    required this.driver,
    this.vehicle,
    required this.matching,
    required this.availableSeatsCount,
    required this.pricePerSeatInr,
  });

  factory PassengerMatchItem.fromJson(Map<String, dynamic> json) =>
      PassengerMatchItem(
        trip: json['trip'] as Map<String, dynamic>,
        driver: json['driver'] as Map<String, dynamic>,
        vehicle: json['vehicle'] as Map<String, dynamic>?,
        matching:
            RouteMatchMetrics.fromJson(json['matching'] as Map<String, dynamic>),
        availableSeatsCount:
            ((json['available_seats_count'] ?? 0) as num).toInt(),
        pricePerSeatInr: ((json['price_per_seat_inr'] ?? 0) as num).toDouble(),
      );
}

class GoodsMatchItem {
  final Map<String, dynamic> trip;
  final Map<String, dynamic> driver;
  final Map<String, dynamic>? vehicle;
  final RouteMatchMetrics matching;
  final double estimatedPriceInr;

  GoodsMatchItem({
    required this.trip,
    required this.driver,
    this.vehicle,
    required this.matching,
    required this.estimatedPriceInr,
  });

  factory GoodsMatchItem.fromJson(Map<String, dynamic> json) => GoodsMatchItem(
        trip: json['trip'] as Map<String, dynamic>,
        driver: json['driver'] as Map<String, dynamic>,
        vehicle: json['vehicle'] as Map<String, dynamic>?,
        matching:
            RouteMatchMetrics.fromJson(json['matching'] as Map<String, dynamic>),
        estimatedPriceInr:
            ((json['estimated_price_inr'] ?? 0) as num).toDouble(),
      );
}

class BookingModel {
  final String id;
  final String bookingCode;
  final String bookingType;
  final String status;
  final String pickupCity;
  final String pickupAddress;
  final double pickupLat;
  final double pickupLng;
  final String dropCity;
  final String dropAddress;
  final double dropLat;
  final double dropLng;
  final double roadDistanceKm;
  final List<String> bookedSeatCodes;
  final String? goodsCategory;
  final double? goodsWeightKg;
  final double agreedFareInr;
  final double totalPayableInr;
  final double refundAmountInr;
  final DateTime createdAt;

  BookingModel({
    required this.id,
    required this.bookingCode,
    required this.bookingType,
    required this.status,
    required this.pickupCity,
    required this.pickupAddress,
    required this.pickupLat,
    required this.pickupLng,
    required this.dropCity,
    required this.dropAddress,
    required this.dropLat,
    required this.dropLng,
    required this.roadDistanceKm,
    required this.bookedSeatCodes,
    this.goodsCategory,
    this.goodsWeightKg,
    required this.agreedFareInr,
    required this.totalPayableInr,
    required this.refundAmountInr,
    required this.createdAt,
  });

  factory BookingModel.fromJson(Map<String, dynamic> json) => BookingModel(
        id: json['id'].toString(),
        bookingCode: json['booking_code'].toString(),
        bookingType: json['booking_type'].toString(),
        status: json['status'].toString(),
        pickupCity: json['pickup_city'].toString(),
        pickupAddress: json['pickup_address'].toString(),
        pickupLat: (json['pickup_lat'] as num).toDouble(),
        pickupLng: (json['pickup_lng'] as num).toDouble(),
        dropCity: json['drop_city'].toString(),
        dropAddress: json['drop_address'].toString(),
        dropLat: (json['drop_lat'] as num).toDouble(),
        dropLng: (json['drop_lng'] as num).toDouble(),
        roadDistanceKm: ((json['road_distance_km'] ?? 0) as num).toDouble(),
        bookedSeatCodes: List<String>.from(json['booked_seat_codes'] ?? const []),
        goodsCategory: json['goods_category']?.toString(),
        goodsWeightKg: (json['goods_weight_kg'] as num?)?.toDouble(),
        agreedFareInr: ((json['agreed_fare_inr'] ?? 0) as num).toDouble(),
        totalPayableInr: ((json['total_payable_inr'] ?? 0) as num).toDouble(),
        refundAmountInr: ((json['refund_amount_inr'] ?? 0) as num).toDouble(),
        createdAt: DateTime.parse(json['created_at'].toString()),
      );
}
