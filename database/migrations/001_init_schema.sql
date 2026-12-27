-- =============================================================================
-- Smart Return Ride (SRR) - Initial PostgreSQL + PostGIS Schema
-- Migration: 001_init_schema.sql
-- Dialect: PostgreSQL 15+ with PostGIS 3+
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- -----------------------------------------------------------------------------
-- Updated-At Trigger Helper
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------------------------------
-- 1. Users & Auth
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role               VARCHAR(20) NOT NULL CHECK (role IN ('customer', 'driver', 'admin')),
  full_name          VARCHAR(120) NOT NULL,
  phone              VARCHAR(20) UNIQUE,
  email              VARCHAR(180) UNIQUE,
  password_hash      TEXT,
  avatar_url         TEXT,
  preferred_language VARCHAR(5) NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'mr')),
  is_blocked         BOOLEAN NOT NULL DEFAULT FALSE,
  block_reason       TEXT,
  fcm_token          TEXT,
  last_login_at      TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_user_contact CHECK (phone IS NOT NULL OR email IS NOT NULL)
);

CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_phone ON users(phone) WHERE phone IS NOT NULL;
CREATE INDEX idx_users_email ON users(email) WHERE email IS NOT NULL;

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS otp_verifications (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone        VARCHAR(20) NOT NULL,
  role         VARCHAR(20) NOT NULL CHECK (role IN ('customer', 'driver')),
  otp_hash     TEXT NOT NULL,
  attempts     INT NOT NULL DEFAULT 0,
  expires_at   TIMESTAMPTZ NOT NULL,
  verified_at  TIMESTAMPTZ,
  ip_address   VARCHAR(64),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_otp_phone_created ON otp_verifications(phone, created_at DESC);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   TEXT NOT NULL UNIQUE,
  expires_at   TIMESTAMPTZ NOT NULL,
  revoked_at   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);

