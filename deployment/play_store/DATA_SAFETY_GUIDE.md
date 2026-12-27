# Google Play Console — Data Safety Form Guide

This guide documents the exact declarations required in Google Play Console under **App Content → Data Safety** for both Smart Return Ride Android applications.

---

## 1. Customer App (`in.smartreturnride.customer`)

### Overview Questions
- **Does your app collect or share any of the required user data types?** `Yes`
- **Is all of the user data collected by your app encrypted in transit?** `Yes` (HTTPS/TLS 1.2+ and WSS)
- **Do you provide a way for users to request that their data is deleted?** `Yes` (In-app account deletion request + web URL `https://smartreturnride.in/delete-account`)

### Data Types Collected
| Category | Data Type | Collected | Shared | Ephemeral? | Purpose |
|---|---|---|---|---|---|
| **Location** | Approximate location | Yes | No | No | Search nearby pickup/drop cities |
| **Location** | Precise location | Yes | Yes (with assigned driver during active booking) | No | Pickup pin selection & active trip coordination |
| **Personal info** | Name | Yes | Yes (with assigned driver for booking) | No | Account management, booking identification |
| **Personal info** | Phone number | Yes | Yes (with assigned driver upon booking confirmation) | No | OTP authentication, driver coordination (`tel:` call) |
| **Personal info** | Address (Saved Addresses) | Yes | No | No | Quick pickup/drop selection |
| **Financial info** | Purchase history | Yes | No | No | Booking invoices, refunds, Razorpay payment history |
| **Photos and videos** | Photos (Profile photo, Goods photos) | Yes | Yes (Goods photos shared with driver on request) | No | Goods load inspection & profile |
| **Messages** | Other in-app messages | Yes | Yes (between customer & assigned driver) | No | Trip pickup/negotiation chat |
| **Device or other IDs** | Device / FCM push token | Yes | No | No | Booking status & trip arrival notifications |

> **Note on Razorpay**: Card/UPI credentials are entered directly in Razorpay's PCI-DSS compliant SDK checkout sheet and are NOT stored on Smart Return Ride servers.

---

## 2. Driver App (`in.smartreturnride.driver`)

### Overview Questions
- **Does your app collect or share any of the required user data types?** `Yes`
- **Is all of the user data collected by your app encrypted in transit?** `Yes` (HTTPS/TLS 1.2+ and WSS)
- **Do you provide a way for users to request that their data is deleted?** `Yes` (`https://smartreturnride.in/delete-account` + in-app settings)

### Data Types Collected
| Category | Data Type | Collected | Shared | Ephemeral? | Purpose |
|---|---|---|---|---|---|
| **Location** | Precise & Approximate location (including **Background Location** during active ongoing trips) | Yes | Yes (only with customers who have an active/confirmed booking on that trip, plus Admin safety monitoring) | No (last trip breadcrumb/audit) | Live vehicle tracking during active trips; automatically stops when trip completes or cancels |
| **Personal info** | Name, Phone number | Yes | Yes (shared with booked customers) | No | Driver OTP auth, KYC identity, customer contact |
| **Personal info** | Driver KYC IDs (Driving Licence, Vehicle RC, Insurance, Permit/Fitness) | Yes | No (Admin verification only) | No | Regulatory compliance & fraud prevention |
| **Photos and videos** | Photos (KYC docs, Vehicle photos) | Yes | Vehicle photo shown to customers; KYC docs Admin-only | No | Driver onboarding & vehicle verification |
| **Financial info** | Earnings & payout records | Yes | No | No | Driver earnings dashboard & settlement |
| **Messages** | In-app booking chat | Yes | Yes (with booked customer) | No | Pickup coordination & fare negotiation |
| **Device or other IDs** | FCM push token | Yes | No | No | New booking request alerts |

---

## 3. Compliance Checklist Before Play Console Submission
- [ ] Privacy Policy URL hosted at `https://smartreturnride.in/privacy-policy` and linked in Play Console + inside both apps' Settings screen.
- [ ] Account deletion URL hosted at `https://smartreturnride.in/delete-account` matching Play Console's Account Deletion policy.
- [ ] Background location prominent disclosure dialog shown inside Driver App *before* system `ACCESS_BACKGROUND_LOCATION` prompt.
