# Smart Return Ride (SRR) — API & WebSocket Contracts

**Version:** `1.0.0`  
**Base REST Prefix:** `/api/v1`  
**WebSocket Endpoint:** `/ws`  
**Currency:** Indian Rupee (`INR`, `₹`)  
**Supported Languages:** `en` (English), `hi` (Hindi), `mr` (Marathi)

---

## 1. Conventions, Envelopes & Security

### 1.1 Standard JSON Envelopes

**Success Response**
```json
{
  "success": true,
  "message": "Optional human-readable summary",
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 42
  }
}
```

**Error Response**
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable error description",
    "details": []
  }
}
```

### 1.2 Authentication & RBAC
- **Customer & Driver Auth:** Mobile number + OTP (`POST /api/v1/auth/otp/request` -> `POST /api/v1/auth/otp/verify`).
  - *Dev-only OTP rule:* When `NODE_ENV !== 'production'`, `otp/request` may return `dev_otp` in `data` for local testing. In production (`NODE_ENV === 'production'`), `dev_otp` is NEVER returned.
- **Admin Auth:** Completely separate endpoint `POST /api/v1/admin/auth/login` using `email` + `password` (bcrypt).
- **Bearer Header:** `Authorization: Bearer <access_token>`
- **Roles:** `customer`, `driver`, `admin`. All endpoints enforce strict role checks and resource ownership checks.
- **Admin Audit Logging:** Every mutating admin action (`POST`, `PUT`, `PATCH`, `DELETE`) MUST write a record to `admin_audit_logs`.

### 1.3 Booking Status Lifecycle
`pending` -> `accepted` -> `confirmed` -> `ongoing` -> `completed`  
Terminal alternatives: `rejected` (from `pending`/`accepted`), `cancelled` (from `pending`/`accepted`/`confirmed`).

---

## 2. REST Endpoints

### 2.1 Auth & Session (`/api/v1/auth` & `/api/v1/admin/auth`)

| Method | Path | Auth | Request Body | Response `data` |
|---|---|---|---|---|
| `POST` | `/api/v1/auth/otp/request` | Public | `{ "phone": "+919823002201", "role": "customer" \| "driver" }` | `{ "phone", "expires_in_seconds": 300, "dev_otp"?: "123456" }` |
| `POST` | `/api/v1/auth/otp/verify` | Public | `{ "phone", "role", "otp", "full_name"?, "preferred_language"?: "en"\|"hi"\|"mr" }` | `{ "access_token", "refresh_token", "user": { id, role, full_name, phone, preferred_language, driver_profile? } }` |
| `POST` | `/api/v1/auth/refresh` | Public | `{ "refresh_token" }` | `{ "access_token", "refresh_token" }` |
| `POST` | `/api/v1/auth/logout` | Any | `{ "refresh_token"? }` | `{ "logged_out": true }` |
| `GET` | `/api/v1/auth/me` | Any | — | `{ "user": { ... }, "driver_profile"?: { ... } }` |
| `POST` | `/api/v1/admin/auth/login` | Public | `{ "email", "password" }` | `{ "access_token", "refresh_token", "admin": { id, role: "admin", full_name, email } }` |

---

### 2.2 Customer Profile & Saved Addresses (`/api/v1/customers`)

| Method | Path | Role | Request / Query | Response `data` |
|---|---|---|---|---|
| `GET` | `/api/v1/customers/profile` | `customer` | — | `{ id, full_name, phone, email, avatar_url, preferred_language, saved_addresses }` |
| `PATCH` | `/api/v1/customers/profile` | `customer` | `{ full_name?, email?, avatar_url?, preferred_language?, fcm_token? }` | Updated user profile |
| `GET` | `/api/v1/customers/addresses` | `customer` | — | `SavedAddress[]` |
| `POST` | `/api/v1/customers/addresses` | `customer` | `{ label, address_text, city, state?, lat, lng }` | Created `SavedAddress` |
| `DELETE` | `/api/v1/customers/addresses/:addressId` | `customer` | — | `{ deleted: true }` |

---

### 2.3 Driver Profile, KYC & Dashboard (`/api/v1/drivers`)

| Method | Path | Role | Request / Query | Response `data` |
|---|---|---|---|---|
| `GET` | `/api/v1/drivers/profile` | `driver` | — | `{ user, driver_profile, vehicles }` |
| `PATCH` | `/api/v1/drivers/profile` | `driver` | `{ full_name?, email?, avatar_url?, preferred_language?, fcm_token?, is_available? }` | Updated driver profile |
| `POST` | `/api/v1/drivers/kyc` | `driver` | `{ driving_licence_number, driving_licence_url, aadhaar_last4 }` | `{ kyc_status: "under_review", ... }` |
| `GET` | `/api/v1/drivers/dashboard` | `driver` | — | `{ kyc_status, active_trips_count, incoming_requests_count, available_seats_total, available_capacity_kg_total, expected_earnings_inr, completed_trips, rating_avg, total_ratings, upcoming_bookings }` |

**KYC Gating Rule:** A driver whose `kyc_status !== 'verified'` receives `403 KYC_NOT_VERIFIED` if attempting to publish trips or accept bookings.

---

### 2.4 Vehicles & Categories (`/api/v1/vehicles`)

| Method | Path | Role | Request / Query | Response `data` |
|---|---|---|---|---|
| `GET` | `/api/v1/vehicles/categories` | Any | `?type=passenger\|goods` | `VehicleCategory[]` (includes `default_seat_layout`, `default_capacity_kg`, `default_dimensions_ft`, `base_rate_per_km_inr`) |
| `GET` | `/api/v1/vehicles/my` | `driver` | — | `Vehicle[]` |
| `POST` | `/api/v1/vehicles` | `driver` | `{ category_id, registration_number, make_model, vehicle_type, rc_document_url, insurance_document_url, permit_fitness_url, vehicle_photos?, rc_seat_layout?, total_passenger_seats?, max_load_capacity_kg?, loading_dimensions_ft? }` | Created `Vehicle` (`approval_status: "pending"`) |
| `PATCH` | `/api/v1/vehicles/:vehicleId` | `driver` | Editable vehicle fields / custom RC layout | Updated `Vehicle` |

**RC Seat Layout JSON Schema (`rc_seat_layout`):**
```json
{
  "layout_name": "7-Seater SUV RC",
  "rows": 3,
  "cols": 3,
  "seats": [
    { "code": "D",  "label": "Driver",       "row": 0, "col": 0, "type": "driver", "bookable": false },
    { "code": "F1", "label": "Front Window", "row": 0, "col": 2, "type": "front",  "bookable": true },
    { "code": "M1", "label": "Middle Left",  "row": 1, "col": 0, "type": "window", "bookable": true }
  ]
}
```

---

### 2.5 Module A — Passenger Trips & Seat Booking

| Method | Path | Role | Request / Query | Response `data` |
|---|---|---|---|---|
| `POST` | `/api/v1/trips/passenger` | `driver` | `{ vehicle_id, trip_type, origin_city, origin_address, origin_lat, origin_lng, destination_city, destination_address, destination_lat, destination_lng, intermediate_stops?, departure_time, price_per_seat_inr, seat_prices?, pickup_drop_flexibility?, notes? }` | Created `PassengerTrip` + generated `seats[]` + computed `road_distance_km` & `route_polyline` |
| `GET` | `/api/v1/trips/passenger/my` | `driver` | `?status=...` | `PassengerTrip[]` |
| `PATCH` | `/api/v1/trips/passenger/:tripId` | `driver` | `{ status?: "active"\|"paused"\|"cancelled", departure_time?, price_per_seat_inr?, notes? }` | Updated `PassengerTrip` |
| `POST` | `/api/v1/trips/passenger/:tripId/start` | `driver` | — | `{ trip, live_tracking_enabled: true }` |
| `POST` | `/api/v1/trips/passenger/:tripId/complete` | `driver` | — | `{ trip, live_tracking_enabled: false }` |
| `GET` | `/api/v1/trips/passenger/search` | `customer` / `any` | `?pickup_lat=&pickup_lng=&drop_lat=&drop_lng=&pickup_city=&drop_city=&journey_date=&passengers=1&vehicle_category=&max_budget=` | `{ matches: PassengerSearchMatch[] }` |
| `GET` | `/api/v1/trips/passenger/:tripId` | Any | — | `{ trip, seats, driver, vehicle }` |
| `POST` | `/api/v1/trips/passenger/:tripId/seats/lock` | `customer` | `{ "seat_codes": ["M1", "M2"] }` | `{ locked_seats, locked_until }` |
| `POST` | `/api/v1/bookings/passenger` | `customer` | `{ trip_id, seat_codes: string[], pickup_city, pickup_address, pickup_lat, pickup_lng, drop_city, drop_address, drop_lat, drop_lng }` | `{ booking, seats, payment_summary: { agreed_fare_inr, platform_commission_inr, service_charge_inr, total_payable_inr } }` |

**Smart Route Matching Search Response Item (`PassengerSearchMatch`):**
```json
{
  "trip": { "id": "...", "trip_code": "PTR-2026-1001", "origin_city": "Pune", "destination_city": "Jalna", "intermediate_stops": [...] },
  "driver": { "id": "...", "full_name": "Rajesh Deshmukh", "rating_avg": 4.85 },
  "vehicle": { "id": "...", "make_model": "Toyota Innova Crysta", "category_code": "suv_7", "rc_seat_layout": {} },
  "matching": {
    "match_type": "exact_corridor" | "intermediate_segment" | "minor_detour",
    "match_score_pct": 94.5,
    "route_overlap_pct": 88.2,
    "additional_distance_km": 3.4,
    "pickup_deviation_km": 1.8,
    "drop_deviation_km": 1.6,
    "segment_distance_km": 172.5,
    "estimated_eta_mins": 205
  },
  "available_seats_count": 5,
  "price_per_seat_inr": 550
}
```

**Anti-Double-Booking Guarantee:**
`POST /api/v1/bookings/passenger` executes inside a database transaction (or atomic lock in local store) verifying all requested `seat_codes` are `available` (or `locked` by the same `customer_id`). If ANY seat is already `booked` or locked by another user, the entire request fails with `409 SEAT_ALREADY_BOOKED`.

---

### 2.6 Module B — Goods Trips, Capacity & Negotiation

| Method | Path | Role | Request / Query | Response `data` |
|---|---|---|---|---|
| `POST` | `/api/v1/trips/goods` | `driver` | `{ vehicle_id, trip_type, origin_city, origin_address, origin_lat, origin_lng, destination_city, destination_address, destination_lat, destination_lng, intermediate_stops?, departure_time, max_capacity_kg?, available_capacity_kg, loading_dimensions_ft?, price_per_km_inr, expected_total_fare_inr?, is_negotiable?, pickup_drop_flexibility?, notes? }` | Created `GoodsTrip` |
| `GET` | `/api/v1/trips/goods/my` | `driver` | `?status=...` | `GoodsTrip[]` |
| `PATCH` | `/api/v1/trips/goods/:tripId` | `driver` | `{ status?, available_capacity_kg?, price_per_km_inr?, expected_total_fare_inr?, is_negotiable?, notes? }` | Updated `GoodsTrip` |
| `POST` | `/api/v1/trips/goods/:tripId/start` | `driver` | — | `{ trip, live_tracking_enabled: true }` |
| `POST` | `/api/v1/trips/goods/:tripId/complete` | `driver` | — | `{ trip, live_tracking_enabled: false }` |
| `GET` | `/api/v1/trips/goods/search` | `customer` / `any` | `?pickup_lat=&pickup_lng=&drop_lat=&drop_lng=&pickup_city=&drop_city=&weight_kg=&goods_category=&vehicle_category=&max_budget=&journey_date=` | `{ matches: GoodsSearchMatch[] }` |
| `GET` | `/api/v1/trips/goods/:tripId` | Any | — | `{ trip, driver, vehicle }` |
| `POST` | `/api/v1/bookings/goods` | `customer` | `{ trip_id, pickup_city, pickup_address, pickup_lat, pickup_lng, drop_city, drop_address, drop_lat, drop_lng, goods_category, goods_weight_kg, goods_dimensions_ft?, goods_photo_urls?, special_instructions?, offered_fare_inr? }` | `{ booking, negotiation? }` |
| `POST` | `/api/v1/bookings/:bookingId/negotiate` | `customer` / `driver` | `{ offered_amount_inr, message? }` | `{ negotiation, booking }` |
| `POST` | `/api/v1/bookings/:bookingId/negotiate/:negotiationId/respond` | `customer` / `driver` | `{ action: "accept" \| "reject" }` | `{ negotiation, booking }` |

**Capacity Overload Protection:**
If `goods_weight_kg > trip.available_capacity_kg`, `POST /api/v1/bookings/goods` returns `409 CAPACITY_EXCEEDED`. Capacity is atomically decremented when booking is accepted/confirmed and restored on rejection/cancellation.

---

### 2.7 Unified Bookings, Chat, Ratings & Complaints

| Method | Path | Role | Request / Query | Response `data` |
|---|---|---|---|---|
| `GET` | `/api/v1/bookings` | `customer` / `driver` | `?type=passenger\|goods&status=...` | `Booking[]` |
| `GET` | `/api/v1/bookings/:bookingId` | Owner / `admin` | — | `{ booking, trip, driver, customer, vehicle, negotiations, payment }` |
| `POST` | `/api/v1/bookings/:bookingId/accept` | `driver` | — | `{ booking }` (`status: "accepted"` or `"confirmed"` if prepaid) |
| `POST` | `/api/v1/bookings/:bookingId/reject` | `driver` | `{ reason? }` | `{ booking }` (`status: "rejected"`) |
| `POST` | `/api/v1/bookings/:bookingId/cancel` | `customer` / `driver` | `{ reason }` | `{ booking, refund_amount_inr }` |
| `GET` | `/api/v1/bookings/:bookingId/chat` | Participant / `admin` | — | `ChatMessage[]` |
| `POST` | `/api/v1/bookings/:bookingId/chat` | Participant | `{ message, message_type?: "text"\|"location" }` | Created `ChatMessage` |
| `POST` | `/api/v1/bookings/:bookingId/rating` | `customer` | `{ rating: 1..5, comment? }` | Created `RatingReview` |
| `POST` | `/api/v1/complaints` | `customer` / `driver` | `{ booking_id?, against_user_id?, subject, description }` | Created `Complaint` |

---

### 2.8 Google Maps / Routes / Distance (`/api/v1/maps`)

| Method | Path | Role | Request / Query | Response `data` |
|---|---|---|---|---|
| `GET` | `/api/v1/maps/autocomplete` | Any | `?input=Ahmednagar&sessiontoken=...` | `{ predictions: [{ place_id, description, main_text, secondary_text }], source }` |
| `GET` | `/api/v1/maps/place-details` | Any | `?place_id=...` | `{ place_id, name, address, city, lat, lng, source }` |
| `POST` | `/api/v1/maps/route-preview` | Any | `{ origin: {lat,lng}, destination: {lat,lng}, waypoints?: [{lat,lng}] }` | `{ distance_km, duration_mins, polyline, points: [{lat,lng}], source: "google_routes" \| "dev_corridor_fallback" }` |

*Note:* Road distances MUST use Google Routes / Distance Matrix API when `GOOGLE_MAPS_API_KEY` is configured, and fall back to the deterministic road-corridor calculator (`source: "dev_corridor_fallback"`) only when running with a placeholder/unconfigured key.

---

### 2.9 Live GPS Tracking (`/api/v1/tracking`)

| Method | Path | Role | Request / Query | Response `data` |
|---|---|---|---|---|
| `POST` | `/api/v1/tracking/location` | `driver` | `{ trip_type: "passenger"\|"goods", trip_id, lat, lng, heading_deg?, speed_kmph?, accuracy_m? }` | `{ recorded: true, active_subscribers }` |
| `POST` | `/api/v1/tracking/stop` | `driver` | `{ trip_type, trip_id }` | `{ stopped: true }` |
| `GET` | `/api/v1/tracking/bookings/:bookingId/live` | `customer` / `driver` / `admin` | — | `{ is_sharing, lat, lng, heading_deg, speed_kmph, recorded_at, eta_mins, remaining_distance_km }` |

**Privacy Rule:** Returns `403 TRACKING_FORBIDDEN` if requester is not the booking's customer/driver/admin, OR if booking status is not in `['accepted', 'confirmed', 'ongoing']`, OR if trip is `completed` / `cancelled`.

---

### 2.10 Razorpay Payments & Refunds (`/api/v1/payments`)

| Method | Path | Role | Request / Query | Response `data` |
|---|---|---|---|---|
| `POST` | `/api/v1/payments/orders` | `customer` | `{ booking_id }` | `{ payment_id, razorpay_order_id, amount_inr, amount_paise, currency: "INR", key_id, booking_code }` |
| `POST` | `/api/v1/payments/verify` | `customer` | `{ booking_id, razorpay_order_id, razorpay_payment_id, razorpay_signature }` | `{ payment, booking }` (`booking.status = "confirmed"`) |
| `POST` | `/api/v1/payments/webhook` | Razorpay (`X-Razorpay-Signature`) | Razorpay webhook JSON | `{ received: true }` |
| `GET` | `/api/v1/payments/history` | `customer` / `driver` | — | `Payment[]` |
| `POST` | `/api/v1/payments/:paymentId/refund` | `customer` / `admin` | `{ reason, amount_inr? }` | `{ payment, refund_id, refund_amount_inr }` |

---

### 2.11 Notifications (`/api/v1/notifications`)

| Method | Path | Role | Request / Query | Response `data` |
|---|---|---|---|---|
| `GET` | `/api/v1/notifications` | Any | `?unread_only=true` | `Notification[]` |
| `PATCH` | `/api/v1/notifications/:id/read` | Owner | — | `{ notification }` |
| `POST` | `/api/v1/notifications/read-all` | Owner | — | `{ updated_count }` |

---

### 2.12 Admin Control Panel (`/api/v1/admin`) — Requires `role === 'admin'`

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/admin/dashboard/kpis` | Platform KPIs: total customers, drivers (total/verified/pending), vehicles, passenger & goods bookings, available return trips, active/completed/cancelled trips, total revenue, platform commission, driver earnings, pending payments, recent trips chart series |
| `GET` | `/api/v1/admin/customers` | Paginated search `?q=&is_blocked=` |
| `PATCH` | `/api/v1/admin/customers/:id` | Edit customer details (audited) |
| `POST` | `/api/v1/admin/customers/:id/block` | `{ is_blocked, block_reason? }` (audited) |
| `GET` | `/api/v1/admin/drivers` | Filter `?kyc_status=&q=` |
| `POST` | `/api/v1/admin/drivers/:id/kyc` | `{ status: "verified"\|"rejected", rejection_reason? }` (audited) |
| `POST` | `/api/v1/admin/drivers/:id/block` | `{ is_blocked, block_reason? }` (audited) |
| `GET` | `/api/v1/admin/vehicles` | Filter `?vehicle_type=&approval_status=&q=` |
| `POST` | `/api/v1/admin/vehicles/:id/approve` | `{ status: "verified"\|"rejected", rejection_reason? }` (audited) |
| `GET` | `/api/v1/admin/vehicle-categories` | List all categories |
| `POST` | `/api/v1/admin/vehicle-categories` | Create passenger/goods category with default RC layout / capacity (audited) |
| `PATCH` | `/api/v1/admin/vehicle-categories/:id` | Update category (audited) |
| `GET` | `/api/v1/admin/bookings` | Filter `?type=&status=&city=&date=&driver_id=&customer_id=&q=` |
| `GET` | `/api/v1/admin/live-map` | Active drivers sharing GPS + active passenger/goods trips |
| `GET` | `/api/v1/admin/finance/summary` | Revenue, commission, driver payouts, pending payments, refunds |
| `GET` | `/api/v1/admin/finance/payments` | Filterable payment ledger |
| `GET` | `/api/v1/admin/finance/export.csv` | Downloadable CSV financial report |
| `GET` | `/api/v1/admin/commission-rules` | Get passenger & goods commission rules |
| `PUT` | `/api/v1/admin/commission-rules/:serviceType` | Update `passenger` or `goods` commission & cancellation rules (audited) |
| `GET` | `/api/v1/admin/settings` | Get all `app_settings` |
| `PUT` | `/api/v1/admin/settings` | Update settings key/value pairs (audited) |
| `GET` | `/api/v1/admin/complaints` | List complaints |
| `PATCH` | `/api/v1/admin/complaints/:id` | Update complaint status & `admin_notes` (audited) |
| `GET` | `/api/v1/admin/audit-logs` | Paginated `admin_audit_logs` |

