-- =============================================================================
-- Smart Return Ride (SRR) - Realistic Maharashtra Corridor Seed Data
-- Migration: 002_seed_data.sql
-- Routes:
--   1. Pune -> Ahmednagar -> Chhatrapati Sambhajinagar -> Jalna (Passenger + Goods)
--   2. Pune -> Lonavala -> Navi Mumbai -> Mumbai (Passenger + Goods)
--   3. Pune -> Chakan -> Sangamner -> Nashik (Passenger + Goods)
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Seed Users (Admin, Drivers, Customers)
-- Note: Password hash below is bcrypt placeholder for local dev only; backend
--       also supports seeding/resetting via ADMIN_SEED_PASSWORD env var.
-- -----------------------------------------------------------------------------
INSERT INTO users (id, role, full_name, phone, email, password_hash, preferred_language)
VALUES
  ('00000000-0000-4000-8000-000000000001', 'admin',    'Platform Super Admin',   NULL,           'admin@smartreturnride.in', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'en'),
  ('00000000-0000-4000-8000-000000000101', 'driver',   'Rajesh Deshmukh',        '+919822001101', 'rajesh.driver@example.in', NULL, 'mr'),
  ('00000000-0000-4000-8000-000000000102', 'driver',   'Santosh Patil',          '+919822001102', 'santosh.driver@example.in', NULL, 'mr'),
  ('00000000-0000-4000-8000-000000000103', 'driver',   'Vikram Shinde',          '+919822001103', 'vikram.driver@example.in', NULL, 'hi'),
  ('00000000-0000-4000-8000-000000000104', 'driver',   'Mahesh Kulkarni',        '+919822001104', 'mahesh.driver@example.in', NULL, 'mr'),
  ('00000000-0000-4000-8000-000000000201', 'customer', 'Aarav Joshi',            '+919823002201', 'aarav.joshi@example.in', NULL, 'en'),
  ('00000000-0000-4000-8000-000000000202', 'customer', 'Priya Pawar',            '+919823002202', 'priya.pawar@example.in', NULL, 'mr'),
  ('00000000-0000-4000-8000-000000000203', 'customer', 'Rohan traders Pvt Ltd',  '+919823002203', 'dispatch@rohantraders.in', NULL, 'hi')
ON CONFLICT (id) DO NOTHING;

-- Saved Addresses
INSERT INTO saved_addresses (id, user_id, label, address_text, city, state, lat, lng)
VALUES
  ('00000000-0000-4000-8100-000000000001', '00000000-0000-4000-8000-000000000201', 'Home', 'Kothrud Stand, Paud Road, Pune', 'Pune', 'Maharashtra', 18.5074, 73.8077),
  ('00000000-0000-4000-8100-000000000002', '00000000-0000-4000-8000-000000000201', 'Office', 'CIDCO N-5, Chhatrapati Sambhajinagar', 'Chhatrapati Sambhajinagar', 'Maharashtra', 19.8762, 75.3433),
  ('00000000-0000-4000-8100-000000000003', '00000000-0000-4000-8000-000000000203', 'Warehouse', 'Market Yard MIDC, Ahmednagar', 'Ahmednagar', 'Maharashtra', 19.0948, 74.7480)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. Driver Profiles
