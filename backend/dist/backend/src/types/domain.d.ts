export type UserRole = 'customer' | 'driver' | 'admin';
export type LanguageCode = 'en' | 'hi' | 'mr';
export type KycStatus = 'pending' | 'under_review' | 'verified' | 'rejected';
export type VehicleType = 'passenger' | 'goods';
export type ApprovalStatus = 'pending' | 'verified' | 'rejected';
export type TripType = 'empty_return' | 'partially_loaded' | 'normal';
export type TripStatus = 'draft' | 'active' | 'paused' | 'ongoing' | 'completed' | 'cancelled';
export type FlexibilityType = 'exact_stops' | 'corridor_stops' | 'doorstep_minor_detour';
export type SeatType = 'driver' | 'window' | 'middle' | 'aisle' | 'front';
export type SeatStatus = 'unavailable' | 'available' | 'locked' | 'booked';
export type BookingType = 'passenger' | 'goods';
export type BookingStatus = 'pending' | 'accepted' | 'rejected' | 'confirmed' | 'ongoing' | 'completed' | 'cancelled';
export type PaymentStatus = 'created' | 'authorized' | 'paid' | 'failed' | 'refund_pending' | 'refunded';
export interface User {
    id: string;
    role: UserRole;
    full_name: string;
    phone: string | null;
    email: string | null;
    password_hash: string | null;
    avatar_url: string | null;
    preferred_language: LanguageCode;
    is_blocked: boolean;
    block_reason: string | null;
    fcm_token: string | null;
    last_login_at: string | null;
    created_at: string;
    updated_at: string;
}
export interface OtpVerification {
    id: string;
    phone: string;
    role: 'customer' | 'driver';
    otp_hash: string;
    attempts: number;
    expires_at: string;
    verified_at: string | null;
    ip_address: string | null;
    created_at: string;
}
export interface RefreshTokenRecord {
    id: string;
    user_id: string;
    token_hash: string;
    expires_at: string;
    revoked_at: string | null;
    created_at: string;
}
export interface SavedAddress {
    id: string;
    user_id: string;
    label: string;
    address_text: string;
    city: string;
    state: string;
    lat: number;
    lng: number;
    created_at: string;
}
export interface DriverProfile {
    id: string;
    user_id: string;
    kyc_status: KycStatus;
    kyc_rejection_reason: string | null;
    verified_by: string | null;
    verified_at: string | null;
    driving_licence_number: string | null;
    driving_licence_url: string | null;
    aadhaar_last4: string | null;
    rating_avg: number;
    total_ratings: number;
    total_trips: number;
    total_earnings_inr: number;
    is_available: boolean;
    created_at: string;
    updated_at: string;
}
export interface SeatLayoutSlot {
    code: string;
    label: string;
    row: number;
    col: number;
    type: SeatType;
    bookable: boolean;
}
export interface RcSeatLayout {
    layout_name: string;
    rows: number;
    cols: number;
    seats: SeatLayoutSlot[];
}
export interface LoadingDimensionsFt {
    length: number;
    width: number;
    height: number;
}
export interface VehicleCategory {
    id: string;
    code: string;
    name_en: string;
    name_hi: string;
    name_mr: string;
    category_type: VehicleType;
    default_seat_count: number | null;
    default_seat_layout: RcSeatLayout | null;
    default_capacity_kg: number | null;
    default_dimensions_ft: LoadingDimensionsFt | null;
    base_rate_per_km_inr: number;
    is_active: boolean;
    created_at: string;
    updated_at: string;
}
export interface Vehicle {
    id: string;
    driver_id: string;
    category_id: string;
    registration_number: string;
    make_model: string;
    vehicle_type: VehicleType;
    rc_document_url: string | null;
    insurance_document_url: string | null;
    permit_fitness_url: string | null;
    vehicle_photos: string[];
    rc_seat_layout: RcSeatLayout | null;
    total_passenger_seats: number | null;
    max_load_capacity_kg: number | null;
    loading_dimensions_ft: LoadingDimensionsFt | null;
    approval_status: ApprovalStatus;
    rejection_reason: string | null;
    is_active: boolean;
    created_at: string;
    updated_at: string;
}
export interface IntermediateStop {
    order: number;
    city: string;
    address: string;
    lat: number;
    lng: number;
    eta_offset_mins: number;
}
export interface PassengerTrip {
    id: string;
    trip_code: string;
    driver_id: string;
    vehicle_id: string;
    trip_type: TripType;
    status: TripStatus;
    origin_city: string;
    origin_address: string;
    origin_lat: number;
    origin_lng: number;
    destination_city: string;
    destination_address: string;
    destination_lat: number;
    destination_lng: number;
    intermediate_stops: IntermediateStop[];
    route_polyline: string;
    road_distance_km: number;
    estimated_duration_mins: number;
    departure_time: string;
    seat_layout_snapshot: RcSeatLayout;
    total_seats_available: number;
    booked_seats_count: number;
    price_per_seat_inr: number;
    pickup_drop_flexibility: FlexibilityType;
    notes: string | null;
    live_tracking_enabled: boolean;
    started_at: string | null;
    completed_at: string | null;
    created_at: string;
    updated_at: string;
}
export interface TripSeat {
    id: string;
    trip_id: string;
    seat_code: string;
    seat_label: string;
    row_index: number;
    col_index: number;
    seat_type: SeatType;
    is_bookable: boolean;
    status: SeatStatus;
    locked_by: string | null;
    locked_until: string | null;
    booking_id: string | null;
    price_inr: number;
}
export interface GoodsTrip {
    id: string;
    trip_code: string;
    driver_id: string;
    vehicle_id: string;
    trip_type: TripType;
    status: TripStatus;
    origin_city: string;
    origin_address: string;
    origin_lat: number;
    origin_lng: number;
    destination_city: string;
    destination_address: string;
    destination_lat: number;
    destination_lng: number;
    intermediate_stops: IntermediateStop[];
    route_polyline: string;
    road_distance_km: number;
    estimated_duration_mins: number;
    departure_time: string;
    max_capacity_kg: number;
    available_capacity_kg: number;
    loading_dimensions_ft: LoadingDimensionsFt;
    price_per_km_inr: number;
    expected_total_fare_inr: number;
    is_negotiable: boolean;
    pickup_drop_flexibility: FlexibilityType;
    notes: string | null;
    live_tracking_enabled: boolean;
    started_at: string | null;
    completed_at: string | null;
    created_at: string;
    updated_at: string;
}
export interface Booking {
    id: string;
    booking_code: string;
    booking_type: BookingType;
    passenger_trip_id: string | null;
    goods_trip_id: string | null;
    customer_id: string;
    driver_id: string;
    status: BookingStatus;
    pickup_city: string;
    pickup_address: string;
    pickup_lat: number;
    pickup_lng: number;
    drop_city: string;
    drop_address: string;
    drop_lat: number;
    drop_lng: number;
    road_distance_km: number;
    match_score_pct: number | null;
    booked_seat_codes: string[];
    goods_category: string | null;
    goods_weight_kg: number | null;
    goods_dimensions_ft: LoadingDimensionsFt | null;
    goods_photo_urls: string[];
    special_instructions: string | null;
    quoted_fare_inr: number;
    agreed_fare_inr: number;
    platform_commission_pct: number;
    platform_commission_inr: number;
    service_charge_inr: number;
    driver_payout_inr: number;
    total_payable_inr: number;
    cancellation_reason: string | null;
    cancelled_by: string | null;
    cancelled_at: string | null;
    refund_amount_inr: number;
    created_at: string;
    updated_at: string;
}
export interface GoodsNegotiation {
    id: string;
    booking_id: string;
    sender_id: string;
    sender_role: 'customer' | 'driver';
    offered_amount_inr: number;
    message: string | null;
    status: 'pending' | 'accepted' | 'rejected' | 'countered';
    created_at: string;
}
export interface PaymentRecord {
    id: string;
    booking_id: string;
    customer_id: string;
    razorpay_order_id: string;
    razorpay_payment_id: string | null;
    razorpay_signature: string | null;
    amount_inr: number;
    platform_commission_inr: number;
    driver_payout_inr: number;
    currency: string;
    status: PaymentStatus;
    payment_method: string | null;
    refund_id: string | null;
    refund_amount_inr: number | null;
    refund_status: string | null;
    webhook_payload: Record<string, unknown> | null;
    paid_at: string | null;
    refunded_at: string | null;
    created_at: string;
    updated_at: string;
}
export interface LiveLocation {
    id: string;
    driver_id: string;
    trip_type: 'passenger' | 'goods';
    trip_id: string;
    lat: number;
    lng: number;
    heading_deg: number;
    speed_kmph: number;
    accuracy_m: number | null;
    is_sharing: boolean;
    recorded_at: string;
}
export interface ChatMessage {
    id: string;
    booking_id: string;
    sender_id: string;
    sender_role: UserRole;
    message: string;
    message_type: 'text' | 'location' | 'system';
    is_read: boolean;
    created_at: string;
}
export interface NotificationRecord {
    id: string;
    user_id: string;
    title: string;
    body: string;
    notification_type: string;
    reference_type: string | null;
    reference_id: string | null;
    is_read: boolean;
    created_at: string;
}
export interface RatingReview {
    id: string;
    booking_id: string;
    reviewer_id: string;
    reviewee_id: string;
    rating: number;
    comment: string | null;
    created_at: string;
}
export interface Complaint {
    id: string;
    booking_id: string | null;
    reporter_id: string;
    against_user_id: string | null;
    subject: string;
    description: string;
    status: 'open' | 'in_progress' | 'resolved' | 'closed';
    admin_notes: string | null;
    resolved_by: string | null;
    created_at: string;
    updated_at: string;
}
export interface CommissionRule {
    id: string;
    service_type: 'passenger' | 'goods';
    commission_pct: number;
    min_commission_inr: number;
    service_charge_inr: number;
    cancellation_fee_pct: number;
    free_cancel_before_mins: number;
    is_active: boolean;
    updated_by: string | null;
    updated_at: string;
}
export interface AppSetting {
    key: string;
    value: unknown;
    description: string | null;
    updated_by: string | null;
    updated_at: string;
}
export interface AdminAuditLog {
    id: string;
    admin_id: string;
    action: string;
    entity_type: string;
    entity_id: string | null;
    previous_value: unknown | null;
    new_value: unknown | null;
    ip_address: string | null;
    user_agent: string | null;
    created_at: string;
}
