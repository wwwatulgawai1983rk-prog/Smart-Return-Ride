"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.repo = void 0;
const uuid_1 = require("uuid");
const database_1 = require("../config/database");
const env_1 = require("../config/env");
const http_1 = require("../common/http");
const inMemoryStore_1 = require("./inMemoryStore");
class DataRepository {
    memory = (0, inMemoryStore_1.createInitialMemoryState)();
    useMemory = env_1.ENV.NODE_ENV === 'test' || env_1.ENV.USE_IN_MEMORY_DB;
    initialized = false;
    async init() {
        if (this.initialized)
            return this.useMemory ? 'memory' : 'postgres';
        if (this.useMemory) {
            this.initialized = true;
            return 'memory';
        }
        const ok = await (0, database_1.testConnection)();
        if (!ok) {
            if (env_1.ENV.NODE_ENV === 'production') {
                throw new Error('PostgreSQL connection failed in production environment');
            }
            console.warn('[Repo] PostgreSQL unreachable in development — using seeded in-memory store');
            this.useMemory = true;
        }
        else {
            await (0, database_1.runAutoMigrations)();
        }
        this.initialized = true;
        return this.useMemory ? 'memory' : 'postgres';
    }
    isMemoryMode() {
        return this.useMemory;
    }
    resetMemory() {
        this.memory = (0, inMemoryStore_1.createInitialMemoryState)();
    }
    // ── Users & Auth ─────────────────────────────────────────
    async findUserById(id) {
        if (this.useMemory) {
            return this.memory.users.find(u => u.id === id) ?? null;
        }
        const res = await (0, database_1.query)('SELECT * FROM users WHERE id = $1 LIMIT 1', [id]);
        return res.rows[0] ?? null;
    }
    async findUserByEmail(email) {
        if (this.useMemory) {
            return this.memory.users.find(u => u.email?.toLowerCase() === email.toLowerCase()) ?? null;
        }
        const res = await (0, database_1.query)('SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1', [email]);
        return res.rows[0] ?? null;
    }
    async findUserByEmailAndRole(email, role) {
        if (this.useMemory) {
            return this.memory.users.find(u => u.email?.toLowerCase() === email.toLowerCase() && u.role === role) ?? null;
        }
        const res = await (0, database_1.query)('SELECT * FROM users WHERE LOWER(email) = LOWER($1) AND role = $2 LIMIT 1', [email, role]);
        return res.rows[0] ?? null;
    }
    async findUserByPhoneAndRole(phone, role) {
        if (this.useMemory) {
            return this.memory.users.find(u => u.phone === phone && u.role === role) ?? null;
        }
        const res = await (0, database_1.query)('SELECT * FROM users WHERE phone = $1 AND role = $2 LIMIT 1', [phone, role]);
        return res.rows[0] ?? null;
    }
    async findUserByPhoneAny(phone) {
        if (this.useMemory) {
            return this.memory.users.find(u => u.phone === phone) ?? null;
        }
        const res = await (0, database_1.query)('SELECT * FROM users WHERE phone = $1 LIMIT 1', [phone]);
        return res.rows[0] ?? null;
    }
    async findAdminByEmail(email) {
        const normalized = email.trim().toLowerCase();
        if (this.useMemory) {
            return (this.memory.users.find(u => u.role === 'admin' && u.email?.toLowerCase() === normalized) ?? null);
        }
        const res = await (0, database_1.query)("SELECT * FROM users WHERE role = 'admin' AND LOWER(email) = $1 LIMIT 1", [normalized]);
        return res.rows[0] ?? null;
    }
    async createUser(input) {
        const now = new Date().toISOString();
        if (this.useMemory) {
            const user = {
                id: (0, uuid_1.v4)(),
                role: input.role,
                full_name: input.full_name,
                phone: input.phone ?? null,
                email: input.email ?? null,
                password_hash: input.password_hash ?? null,
                avatar_url: null,
                preferred_language: input.preferred_language ?? 'en',
                is_blocked: false,
                block_reason: null,
                fcm_token: null,
                last_login_at: now,
                created_at: now,
                updated_at: now,
            };
            this.memory.users.push(user);
            if (input.role === 'driver') {
                this.memory.driverProfiles.push({
                    id: (0, uuid_1.v4)(),
                    user_id: user.id,
                    kyc_status: 'pending',
                    kyc_rejection_reason: null,
                    verified_by: null,
                    verified_at: null,
                    driving_licence_number: null,
                    driving_licence_url: null,
                    aadhaar_last4: null,
                    rating_avg: 5.0,
                    total_ratings: 0,
                    total_trips: 0,
                    total_earnings_inr: 0,
                    is_available: true,
                    created_at: now,
                    updated_at: now,
                });
            }
            return user;
        }
        return (0, database_1.withTransaction)(async (client) => {
            const res = await client.query(`INSERT INTO users (role, full_name, phone, email, password_hash, preferred_language, last_login_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW())
         RETURNING *`, [
                input.role,
                input.full_name,
                input.phone ?? null,
                input.email ?? null,
                input.password_hash ?? null,
                input.preferred_language ?? 'en',
            ]);
            const user = res.rows[0];
            if (input.role === 'driver') {
                await client.query('INSERT INTO driver_profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [user.id]);
            }
            return user;
        });
    }
    async updateUser(id, patch) {
        if (this.useMemory) {
            const user = this.memory.users.find(u => u.id === id);
            if (!user)
                return null;
            Object.assign(user, patch, { updated_at: new Date().toISOString() });
            return user;
        }
        const keys = Object.keys(patch);
        if (keys.length === 0)
            return this.findUserById(id);
        const sets = keys.map((k, idx) => `${String(k)} = $${idx + 2}`);
        const values = keys.map(k => patch[k]);
        const res = await (0, database_1.query)(`UPDATE users SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, [id, ...values]);
        return res.rows[0] ?? null;
    }
    async createOtpVerification(input) {
        if (this.useMemory) {
            const rec = {
                id: (0, uuid_1.v4)(),
                phone: input.phone,
                role: input.role,
                otp_hash: input.otp_hash,
                attempts: 0,
                expires_at: input.expires_at,
                verified_at: null,
                ip_address: input.ip_address ?? null,
                created_at: new Date().toISOString(),
            };
            this.memory.otpVerifications.unshift(rec);
            return rec;
        }
        const res = await (0, database_1.query)(`INSERT INTO otp_verifications (phone, role, otp_hash, expires_at, ip_address)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`, [input.phone, input.role, input.otp_hash, input.expires_at, input.ip_address ?? null]);
        return res.rows[0];
    }
    async countRecentOtps(phone, windowSeconds) {
        const sinceIso = new Date(Date.now() - windowSeconds * 1000).toISOString();
        if (this.useMemory) {
            return this.memory.otpVerifications.filter(o => o.phone === phone && o.created_at >= sinceIso).length;
        }
        const res = await (0, database_1.query)('SELECT COUNT(*)::text AS count FROM otp_verifications WHERE phone = $1 AND created_at >= $2', [phone, sinceIso]);
        return parseInt(res.rows[0]?.count ?? '0', 10);
    }
    async getLatestOtp(phone, role) {
        if (this.useMemory) {
            return (this.memory.otpVerifications.find(o => o.phone === phone && o.role === role && o.verified_at === null) ?? null);
        }
        const res = await (0, database_1.query)(`SELECT * FROM otp_verifications
       WHERE phone = $1 AND role = $2 AND verified_at IS NULL
       ORDER BY created_at DESC LIMIT 1`, [phone, role]);
        return res.rows[0] ?? null;
    }
    async incrementOtpAttempts(id) {
        if (this.useMemory) {
            const rec = this.memory.otpVerifications.find(o => o.id === id);
            if (rec)
                rec.attempts += 1;
            return;
        }
        await (0, database_1.query)('UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = $1', [id]);
    }
    async markOtpVerified(id) {
        const now = new Date().toISOString();
        if (this.useMemory) {
            const rec = this.memory.otpVerifications.find(o => o.id === id);
            if (rec)
                rec.verified_at = now;
            return;
        }
        await (0, database_1.query)('UPDATE otp_verifications SET verified_at = NOW() WHERE id = $1', [id]);
    }
    async saveRefreshToken(userId, tokenHash, expiresAt) {
        if (this.useMemory) {
            this.memory.refreshTokens.push({
                id: (0, uuid_1.v4)(),
                user_id: userId,
                token_hash: tokenHash,
                expires_at: expiresAt,
                revoked_at: null,
                created_at: new Date().toISOString(),
            });
            return;
        }
        await (0, database_1.query)('INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)', [userId, tokenHash, expiresAt]);
    }
    async findActiveRefreshToken(tokenHash) {
        const now = new Date().toISOString();
        if (this.useMemory) {
            return (this.memory.refreshTokens.find(r => r.token_hash === tokenHash && !r.revoked_at && r.expires_at > now) ?? null);
        }
        const res = await (0, database_1.query)(`SELECT * FROM refresh_tokens
       WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW() LIMIT 1`, [tokenHash]);
        return res.rows[0] ?? null;
    }
    async revokeRefreshToken(tokenHash) {
        if (this.useMemory) {
            const rec = this.memory.refreshTokens.find(r => r.token_hash === tokenHash);
            if (rec)
                rec.revoked_at = new Date().toISOString();
            return;
        }
        await (0, database_1.query)('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1', [tokenHash]);
    }
    // ── Saved Addresses ──────────────────────────────────────
    async listSavedAddresses(userId) {
        if (this.useMemory) {
            return this.memory.savedAddresses.filter(a => a.user_id === userId);
        }
        const res = await (0, database_1.query)('SELECT id, user_id, label, address_text, city, state, lat, lng, created_at FROM saved_addresses WHERE user_id = $1 ORDER BY created_at DESC', [userId]);
        return res.rows;
    }
    async createSavedAddress(input) {
        if (this.useMemory) {
            const rec = { id: (0, uuid_1.v4)(), ...input, created_at: new Date().toISOString() };
            this.memory.savedAddresses.push(rec);
            return rec;
        }
        const res = await (0, database_1.query)(`INSERT INTO saved_addresses (user_id, label, address_text, city, state, lat, lng)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, user_id, label, address_text, city, state, lat, lng, created_at`, [input.user_id, input.label, input.address_text, input.city, input.state, input.lat, input.lng]);
        return res.rows[0];
    }
    async deleteSavedAddress(userId, addressId) {
        if (this.useMemory) {
            const idx = this.memory.savedAddresses.findIndex(a => a.id === addressId && a.user_id === userId);
            if (idx === -1)
                return false;
            this.memory.savedAddresses.splice(idx, 1);
            return true;
        }
        const res = await (0, database_1.query)('DELETE FROM saved_addresses WHERE id = $1 AND user_id = $2', [addressId, userId]);
        return (res.rowCount ?? 0) > 0;
    }
    // ── Drivers & KYC ────────────────────────────────────────
    async getDriverProfile(userId) {
        if (this.useMemory) {
            return this.memory.driverProfiles.find(d => d.user_id === userId) ?? null;
        }
        const res = await (0, database_1.query)('SELECT * FROM driver_profiles WHERE user_id = $1 LIMIT 1', [userId]);
        return res.rows[0] ?? null;
    }
    async upsertDriverKyc(userId, input) {
        if (this.useMemory) {
            let profile = this.memory.driverProfiles.find(d => d.user_id === userId);
            const now = new Date().toISOString();
            if (!profile) {
                profile = {
                    id: (0, uuid_1.v4)(),
                    user_id: userId,
                    kyc_status: 'under_review',
                    kyc_rejection_reason: null,
                    verified_by: null,
                    verified_at: null,
                    driving_licence_number: input.driving_licence_number,
                    driving_licence_url: input.driving_licence_url,
                    aadhaar_last4: input.aadhaar_last4,
                    rating_avg: 5,
                    total_ratings: 0,
                    total_trips: 0,
                    total_earnings_inr: 0,
                    is_available: true,
                    created_at: now,
                    updated_at: now,
                };
                this.memory.driverProfiles.push(profile);
            }
            else {
                Object.assign(profile, {
                    ...input,
                    kyc_status: 'under_review',
                    kyc_rejection_reason: null,
                    updated_at: now,
                });
            }
            return profile;
        }
        const res = await (0, database_1.query)(`INSERT INTO driver_profiles (user_id, driving_licence_number, driving_licence_url, aadhaar_last4, kyc_status)
       VALUES ($1, $2, $3, $4, 'under_review')
       ON CONFLICT (user_id) DO UPDATE SET
         driving_licence_number = EXCLUDED.driving_licence_number,
         driving_licence_url = EXCLUDED.driving_licence_url,
         aadhaar_last4 = EXCLUDED.aadhaar_last4,
         kyc_status = 'under_review',
         kyc_rejection_reason = NULL
       RETURNING *`, [userId, input.driving_licence_number, input.driving_licence_url, input.aadhaar_last4]);
        return res.rows[0];
    }
    async updateDriverProfile(userId, patch) {
        if (this.useMemory) {
            const profile = this.memory.driverProfiles.find(d => d.user_id === userId);
            if (!profile)
                return null;
            Object.assign(profile, patch, { updated_at: new Date().toISOString() });
            return profile;
        }
        const keys = Object.keys(patch);
        if (keys.length === 0)
            return this.getDriverProfile(userId);
        const sets = keys.map((k, idx) => `${String(k)} = $${idx + 2}`);
        const values = keys.map(k => patch[k]);
        const res = await (0, database_1.query)(`UPDATE driver_profiles SET ${sets.join(', ')} WHERE user_id = $1 RETURNING *`, [userId, ...values]);
        return res.rows[0] ?? null;
    }
    // ── Vehicle Categories & Vehicles ────────────────────────
    async listVehicleCategories(type) {
        if (this.useMemory) {
            return this.memory.vehicleCategories.filter(c => c.is_active && (!type || c.category_type === type));
        }
        const res = await (0, database_1.query)(type
            ? 'SELECT * FROM vehicle_categories WHERE is_active = TRUE AND category_type = $1 ORDER BY base_rate_per_km_inr ASC'
            : 'SELECT * FROM vehicle_categories WHERE is_active = TRUE ORDER BY category_type, base_rate_per_km_inr ASC', type ? [type] : []);
        return res.rows;
    }
    async findVehicleCategoryById(id) {
        if (this.useMemory) {
            return this.memory.vehicleCategories.find(c => c.id === id) ?? null;
        }
        const res = await (0, database_1.query)('SELECT * FROM vehicle_categories WHERE id = $1 LIMIT 1', [id]);
        return res.rows[0] ?? null;
    }
    async createVehicleCategory(input) {
        const now = new Date().toISOString();
        if (this.useMemory) {
            if (this.memory.vehicleCategories.some(c => c.code === input.code)) {
                throw new http_1.AppError(409, 'CATEGORY_CODE_EXISTS', 'Vehicle category code already exists');
            }
            const cat = { id: (0, uuid_1.v4)(), ...input, created_at: now, updated_at: now };
            this.memory.vehicleCategories.push(cat);
            return cat;
        }
        const res = await (0, database_1.query)(`INSERT INTO vehicle_categories (code, name_en, name_hi, name_mr, category_type, default_seat_count, default_seat_layout, default_capacity_kg, default_dimensions_ft, base_rate_per_km_inr, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`, [
            input.code,
            input.name_en,
            input.name_hi,
            input.name_mr,
            input.category_type,
            input.default_seat_count,
            input.default_seat_layout ? JSON.stringify(input.default_seat_layout) : null,
            input.default_capacity_kg,
            input.default_dimensions_ft ? JSON.stringify(input.default_dimensions_ft) : null,
            input.base_rate_per_km_inr,
            input.is_active,
        ]);
        return res.rows[0];
    }
    async updateVehicleCategory(id, patch) {
        if (this.useMemory) {
            const cat = this.memory.vehicleCategories.find(c => c.id === id);
            if (!cat)
                return null;
            Object.assign(cat, patch, { updated_at: new Date().toISOString() });
            return cat;
        }
        const keys = Object.keys(patch);
        if (keys.length === 0)
            return this.findVehicleCategoryById(id);
        const sets = keys.map((k, idx) => `${String(k)} = $${idx + 2}`);
        const values = keys.map(k => k === 'default_seat_layout' || k === 'default_dimensions_ft'
            ? JSON.stringify(patch[k])
            : patch[k]);
        const res = await (0, database_1.query)(`UPDATE vehicle_categories SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, [id, ...values]);
        return res.rows[0] ?? null;
    }
    async listDriverVehicles(driverId) {
        if (this.useMemory) {
            return this.memory.vehicles.filter(v => v.driver_id === driverId);
        }
        const res = await (0, database_1.query)('SELECT * FROM vehicles WHERE driver_id = $1 ORDER BY created_at DESC', [driverId]);
        return res.rows;
    }
    async findVehicleById(id) {
        if (this.useMemory) {
            return this.memory.vehicles.find(v => v.id === id) ?? null;
        }
        const res = await (0, database_1.query)('SELECT * FROM vehicles WHERE id = $1 LIMIT 1', [id]);
        return res.rows[0] ?? null;
    }
    async createVehicle(input) {
        const now = new Date().toISOString();
        if (this.useMemory) {
            if (this.memory.vehicles.some(v => v.registration_number.toUpperCase() === input.registration_number.toUpperCase())) {
                throw new http_1.AppError(409, 'VEHICLE_EXISTS', 'Vehicle registration number already exists');
            }
            const vehicle = {
                id: (0, uuid_1.v4)(),
                ...input,
                registration_number: input.registration_number.toUpperCase(),
                approval_status: 'pending',
                rejection_reason: null,
                is_active: true,
                created_at: now,
                updated_at: now,
            };
            this.memory.vehicles.push(vehicle);
            return vehicle;
        }
        const res = await (0, database_1.query)(`INSERT INTO vehicles (
        driver_id, category_id, registration_number, make_model, vehicle_type,
        rc_document_url, insurance_document_url, permit_fitness_url, vehicle_photos,
        rc_seat_layout, total_passenger_seats, max_load_capacity_kg, loading_dimensions_ft
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`, [
            input.driver_id,
            input.category_id,
            input.registration_number.toUpperCase(),
            input.make_model,
            input.vehicle_type,
            input.rc_document_url,
            input.insurance_document_url,
            input.permit_fitness_url,
            JSON.stringify(input.vehicle_photos ?? []),
            input.rc_seat_layout ? JSON.stringify(input.rc_seat_layout) : null,
            input.total_passenger_seats,
            input.max_load_capacity_kg,
            input.loading_dimensions_ft ? JSON.stringify(input.loading_dimensions_ft) : null,
        ]);
        return res.rows[0];
    }
    async updateVehicle(id, patch) {
        if (this.useMemory) {
            const v = this.memory.vehicles.find(item => item.id === id);
            if (!v)
                return null;
            Object.assign(v, patch, { updated_at: new Date().toISOString() });
            return v;
        }
        const keys = Object.keys(patch);
        if (keys.length === 0)
            return this.findVehicleById(id);
        const sets = keys.map((k, idx) => `${String(k)} = $${idx + 2}`);
        const values = keys.map(k => ['vehicle_photos', 'rc_seat_layout', 'loading_dimensions_ft'].includes(String(k))
            ? JSON.stringify(patch[k])
            : patch[k]);
        const res = await (0, database_1.query)(`UPDATE vehicles SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, [id, ...values]);
        return res.rows[0] ?? null;
    }
    // ── Passenger Trips & Atomic Seat Management ─────────────
    async createPassengerTrip(input, seatPrices) {
        const now = new Date().toISOString();
        const tripCode = `PTR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
        if (this.useMemory) {
            const trip = {
                id: (0, uuid_1.v4)(),
                trip_code: tripCode,
                ...input,
                booked_seats_count: 0,
                live_tracking_enabled: false,
                started_at: null,
                completed_at: null,
                created_at: now,
                updated_at: now,
            };
            this.memory.passengerTrips.unshift(trip);
            const seats = trip.seat_layout_snapshot.seats.map(s => ({
                id: (0, uuid_1.v4)(),
                trip_id: trip.id,
                seat_code: s.code,
                seat_label: s.label,
                row_index: s.row,
                col_index: s.col,
                seat_type: s.type,
                is_bookable: s.bookable,
                status: s.bookable ? 'available' : 'unavailable',
                locked_by: null,
                locked_until: null,
                booking_id: null,
                price_inr: s.bookable ? (seatPrices?.[s.code] ?? trip.price_per_seat_inr) : 0,
            }));
            this.memory.tripSeats.push(...seats);
            return { trip, seats };
        }
        return (0, database_1.withTransaction)(async (client) => {
            const tripRes = await client.query(`INSERT INTO passenger_trips (
          trip_code, driver_id, vehicle_id, trip_type, status,
          origin_city, origin_address, origin_lat, origin_lng,
          destination_city, destination_address, destination_lat, destination_lng,
          intermediate_stops, route_polyline, road_distance_km, estimated_duration_mins,
          departure_time, seat_layout_snapshot, total_seats_available, price_per_seat_inr,
          pickup_drop_flexibility, notes
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
        RETURNING *`, [
                tripCode,
                input.driver_id,
                input.vehicle_id,
                input.trip_type,
                input.status,
                input.origin_city,
                input.origin_address,
                input.origin_lat,
                input.origin_lng,
                input.destination_city,
                input.destination_address,
                input.destination_lat,
                input.destination_lng,
                JSON.stringify(input.intermediate_stops),
                input.route_polyline,
                input.road_distance_km,
                input.estimated_duration_mins,
                input.departure_time,
                JSON.stringify(input.seat_layout_snapshot),
                input.total_seats_available,
                input.price_per_seat_inr,
                input.pickup_drop_flexibility,
                input.notes,
            ]);
            const trip = tripRes.rows[0];
            const seats = [];
            for (const s of input.seat_layout_snapshot.seats) {
                const seatPrice = s.bookable ? (seatPrices?.[s.code] ?? input.price_per_seat_inr) : 0;
                const seatRes = await client.query(`INSERT INTO trip_seats (trip_id, seat_code, seat_label, row_index, col_index, seat_type, is_bookable, status, price_inr)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`, [
                    trip.id,
                    s.code,
                    s.label,
                    s.row,
                    s.col,
                    s.type,
                    s.bookable,
                    s.bookable ? 'available' : 'unavailable',
                    seatPrice,
                ]);
                seats.push(seatRes.rows[0]);
            }
            return { trip, seats };
        });
    }
    async listPassengerTrips(filter) {
        if (this.useMemory) {
            return this.memory.passengerTrips.filter(t => {
                if (filter?.driverId && t.driver_id !== filter.driverId)
                    return false;
                if (filter?.status && t.status !== filter.status)
                    return false;
                return true;
            });
        }
        const clauses = [];
        const params = [];
        if (filter?.driverId) {
            params.push(filter.driverId);
            clauses.push(`driver_id = $${params.length}`);
        }
        if (filter?.status) {
            params.push(filter.status);
            clauses.push(`status = $${params.length}`);
        }
        const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
        const res = await (0, database_1.query)(`SELECT * FROM passenger_trips ${where} ORDER BY departure_time ASC`, params);
        return res.rows;
    }
    async findPassengerTripById(id) {
        if (this.useMemory) {
            return this.memory.passengerTrips.find(t => t.id === id) ?? null;
        }
        const res = await (0, database_1.query)('SELECT * FROM passenger_trips WHERE id = $1 LIMIT 1', [id]);
        return res.rows[0] ?? null;
    }
    async updatePassengerTrip(id, patch) {
        if (this.useMemory) {
            const trip = this.memory.passengerTrips.find(t => t.id === id);
            if (!trip)
                return null;
            Object.assign(trip, patch, { updated_at: new Date().toISOString() });
            return trip;
        }
        const keys = Object.keys(patch);
        if (keys.length === 0)
            return this.findPassengerTripById(id);
        const sets = keys.map((k, idx) => `${String(k)} = $${idx + 2}`);
        const values = keys.map(k => k === 'intermediate_stops' || k === 'seat_layout_snapshot'
            ? JSON.stringify(patch[k])
            : patch[k]);
        const res = await (0, database_1.query)(`UPDATE passenger_trips SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, [id, ...values]);
        return res.rows[0] ?? null;
    }
    async listTripSeats(tripId) {
        const nowIso = new Date().toISOString();
        if (this.useMemory) {
            // Release expired locks lazily
            for (const s of this.memory.tripSeats) {
                if (s.trip_id === tripId && s.status === 'locked' && s.locked_until && s.locked_until <= nowIso) {
                    s.status = 'available';
                    s.locked_by = null;
                    s.locked_until = null;
                }
            }
            return this.memory.tripSeats
                .filter(s => s.trip_id === tripId)
                .sort((a, b) => a.row_index - b.row_index || a.col_index - b.col_index);
        }
        await (0, database_1.query)(`UPDATE trip_seats SET status = 'available', locked_by = NULL, locked_until = NULL
       WHERE trip_id = $1 AND status = 'locked' AND locked_until <= NOW()`, [tripId]);
        const res = await (0, database_1.query)('SELECT * FROM trip_seats WHERE trip_id = $1 ORDER BY row_index ASC, col_index ASC', [tripId]);
        return res.rows;
    }
    async lockTripSeats(tripId, customerId, seatCodes, ttlSeconds = 300) {
        const now = Date.now();
        const nowIso = new Date(now).toISOString();
        const untilIso = new Date(now + ttlSeconds * 1000).toISOString();
        const uniqueCodes = [...new Set(seatCodes.map(s => s.trim().toUpperCase()))];
        if (uniqueCodes.length === 0) {
            throw new http_1.AppError(400, 'NO_SEATS_SELECTED', 'At least one seat must be selected');
        }
        if (this.useMemory) {
            const seats = this.memory.tripSeats.filter(s => s.trip_id === tripId);
            if (seats.length === 0)
                throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Passenger trip not found');
            // Expire stale locks first
            for (const s of seats) {
                if (s.status === 'locked' && s.locked_until && s.locked_until <= nowIso) {
                    s.status = 'available';
                    s.locked_by = null;
                    s.locked_until = null;
                }
            }
            const targetSeats = [];
            for (const code of uniqueCodes) {
                const seat = seats.find(s => s.seat_code.toUpperCase() === code);
                if (!seat || !seat.is_bookable) {
                    throw new http_1.AppError(400, 'INVALID_SEAT', `Seat ${code} is not bookable on this vehicle`);
                }
                if (seat.status === 'booked') {
                    throw new http_1.AppError(409, 'SEAT_ALREADY_BOOKED', `Seat ${code} is already booked`);
                }
                if (seat.status === 'locked' && seat.locked_by !== customerId) {
                    throw new http_1.AppError(409, 'SEAT_LOCKED', `Seat ${code} is temporarily locked by another passenger`);
                }
                targetSeats.push(seat);
            }
            for (const seat of targetSeats) {
                seat.status = 'locked';
                seat.locked_by = customerId;
                seat.locked_until = untilIso;
            }
            return { locked_seats: targetSeats, locked_until: untilIso };
        }
        return (0, database_1.withTransaction)(async (client) => {
            await client.query(`UPDATE trip_seats SET status = 'available', locked_by = NULL, locked_until = NULL
         WHERE trip_id = $1 AND status = 'locked' AND locked_until <= NOW()`, [tripId]);
            const res = await client.query(`SELECT * FROM trip_seats WHERE trip_id = $1 AND UPPER(seat_code) = ANY($2) FOR UPDATE`, [tripId, uniqueCodes]);
            if (res.rows.length !== uniqueCodes.length) {
                throw new http_1.AppError(400, 'INVALID_SEAT', 'One or more requested seat codes do not exist on this trip');
            }
            for (const seat of res.rows) {
                if (!seat.is_bookable) {
                    throw new http_1.AppError(400, 'INVALID_SEAT', `Seat ${seat.seat_code} is not bookable`);
                }
                if (seat.status === 'booked') {
                    throw new http_1.AppError(409, 'SEAT_ALREADY_BOOKED', `Seat ${seat.seat_code} is already booked`);
                }
                if (seat.status === 'locked' && seat.locked_by !== customerId) {
                    throw new http_1.AppError(409, 'SEAT_LOCKED', `Seat ${seat.seat_code} is temporarily locked`);
                }
            }
            const updated = await client.query(`UPDATE trip_seats SET status = 'locked', locked_by = $1, locked_until = $2
         WHERE trip_id = $3 AND UPPER(seat_code) = ANY($4)
         RETURNING *`, [customerId, untilIso, tripId, uniqueCodes]);
            return { locked_seats: updated.rows, locked_until: untilIso };
        });
    }
    // ── Goods Trips ──────────────────────────────────────────
    async createGoodsTrip(input) {
        const now = new Date().toISOString();
        const tripCode = `GTR-${new Date().getFullYear()}-${Math.floor(2000 + Math.random() * 8000)}`;
        if (this.useMemory) {
            const trip = {
                id: (0, uuid_1.v4)(),
                trip_code: tripCode,
                ...input,
                live_tracking_enabled: false,
                started_at: null,
                completed_at: null,
                created_at: now,
                updated_at: now,
            };
            this.memory.goodsTrips.unshift(trip);
            return trip;
        }
        const res = await (0, database_1.query)(`INSERT INTO goods_trips (
        trip_code, driver_id, vehicle_id, trip_type, status,
        origin_city, origin_address, origin_lat, origin_lng,
        destination_city, destination_address, destination_lat, destination_lng,
        intermediate_stops, route_polyline, road_distance_km, estimated_duration_mins,
        departure_time, max_capacity_kg, available_capacity_kg, loading_dimensions_ft,
        price_per_km_inr, expected_total_fare_inr, is_negotiable, pickup_drop_flexibility, notes
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)
      RETURNING *`, [
            tripCode,
            input.driver_id,
            input.vehicle_id,
            input.trip_type,
            input.status,
            input.origin_city,
            input.origin_address,
            input.origin_lat,
            input.origin_lng,
            input.destination_city,
            input.destination_address,
            input.destination_lat,
            input.destination_lng,
            JSON.stringify(input.intermediate_stops),
            input.route_polyline,
            input.road_distance_km,
            input.estimated_duration_mins,
            input.departure_time,
            input.max_capacity_kg,
            input.available_capacity_kg,
            JSON.stringify(input.loading_dimensions_ft),
            input.price_per_km_inr,
            input.expected_total_fare_inr,
            input.is_negotiable,
            input.pickup_drop_flexibility,
            input.notes,
        ]);
        return res.rows[0];
    }
    async listGoodsTrips(filter) {
        if (this.useMemory) {
            return this.memory.goodsTrips.filter(t => {
                if (filter?.driverId && t.driver_id !== filter.driverId)
                    return false;
                if (filter?.status && t.status !== filter.status)
                    return false;
                return true;
            });
        }
        const clauses = [];
        const params = [];
        if (filter?.driverId) {
            params.push(filter.driverId);
            clauses.push(`driver_id = $${params.length}`);
        }
        if (filter?.status) {
            params.push(filter.status);
            clauses.push(`status = $${params.length}`);
        }
        const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
        const res = await (0, database_1.query)(`SELECT * FROM goods_trips ${where} ORDER BY departure_time ASC`, params);
        return res.rows;
    }
    async findGoodsTripById(id) {
        if (this.useMemory) {
            return this.memory.goodsTrips.find(t => t.id === id) ?? null;
        }
        const res = await (0, database_1.query)('SELECT * FROM goods_trips WHERE id = $1 LIMIT 1', [id]);
        return res.rows[0] ?? null;
    }
    async updateGoodsTrip(id, patch) {
        if (this.useMemory) {
            const trip = this.memory.goodsTrips.find(t => t.id === id);
            if (!trip)
                return null;
            Object.assign(trip, patch, { updated_at: new Date().toISOString() });
            return trip;
        }
        const keys = Object.keys(patch);
        if (keys.length === 0)
            return this.findGoodsTripById(id);
        const sets = keys.map((k, idx) => `${String(k)} = $${idx + 2}`);
        const values = keys.map(k => k === 'intermediate_stops' || k === 'loading_dimensions_ft'
            ? JSON.stringify(patch[k])
            : patch[k]);
        const res = await (0, database_1.query)(`UPDATE goods_trips SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, [id, ...values]);
        return res.rows[0] ?? null;
    }
    // ── Atomic Bookings (Passenger Seats + Goods Load Capacity) ──
    async createPassengerBookingAtomic(input) {
        const uniqueCodes = [...new Set(input.seat_codes.map(s => s.trim().toUpperCase()))];
        if (uniqueCodes.length === 0) {
            throw new http_1.AppError(400, 'NO_SEATS_SELECTED', 'Select at least one seat to book');
        }
        const now = new Date().toISOString();
        const bookingCode = `SRR-P-${Math.floor(100000 + Math.random() * 900000)}`;
        if (this.useMemory) {
            const trip = this.memory.passengerTrips.find(t => t.id === input.trip_id);
            if (!trip)
                throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Passenger trip not found');
            if (!['active', 'ongoing'].includes(trip.status)) {
                throw new http_1.AppError(400, 'TRIP_NOT_AVAILABLE', 'Trip is not open for bookings');
            }
            const tripSeats = this.memory.tripSeats.filter(s => s.trip_id === trip.id);
            const selected = [];
            for (const code of uniqueCodes) {
                const seat = tripSeats.find(s => s.seat_code.toUpperCase() === code);
                if (!seat || !seat.is_bookable) {
                    throw new http_1.AppError(400, 'INVALID_SEAT', `Seat ${code} is not bookable`);
                }
                if (seat.status === 'booked') {
                    throw new http_1.AppError(409, 'SEAT_ALREADY_BOOKED', `Seat ${code} is already booked`);
                }
                if (seat.status === 'locked' &&
                    seat.locked_by !== input.customer_id &&
                    seat.locked_until &&
                    seat.locked_until > now) {
                    throw new http_1.AppError(409, 'SEAT_ALREADY_BOOKED', `Seat ${code} is currently locked by another passenger`);
                }
                selected.push(seat);
            }
            const agreedFare = Number(selected.reduce((sum, s) => sum + Number(s.price_inr), 0).toFixed(2));
            const commissionInr = Number(Math.max(input.commission_rule.min_commission_inr, (agreedFare * input.commission_rule.commission_pct) / 100).toFixed(2));
            const serviceChargeInr = Number(input.commission_rule.service_charge_inr.toFixed(2));
            const driverPayoutInr = Number(Math.max(0, agreedFare - commissionInr).toFixed(2));
            const totalPayableInr = Number((agreedFare + serviceChargeInr).toFixed(2));
            const booking = {
                id: (0, uuid_1.v4)(),
                booking_code: bookingCode,
                booking_type: 'passenger',
                passenger_trip_id: trip.id,
                goods_trip_id: null,
                customer_id: input.customer_id,
                driver_id: trip.driver_id,
                status: 'pending',
                pickup_city: input.pickup_city,
                pickup_address: input.pickup_address,
                pickup_lat: input.pickup_lat,
                pickup_lng: input.pickup_lng,
                drop_city: input.drop_city,
                drop_address: input.drop_address,
                drop_lat: input.drop_lat,
                drop_lng: input.drop_lng,
                road_distance_km: input.road_distance_km,
                match_score_pct: input.match_score_pct,
                booked_seat_codes: selected.map(s => s.seat_code),
                goods_category: null,
                goods_weight_kg: null,
                goods_dimensions_ft: null,
                goods_photo_urls: [],
                special_instructions: null,
                quoted_fare_inr: agreedFare,
                agreed_fare_inr: agreedFare,
                platform_commission_pct: input.commission_rule.commission_pct,
                platform_commission_inr: commissionInr,
                service_charge_inr: serviceChargeInr,
                driver_payout_inr: driverPayoutInr,
                total_payable_inr: totalPayableInr,
                cancellation_reason: null,
                cancelled_by: null,
                cancelled_at: null,
                refund_amount_inr: 0,
                created_at: now,
                updated_at: now,
            };
            for (const seat of selected) {
                seat.status = 'booked';
                seat.booking_id = booking.id;
                seat.locked_by = null;
                seat.locked_until = null;
            }
            trip.booked_seats_count += selected.length;
            trip.updated_at = now;
            this.memory.bookings.unshift(booking);
            return { booking, seats: selected };
        }
        return (0, database_1.withTransaction)(async (client) => {
            const tripRes = await client.query('SELECT * FROM passenger_trips WHERE id = $1 FOR UPDATE', [input.trip_id]);
            const trip = tripRes.rows[0];
            if (!trip)
                throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Passenger trip not found');
            if (!['active', 'ongoing'].includes(trip.status)) {
                throw new http_1.AppError(400, 'TRIP_NOT_AVAILABLE', 'Trip is not open for bookings');
            }
            const seatsRes = await client.query('SELECT * FROM trip_seats WHERE trip_id = $1 AND UPPER(seat_code) = ANY($2) FOR UPDATE', [trip.id, uniqueCodes]);
            if (seatsRes.rows.length !== uniqueCodes.length) {
                throw new http_1.AppError(400, 'INVALID_SEAT', 'One or more seat codes are invalid');
            }
            for (const seat of seatsRes.rows) {
                if (!seat.is_bookable) {
                    throw new http_1.AppError(400, 'INVALID_SEAT', `Seat ${seat.seat_code} is not bookable`);
                }
                if (seat.status === 'booked') {
                    throw new http_1.AppError(409, 'SEAT_ALREADY_BOOKED', `Seat ${seat.seat_code} is already booked`);
                }
                if (seat.status === 'locked' &&
                    seat.locked_by !== input.customer_id &&
                    seat.locked_until &&
                    new Date(seat.locked_until).getTime() > Date.now()) {
                    throw new http_1.AppError(409, 'SEAT_ALREADY_BOOKED', `Seat ${seat.seat_code} is locked by another user`);
                }
            }
            const agreedFare = Number(seatsRes.rows.reduce((sum, s) => sum + Number(s.price_inr), 0).toFixed(2));
            const commissionInr = Number(Math.max(input.commission_rule.min_commission_inr, (agreedFare * input.commission_rule.commission_pct) / 100).toFixed(2));
            const serviceChargeInr = Number(input.commission_rule.service_charge_inr.toFixed(2));
            const driverPayoutInr = Number(Math.max(0, agreedFare - commissionInr).toFixed(2));
            const totalPayableInr = Number((agreedFare + serviceChargeInr).toFixed(2));
            const bookingRes = await client.query(`INSERT INTO bookings (
          booking_code, booking_type, passenger_trip_id, customer_id, driver_id, status,
          pickup_city, pickup_address, pickup_lat, pickup_lng,
          drop_city, drop_address, drop_lat, drop_lng,
          road_distance_km, match_score_pct, booked_seat_codes,
          quoted_fare_inr, agreed_fare_inr, platform_commission_pct,
          platform_commission_inr, service_charge_inr, driver_payout_inr, total_payable_inr
        ) VALUES ($1,'passenger',$2,$3,$4,'pending',$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
        RETURNING *`, [
                bookingCode,
                trip.id,
                input.customer_id,
                trip.driver_id,
                input.pickup_city,
                input.pickup_address,
                input.pickup_lat,
                input.pickup_lng,
                input.drop_city,
                input.drop_address,
                input.drop_lat,
                input.drop_lng,
                input.road_distance_km,
                input.match_score_pct,
                JSON.stringify(seatsRes.rows.map(s => s.seat_code)),
                agreedFare,
                agreedFare,
                input.commission_rule.commission_pct,
                commissionInr,
                serviceChargeInr,
                driverPayoutInr,
                totalPayableInr,
            ]);
            const booking = bookingRes.rows[0];
            const updatedSeats = await client.query(`UPDATE trip_seats SET status = 'booked', booking_id = $1, locked_by = NULL, locked_until = NULL
         WHERE trip_id = $2 AND UPPER(seat_code) = ANY($3) RETURNING *`, [booking.id, trip.id, uniqueCodes]);
            await client.query('UPDATE passenger_trips SET booked_seats_count = booked_seats_count + $1 WHERE id = $2', [uniqueCodes.length, trip.id]);
            return { booking, seats: updatedSeats.rows };
        });
    }
    async createGoodsBookingAtomic(input) {
        const now = new Date().toISOString();
        const bookingCode = `SRR-G-${Math.floor(100000 + Math.random() * 900000)}`;
        if (this.useMemory) {
            const trip = this.memory.goodsTrips.find(t => t.id === input.trip_id);
            if (!trip)
                throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Goods trip not found');
            if (!['active', 'ongoing'].includes(trip.status)) {
                throw new http_1.AppError(400, 'TRIP_NOT_AVAILABLE', 'Goods trip is not open for bookings');
            }
            if (input.goods_weight_kg > trip.available_capacity_kg) {
                throw new http_1.AppError(409, 'CAPACITY_EXCEEDED', `Requested load ${input.goods_weight_kg} kg exceeds available capacity ${trip.available_capacity_kg} kg`);
            }
            const quotedFare = Number(Math.max(350, input.road_distance_km * trip.price_per_km_inr).toFixed(2));
            const agreedFare = input.offered_fare_inr && trip.is_negotiable
                ? Number(input.offered_fare_inr.toFixed(2))
                : quotedFare;
            const commissionInr = Number(Math.max(input.commission_rule.min_commission_inr, (agreedFare * input.commission_rule.commission_pct) / 100).toFixed(2));
            const serviceChargeInr = Number(input.commission_rule.service_charge_inr.toFixed(2));
            const driverPayoutInr = Number(Math.max(0, agreedFare - commissionInr).toFixed(2));
            const totalPayableInr = Number((agreedFare + serviceChargeInr).toFixed(2));
            const booking = {
                id: (0, uuid_1.v4)(),
                booking_code: bookingCode,
                booking_type: 'goods',
                passenger_trip_id: null,
                goods_trip_id: trip.id,
                customer_id: input.customer_id,
                driver_id: trip.driver_id,
                status: 'pending',
                pickup_city: input.pickup_city,
                pickup_address: input.pickup_address,
                pickup_lat: input.pickup_lat,
                pickup_lng: input.pickup_lng,
                drop_city: input.drop_city,
                drop_address: input.drop_address,
                drop_lat: input.drop_lat,
                drop_lng: input.drop_lng,
                road_distance_km: input.road_distance_km,
                match_score_pct: input.match_score_pct,
                booked_seat_codes: [],
                goods_category: input.goods_category,
                goods_weight_kg: input.goods_weight_kg,
                goods_dimensions_ft: input.goods_dimensions_ft ?? null,
                goods_photo_urls: input.goods_photo_urls ?? [],
                special_instructions: input.special_instructions ?? null,
                quoted_fare_inr: quotedFare,
                agreed_fare_inr: agreedFare,
                platform_commission_pct: input.commission_rule.commission_pct,
                platform_commission_inr: commissionInr,
                service_charge_inr: serviceChargeInr,
                driver_payout_inr: driverPayoutInr,
                total_payable_inr: totalPayableInr,
                cancellation_reason: null,
                cancelled_by: null,
                cancelled_at: null,
                refund_amount_inr: 0,
                created_at: now,
                updated_at: now,
            };
            // Reserve capacity atomically
            trip.available_capacity_kg = Number((trip.available_capacity_kg - input.goods_weight_kg).toFixed(2));
            trip.updated_at = now;
            this.memory.bookings.unshift(booking);
            let negotiation;
            if (input.offered_fare_inr && input.offered_fare_inr !== quotedFare) {
                negotiation = {
                    id: (0, uuid_1.v4)(),
                    booking_id: booking.id,
                    sender_id: input.customer_id,
                    sender_role: 'customer',
                    offered_amount_inr: agreedFare,
                    message: input.special_instructions ?? 'Initial fare offer',
                    status: 'pending',
                    created_at: now,
                };
                this.memory.goodsNegotiations.push(negotiation);
            }
            return { booking, negotiation };
        }
        return (0, database_1.withTransaction)(async (client) => {
            const tripRes = await client.query('SELECT * FROM goods_trips WHERE id = $1 FOR UPDATE', [input.trip_id]);
            const trip = tripRes.rows[0];
            if (!trip)
                throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Goods trip not found');
            if (!['active', 'ongoing'].includes(trip.status)) {
                throw new http_1.AppError(400, 'TRIP_NOT_AVAILABLE', 'Goods trip is not open for bookings');
            }
            if (input.goods_weight_kg > Number(trip.available_capacity_kg)) {
                throw new http_1.AppError(409, 'CAPACITY_EXCEEDED', `Requested load ${input.goods_weight_kg} kg exceeds available capacity ${trip.available_capacity_kg} kg`);
            }
            const quotedFare = Number(Math.max(350, input.road_distance_km * Number(trip.price_per_km_inr)).toFixed(2));
            const agreedFare = input.offered_fare_inr && trip.is_negotiable
                ? Number(input.offered_fare_inr.toFixed(2))
                : quotedFare;
            const commissionInr = Number(Math.max(input.commission_rule.min_commission_inr, (agreedFare * input.commission_rule.commission_pct) / 100).toFixed(2));
            const serviceChargeInr = Number(input.commission_rule.service_charge_inr.toFixed(2));
            const driverPayoutInr = Number(Math.max(0, agreedFare - commissionInr).toFixed(2));
            const totalPayableInr = Number((agreedFare + serviceChargeInr).toFixed(2));
            const bookingRes = await client.query(`INSERT INTO bookings (
          booking_code, booking_type, goods_trip_id, customer_id, driver_id, status,
          pickup_city, pickup_address, pickup_lat, pickup_lng,
          drop_city, drop_address, drop_lat, drop_lng,
          road_distance_km, match_score_pct,
          goods_category, goods_weight_kg, goods_dimensions_ft, goods_photo_urls, special_instructions,
          quoted_fare_inr, agreed_fare_inr, platform_commission_pct,
          platform_commission_inr, service_charge_inr, driver_payout_inr, total_payable_inr
        ) VALUES ($1,'goods',$2,$3,$4,'pending',$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)
        RETURNING *`, [
                bookingCode,
                trip.id,
                input.customer_id,
                trip.driver_id,
                input.pickup_city,
                input.pickup_address,
                input.pickup_lat,
                input.pickup_lng,
                input.drop_city,
                input.drop_address,
                input.drop_lat,
                input.drop_lng,
                input.road_distance_km,
                input.match_score_pct,
                input.goods_category,
                input.goods_weight_kg,
                input.goods_dimensions_ft ? JSON.stringify(input.goods_dimensions_ft) : null,
                JSON.stringify(input.goods_photo_urls ?? []),
                input.special_instructions ?? null,
                quotedFare,
                agreedFare,
                input.commission_rule.commission_pct,
                commissionInr,
                serviceChargeInr,
                driverPayoutInr,
                totalPayableInr,
            ]);
            const booking = bookingRes.rows[0];
            await client.query('UPDATE goods_trips SET available_capacity_kg = available_capacity_kg - $1 WHERE id = $2', [input.goods_weight_kg, trip.id]);
            let negotiation;
            if (input.offered_fare_inr && input.offered_fare_inr !== quotedFare) {
                const negRes = await client.query(`INSERT INTO goods_negotiations (booking_id, sender_id, sender_role, offered_amount_inr, message)
           VALUES ($1,$2,'customer',$3,$4) RETURNING *`, [booking.id, input.customer_id, agreedFare, input.special_instructions ?? 'Initial fare offer']);
                negotiation = negRes.rows[0];
            }
            return { booking, negotiation };
        });
    }
    async findBookingById(id) {
        if (this.useMemory) {
            return this.memory.bookings.find(b => b.id === id) ?? null;
        }
        const res = await (0, database_1.query)('SELECT * FROM bookings WHERE id = $1 LIMIT 1', [id]);
        return res.rows[0] ?? null;
    }
    async listBookings(filter) {
        if (this.useMemory) {
            return this.memory.bookings.filter(b => {
                if (filter?.customerId && b.customer_id !== filter.customerId)
                    return false;
                if (filter?.driverId && b.driver_id !== filter.driverId)
                    return false;
                if (filter?.type && b.booking_type !== filter.type)
                    return false;
                if (filter?.status && b.status !== filter.status)
                    return false;
                return true;
            });
        }
        const clauses = [];
        const params = [];
        if (filter?.customerId) {
            params.push(filter.customerId);
            clauses.push(`customer_id = $${params.length}`);
        }
        if (filter?.driverId) {
            params.push(filter.driverId);
            clauses.push(`driver_id = $${params.length}`);
        }
        if (filter?.type) {
            params.push(filter.type);
            clauses.push(`booking_type = $${params.length}`);
        }
        if (filter?.status) {
            params.push(filter.status);
            clauses.push(`status = $${params.length}`);
        }
        const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
        const res = await (0, database_1.query)(`SELECT * FROM bookings ${where} ORDER BY created_at DESC`, params);
        return res.rows;
    }
    async updateBooking(id, patch) {
        if (this.useMemory) {
            const b = this.memory.bookings.find(item => item.id === id);
            if (!b)
                return null;
            Object.assign(b, patch, { updated_at: new Date().toISOString() });
            return b;
        }
        const keys = Object.keys(patch);
        if (keys.length === 0)
            return this.findBookingById(id);
        const sets = keys.map((k, idx) => `${String(k)} = $${idx + 2}`);
        const values = keys.map(k => ['booked_seat_codes', 'goods_dimensions_ft', 'goods_photo_urls'].includes(String(k))
            ? JSON.stringify(patch[k])
            : patch[k]);
        const res = await (0, database_1.query)(`UPDATE bookings SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, [id, ...values]);
        return res.rows[0] ?? null;
    }
    async releaseBookingInventory(booking) {
        if (this.useMemory) {
            if (booking.booking_type === 'passenger' && booking.passenger_trip_id) {
                const trip = this.memory.passengerTrips.find(t => t.id === booking.passenger_trip_id);
                let released = 0;
                for (const s of this.memory.tripSeats) {
                    if (s.trip_id === booking.passenger_trip_id && s.booking_id === booking.id) {
                        s.status = 'available';
                        s.booking_id = null;
                        released += 1;
                    }
                }
                if (trip) {
                    trip.booked_seats_count = Math.max(0, trip.booked_seats_count - released);
                }
            }
            else if (booking.booking_type === 'goods' && booking.goods_trip_id && booking.goods_weight_kg) {
                const trip = this.memory.goodsTrips.find(t => t.id === booking.goods_trip_id);
                if (trip) {
                    trip.available_capacity_kg = Number(Math.min(trip.max_capacity_kg, trip.available_capacity_kg + booking.goods_weight_kg).toFixed(2));
                }
            }
            return;
        }
        await (0, database_1.withTransaction)(async (client) => {
            if (booking.booking_type === 'passenger' && booking.passenger_trip_id) {
                const freed = await client.query(`UPDATE trip_seats SET status = 'available', booking_id = NULL
           WHERE trip_id = $1 AND booking_id = $2`, [booking.passenger_trip_id, booking.id]);
                await client.query(`UPDATE passenger_trips SET booked_seats_count = GREATEST(0, booked_seats_count - $1) WHERE id = $2`, [freed.rowCount ?? 0, booking.passenger_trip_id]);
            }
            else if (booking.booking_type === 'goods' && booking.goods_trip_id && booking.goods_weight_kg) {
                await client.query(`UPDATE goods_trips SET available_capacity_kg = LEAST(max_capacity_kg, available_capacity_kg + $1) WHERE id = $2`, [booking.goods_weight_kg, booking.goods_trip_id]);
            }
        });
    }
    // ── Negotiations ─────────────────────────────────────────
    async listNegotiations(bookingId) {
        if (this.useMemory) {
            return this.memory.goodsNegotiations.filter(n => n.booking_id === bookingId);
        }
        const res = await (0, database_1.query)('SELECT * FROM goods_negotiations WHERE booking_id = $1 ORDER BY created_at ASC', [bookingId]);
        return res.rows;
    }
    async createNegotiation(input) {
        if (this.useMemory) {
            const rec = {
                id: (0, uuid_1.v4)(),
                ...input,
                status: 'pending',
                created_at: new Date().toISOString(),
            };
            this.memory.goodsNegotiations.push(rec);
            return rec;
        }
        const res = await (0, database_1.query)(`INSERT INTO goods_negotiations (booking_id, sender_id, sender_role, offered_amount_inr, message)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`, [input.booking_id, input.sender_id, input.sender_role, input.offered_amount_inr, input.message]);
        return res.rows[0];
    }
    async updateNegotiationStatus(id, status) {
        if (this.useMemory) {
            const rec = this.memory.goodsNegotiations.find(n => n.id === id);
            if (!rec)
                return null;
            rec.status = status;
            return rec;
        }
        const res = await (0, database_1.query)('UPDATE goods_negotiations SET status = $2 WHERE id = $1 RETURNING *', [id, status]);
        return res.rows[0] ?? null;
    }
    // ── Payments ─────────────────────────────────────────────
    async createPayment(input) {
        const now = new Date().toISOString();
        if (this.useMemory) {
            const rec = {
                id: (0, uuid_1.v4)(),
                ...input,
                razorpay_payment_id: null,
                razorpay_signature: null,
                payment_method: null,
                refund_id: null,
                refund_amount_inr: null,
                refund_status: null,
                webhook_payload: null,
                paid_at: null,
                refunded_at: null,
                created_at: now,
                updated_at: now,
            };
            this.memory.payments.unshift(rec);
            return rec;
        }
        const res = await (0, database_1.query)(`INSERT INTO payments (booking_id, customer_id, razorpay_order_id, amount_inr, platform_commission_inr, driver_payout_inr, currency, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`, [
            input.booking_id,
            input.customer_id,
            input.razorpay_order_id,
            input.amount_inr,
            input.platform_commission_inr,
            input.driver_payout_inr,
            input.currency,
            input.status,
        ]);
        return res.rows[0];
    }
    async findPaymentByOrderId(orderId) {
        if (this.useMemory) {
            return this.memory.payments.find(p => p.razorpay_order_id === orderId) ?? null;
        }
        const res = await (0, database_1.query)('SELECT * FROM payments WHERE razorpay_order_id = $1 LIMIT 1', [orderId]);
        return res.rows[0] ?? null;
    }
    async findPaymentByBookingId(bookingId) {
        if (this.useMemory) {
            return this.memory.payments.find(p => p.booking_id === bookingId) ?? null;
        }
        const res = await (0, database_1.query)('SELECT * FROM payments WHERE booking_id = $1 ORDER BY created_at DESC LIMIT 1', [bookingId]);
        return res.rows[0] ?? null;
    }
    async findPaymentById(id) {
        if (this.useMemory) {
            return this.memory.payments.find(p => p.id === id) ?? null;
        }
        const res = await (0, database_1.query)('SELECT * FROM payments WHERE id = $1 LIMIT 1', [id]);
        return res.rows[0] ?? null;
    }
    async updatePayment(id, patch) {
        if (this.useMemory) {
            const rec = this.memory.payments.find(p => p.id === id);
            if (!rec)
                return null;
            Object.assign(rec, patch, { updated_at: new Date().toISOString() });
            return rec;
        }
        const keys = Object.keys(patch);
        if (keys.length === 0)
            return this.findPaymentById(id);
        const sets = keys.map((k, idx) => `${String(k)} = $${idx + 2}`);
        const values = keys.map(k => k === 'webhook_payload' ? JSON.stringify(patch[k]) : patch[k]);
        const res = await (0, database_1.query)(`UPDATE payments SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, [id, ...values]);
        return res.rows[0] ?? null;
    }
    async listPayments(userId) {
        if (this.useMemory) {
            if (!userId)
                return this.memory.payments;
            const myBookingIds = new Set(this.memory.bookings
                .filter(b => b.customer_id === userId || b.driver_id === userId)
                .map(b => b.id));
            return this.memory.payments.filter(p => myBookingIds.has(p.booking_id));
        }
        if (!userId) {
            const res = await (0, database_1.query)('SELECT * FROM payments ORDER BY created_at DESC');
            return res.rows;
        }
        const res = await (0, database_1.query)(`SELECT p.* FROM payments p
       JOIN bookings b ON b.id = p.booking_id
       WHERE b.customer_id = $1 OR b.driver_id = $1
       ORDER BY p.created_at DESC`, [userId]);
        return res.rows;
    }
    // ── Live GPS Tracking ────────────────────────────────────
    async recordLiveLocation(input) {
        const now = new Date().toISOString();
        if (this.useMemory) {
            const rec = { id: (0, uuid_1.v4)(), ...input, recorded_at: now };
            this.memory.liveLocations.unshift(rec);
            if (this.memory.liveLocations.length > 1000) {
                this.memory.liveLocations.length = 1000;
            }
            return rec;
        }
        const res = await (0, database_1.query)(`INSERT INTO live_locations (driver_id, trip_type, trip_id, lat, lng, heading_deg, speed_kmph, accuracy_m, is_sharing)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING id, driver_id, trip_type, trip_id, lat, lng, heading_deg, speed_kmph, accuracy_m, is_sharing, recorded_at`, [
            input.driver_id,
            input.trip_type,
            input.trip_id,
            input.lat,
            input.lng,
            input.heading_deg,
            input.speed_kmph,
            input.accuracy_m,
            input.is_sharing,
        ]);
        return res.rows[0];
    }
    async getLatestLocationForTrip(tripId) {
        if (this.useMemory) {
            return this.memory.liveLocations.find(l => l.trip_id === tripId) ?? null;
        }
        const res = await (0, database_1.query)(`SELECT id, driver_id, trip_type, trip_id, lat, lng, heading_deg, speed_kmph, accuracy_m, is_sharing, recorded_at
       FROM live_locations WHERE trip_id = $1 ORDER BY recorded_at DESC LIMIT 1`, [tripId]);
        return res.rows[0] ?? null;
    }
    async stopTrackingForTrip(tripId) {
        if (this.useMemory) {
            for (const l of this.memory.liveLocations) {
                if (l.trip_id === tripId)
                    l.is_sharing = false;
            }
            return;
        }
        await (0, database_1.query)('UPDATE live_locations SET is_sharing = FALSE WHERE trip_id = $1', [tripId]);
    }
    // ── Chat, Notifications, Ratings, Complaints ─────────────
    async listChatMessages(bookingId) {
        if (this.useMemory) {
            return this.memory.chatMessages.filter(m => m.booking_id === bookingId);
        }
        const res = await (0, database_1.query)('SELECT * FROM chat_messages WHERE booking_id = $1 ORDER BY created_at ASC', [bookingId]);
        return res.rows;
    }
    async createChatMessage(input) {
        if (this.useMemory) {
            const msg = {
                id: (0, uuid_1.v4)(),
                ...input,
                is_read: false,
                created_at: new Date().toISOString(),
            };
            this.memory.chatMessages.push(msg);
            return msg;
        }
        const res = await (0, database_1.query)(`INSERT INTO chat_messages (booking_id, sender_id, sender_role, message, message_type)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`, [input.booking_id, input.sender_id, input.sender_role, input.message, input.message_type]);
        return res.rows[0];
    }
    async createNotification(input) {
        if (this.useMemory) {
            const rec = {
                id: (0, uuid_1.v4)(),
                ...input,
                is_read: false,
                created_at: new Date().toISOString(),
            };
            this.memory.notifications.unshift(rec);
            return rec;
        }
        const res = await (0, database_1.query)(`INSERT INTO notifications (user_id, title, body, notification_type, reference_type, reference_id)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [
            input.user_id,
            input.title,
            input.body,
            input.notification_type,
            input.reference_type,
            input.reference_id,
        ]);
        return res.rows[0];
    }
    async listNotifications(userId, unreadOnly = false) {
        if (this.useMemory) {
            return this.memory.notifications.filter(n => n.user_id === userId && (!unreadOnly || !n.is_read));
        }
        const res = await (0, database_1.query)(unreadOnly
            ? 'SELECT * FROM notifications WHERE user_id = $1 AND is_read = FALSE ORDER BY created_at DESC'
            : 'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC', [userId]);
        return res.rows;
    }
    async markNotificationRead(id, userId) {
        if (this.useMemory) {
            const rec = this.memory.notifications.find(n => n.id === id && n.user_id === userId);
            if (!rec)
                return null;
            rec.is_read = true;
            return rec;
        }
        const res = await (0, database_1.query)('UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2 RETURNING *', [id, userId]);
        return res.rows[0] ?? null;
    }
    async markAllNotificationsRead(userId) {
        if (this.useMemory) {
            let count = 0;
            for (const n of this.memory.notifications) {
                if (n.user_id === userId && !n.is_read) {
                    n.is_read = true;
                    count += 1;
                }
            }
            return count;
        }
        const res = await (0, database_1.query)('UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE', [userId]);
        return res.rowCount ?? 0;
    }
    async createRating(input) {
        if (this.useMemory) {
            if (this.memory.ratingsReviews.some(r => r.booking_id === input.booking_id)) {
                throw new http_1.AppError(409, 'ALREADY_RATED', 'Booking has already been rated');
            }
            const rec = { id: (0, uuid_1.v4)(), ...input, created_at: new Date().toISOString() };
            this.memory.ratingsReviews.push(rec);
            const driverProfile = this.memory.driverProfiles.find(d => d.user_id === input.reviewee_id);
            if (driverProfile) {
                const allForDriver = this.memory.ratingsReviews.filter(r => r.reviewee_id === input.reviewee_id);
                const avg = allForDriver.reduce((s, r) => s + r.rating, 0) / allForDriver.length;
                driverProfile.rating_avg = Number(avg.toFixed(2));
                driverProfile.total_ratings = allForDriver.length;
            }
            return rec;
        }
        return (0, database_1.withTransaction)(async (client) => {
            const res = await client.query(`INSERT INTO ratings_reviews (booking_id, reviewer_id, reviewee_id, rating, comment)
         VALUES ($1,$2,$3,$4,$5) RETURNING *`, [input.booking_id, input.reviewer_id, input.reviewee_id, input.rating, input.comment]);
            await client.query(`UPDATE driver_profiles SET
           rating_avg = (SELECT ROUND(AVG(rating)::numeric, 2) FROM ratings_reviews WHERE reviewee_id = $1),
           total_ratings = (SELECT COUNT(*) FROM ratings_reviews WHERE reviewee_id = $1)
         WHERE user_id = $1`, [input.reviewee_id]);
            return res.rows[0];
        });
    }
    async createComplaint(input) {
        const now = new Date().toISOString();
        if (this.useMemory) {
            const rec = {
                id: (0, uuid_1.v4)(),
                ...input,
                status: 'open',
                admin_notes: null,
                resolved_by: null,
                created_at: now,
                updated_at: now,
            };
            this.memory.complaints.unshift(rec);
            return rec;
        }
        const res = await (0, database_1.query)(`INSERT INTO complaints (booking_id, reporter_id, against_user_id, subject, description)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`, [input.booking_id, input.reporter_id, input.against_user_id, input.subject, input.description]);
        return res.rows[0];
    }
    async listComplaints() {
        if (this.useMemory)
            return this.memory.complaints;
        const res = await (0, database_1.query)('SELECT * FROM complaints ORDER BY created_at DESC');
        return res.rows;
    }
    async updateComplaint(id, patch) {
        if (this.useMemory) {
            const rec = this.memory.complaints.find(c => c.id === id);
            if (!rec)
                return null;
            Object.assign(rec, patch, { updated_at: new Date().toISOString() });
            return rec;
        }
        const keys = Object.keys(patch);
        if (keys.length === 0)
            return null;
        const sets = keys.map((k, idx) => `${String(k)} = $${idx + 2}`);
        const values = keys.map(k => patch[k]);
        const res = await (0, database_1.query)(`UPDATE complaints SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, [id, ...values]);
        return res.rows[0] ?? null;
    }
    // ── Commission Rules, App Settings & Admin Audit Logs ────
    async getCommissionRule(serviceType) {
        if (this.useMemory) {
            const found = this.memory.commissionRules.find(c => c.service_type === serviceType);
            if (found)
                return found;
        }
        else {
            const res = await (0, database_1.query)('SELECT * FROM commission_rules WHERE service_type = $1 LIMIT 1', [serviceType]);
            if (res.rows[0])
                return res.rows[0];
        }
        return {
            id: (0, uuid_1.v4)(),
            service_type: serviceType,
            commission_pct: serviceType === 'passenger' ? 10 : 8,
            min_commission_inr: serviceType === 'passenger' ? 15 : 50,
            service_charge_inr: serviceType === 'passenger' ? 10 : 25,
            cancellation_fee_pct: 15,
            free_cancel_before_mins: 120,
            is_active: true,
            updated_by: null,
            updated_at: new Date().toISOString(),
        };
    }
    async listCommissionRules() {
        if (this.useMemory)
            return this.memory.commissionRules;
        const res = await (0, database_1.query)('SELECT * FROM commission_rules ORDER BY service_type');
        return res.rows;
    }
    async upsertCommissionRule(serviceType, patch, adminId) {
        const now = new Date().toISOString();
        if (this.useMemory) {
            let rule = this.memory.commissionRules.find(c => c.service_type === serviceType);
            if (!rule) {
                rule = { ...(await this.getCommissionRule(serviceType)), ...patch, updated_by: adminId, updated_at: now };
                this.memory.commissionRules.push(rule);
            }
            else {
                Object.assign(rule, patch, { updated_by: adminId, updated_at: now });
            }
            return rule;
        }
        const existing = await this.getCommissionRule(serviceType);
        const merged = { ...existing, ...patch };
        const res = await (0, database_1.query)(`INSERT INTO commission_rules (service_type, commission_pct, min_commission_inr, service_charge_inr, cancellation_fee_pct, free_cancel_before_mins, is_active, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (service_type) DO UPDATE SET
         commission_pct = EXCLUDED.commission_pct,
         min_commission_inr = EXCLUDED.min_commission_inr,
         service_charge_inr = EXCLUDED.service_charge_inr,
         cancellation_fee_pct = EXCLUDED.cancellation_fee_pct,
         free_cancel_before_mins = EXCLUDED.free_cancel_before_mins,
         is_active = EXCLUDED.is_active,
         updated_by = EXCLUDED.updated_by
       RETURNING *`, [
            serviceType,
            merged.commission_pct,
            merged.min_commission_inr,
            merged.service_charge_inr,
            merged.cancellation_fee_pct,
            merged.free_cancel_before_mins,
            merged.is_active,
            adminId,
        ]);
        return res.rows[0];
    }
    async listSettings() {
        if (this.useMemory)
            return this.memory.appSettings;
        const res = await (0, database_1.query)('SELECT * FROM app_settings ORDER BY key ASC');
        return res.rows;
    }
    async getSetting(key) {
        if (this.useMemory)
            return this.memory.appSettings.find(s => s.key === key) ?? null;
        const res = await (0, database_1.query)('SELECT * FROM app_settings WHERE key = $1 LIMIT 1', [key]);
        return res.rows[0] ?? null;
    }
    async upsertSetting(key, value, adminId, description) {
        const now = new Date().toISOString();
        if (this.useMemory) {
            let existing = this.memory.appSettings.find(s => s.key === key);
            if (!existing) {
                existing = { key, value, description: description ?? null, updated_by: adminId, updated_at: now };
                this.memory.appSettings.push(existing);
            }
            else {
                existing.value = value;
                if (description !== undefined)
                    existing.description = description;
                existing.updated_by = adminId;
                existing.updated_at = now;
            }
            return existing;
        }
        const res = await (0, database_1.query)(`INSERT INTO app_settings (key, value, description, updated_by)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (key) DO UPDATE SET
         value = EXCLUDED.value,
         description = COALESCE(EXCLUDED.description, app_settings.description),
         updated_by = EXCLUDED.updated_by
       RETURNING *`, [key, JSON.stringify(value), description ?? null, adminId]);
        return res.rows[0];
    }
    async addAuditLog(input) {
        if (this.useMemory) {
            const log = { id: (0, uuid_1.v4)(), ...input, created_at: new Date().toISOString() };
            this.memory.adminAuditLogs.unshift(log);
            return log;
        }
        const res = await (0, database_1.query)(`INSERT INTO admin_audit_logs (admin_id, action, entity_type, entity_id, previous_value, new_value, ip_address, user_agent)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`, [
            input.admin_id,
            input.action,
            input.entity_type,
            input.entity_id,
            input.previous_value ? JSON.stringify(input.previous_value) : null,
            input.new_value ? JSON.stringify(input.new_value) : null,
            input.ip_address,
            input.user_agent,
        ]);
        return res.rows[0];
    }
    async listAuditLogs(limit = 100) {
        if (this.useMemory)
            return this.memory.adminAuditLogs.slice(0, limit);
        const res = await (0, database_1.query)('SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT $1', [limit]);
        return res.rows;
    }
    // ── Admin Listing Helpers ────────────────────────────────
    async listUsersByRole(role) {
        if (this.useMemory)
            return this.memory.users.filter(u => u.role === role);
        const res = await (0, database_1.query)('SELECT * FROM users WHERE role = $1 ORDER BY created_at DESC', [role]);
        return res.rows;
    }
    async listAllDriverProfiles() {
        if (this.useMemory)
            return this.memory.driverProfiles;
        const res = await (0, database_1.query)('SELECT * FROM driver_profiles ORDER BY created_at DESC');
        return res.rows;
    }
    async listAllVehicles() {
        if (this.useMemory)
            return this.memory.vehicles;
        const res = await (0, database_1.query)('SELECT * FROM vehicles ORDER BY created_at DESC');
        return res.rows;
    }
    async createCustomerTravelRequest(input) {
        if (this.useMemory) {
            const req = { id: (0, uuid_1.v4)(), ...input, status: 'active', created_at: new Date().toISOString() };
            this.memory.customerTravelRequests = this.memory.customerTravelRequests ?? [];
            this.memory.customerTravelRequests.unshift(req);
            return req;
        }
        const res = await (0, database_1.query)(`INSERT INTO customer_travel_requests (customer_id, origin_city, destination_city, travel_date, travel_time, passengers, vehicle_category, requirement_type, max_budget_inr, notes, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'active') RETURNING *`, [
            input.customer_id,
            input.origin_city,
            input.destination_city,
            input.travel_date,
            input.travel_time,
            input.passengers,
            input.vehicle_category ?? null,
            input.requirement_type ?? 'passenger',
            input.max_budget_inr ?? null,
            input.notes ?? null,
        ]);
        return res.rows[0];
    }
    async listCustomerTravelRequests(filter) {
        if (this.useMemory) {
            let list = this.memory.customerTravelRequests ?? [];
            if (filter?.customerId)
                list = list.filter(r => r.customer_id === filter.customerId);
            if (filter?.status)
                list = list.filter(r => r.status === filter.status);
            return list;
        }
        let sql = 'SELECT * FROM customer_travel_requests WHERE 1=1';
        const params = [];
        let idx = 1;
        if (filter?.customerId) {
            sql += ` AND customer_id = $${idx++}`;
            params.push(filter.customerId);
        }
        if (filter?.status) {
            sql += ` AND status = $${idx++}`;
            params.push(filter.status);
        }
        sql += ' ORDER BY created_at DESC';
        const res = await (0, database_1.query)(sql, params);
        return res.rows;
    }
    async listAllActiveCustomerTravelRequests() {
        if (this.useMemory) {
            return (this.memory.customerTravelRequests ?? []).filter(r => r.status === 'active');
        }
        const res = await (0, database_1.query)('SELECT * FROM customer_travel_requests WHERE status = $1 ORDER BY created_at DESC', ['active']);
        return res.rows;
    }
    async createDriverOffer(input) {
        if (this.useMemory) {
            const offer = { id: (0, uuid_1.v4)(), ...input, status: 'pending', created_at: new Date().toISOString() };
            this.memory.driverTravelOffers = this.memory.driverTravelOffers ?? [];
            this.memory.driverTravelOffers.unshift(offer);
            return offer;
        }
        const res = await (0, database_1.query)(`INSERT INTO driver_travel_offers (request_id, driver_id, offered_fare_inr, message, status)
       VALUES ($1,$2,$3,$4,'pending') RETURNING *`, [input.request_id, input.driver_id, input.offered_fare_inr, input.message ?? null]);
        return res.rows[0];
    }
    async listDriverOffersForRequest(requestId) {
        if (this.useMemory) {
            return (this.memory.driverTravelOffers ?? []).filter(o => o.request_id === requestId);
        }
        const res = await (0, database_1.query)('SELECT * FROM driver_travel_offers WHERE request_id = $1 ORDER BY created_at DESC', [requestId]);
        return res.rows;
    }
    async updateDriverOfferStatus(offerId, status) {
        if (this.useMemory) {
            const offer = (this.memory.driverTravelOffers ?? []).find(o => o.id === offerId);
            if (offer)
                offer.status = status;
            return offer ?? null;
        }
        const res = await (0, database_1.query)('UPDATE driver_travel_offers SET status = $1 WHERE id = $2 RETURNING *', [status, offerId]);
        return res.rows[0] ?? null;
    }
}
exports.repo = new DataRepository();
//# sourceMappingURL=repository.js.map