-- -----------------------------------------------------------------------------
INSERT INTO driver_profiles (id, user_id, kyc_status, verified_by, verified_at, driving_licence_number, driving_licence_url, aadhaar_last4, rating_avg, total_ratings, total_trips, total_earnings_inr, is_available)
VALUES
  ('00000000-0000-4000-8200-000000000101', '00000000-0000-4000-8000-000000000101', 'verified', '00000000-0000-4000-8000-000000000001', NOW(), 'MH12 20190045120', 'https://cdn.smartreturnride.in/kyc/dl_rajesh.pdf', '4821', 4.85, 42, 48, 84500.00, TRUE),
  ('00000000-0000-4000-8200-000000000102', '00000000-0000-4000-8000-000000000102', 'verified', '00000000-0000-4000-8000-000000000001', NOW(), 'MH14 20200078111', 'https://cdn.smartreturnride.in/kyc/dl_santosh.pdf', '7749', 4.72, 29, 31, 61200.00, TRUE),
  ('00000000-0000-4000-8200-000000000103', '00000000-0000-4000-8000-000000000103', 'verified', '00000000-0000-4000-8000-000000000001', NOW(), 'MH20 20180033902', 'https://cdn.smartreturnride.in/kyc/dl_vikram.pdf', '3310', 4.90, 64, 70, 148000.00, TRUE),
  ('00000000-0000-4000-8200-000000000104', '00000000-0000-4000-8000-000000000104', 'pending',  NULL, NULL, 'MH15 20220091845', 'https://cdn.smartreturnride.in/kyc/dl_mahesh.pdf', '9012', 5.00, 0, 0, 0.00, FALSE)
ON CONFLICT (user_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. Vehicle Categories (Passenger 4-Seater, 7-Seater + Goods Carriers)
-- -----------------------------------------------------------------------------
INSERT INTO vehicle_categories (id, code, name_en, name_hi, name_mr, category_type, default_seat_count, default_seat_layout, default_capacity_kg, default_dimensions_ft, base_rate_per_km_inr)
VALUES
  (
    '00000000-0000-4000-8300-000000000001',
    'sedan_4',
    '4-Seater Sedan (Dzire / Etios)',
    '4-सीटर सेडान (डिज़ायर / इटियोस)',
    '4-सीटर सेडान (डिझायर / इटिओस)',
    'passenger',
    4,
    '{
      "layout_name": "4-Seater Standard RC",
      "rows": 2,
      "cols": 3,
      "seats": [
        {"code":"D",  "label":"Driver",       "row":0, "col":0, "type":"driver", "bookable":false},
        {"code":"F1", "label":"Front Window", "row":0, "col":2, "type":"front",  "bookable":true},
        {"code":"R1", "label":"Rear Left",    "row":1, "col":0, "type":"window", "bookable":true},
        {"code":"R2", "label":"Rear Middle",  "row":1, "col":1, "type":"middle", "bookable":true},
        {"code":"R3", "label":"Rear Right",   "row":1, "col":2, "type":"window", "bookable":true}
      ]
    }'::jsonb,
    NULL, NULL, 2.50
  ),
  (
    '00000000-0000-4000-8300-000000000002',
    'suv_7',
    '7-Seater SUV / MUV (Innova / Ertiga)',
    '7-सीटर एसयूवी (इनोवा / अर्टिगा)',
    '7-सीटर एसयूव्ही (इनोव्हा / अर्टिगा)',
    'passenger',
    6,
    '{
      "layout_name": "7-Seater SUV RC (6 Passenger + Driver)",
      "rows": 3,
      "cols": 3,
      "seats": [
        {"code":"D",  "label":"Driver",        "row":0, "col":0, "type":"driver", "bookable":false},
        {"code":"F1", "label":"Front Co-Pass", "row":0, "col":2, "type":"front",  "bookable":true},
        {"code":"M1", "label":"Middle Left",   "row":1, "col":0, "type":"window", "bookable":true},
        {"code":"M2", "label":"Middle Center", "row":1, "col":1, "type":"middle", "bookable":true},
        {"code":"M3", "label":"Middle Right",  "row":1, "col":2, "type":"window", "bookable":true},
        {"code":"R1", "label":"Rear Left",     "row":2, "col":0, "type":"window", "bookable":true},
        {"code":"R2", "label":"Rear Right",    "row":2, "col":2, "type":"window", "bookable":true}
      ]
    }'::jsonb,
    NULL, NULL, 2.80
  ),
  (
    '00000000-0000-4000-8300-000000000003',
    'tata_ace',
    'Tata Ace (Chota Hathi)',
    'टाटा एस (छोटा हाथी)',
    'टाटा एस (छोटा हत्ती)',
    'goods',
    NULL, NULL, 750.00,
    '{"length":7.2,"width":4.8,"height":4.5}'::jsonb,
    18.00
  ),
  (
    '00000000-0000-4000-8300-000000000004',
    'bolero_pickup',
    'Mahindra Bolero Pickup',
    'महिंद्रा बोलेरो पिकअप',
    'महिंद्रा बोलेरो पिकअप',
    'goods',
    NULL, NULL, 1500.00,
    '{"length":8.2,"width":5.5,"height":5.0}'::jsonb,
    24.00
  ),
  (
    '00000000-0000-4000-8300-000000000005',
    'pickup_truck',
    'Pickup Truck (Isuzu / Yodha)',
    'पिकअप ट्रक',
    'पिकअप ट्रक',
    'goods',
    NULL, NULL, 2000.00,
    '{"length":9.0,"width":5.8,"height":5.5}'::jsonb,
    28.00
  ),
  (
    '00000000-0000-4000-8300-000000000006',
    'scv',
    'SCV Cargo Carrier',
    'एस.सी.वी. मालवाहक',
    'एस.सी.व्ही. मालवाहू',
    'goods',
    NULL, NULL, 2500.00,
    '{"length":10.0,"width":6.0,"height":6.0}'::jsonb,
    32.00
  ),
  (
    '00000000-0000-4000-8300-000000000007',
    'medium_truck',
    'Medium Truck (14 ft Eicher)',
    'मध्यम ट्रक (14 फीट)',
    'मध्यम ट्रक (14 फूट)',
    'goods',
    NULL, NULL, 4500.00,
    '{"length":14.0,"width":6.5,"height":6.5}'::jsonb,
    42.00
  ),
  (
    '00000000-0000-4000-8300-000000000008',
    'heavy_truck',
    'Heavy Commercial Truck (10-Wheeler)',
    'भारी वाणिज्यिक ट्रक',
    'जड व्यावसायिक ट्रक',
    'goods',
    NULL, NULL, 16000.00,
    '{"length":22.0,"width":7.5,"height":7.5}'::jsonb,
    68.00
  )
