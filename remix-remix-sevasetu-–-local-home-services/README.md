# Service Company — Home & Personal Services Platform

Service Company is a full-stack marketplace connecting customers across major Indian cities with verified home repair technicians, electricians, plumbers, cleaners, and men's and women's salon/wellness professionals.

---

## Architecture & Folder Structure

- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4 + Leaflet (`OpenStreetMap`) + Socket.io Client
- **Backend**: Express (`server.ts`) + Socket.io + JWT Authentication + `bcryptjs` + `multer` uploads + AES-256-GCM encrypted verification document vault + Geo/Pincode proxy cache
- **Persistence**: Atomic JSON stores under `.data/` (optional Firebase Firestore/Auth sync supported via `firebase-blueprint.json` and `firestore.rules`)

```text
├── server.ts                         # Express API, JWT auth, RBAC, Geo proxy routes, Socket.io live tracking
├── src/
│   ├── App.tsx                       # Client router (/ , /category/:slug, /provider/:id, /book/:providerId, /become-provider, /admin)
│   ├── types.ts                      # Shared TypeScript interfaces (SavedAddress, SelectedLocation, LiveTracking, Waitlist)
│   ├── context/AppContext.tsx        # Auth tokens in memory, Socket.io real-time & tracking sync, address CRUD
│   ├── data/indiaLocations.json      # Canonical dataset of all 28 Indian States and 8 Union Territories with coordinates
│   ├── data/indianCities.ts          # Cascading state/city helpers, aliases, and coordinate lookup
│   ├── data/seedCatalog.ts           # Canonical 26 categories (Home, Men, Women), services, and seeded providers
│   ├── utils/location.ts             # Pincode validation, Haversine distance, ETA, address validation, geocoding helpers
│   ├── utils/voiceBooking.ts         # Hindi, Hinglish & English voice transcript parser for category, date & time slot
│   ├── utils/passportPdf.ts          # QR-embedded Worker Skill Passport PDF generator (jsPDF + qrcode)
│   └── utils/validation.ts           # Pure validators, cancellation rules, state/city/pincode/nearest provider filters
│   ├── components/
│   │   ├── Layout.tsx                # Navbar, cascading city/pincode picker trigger, voice search, notification bell, footer
│   │   ├── VoiceInputButton.tsx      # Web Speech API (hi-IN / en-IN) mic button + Hinglish toggle + typing fallback
│   │   ├── PriceEstimatorModal.tsx   # 1-3 photo problem estimator modal with AI Vision + rule fallback & Book CTA
│   │   ├── LocationSelector.tsx      # Reusable State > City > Pincode selector with reverse pincode auto-fill
│   │   ├── LocationMapPicker.tsx       # Interactive Leaflet OpenStreetMap pin picker, search autocomplete, GPS detection
│   │   ├── AddressForm.tsx           # Full Indian delivery address form with map sync and live validation
│   │   ├── LiveTrackingMap.tsx       # Real-time Socket.io tracking map showing moving professional, route & ETA
│   │   ├── AdminBookingsMap.tsx      # Interactive Leaflet map view for Admin bookings across India
│   │   ├── CitySelectionModal.tsx    # Navbar modal combining LocationSelector + LocationMapPicker
│   │   └── CategoryIcon.tsx          # Lucide icon mapper for dynamic categories
│   └── pages/
│       ├── LandingPage.tsx           # Logged-out landing page with Login / Sign up / Become a Provider
│       ├── HomePage.tsx              # Logged-in customer category hub, Emergency bar & quick feature cards
│       ├── ServicesPage.tsx          # Full catalog & provider search with voice + society neighbour filter
│       ├── CategoryProvidersPage.tsx # /category/:slug providers list with distance, pincode & society filter
│       ├── ProviderProfilePage.tsx   # Profile, Worker Skill Passport, QR PDF download, society badges & neighbour reviews
│       ├── BookingPage.tsx           # 5-step booking checkout with Voice pre-fill, Estimate attachment, Saved Addresses & OTP
│       ├── EmergencyPage.tsx         # /emergency instant dispatch (5->10->20 km widen), surcharge confirm & live map
│       ├── QuotesPage.tsx            # /quotes competitive bids (max 5), side-by-side sorting & 1-time counter-offer
│       ├── SocietyPage.tsx           # /society Mohalla / Society Mode directory & privacy-safe recommendations
│       ├── GroupBookingsPage.tsx     # /group-bookings neighbour bulk deals via invite link & tier discounts
│       ├── RegisterPage.tsx          # Customer signup & 6-step Become a Provider onboarding
│       ├── CustomerDashboard.tsx     # Live tracking map, OTP, estimates, recommend neighbour, society & WhatsApp opt-in
│       ├── ProviderDashboard.tsx     # Emergency toggle & alerts, quotes bidding, group accept, Skill Passport upload & earnings
│       ├── AdminLoginPage.tsx        # Admin portal login & first-run passcode claim at /admin
│       └── AdminDashboard.tsx        # Overview, KYC + cert verification, estimator rules, emergency/quote/society/group/WhatsApp controls
├── serverFeatureRoutes.ts            # Modular backend endpoints for Estimator, Emergency, Quotes, Society, Passport, Groups & WhatsApp
└── src/utils/validation.test.ts      # Node.js unit test suite
```