---

## 3. WebSocket Events (`/ws`)

### 3.1 Connection & Auth
Connect to `ws://<host>:<port>/ws?token=<access_token>`.  
Server responds with:
```json
{ "event": "connected", "data": { "user_id": "...", "role": "customer|driver|admin" } }
```

### 3.2 Client -> Server Events
- `location:update` *(driver)*: `{ "event": "location:update", "data": { "trip_type": "passenger", "trip_id": "...", "lat": 19.09, "lng": 74.74, "heading_deg": 45, "speed_kmph": 62 } }`
- `tracking:subscribe` *(customer)*: `{ "event": "tracking:subscribe", "data": { "booking_id": "..." } }`
- `tracking:unsubscribe` *(customer)*: `{ "event": "tracking:unsubscribe", "data": { "booking_id": "..." } }`
- `admin:subscribe_map` *(admin)*: `{ "event": "admin:subscribe_map", "data": {} }`
- `chat:send` *(participant)*: `{ "event": "chat:send", "data": { "booking_id": "...", "message": "..." } }`
- `ping`: `{ "event": "ping" }`

### 3.3 Server -> Client Events
- `location:broadcast`: `{ "event": "location:broadcast", "data": { "trip_id", "trip_type", "driver_id", "lat", "lng", "heading_deg", "speed_kmph", "recorded_at" } }`
- `tracking:stopped`: `{ "event": "tracking:stopped", "data": { "trip_id", "reason": "trip_completed" | "trip_cancelled" | "driver_stopped" } }`
- `seat:updated`: `{ "event": "seat:updated", "data": { "trip_id", "seat_codes", "status" } }`
- `booking:status_changed`: `{ "event": "booking:status_changed", "data": { "booking_id", "booking_code", "status" } }`
- `negotiation:new`: `{ "event": "negotiation:new", "data": { "booking_id", "negotiation" } }`
- `chat:message`: `{ "event": "chat:message", "data": { "booking_id", "message" } }`
- `notification:new`: `{ "event": "notification:new", "data": { "notification" } }`
- `error`: `{ "event": "error", "data": { "code", "message" } }`