ON CONFLICT (code) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 4. Registered Vehicles (Custom RC Layouts + Goods Carriers)
-- -----------------------------------------------------------------------------
INSERT INTO vehicles (id, driver_id, category_id, registration_number, make_model, vehicle_type, rc_document_url, insurance_document_url, permit_fitness_url, vehicle_photos, rc_seat_layout, total_passenger_seats, max_load_capacity_kg, loading_dimensions_ft, approval_status)
VALUES
  (
    '00000000-0000-4000-8400-000000000001',
    '00000000-0000-4000-8000-000000000101',
    '00000000-0000-4000-8300-000000000002',
    'MH12TR4821',
    'Toyota Innova Crysta (7-Seater RC)',
    'passenger',
    'https://cdn.smartreturnride.in/vehicles/rc_mh12tr4821.pdf',
    'https://cdn.smartreturnride.in/vehicles/ins_mh12tr4821.pdf',
    'https://cdn.smartreturnride.in/vehicles/permit_mh12tr4821.pdf',
    '["https://cdn.smartreturnride.in/vehicles/innova_front.jpg"]'::jsonb,
    '{
      "layout_name": "Innova Captain+Bench 7-Seater RC",
      "rows": 3,
      "cols": 3,
      "seats": [
        {"code":"D",  "label":"Driver",        "row":0, "col":0, "type":"driver", "bookable":false},
        {"code":"F1", "label":"Front Window",  "row":0, "col":2, "type":"front",  "bookable":true},
        {"code":"M1", "label":"Middle Left",   "row":1, "col":0, "type":"window", "bookable":true},
        {"code":"M2", "label":"Middle Right",  "row":1, "col":2, "type":"window", "bookable":true},
        {"code":"R1", "label":"Rear Left",     "row":2, "col":0, "type":"window", "bookable":true},
        {"code":"R2", "label":"Rear Center",   "row":2, "col":1, "type":"middle", "bookable":true},
        {"code":"R3", "label":"Rear Right",    "row":2, "col":2, "type":"window", "bookable":true}
      ]
    }'::jsonb,
    6, NULL, NULL, 'verified'
  ),
  (
    '00000000-0000-4000-8400-000000000002',
    '00000000-0000-4000-8000-000000000102',
    '00000000-0000-4000-8300-000000000001',
    'MH14GT7749',
    'Maruti Suzuki Dzire Tour S (4-Seater RC)',
    'passenger',
    'https://cdn.smartreturnride.in/vehicles/rc_mh14gt7749.pdf',
    'https://cdn.smartreturnride.in/vehicles/ins_mh14gt7749.pdf',
    'https://cdn.smartreturnride.in/vehicles/permit_mh14gt7749.pdf',
    '["https://cdn.smartreturnride.in/vehicles/dzire_front.jpg"]'::jsonb,
    '{
      "layout_name": "4-Seater Sedan RC",
      "rows": 2,
      "cols": 3,
      "seats": [
        {"code":"D",  "label":"Driver",       "row":0, "col":0, "type":"driver", "bookable":false},
        {"code":"F1", "label":"Front Window", "row":0, "col":2, "type":"front",  "bookable":true},
        {"code":"R1", "label":"Rear Left",    "row":1, "col":0, "type":"window", "bookable":true},
        {"code":"R2", "label":"Rear Middle",  "row":1, "col":1, "type":"middle", "bookable":true},
        {"code":"R3", "label":"Rear Right",   "row":1, "col":2, "type":"window", "bookable":true}
      ]
    }'::jsonb,
    4, NULL, NULL, 'verified'
  ),
  (
    '00000000-0000-4000-8400-000000000003',
    '00000000-0000-4000-8000-000000000103',
    '00000000-0000-4000-8300-000000000004',
    'MH20EL3310',
    'Mahindra Bolero Pik-Up ExtraLong',
    'goods',
    'https://cdn.smartreturnride.in/vehicles/rc_mh20el3310.pdf',
    'https://cdn.smartreturnride.in/vehicles/ins_mh20el3310.pdf',
    'https://cdn.smartreturnride.in/vehicles/permit_mh20el3310.pdf',
    '["https://cdn.smartreturnride.in/vehicles/bolero_pickup.jpg"]'::jsonb,
    NULL, NULL, 1500.00, '{"length":8.2,"width":5.5,"height":5.0}'::jsonb, 'verified'
  ),
  (
    '00000000-0000-4000-8400-000000000004',
    '00000000-0000-4000-8000-000000000103',
    '00000000-0000-4000-8300-000000000003',
    'MH12KP9104',
    'Tata Ace Gold HT',
    'goods',
    'https://cdn.smartreturnride.in/vehicles/rc_mh12kp9104.pdf',
    'https://cdn.smartreturnride.in/vehicles/ins_mh12kp9104.pdf',
    'https://cdn.smartreturnride.in/vehicles/permit_mh12kp9104.pdf',
    '["https://cdn.smartreturnride.in/vehicles/tata_ace.jpg"]'::jsonb,
    NULL, NULL, 750.00, '{"length":7.2,"width":4.8,"height":4.5}'::jsonb, 'verified'
  )
