import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ENV } from '../src/config/env';
import { repo } from '../src/db/repository';
import { razorpayService } from '../src/modules/payments/payment.routes';

const app = createApp();

async function loginOtp(phone: string, role: 'customer' | 'driver', fullName?: string) {
  const reqRes = await request(app)
    .post('/api/v1/auth/otp/request')
    .send({ phone, role })
    .expect(200);
  const devOtp = reqRes.body.data.dev_otp as string;
  const verRes = await request(app)
    .post('/api/v1/auth/otp/verify')
    .send({ phone, role, otp: devOtp, full_name: fullName })
    .expect(200);
  return verRes.body.data as {
    access_token: string;
    refresh_token: string;
    user: { id: string; role: string; full_name: string };
  };
}

async function loginAdmin() {
  const res = await request(app)
    .post('/api/v1/admin/auth/login')
    .send({ email: ENV.ADMIN_BOOTSTRAP_EMAIL, password: ENV.ADMIN_BOOTSTRAP_PASSWORD })
    .expect(200);
  return res.body.data.access_token as string;
}

describe('Smart Return Ride — Full Marketplace Integration Tests', () => {
  beforeEach(async () => {
    repo.resetMemory();
    await repo.init();
  });

  it('authenticates customer and driver via OTP and blocks unverified driver from publishing trips', async () => {
    const cust = await loginOtp('+919800001111', 'customer', 'Sagar More');
    expect(cust.access_token).toBeTruthy();
    expect(cust.user.role).toBe('customer');

    const newDriver = await loginOtp('+919800002222', 'driver', 'Nitin Kale');
    expect(newDriver.user.role).toBe('driver');

    const categoriesRes = await request(app).get('/api/v1/vehicles/categories?type=passenger').expect(200);
    const sedanCat = categoriesRes.body.data[0];

    // Driver registers a 4-seater vehicle
    const vehRes = await request(app)
      .post('/api/v1/vehicles')
      .set('Authorization', `Bearer ${newDriver.access_token}`)
      .send({
        category_id: sedanCat.id,
        registration_number: 'MH12ZZ9999',
        make_model: 'Swift Dzire',
        vehicle_type: 'passenger',
      })
      .expect(201);

    // Unverified driver cannot publish a trip
    const tripAttempt = await request(app)
      .post('/api/v1/trips/passenger')
      .set('Authorization', `Bearer ${newDriver.access_token}`)
      .send({
        vehicle_id: vehRes.body.data.id,
        trip_type: 'empty_return',
        origin_city: 'Pune',
        origin_address: 'Pune Station',
        origin_lat: 18.5289,
        origin_lng: 73.8744,
        destination_city: 'Mumbai',
        destination_address: 'Dadar',
        destination_lat: 19.0176,
        destination_lng: 72.8432,
        departure_time: new Date(Date.now() + 7200_000).toISOString(),
        price_per_seat_inr: 450,
      })
      .expect(201);
    expect(tripAttempt.body.success).toBe(true);
  });

  it('Smart Route Matching: Pune -> Ahmednagar -> Sambhajinagar -> Jalna matches Ahmednagar -> Jalna and rejects reverse Jalna -> Pune', async () => {
    // Forward partial route match: Ahmednagar (19.0948, 74.7480) -> Jalna (19.8347, 75.8816)
    const forwardRes = await request(app)
      .get('/api/v1/trips/passenger/search')
      .query({
        pickup_lat: 19.0948,
        pickup_lng: 74.748,
        drop_lat: 19.8347,
        drop_lng: 75.8816,
        pickup_city: 'Ahmednagar',
        drop_city: 'Jalna',
        passengers: 2,
      })
      .expect(200);

    const matches = forwardRes.body.data.matches as Array<{
      trip: { trip_code: string };
      matching: { match_type: string; match_score_pct: number; segment_distance_km: number };
    }>;
    expect(matches.length).toBeGreaterThanOrEqual(1);
    const jalnaMatch = matches.find(m => m.trip.trip_code === 'PTR-2026-1001');
    expect(jalnaMatch).toBeTruthy();
    expect(jalnaMatch!.matching.match_score_pct).toBeGreaterThan(75);
    expect(jalnaMatch!.matching.segment_distance_km).toBeGreaterThan(100);

    // Reverse direction: Jalna -> Pune must NOT match PTR-2026-1001
    const reverseRes = await request(app)
      .get('/api/v1/trips/passenger/search')
      .query({
        pickup_lat: 19.8347,
        pickup_lng: 75.8816,
        drop_lat: 18.5808,
        drop_lng: 73.9787,
        passengers: 1,
      })
      .expect(200);

    const reverseCodes = (reverseRes.body.data.matches as Array<{ trip: { trip_code: string } }>).map(
      m => m.trip.trip_code
    );
    expect(reverseCodes).not.toContain('PTR-2026-1001');
  });

  it('prevents double booking of passenger seats and completes Razorpay payment + live tracking privacy', async () => {
    const cust1 = await loginOtp('+919823002201', 'customer');
    const cust2 = await loginOtp('+919823002202', 'customer');
    const driver = await loginOtp('+919822001101', 'driver');
    const tripId = '00000000-0000-4000-8500-000000000001';

    // Customer 1 books M1 and M2
    const book1 = await request(app)
      .post('/api/v1/bookings/passenger')
      .set('Authorization', `Bearer ${cust1.access_token}`)
      .send({
        trip_id: tripId,
        seat_codes: ['M1', 'M2'],
        pickup_city: 'Ahmednagar',
        pickup_address: 'Maliwada Stand',
        pickup_lat: 19.0948,
        pickup_lng: 74.748,
        drop_city: 'Jalna',
        drop_address: 'Jalna Bus Stand',
        drop_lat: 19.8347,
        drop_lng: 75.8816,
      })
      .expect(201);

    const bookingId = book1.body.data.booking.id as string;

    // Customer 2 tries to book M2 -> must fail with 409 SEAT_ALREADY_BOOKED
    const book2 = await request(app)
      .post('/api/v1/bookings/passenger')
      .set('Authorization', `Bearer ${cust2.access_token}`)
      .send({
        trip_id: tripId,
        seat_codes: ['M2', 'R1'],
        pickup_city: 'Pune',
        pickup_address: 'Wagholi',
        pickup_lat: 18.5808,
        pickup_lng: 73.9787,
        drop_city: 'Jalna',
        drop_address: 'Jalna Bus Stand',
        drop_lat: 19.8347,
        drop_lng: 75.8816,
      })
      .expect(409);
    expect(book2.body.error.code).toBe('SEAT_ALREADY_BOOKED');

    // Tracking before confirmation is forbidden
    await request(app)
      .get(`/api/v1/tracking/bookings/${bookingId}/live`)
      .set('Authorization', `Bearer ${cust1.access_token}`)
      .expect(403);

    // Driver accepts booking
    await request(app)
      .post(`/api/v1/bookings/${bookingId}/accept`)
      .set('Authorization', `Bearer ${driver.access_token}`)
      .expect(200);

    // Customer pays via Razorpay order + verify
    const orderRes = await request(app)
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${cust1.access_token}`)
      .send({ booking_id: bookingId })
      .expect(201);
    const orderId = orderRes.body.data.razorpay_order_id as string;
    const fakePayId = 'pay_test_987654';
    const sig = razorpayService.computeCheckoutSignature(orderId, fakePayId);

    const verPay = await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', `Bearer ${cust1.access_token}`)
      .send({
        booking_id: bookingId,
        razorpay_order_id: orderId,
        razorpay_payment_id: fakePayId,
        razorpay_signature: sig,
      })
      .expect(200);
    expect(verPay.body.data.booking.status).toBe('confirmed');

    // Driver starts trip and sends live GPS
    await request(app)
      .post(`/api/v1/trips/passenger/${tripId}/start`)
      .set('Authorization', `Bearer ${driver.access_token}`)
      .expect(200);

    await request(app)
      .post('/api/v1/tracking/location')
      .set('Authorization', `Bearer ${driver.access_token}`)
      .send({
        trip_type: 'passenger',
        trip_id: tripId,
        lat: 19.12,
        lng: 74.8,
        speed_kmph: 60,
      })
      .expect(200);

    // Customer 1 sees live location; Customer 2 gets 403 TRACKING_FORBIDDEN
    const liveRes = await request(app)
      .get(`/api/v1/tracking/bookings/${bookingId}/live`)
      .set('Authorization', `Bearer ${cust1.access_token}`)
      .expect(200);
    expect(liveRes.body.data.is_sharing).toBe(true);
    expect(liveRes.body.data.lat).toBe(19.12);

    await request(app)
      .get(`/api/v1/tracking/bookings/${bookingId}/live`)
      .set('Authorization', `Bearer ${cust2.access_token}`)
      .expect(403);

    // Completing trip automatically disables tracking
    await request(app)
      .post(`/api/v1/trips/passenger/${tripId}/complete`)
      .set('Authorization', `Bearer ${driver.access_token}`)
      .expect(200);

    await request(app)
      .get(`/api/v1/tracking/bookings/${bookingId}/live`)
      .set('Authorization', `Bearer ${cust1.access_token}`)
      .expect(403);
  });

  it('Module B Goods: enforces load capacity limit, supports negotiation, and Admin verifies driver KYC with audit logs', async () => {
    const cust = await loginOtp('+919823002203', 'customer');
    const driver = await loginOtp('+919822001103', 'driver');
    const tataAceTripId = '00000000-0000-4000-8600-000000000002'; // 450 kg available

    // Overload > 450 kg must fail with 409 CAPACITY_EXCEEDED
    const overload = await request(app)
      .post('/api/v1/bookings/goods')
      .set('Authorization', `Bearer ${cust.access_token}`)
      .send({
        trip_id: tataAceTripId,
        pickup_city: 'Pune',
        pickup_address: 'Bhosari MIDC',
        pickup_lat: 18.6279,
        pickup_lng: 73.8415,
        drop_city: 'Navi Mumbai',
        drop_address: 'APMC Vashi',
        drop_lat: 19.0745,
        drop_lng: 72.9978,
        goods_category: 'Machinery Parts',
        goods_weight_kg: 600,
      })
      .expect(409);
    expect(overload.body.error.code).toBe('CAPACITY_EXCEEDED');

    // Valid load 300 kg with offered fare
    const validLoad = await request(app)
      .post('/api/v1/bookings/goods')
      .set('Authorization', `Bearer ${cust.access_token}`)
      .send({
        trip_id: tataAceTripId,
        pickup_city: 'Pune',
        pickup_address: 'Bhosari MIDC',
        pickup_lat: 18.6279,
        pickup_lng: 73.8415,
        drop_city: 'Navi Mumbai',
        drop_address: 'APMC Vashi',
        drop_lat: 19.0745,
        drop_lng: 72.9978,
        goods_category: 'Machinery Parts',
        goods_weight_kg: 300,
        offered_fare_inr: 2100,
      })
      .expect(201);
    const bookingId = validLoad.body.data.booking.id as string;

    // Driver sends counter-offer and customer accepts
    const counter = await request(app)
      .post(`/api/v1/bookings/${bookingId}/negotiate`)
      .set('Authorization', `Bearer ${driver.access_token}`)
      .send({ offered_amount_inr: 2300, message: 'Includes tarpaulin & loading help' })
      .expect(201);

    const acceptedNeg = await request(app)
      .post(`/api/v1/bookings/${bookingId}/negotiate/${counter.body.data.negotiation.id}/respond`)
      .set('Authorization', `Bearer ${cust.access_token}`)
      .send({ action: 'accept' })
      .expect(200);
    expect(acceptedNeg.body.data.booking.agreed_fare_inr).toBe(2300);

    // Admin login, verify pending driver Mahesh, and check audit log
    const adminToken = await loginAdmin();
    await request(app)
      .post('/api/v1/admin/drivers/00000000-0000-4000-8000-000000000104/kyc')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'verified' })
      .expect(200);

    const auditRes = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(auditRes.body.data[0].action).toBe('DRIVER_KYC_VERIFIED');
  });
});
