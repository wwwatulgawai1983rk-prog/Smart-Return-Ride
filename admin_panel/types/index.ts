// ============================================================
// Smart Return Ride — Admin Panel
// types/index.ts  — Shared TypeScript types & interfaces
// ============================================================

export type UserRole = 'admin' | 'super_admin' | 'support';
export type RideStatus =
  | 'pending'
  | 'accepted'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'disputed';
export type DriverStatus = 'active' | 'inactive' | 'suspended' | 'pending_approval';
export type UserStatus = 'active' | 'inactive' | 'banned';
export type VehicleType = 'sedan' | 'suv' | 'hatchback' | 'van' | 'motorcycle';
export type PaymentStatus = 'paid' | 'pending' | 'refunded' | 'failed';
export type SortDirection = 'asc' | 'desc';

// ─── Admin User ───────────────────────────────────────────
export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string;
  lastLogin: string; // ISO date
  createdAt: string;
}

// ─── Passenger ───────────────────────────────────────────
export interface Passenger {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatarUrl?: string;
  status: UserStatus;
  totalRides: number;
  totalSpent: number;
  rating: number;
  createdAt: string;
  lastActivityAt: string;
}

// ─── Driver ──────────────────────────────────────────────
export interface Driver {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatarUrl?: string;
  status: DriverStatus;
  vehicleType: VehicleType;
  vehiclePlate: string;
  vehicleModel: string;
  vehicleYear: number;
  rating: number;
  totalRides: number;
  totalEarnings: number;
  currentLocation?: { lat: number; lng: number };
  documentsVerified: boolean;
  licenseNumber: string;
  licenseExpiry: string;
  joinedAt: string;
  lastActivityAt: string;
}

// ─── Ride ────────────────────────────────────────────────
export interface RideLocation {
  address: string;
  lat: number;
  lng: number;
}

export interface Ride {
  id: string;
  passengerId: string;
  passengerName: string;
  driverId?: string;
  driverName?: string;
  status: RideStatus;
  pickupLocation: RideLocation;
  dropoffLocation: RideLocation;
  requestedAt: string;
  acceptedAt?: string;
  startedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  estimatedDistanceKm: number;
  actualDistanceKm?: number;
  estimatedDurationMin: number;
  actualDurationMin?: number;
  fareEstimate: number;
  finalFare?: number;
  paymentStatus: PaymentStatus;
  paymentMethod: 'card' | 'cash' | 'wallet';
  passengerRating?: number;
  driverRating?: number;
  cancellationReason?: string;
  disputeNote?: string;
}

// ─── Dashboard Stats ─────────────────────────────────────
export interface DashboardStats {
  totalRides: number;
  ridesChange: number;          // % change vs previous period
  activeDrivers: number;
  driversChange: number;
  activePassengers: number;
  passengersChange: number;
  totalRevenue: number;
  revenueChange: number;
  pendingRides: number;
  disputedRides: number;
  avgRating: number;
  completionRate: number;       // 0–100 %
}

// ─── Analytics ───────────────────────────────────────────
export interface TimeSeriesPoint {
  date: string;    // 'YYYY-MM-DD'
  value: number;
}

export interface AnalyticsData {
  ridesTrend: TimeSeriesPoint[];
  revenueTrend: TimeSeriesPoint[];
  newUsersTrend: TimeSeriesPoint[];
  ridesByStatus: { status: RideStatus; count: number }[];
  ridesByVehicleType: { vehicleType: VehicleType; count: number }[];
  topDrivers: { driverId: string; name: string; rides: number; earnings: number }[];
  topPassengers: { passengerId: string; name: string; rides: number; spent: number }[];
  peakHours: { hour: number; count: number }[];  // hour 0–23
  avgFareByDay: TimeSeriesPoint[];
}

// ─── Notifications ───────────────────────────────────────
export type NotificationType = 'info' | 'warning' | 'error' | 'success';

export interface AdminNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  link?: string;
}

// ─── Settings ────────────────────────────────────────────
export interface AppSettings {
  surgeMultiplierEnabled: boolean;
  surgeMultiplierMax: number;
  baseFare: number;
  perKmRate: number;
  perMinRate: number;
  driverCommissionPct: number;
  cancellationFeePassenger: number;
  cancellationFeeDriver: number;
  maxSearchRadiusKm: number;
  maxWaitTimeMin: number;
  supportEmail: string;
  supportPhone: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

// ─── Pagination ──────────────────────────────────────────
export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

// ─── Filters ─────────────────────────────────────────────
export interface RideFilters {
  status?: RideStatus;
  paymentStatus?: PaymentStatus;
  dateFrom?: string;
  dateTo?: string;
  driverId?: string;
  passengerId?: string;
  search?: string;
  sortBy?: keyof Ride;
  sortDir?: SortDirection;
}

export interface DriverFilters {
  status?: DriverStatus;
  vehicleType?: VehicleType;
  documentsVerified?: boolean;
  search?: string;
  sortBy?: keyof Driver;
  sortDir?: SortDirection;
}

export interface PassengerFilters {
  status?: UserStatus;
  search?: string;
  sortBy?: keyof Passenger;
  sortDir?: SortDirection;
}