ON CONFLICT (registration_number) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 5. Passenger Trips (Pune->Ahmednagar->Sambhajinagar->Jalna, Pune->Mumbai, Pune->Nashik)
-- -----------------------------------------------------------------------------
INSERT INTO passenger_trips (
  id, trip_code, driver_id, vehicle_id, trip_type, status,
  origin_city, origin_address, origin_lat, origin_lng,
  destination_city, destination_address, destination_lat, destination_lng,
  intermediate_stops, route_polyline, route_geom, road_distance_km, estimated_duration_mins,
  departure_time, seat_layout_snapshot, total_seats_available, booked_seats_count,
  price_per_seat_inr, pickup_drop_flexibility, notes
)
VALUES
  (
    '00000000-0000-4000-8500-000000000001',
    'PTR-2026-1001',
    '00000000-0000-4000-8000-000000000101',
    '00000000-0000-4000-8400-000000000001',
    'empty_return',
    'active',
    'Pune', 'Wagholi Bypass Highway Chowk, Pune', 18.5808, 73.9787,
    'Jalna', 'Jalna Bus Stand, NH-753A, Jalna', 19.8347, 75.8816,
    '[
      {"order":1,"city":"Ahmednagar","address":"Maliwada Bus Stand, Ahmednagar","lat":19.0948,"lng":74.7480,"eta_offset_mins":145},
      {"order":2,"city":"Chhatrapati Sambhajinagar","address":"Baba Petrol Pump Chowk, Sambhajinagar","lat":19.8762,"lng":75.3433,"eta_offset_mins":265}
    ]'::jsonb,
    'o~tpB{_`bM}h^skD_l~@}aCnfHskB',
    ST_GeogFromText('SRID=4326;LINESTRING(73.9787 18.5808, 74.7480 19.0948, 75.3433 19.8762, 75.8816 19.8347)'),
    296.40, 340,
    NOW() + INTERVAL '4 hours',
    '{
      "layout_name": "Innova Captain+Bench 7-Seater RC",
      "rows": 3,
      "cols": 3,
      "seats": [
        {"code":"D",  "label":"Driver",        "row":0, "col":0, "type":"driver", "bookable":false},
        {"code":"F1", "label":"Front Window",  "row":0, "col":2, "type":"front",  "bookable":true},
        {"code":"M1", "label":"Middle Left",   "row":1, "col":0, "type":"window", "bookable":true},
        {"code":"M2", "label":"Middle Right",  "row":1, "col":2, "type":"window", "bookable":true},
        {"code":"R1", "label":"Rear Left",     "row":2, "col":0, "type":"window", "bookable":true},
        {"code":"R2", "label":"Rear Center",   "row":2, "col":1, "type":"middle", "bookable":true},
        {"code":"R3", "label":"Rear Right",    "row":2, "col":2, "type":"window", "bookable":true}
      ]
    }'::jsonb,
    6, 0, 550.00, 'corridor_stops',
    'AC Innova Crysta returning empty from Pune to Jalna via Ahmednagar and Chhatrapati Sambhajinagar.'
  ),
  (
    '00000000-0000-4000-8500-000000000002',
    'PTR-2026-1002',
    '00000000-0000-4000-8000-000000000102',
    '00000000-0000-4000-8400-000000000002',
    'empty_return',
    'active',
    'Pune', 'Wakad Hinjewadi Flyover, Pune', 18.5987, 73.7625,
    'Mumbai', 'Dadar TT Circle, Mumbai', 19.0176, 72.8432,
    '[
      {"order":1,"city":"Lonavala","address":"Lonavala Expressway Exit","lat":18.7557,"lng":73.4091,"eta_offset_mins":60},
      {"order":2,"city":"Navi Mumbai","address":"Vashi Plaza, Navi Mumbai","lat":19.0745,"lng":72.9978,"eta_offset_mins":135}
    ]'::jsonb,
    'woupBc_vaMkzWnj^k`QfpX',
    ST_GeogFromText('SRID=4326;LINESTRING(73.7625 18.5987, 73.4091 18.7557, 72.9978 19.0745, 72.8432 19.0176)'),
    149.20, 175,
    NOW() + INTERVAL '3 hours',
    '{
      "layout_name": "4-Seater Sedan RC",
      "rows": 2,
      "cols": 3,
      "seats": [
        {"code":"D",  "label":"Driver",       "row":0, "col":0, "type":"driver", "bookable":false},
        {"code":"F1", "label":"Front Window", "row":0, "col":2, "type":"front",  "bookable":true},
        {"code":"R1", "label":"Rear Left",    "row":1, "col":0, "type":"window", "bookable":true},
        {"code":"R2", "label":"Rear Middle",  "row":1, "col":1, "type":"middle", "bookable":true},
        {"code":"R3", "label":"Rear Right",   "row":1, "col":2, "type":"window", "bookable":true}
      ]
    }'::jsonb,
    4, 0, 420.00, 'corridor_stops',
    'Expressway return cab from Pune to Dadar Mumbai.'
  ),
  (
    '00000000-0000-4000-8500-000000000003',
    'PTR-2026-1003',
    '00000000-0000-4000-8000-000000000102',
    '00000000-0000-4000-8400-000000000002',
    'normal',
    'active',
    'Pune', 'Nashik Phata, Kasarwadi, Pune', 18.6075, 73.8226,
    'Nashik', 'Dwarka Circle, Nashik', 19.9975, 73.7898,
    '[
      {"order":1,"city":"Chakan","address":"Chakan Chowk, NH-60","lat":18.7606,"lng":73.8636,"eta_offset_mins":40},
      {"order":2,"city":"Sangamner","address":"Sangamner Bypass","lat":19.5761,"lng":74.2070,"eta_offset_mins":165}
    ]'::jsonb,
    's}upBslbbM_j[sa@ku~@p`P',
    ST_GeogFromText('SRID=4326;LINESTRING(73.8226 18.6075, 73.8636 18.7606, 74.2070 19.5761, 73.7898 19.9975)'),
    211.50, 270,
    NOW() + INTERVAL '6 hours',
    '{
      "layout_name": "4-Seater Sedan RC",
      "rows": 2,
      "cols": 3,
      "seats": [
        {"code":"D",  "label":"Driver",       "row":0, "col":0, "type":"driver", "bookable":false},
        {"code":"F1", "label":"Front Window", "row":0, "col":2, "type":"front",  "bookable":true},
        {"code":"R1", "label":"Rear Left",    "row":1, "col":0, "type":"window", "bookable":true},
        {"code":"R2", "label":"Rear Middle",  "row":1, "col":1, "type":"middle", "bookable":true},
        {"code":"R3", "label":"Rear Right",   "row":1, "col":2, "type":"window", "bookable":true}
      ]
    }'::jsonb,
    4, 0, 480.00, 'exact_stops',
    'NH-60 Pune to Nashik via Chakan and Sangamner.'
  )