CREATE TABLE IF NOT EXISTS saved_addresses (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label        VARCHAR(50) NOT NULL,
  address_text TEXT NOT NULL,
  city         VARCHAR(100) NOT NULL,
  state        VARCHAR(100) NOT NULL DEFAULT 'Maharashtra',
  lat          DOUBLE PRECISION NOT NULL,
  lng          DOUBLE PRECISION NOT NULL,
  location     GEOGRAPHY(POINT, 4326) GENERATED ALWAYS AS (
                 ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
               ) STORED,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_saved_addresses_user ON saved_addresses(user_id);
CREATE INDEX idx_saved_addresses_loc ON saved_addresses USING GIST(location);

-- -----------------------------------------------------------------------------
-- 2. Driver Profiles & KYC
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS driver_profiles (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  kyc_status             VARCHAR(20) NOT NULL DEFAULT 'pending'
                           CHECK (kyc_status IN ('pending', 'under_review', 'verified', 'rejected')),
  kyc_rejection_reason   TEXT,
  verified_by            UUID REFERENCES users(id),
  verified_at            TIMESTAMPTZ,
  driving_licence_number VARCHAR(40),
  driving_licence_url    TEXT,
  aadhaar_last4          VARCHAR(4),
  rating_avg             NUMERIC(3, 2) NOT NULL DEFAULT 5.00,
  total_ratings          INT NOT NULL DEFAULT 0,
  total_trips            INT NOT NULL DEFAULT 0,
  total_earnings_inr     NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  is_available           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_driver_profiles_kyc ON driver_profiles(kyc_status);

CREATE TRIGGER trg_driver_profiles_updated_at
  BEFORE UPDATE ON driver_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Vehicle Categories & Registered Vehicles (Custom RC Seat Layouts + Goods)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vehicle_categories (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code                 VARCHAR(50) NOT NULL UNIQUE,
  name_en              VARCHAR(100) NOT NULL,
  name_hi              VARCHAR(100) NOT NULL,
  name_mr              VARCHAR(100) NOT NULL,
  category_type        VARCHAR(20) NOT NULL CHECK (category_type IN ('passenger', 'goods')),
  default_seat_count   INT,
  default_seat_layout  JSONB,
  default_capacity_kg  NUMERIC(10, 2),
  default_dimensions_ft JSONB,
  base_rate_per_km_inr NUMERIC(8, 2) NOT NULL,
  is_active            BOOLEAN NOT NULL DEFAULT TRUE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_vehicle_categories_updated_at
  BEFORE UPDATE ON vehicle_categories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS vehicles (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id              UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id            UUID NOT NULL REFERENCES vehicle_categories(id),
  registration_number    VARCHAR(30) NOT NULL UNIQUE,
  make_model             VARCHAR(120) NOT NULL,
  vehicle_type           VARCHAR(20) NOT NULL CHECK (vehicle_type IN ('passenger', 'goods')),
  rc_document_url        TEXT,
  insurance_document_url TEXT,
  permit_fitness_url     TEXT,
  vehicle_photos         JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Custom RC-configured passenger seat layout:
  -- {"rows": 3, "cols": 3, "seats": [{"code":"D","row":0,"col":0,"type":"driver","bookable":false}, ...]}
  rc_seat_layout         JSONB,
  total_passenger_seats  INT,
  max_load_capacity_kg   NUMERIC(10, 2),
  loading_dimensions_ft  JSONB,
  approval_status        VARCHAR(20) NOT NULL DEFAULT 'pending'
                           CHECK (approval_status IN ('pending', 'verified', 'rejected')),
  rejection_reason       TEXT,
  is_active              BOOLEAN NOT NULL DEFAULT TRUE,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_vehicles_driver ON vehicles(driver_id);
CREATE INDEX idx_vehicles_type_approval ON vehicles(vehicle_type, approval_status);

CREATE TRIGGER trg_vehicles_updated_at
  BEFORE UPDATE ON vehicles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Module A: Passenger Trips & Atomic Seat Inventory
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS passenger_trips (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_code               VARCHAR(30) NOT NULL UNIQUE,
  driver_id               UUID NOT NULL REFERENCES users(id),
  vehicle_id              UUID NOT NULL REFERENCES vehicles(id),
  trip_type               VARCHAR(20) NOT NULL DEFAULT 'empty_return'
                            CHECK (trip_type IN ('empty_return', 'partially_loaded', 'normal')),
  status                  VARCHAR(20) NOT NULL DEFAULT 'active'
                            CHECK (status IN ('draft', 'active', 'paused', 'ongoing', 'completed', 'cancelled')),
  origin_city             VARCHAR(100) NOT NULL,
  origin_address          TEXT NOT NULL,
  origin_lat              DOUBLE PRECISION NOT NULL,
  origin_lng              DOUBLE PRECISION NOT NULL,
  origin_point            GEOGRAPHY(POINT, 4326) GENERATED ALWAYS AS (
                            ST_SetSRID(ST_MakePoint(origin_lng, origin_lat), 4326)::geography
                          ) STORED,
  destination_city        VARCHAR(100) NOT NULL,
  destination_address     TEXT NOT NULL,
  destination_lat         DOUBLE PRECISION NOT NULL,
  destination_lng         DOUBLE PRECISION NOT NULL,
  destination_point       GEOGRAPHY(POINT, 4326) GENERATED ALWAYS AS (
                            ST_SetSRID(ST_MakePoint(destination_lng, destination_lat), 4326)::geography
                          ) STORED,
  -- Ordered array: [{"order":1,"city":"Ahmednagar","address":"...","lat":19.0948,"lng":74.7480,"eta_offset_mins":140}]
  intermediate_stops      JSONB NOT NULL DEFAULT '[]'::jsonb,
  route_polyline          TEXT NOT NULL,
  route_geom              GEOGRAPHY(LINESTRING, 4326),
  road_distance_km        NUMERIC(8, 2) NOT NULL,
  estimated_duration_mins INT NOT NULL,
  departure_time          TIMESTAMPTZ NOT NULL,
  seat_layout_snapshot    JSONB NOT NULL,
  total_seats_available   INT NOT NULL CHECK (total_seats_available >= 0),
  booked_seats_count      INT NOT NULL DEFAULT 0 CHECK (booked_seats_count >= 0),
  price_per_seat_inr      NUMERIC(10, 2) NOT NULL CHECK (price_per_seat_inr > 0),
  pickup_drop_flexibility VARCHAR(40) NOT NULL DEFAULT 'corridor_stops'
                            CHECK (pickup_drop_flexibility IN ('exact_stops', 'corridor_stops', 'doorstep_minor_detour')),
  notes                   TEXT,
  live_tracking_enabled   BOOLEAN NOT NULL DEFAULT FALSE,
  started_at              TIMESTAMPTZ,
  completed_at            TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_passenger_trips_status_dep ON passenger_trips(status, departure_time);
CREATE INDEX idx_passenger_trips_driver ON passenger_trips(driver_id);
CREATE INDEX idx_passenger_trips_route ON passenger_trips USING GIST(route_geom);

CREATE TRIGGER trg_passenger_trips_updated_at
  BEFORE UPDATE ON passenger_trips
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS trip_seats (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id      UUID NOT NULL REFERENCES passenger_trips(id) ON DELETE CASCADE,
  seat_code    VARCHAR(16) NOT NULL,
  seat_label   VARCHAR(40) NOT NULL,
  row_index    INT NOT NULL,
  col_index    INT NOT NULL,
  seat_type    VARCHAR(20) NOT NULL CHECK (seat_type IN ('driver', 'window', 'middle', 'aisle', 'front')),
  is_bookable  BOOLEAN NOT NULL DEFAULT TRUE,
  status       VARCHAR(20) NOT NULL DEFAULT 'available'
                 CHECK (status IN ('unavailable', 'available', 'locked', 'booked')),
  locked_by    UUID REFERENCES users(id),
  locked_until TIMESTAMPTZ,
  booking_id   UUID,
  price_inr    NUMERIC(10, 2) NOT NULL,
  UNIQUE (trip_id, seat_code)
);

CREATE INDEX idx_trip_seats_trip_status ON trip_seats(trip_id, status);

-- -----------------------------------------------------------------------------
-- 5. Module B: Goods / Empty-Return Carrier Trips
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS goods_trips (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_code               VARCHAR(30) NOT NULL UNIQUE,
  driver_id               UUID NOT NULL REFERENCES users(id),
  vehicle_id              UUID NOT NULL REFERENCES vehicles(id),
  trip_type               VARCHAR(20) NOT NULL DEFAULT 'empty_return'
                            CHECK (trip_type IN ('empty_return', 'partially_loaded', 'normal')),
  status                  VARCHAR(20) NOT NULL DEFAULT 'active'
                            CHECK (status IN ('draft', 'active', 'paused', 'ongoing', 'completed', 'cancelled')),
  origin_city             VARCHAR(100) NOT NULL,
  origin_address          TEXT NOT NULL,
  origin_lat              DOUBLE PRECISION NOT NULL,
  origin_lng              DOUBLE PRECISION NOT NULL,
  origin_point            GEOGRAPHY(POINT, 4326) GENERATED ALWAYS AS (
                            ST_SetSRID(ST_MakePoint(origin_lng, origin_lat), 4326)::geography
                          ) STORED,
  destination_city        VARCHAR(100) NOT NULL,
  destination_address     TEXT NOT NULL,
  destination_lat         DOUBLE PRECISION NOT NULL,
  destination_lng         DOUBLE PRECISION NOT NULL,
  destination_point       GEOGRAPHY(POINT, 4326) GENERATED ALWAYS AS (
                            ST_SetSRID(ST_MakePoint(destination_lng, destination_lat), 4326)::geography
                          ) STORED,
  intermediate_stops      JSONB NOT NULL DEFAULT '[]'::jsonb,
  route_polyline          TEXT NOT NULL,
  route_geom              GEOGRAPHY(LINESTRING, 4326),
  road_distance_km        NUMERIC(8, 2) NOT NULL,
  estimated_duration_mins INT NOT NULL,
  departure_time          TIMESTAMPTZ NOT NULL,
  max_capacity_kg         NUMERIC(10, 2) NOT NULL CHECK (max_capacity_kg > 0),
  available_capacity_kg   NUMERIC(10, 2) NOT NULL CHECK (available_capacity_kg >= 0 AND available_capacity_kg <= max_capacity_kg),
  loading_dimensions_ft   JSONB NOT NULL,
  price_per_km_inr        NUMERIC(8, 2) NOT NULL CHECK (price_per_km_inr > 0),
  expected_total_fare_inr NUMERIC(10, 2) NOT NULL CHECK (expected_total_fare_inr > 0),
  is_negotiable           BOOLEAN NOT NULL DEFAULT TRUE,
  pickup_drop_flexibility VARCHAR(40) NOT NULL DEFAULT 'corridor_stops',
  notes                   TEXT,
  live_tracking_enabled   BOOLEAN NOT NULL DEFAULT FALSE,
  started_at              TIMESTAMPTZ,
  completed_at            TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_goods_trips_status_dep ON goods_trips(status, departure_time);
CREATE INDEX idx_goods_trips_driver ON goods_trips(driver_id);
CREATE INDEX idx_goods_trips_route ON goods_trips USING GIST(route_geom);

CREATE TRIGGER trg_goods_trips_updated_at
  BEFORE UPDATE ON goods_trips
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. Unified Bookings (Passenger & Goods) + Price Negotiations
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bookings (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code             VARCHAR(32) NOT NULL UNIQUE,
  booking_type             VARCHAR(20) NOT NULL CHECK (booking_type IN ('passenger', 'goods')),
  passenger_trip_id        UUID REFERENCES passenger_trips(id),
  goods_trip_id            UUID REFERENCES goods_trips(id),
  customer_id              UUID NOT NULL REFERENCES users(id),
  driver_id                UUID NOT NULL REFERENCES users(id),
  status                   VARCHAR(20) NOT NULL DEFAULT 'pending'
                             CHECK (status IN ('pending', 'accepted', 'rejected', 'confirmed', 'ongoing', 'completed', 'cancelled')),
  pickup_city              VARCHAR(100) NOT NULL,
  pickup_address           TEXT NOT NULL,
  pickup_lat               DOUBLE PRECISION NOT NULL,
  pickup_lng               DOUBLE PRECISION NOT NULL,
  drop_city                VARCHAR(100) NOT NULL,
  drop_address             TEXT NOT NULL,
  drop_lat                 DOUBLE PRECISION NOT NULL,
  drop_lng                 DOUBLE PRECISION NOT NULL,
  road_distance_km         NUMERIC(8, 2) NOT NULL,
  match_score_pct          NUMERIC(5, 2),
  booked_seat_codes        JSONB NOT NULL DEFAULT '[]'::jsonb,
  goods_category           VARCHAR(80),
  goods_weight_kg          NUMERIC(10, 2),
  goods_dimensions_ft      JSONB,
  goods_photo_urls         JSONB NOT NULL DEFAULT '[]'::jsonb,
  special_instructions     TEXT,
  quoted_fare_inr          NUMERIC(10, 2) NOT NULL,
  agreed_fare_inr          NUMERIC(10, 2) NOT NULL,
  platform_commission_pct  NUMERIC(5, 2) NOT NULL,
  platform_commission_inr  NUMERIC(10, 2) NOT NULL,
  service_charge_inr       NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  driver_payout_inr        NUMERIC(10, 2) NOT NULL,
  total_payable_inr        NUMERIC(10, 2) NOT NULL,
  cancellation_reason      TEXT,
  cancelled_by             UUID REFERENCES users(id),
  cancelled_at             TIMESTAMPTZ,
  refund_amount_inr        NUMERIC(10, 2) DEFAULT 0.00,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_booking_trip_ref CHECK (
    (booking_type = 'passenger' AND passenger_trip_id IS NOT NULL AND goods_trip_id IS NULL) OR
    (booking_type = 'goods' AND goods_trip_id IS NOT NULL AND passenger_trip_id IS NULL)
  )
);

CREATE INDEX idx_bookings_customer ON bookings(customer_id, created_at DESC);
CREATE INDEX idx_bookings_driver ON bookings(driver_id, status);
CREATE INDEX idx_bookings_status ON bookings(status);
CREATE INDEX idx_bookings_code ON bookings(booking_code);

CREATE TRIGGER trg_bookings_updated_at
  BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS goods_negotiations (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id         UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  sender_id          UUID NOT NULL REFERENCES users(id),
  sender_role        VARCHAR(20) NOT NULL CHECK (sender_role IN ('customer', 'driver')),
  offered_amount_inr NUMERIC(10, 2) NOT NULL CHECK (offered_amount_inr > 0),
  message            TEXT,
  status             VARCHAR(20) NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending', 'accepted', 'rejected', 'countered')),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_negotiations_booking ON goods_negotiations(booking_id, created_at ASC);

-- -----------------------------------------------------------------------------
-- 7. Razorpay Payments & Refunds
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id              UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  customer_id             UUID NOT NULL REFERENCES users(id),
  razorpay_order_id       VARCHAR(80) NOT NULL UNIQUE,
  razorpay_payment_id     VARCHAR(80),
  razorpay_signature      TEXT,
  amount_inr              NUMERIC(10, 2) NOT NULL,
  platform_commission_inr NUMERIC(10, 2) NOT NULL,
  driver_payout_inr       NUMERIC(10, 2) NOT NULL,
  currency                VARCHAR(10) NOT NULL DEFAULT 'INR',
  status                  VARCHAR(20) NOT NULL DEFAULT 'created'
                            CHECK (status IN ('created', 'authorized', 'paid', 'failed', 'refund_pending', 'refunded')),
  payment_method          VARCHAR(40),
  refund_id               VARCHAR(80),
  refund_amount_inr       NUMERIC(10, 2),
  refund_status           VARCHAR(30),
  webhook_payload         JSONB,
  paid_at                 TIMESTAMPTZ,
  refunded_at             TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_payments_booking ON payments(booking_id);
CREATE INDEX idx_payments_status ON payments(status);

CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. Live GPS Tracking, Chat, Notifications, Ratings, Complaints
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS live_locations (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  trip_type    VARCHAR(20) NOT NULL CHECK (trip_type IN ('passenger', 'goods')),
  trip_id      UUID NOT NULL,
  lat          DOUBLE PRECISION NOT NULL,
  lng          DOUBLE PRECISION NOT NULL,
  location     GEOGRAPHY(POINT, 4326) GENERATED ALWAYS AS (
                 ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
               ) STORED,
  heading_deg  NUMERIC(5, 2) DEFAULT 0,
  speed_kmph   NUMERIC(6, 2) DEFAULT 0,
  accuracy_m   NUMERIC(6, 2),
  is_sharing   BOOLEAN NOT NULL DEFAULT TRUE,
  recorded_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_live_locations_trip ON live_locations(trip_id, recorded_at DESC);
CREATE INDEX idx_live_locations_driver ON live_locations(driver_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS chat_messages (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id   UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  sender_id    UUID NOT NULL REFERENCES users(id),
  sender_role  VARCHAR(20) NOT NULL CHECK (sender_role IN ('customer', 'driver', 'admin')),
  message      TEXT NOT NULL,
  message_type VARCHAR(20) NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'location', 'system')),
  is_read      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_chat_messages_booking ON chat_messages(booking_id, created_at ASC);

CREATE TABLE IF NOT EXISTS notifications (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title             VARCHAR(180) NOT NULL,
  body              TEXT NOT NULL,
  notification_type VARCHAR(40) NOT NULL,
  reference_type    VARCHAR(40),
  reference_id      UUID,
  is_read           BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_user_read ON notifications(user_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS ratings_reviews (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id  UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES users(id),
  reviewee_id UUID NOT NULL REFERENCES users(id),
  rating      INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS complaints (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id      UUID REFERENCES bookings(id),
  reporter_id     UUID NOT NULL REFERENCES users(id),
  against_user_id UUID REFERENCES users(id),
  subject         VARCHAR(180) NOT NULL,
  description     TEXT NOT NULL,
  status          VARCHAR(20) NOT NULL DEFAULT 'open'
                    CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  admin_notes     TEXT,
  resolved_by     UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_complaints_updated_at
  BEFORE UPDATE ON complaints
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 9. Commission Rules, App Settings & Admin Audit Logs
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS commission_rules (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_type            VARCHAR(20) NOT NULL UNIQUE CHECK (service_type IN ('passenger', 'goods')),
  commission_pct          NUMERIC(5, 2) NOT NULL CHECK (commission_pct >= 0 AND commission_pct <= 50),
  min_commission_inr      NUMERIC(8, 2) NOT NULL DEFAULT 10.00,
  service_charge_inr      NUMERIC(8, 2) NOT NULL DEFAULT 15.00,
  cancellation_fee_pct    NUMERIC(5, 2) NOT NULL DEFAULT 15.00,
  free_cancel_before_mins INT NOT NULL DEFAULT 120,
  is_active               BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by              UUID REFERENCES users(id),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_settings (
  key         VARCHAR(80) PRIMARY KEY,
  value       JSONB NOT NULL,
  description TEXT,
  updated_by  UUID REFERENCES users(id),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id       UUID NOT NULL REFERENCES users(id),
  action         VARCHAR(100) NOT NULL,
  entity_type    VARCHAR(60) NOT NULL,
  entity_id      VARCHAR(80),
  previous_value JSONB,
  new_value      JSONB,
  ip_address     VARCHAR(64),
  user_agent     TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_admin ON admin_audit_logs(admin_id, created_at DESC);
CREATE INDEX idx_audit_logs_entity ON admin_audit_logs(entity_type, entity_id);

COMMIT;