---

## Implemented Features Overview

1. **Hindi & Voice Booking**: Web Speech API (`hi-IN` & `en-IN`) with Hindi / Hinglish / English toggle on search bars and booking form; detects service category, date, and time slot with confirm/edit modal and typing fallback; full Hindi UI toggle (`EN` / `हिंदी`).
2. **Fair Price Estimator**: Upload 1–3 photos + text/voice description for probable fault, INR range, time, and parts. Uses `GEMINI_API_KEY` or `ANTHROPIC_API_KEY` vision API when configured, or an Admin-editable DB rule-based estimator fallback, plus overcharge warnings for providers and Admin.
3. **Emergency Mode**: Urgent red bar (`Pipe Leak`, `Power Cut or Short Circuit`, `Gas or Water Heater Problem`, `Lock or Door Problem`, `Fan or AC Failure`, `Other`), GPS confirmation + Admin surcharge, automatic radius widening (`5 km -> 10 km -> 20 km`), real-time Socket.io chime alerts, single-accept atomic lock, and live customer tracking with OTP.
4. **Bargain / Quote System**: Post job with photos/budget -> up to 5 providers bid -> side-by-side comparison & sorting -> max 1 counter-offer -> customer accept auto-creates a Booking and declines competing quotes.
5. **Mohalla / Society Mode**: Join or propose an apartment/society, filter providers used by neighbours, view aggregated counts (`Booked Xx in your society`, `Recommended by Y neighbours`) and neighbour-first reviews with zero resident PII.
6. **Worker Skill Passport**: Public `/provider/:id` career metrics (completed jobs, repeat customers, category breakdown, rating trend, response time — never public earnings), provider PDF/image skill certificate uploads (`Self-declared` -> `Verified by Admin`), visibility toggles, and downloadable QR PDF.
7. **Group Booking**: Create/join society deals via `/group-bookings?code=...` invite link with live progress bar and Admin-configured tier discounts; auto-generates individual bookings with unique OTPs once accepted.
8. **WhatsApp Booking & Reminders**: `/api/webhooks/whatsapp` (Meta Cloud API & Twilio HMAC verified), multi-turn Hindi/Hinglish/English booking bot, 24h & 1h reminders, `On the Way` and payment receipt notices, `STOP`/`START` opt-out, and an Admin WhatsApp Simulator.

---

## Environment Variables (`.env`)

All sensitive keys live strictly on the server (never prefixed with `VITE_`). When external keys are omitted, built-in fallback/sandbox modes keep every workflow functional:

| Key | Purpose | Fallback if Unset |
|---|---|---|
| `GEMINI_API_KEY` | Gemini Vision analysis for Fair Price Estimator | DB Category Rate Rules Fallback |
| `ANTHROPIC_API_KEY` | Optional Claude Vision model for Fair Price Estimator | Falls back to Gemini / DB Rules |
| `WHATSAPP_CLOUD_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Meta WhatsApp Cloud API delivery & signature verification | Sandbox Simulator + Outbound Log |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`, `TWILIO_SMS_FROM` | Twilio WhatsApp/SMS delivery & webhook verification | Sandbox Simulator + Outbound Log |
| `JWT_SECRET`, `JWT_REFRESH_SECRET`, `DOC_ENCRYPTION_KEY` | Auth token signing & Aadhaar vault encryption | Auto-generated ephemeral/local dev keys |
| `ADMIN_EMAIL`, `ADMIN_PASSCODE`, `ADMIN_WHATSAPP_PHONE` | Admin portal credentials | First-run Admin setup at `/admin` |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `UPI_MERCHANT_VPA` | Live payment order verification | Built-in test/UPI payment modal |
| `DEMO_MODE` | Show demo professionals across all 26 categories and every Indian location (`true` / `false`) | Defaults to `true` (switchable live in Admin Panel) |