ON CONFLICT (trip_code) DO NOTHING;

-- Trip Seats for PTR-2026-1001 (6 passenger seats)
INSERT INTO trip_seats (trip_id, seat_code, seat_label, row_index, col_index, seat_type, is_bookable, status, price_inr)
VALUES
  ('00000000-0000-4000-8500-000000000001', 'D',  'Driver',       0, 0, 'driver', FALSE, 'unavailable', 0),
  ('00000000-0000-4000-8500-000000000001', 'F1', 'Front Window', 0, 2, 'front',  TRUE,  'available',   550.00),
  ('00000000-0000-4000-8500-000000000001', 'M1', 'Middle Left',  1, 0, 'window', TRUE,  'available',   550.00),
  ('00000000-0000-4000-8500-000000000001', 'M2', 'Middle Right', 1, 2, 'window', TRUE,  'available',   550.00),
  ('00000000-0000-4000-8500-000000000001', 'R1', 'Rear Left',    2, 0, 'window', TRUE,  'available',   500.00),
  ('00000000-0000-4000-8500-000000000001', 'R2', 'Rear Center',  2, 1, 'middle', TRUE,  'available',   480.00),
  ('00000000-0000-4000-8500-000000000001', 'R3', 'Rear Right',   2, 2, 'window', TRUE,  'available',   500.00)
