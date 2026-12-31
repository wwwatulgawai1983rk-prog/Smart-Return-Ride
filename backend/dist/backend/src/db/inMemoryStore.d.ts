import { AdminAuditLog, AppSetting, Booking, ChatMessage, CommissionRule, Complaint, DriverProfile, GoodsNegotiation, GoodsTrip, LiveLocation, NotificationRecord, OtpVerification, PassengerTrip, PaymentRecord, RatingReview, RefreshTokenRecord, SavedAddress, TripSeat, User, Vehicle, VehicleCategory } from '../types/domain';
export interface SeededMemoryState {
    users: User[];
    otpVerifications: OtpVerification[];
    refreshTokens: RefreshTokenRecord[];
    savedAddresses: SavedAddress[];
    driverProfiles: DriverProfile[];
    vehicleCategories: VehicleCategory[];
    vehicles: Vehicle[];
    passengerTrips: PassengerTrip[];
    tripSeats: TripSeat[];
    goodsTrips: GoodsTrip[];
    bookings: Booking[];
    goodsNegotiations: GoodsNegotiation[];
    payments: PaymentRecord[];
    liveLocations: LiveLocation[];
    chatMessages: ChatMessage[];
    notifications: NotificationRecord[];
    ratingsReviews: RatingReview[];
    complaints: Complaint[];
    commissionRules: CommissionRule[];
    appSettings: AppSetting[];
    adminAuditLogs: AdminAuditLog[];
    customerTravelRequests: any[];
    driverTravelOffers: any[];
}
export declare function createInitialMemoryState(): SeededMemoryState;
