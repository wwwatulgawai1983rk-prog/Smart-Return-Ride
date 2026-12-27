# Privacy Policy — Smart Return Ride

**Effective Date:** November 29, 2026  
**Entity:** Smart Return Ride ("we", "our", "us")  
**Applies To:** Smart Return Ride Customer Android App (`in.smartreturnride.customer`), Smart Return Ride Driver Android App (`in.smartreturnride.driver`), and Admin Web Portal.

---

## 1. Information We Collect
1. **Account & Contact Information:** Mobile phone number (for OTP verification), full name, language preference (English, Hindi, Marathi), and saved addresses.
2. **Driver Verification & Vehicle Information (Driver App):** Driving Licence, Vehicle Registration Certificate (RC), Insurance, Permit/Fitness certificates, vehicle registration number, seating layout or cargo capacity, and vehicle photographs.
3. **Location Information:**
   - **Customer App:** Foreground GPS location (when permitted) to detect pickup points and display live trip progress on maps.
   - **Driver App:** Foreground and, during an **Ongoing** trip when the driver enables location sharing, **Background Location** to stream real-time vehicle coordinates to customers with confirmed bookings on that specific trip and to our safety monitoring system. Location streaming terminates automatically when the trip is marked **Completed** or **Cancelled**.
4. **Booking, Chat & Goods Media:** Trip origin/destination/stops, seat selections, goods weight/dimensions/photos, fare negotiation counter-offers, and in-app chat messages.
5. **Payment Information:** Order IDs, transaction status, commission, and refund records processed via **Razorpay**. We do not store raw credit/debit card numbers, CVV, or UPI PINs.
6. **Device & Notification Tokens:** Firebase Cloud Messaging (FCM) device tokens to deliver booking and trip updates.

## 2. How We Use Information
- Match customers with compatible return-route drivers using our Smart Route Matching Engine.
- Prevent double-booking of seats and enforce safe commercial cargo weight limits.
- Verify driver eligibility and maintain platform safety via KYC document review.
- Facilitate secure Razorpay payments, platform commission accounting, and cancellation refunds.
- Provide live GPS trip tracking strictly to authorized parties of an active booking.

## 3. Data Sharing & Privacy Controls
- **Authorized Trip Participants Only:** A customer's phone number and pickup details are shared only with the driver of their booking; a driver's live GPS coordinates are blocked for unauthorized users and stopped immediately upon trip completion or cancellation.
- **Third-Party Processors:** Google Maps Platform (routing, places, map tiles), Razorpay (payments & refunds), Firebase Cloud Messaging (push notifications), and SMS/OTP gateway providers.
- **We Never Sell Personal Data.**

## 4. Data Retention & Security
- All API and WebSocket communications are encrypted in transit using TLS (HTTPS/WSS).
- Passwords and tokens are cryptographically hashed/signed; admin actions are recorded in immutable audit logs.
- KYC and transaction records are retained as required by Indian transport and tax regulations.

## 5. User Rights & Account Deletion (India DPDP Act Compliance)
You may access, update, or request deletion of your account and personal data at any time:
- In-App: **Profile → Settings → Request Account Deletion**
- Web / Email: `https://smartreturnride.in/delete-account` or `privacy@smartreturnride.in`

Requests are processed within 30 days, subject to statutory retention obligations for completed financial transactions.

## 6. Contact Us
Data Protection & Grievance Officer  
Email: `privacy@smartreturnride.in`  
Location: Pune, Maharashtra, India