ON CONFLICT (trip_id, seat_code) DO NOTHING;

-- Trip Seats for PTR-2026-1002 (4 passenger seats)
INSERT INTO trip_seats (trip_id, seat_code, seat_label, row_index, col_index, seat_type, is_bookable, status, price_inr)
VALUES
  ('00000000-0000-4000-8500-000000000002', 'D',  'Driver',       0, 0, 'driver', FALSE, 'unavailable', 0),
  ('00000000-0000-4000-8500-000000000002', 'F1', 'Front Window', 0, 2, 'front',  TRUE,  'available',   420.00),
  ('00000000-0000-4000-8500-000000000002', 'R1', 'Rear Left',    1, 0, 'window', TRUE,  'available',   420.00),
  ('00000000-0000-4000-8500-000000000002', 'R2', 'Rear Middle',  1, 1, 'middle', TRUE,  'available',   380.00),
  ('00000000-0000-4000-8500-000000000002', 'R3', 'Rear Right',   1, 2, 'window', TRUE,  'available',   420.00)
ON CONFLICT (trip_id, seat_code) DO NOTHING;

-- Trip Seats for PTR-2026-1003 (4 passenger seats)
INSERT INTO trip_seats (trip_id, seat_code, seat_label, row_index, col_index, seat_type, is_bookable, status, price_inr)
VALUES
  ('00000000-0000-4000-8500-000000000003', 'D',  'Driver',       0, 0, 'driver', FALSE, 'unavailable', 0),
  ('00000000-0000-4000-8500-000000000003', 'F1', 'Front Window', 0, 2, 'front',  TRUE,  'available',   480.00),
  ('00000000-0000-4000-8500-000000000003', 'R1', 'Rear Left',    1, 0, 'window', TRUE,  'available',   480.00),
  ('00000000-0000-4000-8500-000000000003', 'R2', 'Rear Middle',  1, 1, 'middle', TRUE,  'available',   440.00),
  ('00000000-0000-4000-8500-000000000003', 'R3', 'Rear Right',   1, 2, 'window', TRUE,  'available',   480.00)
