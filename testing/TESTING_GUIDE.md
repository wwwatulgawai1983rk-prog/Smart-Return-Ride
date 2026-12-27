# Smart Return Ride — Testing & Verification Guide

## Automated Backend Verification
Run from `backend/`:
```powershell
npm run build
npm test
```
Covered integration scenarios in `backend/tests/marketplace.test.ts`:
1. **OTP Authentication & KYC Gating**: Requests OTP, verifies OTP, blocks unverified drivers (`403 KYC_NOT_VERIFIED`) from publishing trips.
2. **Smart Route Matching Engine**: Verifies `Pune -> Ahmednagar -> Sambhajinagar -> Jalna` matches `Ahmednagar -> Jalna` with high corridor score while rejecting reverse direction (`Jalna -> Pune`).
3. **Anti-Double-Booking & Payment/Tracking Privacy**: Locks and books seats atomically, rejects overlapping seat bookings (`409 SEAT_ALREADY_BOOKED`), verifies Razorpay HMAC checkout signature, enforces `403 TRACKING_FORBIDDEN` before confirmation, for unauthorized customers, and immediately after trip completion.
4. **Goods Capacity Protection, Negotiation & Admin Audit Logs**: Rejects overloaded shipments (`409 CAPACITY_EXCEEDED`), processes driver/customer counter-offers, verifies admin KYC approval and immutable `admin_audit_logs`.

## Dev Test Accounts
- **Admin**: `admin@smartreturnride.in` / `Admin@SRR2026!`
- **Verified Passenger Driver**: `+919822001101` (Rajesh Deshmukh, Innova 7-seater RC)
- **Verified Goods Driver**: `+919822001103` (Vikram Shinde, Bolero Pickup & Tata Ace)
- **Pending KYC Driver**: `+919822001104` (Mahesh Kulkarni)
- **Customer**: `+919823002201` (Aarav Joshi)
