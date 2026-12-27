# Google Play Permissions Declaration & Background Location Justification

Google Play strictly reviews sensitive Android permissions—especially `ACCESS_BACKGROUND_LOCATION`. Use this document when completing the **App Content → Sensitive Permissions** declarations in Google Play Console.

---

## 1. Driver App (`in.smartreturnride.driver`) — Background Location Declaration

### Declared Permissions
- `android.permission.ACCESS_FINE_LOCATION`
- `android.permission.ACCESS_COARSE_LOCATION`
- `android.permission.ACCESS_BACKGROUND_LOCATION`
- `android.permission.FOREGROUND_SERVICE`
- `android.permission.FOREGROUND_SERVICE_LOCATION`

### Why Background Location Is Required (Play Console Written Justification)
> **Core Feature Requiring Background Location:**  
> Smart Return Ride Driver connects intercity passengers and goods senders with commercial drivers on active highway trips. While an active trip is in the `ONGOING` state, the driver frequently minimizes the Driver App to use full-screen Google Maps turn-by-turn navigation or receive phone calls while driving. Without background/foreground-service location updates, customers waiting at intermediate highway stops (e.g., Ahmednagar or Sambhajinagar along a Pune → Jalna route) lose real-time vehicle ETA and arrival tracking.
>
> **Strict Privacy Safeguards:**
> 1. Background location is **never** collected when the driver is offline or idle without an active ongoing trip.
> 2. The driver has an explicit **Location Sharing Toggle** on the active trip screen and sees a persistent Android foreground notification (`"Sharing live trip location with booked passengers"`) while streaming.
> 3. Location streaming **automatically stops** the moment the trip status transitions to `COMPLETED` or `CANCELLED`.
> 4. Coordinates are authorized via JWT and strictly restricted on the backend to customers holding a confirmed/ongoing booking on that trip.

### Prominent In-App Disclosure Copy (Must Appear Before OS Permission Prompt)
Display this dialog before requesting `ACCESS_BACKGROUND_LOCATION`:
> **Title:** Live Trip Location Sharing  
> **Body:** Smart Return Ride Driver collects location data to enable real-time vehicle tracking and ETA updates for your booked passengers/goods senders **even when the app is closed or not in use** (for example, while you use Google Maps navigation during an ongoing trip). Location sharing starts only during an active trip and stops automatically when you complete or cancel the trip.  
> **Buttons:** `Allow During Active Trips` / `Not Now`

### Demo Video Requirements for Google Play Review
Record a 30–60 second unedited screen recording on a physical Android device showing:
1. Driver tapping **Start Trip** on an active booking.
2. The prominent in-app disclosure modal appearing before the Android system location permission dialog.
3. Granting *"Allow all the time"* and verifying the persistent foreground service notification appears.
4. Minimizing the Driver App (e.g., switching to Google Maps navigation) while the Customer App continues receiving live marker updates.
5. Returning to the Driver App and tapping **Complete Trip** (or toggling off sharing) and showing the foreground notification disappearing immediately.

---

## 2. Other Sensitive Permissions (Both Apps)

| Permission | App(s) | Justification |
|---|---|---|
| `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION` | Customer, Driver | Customer: detect current GPS location for pickup pin & search nearby return rides. Driver: publish pickup coordinates and stream active trip position. |
| `CAMERA` / `READ_MEDIA_IMAGES` | Customer, Driver | Customer: upload photos of goods packages for load estimation. Driver: capture and upload KYC documents (Driving Licence, RC, Insurance, Permit) and vehicle photos. |
| `CALL_PHONE` / `ACTION_DIAL` intent | Customer, Driver | One-tap phone call (`tel:`) between customer and assigned driver after booking confirmation for highway pickup coordination. (Prefer `ACTION_DIAL` via `url_launcher` so `CALL_PHONE` runtime permission is not even required!) |
| `POST_NOTIFICATIONS` | Customer, Driver | Real-time booking requests, counter-offer alerts, OTP/trip start alerts, and payment confirmations (Android 13+). |
| `INTERNET` / `ACCESS_NETWORK_STATE` | Customer, Driver | REST API communication, WebSocket live tracking & chat, Google Maps tiles, and Razorpay checkout. |