ON CONFLICT (trip_id, seat_code) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 6. Goods Trips (Empty Return & Partially Loaded)
-- -----------------------------------------------------------------------------
INSERT INTO goods_trips (
  id, trip_code, driver_id, vehicle_id, trip_type, status,
  origin_city, origin_address, origin_lat, origin_lng,
  destination_city, destination_address, destination_lat, destination_lng,
  intermediate_stops, route_polyline, route_geom, road_distance_km, estimated_duration_mins,
  departure_time, max_capacity_kg, available_capacity_kg, loading_dimensions_ft,
  price_per_km_inr, expected_total_fare_inr, is_negotiable, pickup_drop_flexibility, notes
)
VALUES
  (
    '00000000-0000-4000-8600-000000000001',
    'GTR-2026-2001',
    '00000000-0000-4000-8000-000000000103',
    '00000000-0000-4000-8400-000000000003',
    'empty_return',
    'active',
    'Pune', 'Market Yard Gultekdi, Pune', 18.4905, 73.8732,
    'Jalna', 'MIDC Phase 2, Jalna', 19.8347, 75.8816,
    '[
      {"order":1,"city":"Ahmednagar","address":"MIDC Supa / Ahmednagar Bypass","lat":19.0948,"lng":74.7480,"eta_offset_mins":160},
      {"order":2,"city":"Chhatrapati Sambhajinagar","address":"Waluj MIDC, Sambhajinagar","lat":19.8458,"lng":75.2369,"eta_offset_mins":290}
    ]'::jsonb,
    'o~tpB{_`bM}h^skD_l~@}aCnfHskB',
    ST_GeogFromText('SRID=4326;LINESTRING(73.8732 18.4905, 74.7480 19.0948, 75.2369 19.8458, 75.8816 19.8347)'),
    298.00, 380,
    NOW() + INTERVAL '5 hours',
    1500.00, 1500.00,
    '{"length":8.2,"width":5.5,"height":5.0}'::jsonb,
    22.00, 6556.00, TRUE, 'corridor_stops',
    'Bolero Pickup empty return from Pune Market Yard to Jalna MIDC; tarpaulin cover available.'
  ),
  (
    '00000000-0000-4000-8600-000000000002',
    'GTR-2026-2002',
    '00000000-0000-4000-8000-000000000103',
    '00000000-0000-4000-8400-000000000004',
    'partially_loaded',
    'active',
    'Pune', 'Bhosari MIDC, Pune', 18.6279, 73.8415,
    'Mumbai', 'Bhiwandi Logistics Hub, Mumbai MMR', 19.2813, 73.0483,
    '[
      {"order":1,"city":"Lonavala","address":"Lonavala Industrial Exit","lat":18.7557,"lng":73.4091,"eta_offset_mins":70},
      {"order":2,"city":"Navi Mumbai","address":"APMC Market Vashi","lat":19.0745,"lng":72.9978,"eta_offset_mins":150}
    ]'::jsonb,
    'woupBc_vaMkzWnj^k`QfpX',
    ST_GeogFromText('SRID=4326;LINESTRING(73.8415 18.6279, 73.4091 18.7557, 72.9978 19.0745, 73.0483 19.2813)'),
    158.00, 210,
    NOW() + INTERVAL '4 hours',
    750.00, 450.00,
    '{"length":7.2,"width":4.8,"height":4.5}'::jsonb,
    18.00, 2844.00, TRUE, 'corridor_stops',
    'Tata Ace partially loaded (300 kg occupied, 450 kg space free) heading Bhosari -> Vashi -> Bhiwandi.'
  )
