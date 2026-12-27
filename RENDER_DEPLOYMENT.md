# Smart Return Ride — Render Production Deployment Guide

Follow these steps to deploy your Node.js TypeScript backend and PostgreSQL database to **Render** (render.com):

---

### Step 1: Connect GitHub to Render
1. Log in to your [Render Dashboard](https://dashboard.render.com/).
2. Click **New** -> **Blueprint**.
3. Connect your GitHub repository containing the `smart-return-ride` project.
4. Render will automatically detect the [`render.yaml`](file:///C:/Users/ATUL/Downloads/my-agent-workspace/render.yaml) file in the root directory.

---

### Step 2: Configure Environment Variables in Render
In your Render Web Service settings, ensure the following production environment variables are configured:
- `NODE_ENV`: `production`
- `PORT`: `4000`
- `DATABASE_URL`: Automatically linked from your Render PostgreSQL database instance.
- `JWT_ACCESS_SECRET`: Secure 32+ character random secret.
- `JWT_REFRESH_SECRET`: Secure 32+ character random secret.
- `SMS_OTP_WEBHOOK_URL`: Your production SMS gateway webhook URL (Fast2SMS / MSG91 / Twilio).
- `SMS_OTP_API_KEY`: Your SMS provider API key.
- `GOOGLE_MAPS_API_KEY`: Your production Google Maps API key.
- `CORS_ORIGINS`: `https://your-frontend-domain.com`

---

### Step 3: Run Database Migrations
Once your PostgreSQL database and Web Service are deployed on Render:
1. Open the Render Shell for your `smart-return-ride-backend` service.
2. Run the database migration script to set up PostGIS spatial extensions and tables:
   ```bash
   npm run build
   node dist/backend/database/migrate.js
   ```

---

### Step 4: Update Android Production API URL
After Render provides your permanent HTTPS URL (e.g., `https://smart-return-ride-backend.onrender.com`):
1. Re-build your Flutter Android release APK pointing to your new production URL:
   ```bash
   flutter build apk --release --dart-define=API_BASE_URL=https://smart-return-ride-backend.onrender.com/api/v1 --dart-define=WS_URL=wss://smart-return-ride-backend.onrender.com/ws
   ```
2. The APK will be generated at:
   `customer_android_app/build/app/outputs/apk/release/app-release.apk`