---

## Core API & Real-Time Endpoints

- **Geo & Waitlist**: `GET /api/geo/pincode/:pin`, `GET /api/geo/search`, `GET /api/geo/reverse`, `POST /api/location-waitlist`
- **Auth & Uploads**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/admin-login`, `POST /api/otp/send`, `POST /api/uploads` (images & certificate PDFs)
- **Bookings & Tracking**: `GET /api/store/public`, `POST /api/bookings`, `PATCH /api/bookings/:id/status`, `POST /api/bookings/:id/complete`, `PATCH|DELETE /api/bookings/:id/location`
- **Estimator**: `GET /api/estimator/rules`, `PUT /api/admin/estimator/rules/:categoryId`, `POST /api/estimator/estimate`
- **Emergency**: `GET /api/emergency/settings`, `PATCH /api/admin/emergency/settings`, `GET /api/admin/emergency/logs`, `PATCH /api/provider/emergency-toggle`, `POST /api/emergency/request`, `POST /api/emergency/:id/widen`, `POST /api/emergency/:id/accept`, `POST /api/emergency/:id/cancel`
- **Quotes**: `GET|POST /api/quotes`, `POST /api/quotes/:id/bid`, `POST /api/quotes/:id/counter/:quoteId`, `POST /api/quotes/:id/respond-counter/:quoteId`, `POST /api/quotes/:id/accept/:quoteId`, `PATCH /api/admin/quotes/settings`, `DELETE /api/admin/quotes/:id/cancel`
- **Societies & Passport**: `GET|POST /api/societies`, `POST /api/users/me/society`, `PATCH /api/admin/societies/:id`, `POST /api/providers/:uid/recommend`, `GET /api/societies/:id/providers`, `GET /api/providers/:uid/passport`, `POST|DELETE /api/provider/certificates`, `PATCH /api/provider/passport-settings`, `PATCH /api/admin/providers/:uid/certificates/:certId`
- **Group Bookings & WhatsApp**: `GET|POST /api/group-bookings`, `POST /api/group-bookings/:id/join`, `POST /api/group-bookings/:id/accept`, `POST /api/group-bookings/:id/cancel`, `PATCH /api/admin/group-bookings/settings`, `POST /api/user/whatsapp-optin`, `GET|POST /api/webhooks/whatsapp`, `GET /api/admin/whatsapp/logs`, `POST /api/admin/whatsapp/simulate`, `POST /api/admin/whatsapp/run-reminders`

---

## Local Development

```bash
npm install
npm run dev
```

## GitHub Pages

Set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The `Deploy GitHub Pages` workflow builds the frontend from this directory and publishes it at `https://adarshgga1234-commits.github.io/local-home-servies-/`. GitHub Pages serves static files only; Express API features such as sign-in, bookings, uploads, and live tracking need the backend hosted separately.

Run tests, Firestore rules verification, and production build checks:

```bash
npm run seed:demo
npx tsx --test src/utils/validation.test.ts serverFeatureRoutes.test.ts
npx eslint firestore.rules
npm run lint
npm run build
```

---

## Seeded Demo Accounts

> Full Aadhaar numbers are never stored in plain text — verification records store only the masked last 4 digits alongside encrypted document images.

- **Customers** (Password: `Customer@123`):
  - `customer1@servicecompany.in` (Aarav Mehta — Delhi, Vasant Kunj Heights society)
  - `customer2@servicecompany.in` (Neha Kapoor — Mumbai)
  - `customer3@servicecompany.in` (Rohan Verma — Bengaluru)
  - `customer4@servicecompany.in` (Ananya Joshi — Pune)
  - `customer5@servicecompany.in` (Siddharth Nair — Hyderabad)
- **Approved Service Providers** (Password: `Provider@123`):
  - `pro.rajesh@servicecompany.in` (Rajesh Sharma — Plumbing & Carpentry, Verified Skill India cert)
  - `pro.karan@servicecompany.in` (Karan Malhotra — Men's Salon & Grooming)
  - `pro.priya@servicecompany.in` (Priya Nair — Women's Salon, Skin Care & Makeup)
- **Pending Provider Application** (Password: `Provider@123`):
  - `pro.pending@servicecompany.in` (Vikram Deshmukh — Pending Admin Review)
- **Admin Portal** (`/admin`):
  - Open `/admin` and use first-run setup (or set `ADMIN_EMAIL` / `ADMIN_PASSCODE` in `.env`) to access the Admin dashboard.