ON CONFLICT (trip_code) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 7. Commission Rules & App Settings
-- -----------------------------------------------------------------------------
INSERT INTO commission_rules (id, service_type, commission_pct, min_commission_inr, service_charge_inr, cancellation_fee_pct, free_cancel_before_mins, is_active, updated_by)
VALUES
  ('00000000-0000-4000-8700-000000000001', 'passenger', 10.00, 15.00, 10.00, 15.00, 120, TRUE, '00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8700-000000000002', 'goods',     8.00,  50.00, 25.00, 10.00, 180, TRUE, '00000000-0000-4000-8000-000000000001')
ON CONFLICT (service_type) DO NOTHING;

INSERT INTO app_settings (key, value, description, updated_by)
VALUES
  ('route_matching_config', '{"max_deviation_km": 20, "min_overlap_pct": 40, "seat_lock_ttl_seconds": 300}'::jsonb, 'Smart Route Matching Engine thresholds & seat lock TTL', '00000000-0000-4000-8000-000000000001'),
  ('supported_languages', '["en", "hi", "mr"]'::jsonb, 'Enabled app localization languages', '00000000-0000-4000-8000-000000000001'),
  ('app_versions', '{"customer_android":{"min":"1.0.0","latest":"1.0.0"},"driver_android":{"min":"1.0.0","latest":"1.0.0"}}'::jsonb, 'Minimum & latest mobile app versions', '00000000-0000-4000-8000-000000000001'),
  ('support_info', '{"phone":"+91-20-4000-1122","email":"support@smartreturnride.in","hours":"07:00-23:00 IST"}'::jsonb, 'Customer and driver support contact metadata', '00000000-0000-4000-8000-000000000001'),
  ('legal_urls', '{"terms":"https://smartreturnride.in/terms","privacy":"https://smartreturnride.in/privacy"}'::jsonb, 'Terms & Conditions and Privacy Policy URLs', '00000000-0000-4000-8000-000000000001')
ON CONFLICT (key) DO NOTHING;

COMMIT;
