# Aurelia Bistro POS — Restaurant Billing System

A full-stack Restaurant Point-of-Sale (POS) and GST Billing System priced in **Indian Rupees (`₹` / INR)**, built with **React**, **TypeScript**, **Tailwind CSS**, **Express**, **Drizzle ORM**, **Cloud SQL PostgreSQL**, **Firebase Authentication**, and real-time **Gemini Live Speech-to-Speech Counter Translation**.

**Live Demo:** [Launch Aurelia Bistro POS](https://ais-pre-y32jki7lmwiqpegypdfne3-723421752846.asia-southeast1.run.app)

---

## Core Features

### 1. Role-Based Authentication & Staff Management
- Google Sign-In powered by **Firebase Authentication** with server-side ID token verification (`firebase-admin`) on every protected API endpoint.
- Role-based access control (**Admin** and **Cashier** roles) persisted in PostgreSQL.
- Admin controls to promote/demote staff roles, toggle active status, and manage terminal access.

### 2. Restaurant Operations Dashboard
- Real-time KPI strip displaying **Today's Revenue (`₹`)**, **Total Orders**, **Active Menu Dishes**, and **Issued Invoices & Discounts**.
- Interactive **Chart.js** visualizations for 7-day revenue trajectories and payment tender distribution (**Cash**, **UPI**, **Card**).
- Popular dishes ranking and recent transaction ledger with direct invoice preview links.

### 3. Culinary Menu Catalog (Including Karnataka & Indian Cuisine)
- Curated multi-cuisine catalog featuring **Karnataka Specials** (Bengaluru Benne Masala Dosa, Mysuru Bisi Bele Bath, Mangalorean Chicken Ghee Roast, Ragi Mudde & Nati Koli Saaru, Maddur Vada, Neer Dosa) and **Indian Classics** (Old Delhi Butter Chicken & Garlic Naan, Hyderabadi Saffron Dum Biryani, Mysuru Ghee Mysore Pak, Chikmagalur Filter Kaapi) alongside continental plates.
- Live search, category filtering across 8 categories, dietary indicators (Vegetarian / Non-Veg), and Admin CRUD operations (add, edit, availability toggle, delete/archive).

### 4. Customer Order & Precision Billing Engine
- Support for **Dine-In** (with table assignment) and **Takeaway** counter orders.
- Integer-cent (`HALF_UP`) financial calculation engine preventing floating-point drift:
  - `Subtotal = Sum(Unit Price × Quantity)`
  - Interchangeable **Percentage** or **Fixed (`₹`)** discount strategies (plus one-click promo codes like `GOLD10`, `WELCOME100`, `CHEF15`)
  - Configurable **GST (`5.00%` default)** and **Service Charge (`5.00%` default)**
  - Live bill preview before checkout (`Save Pending` or `Pay & Invoice`)

### 5. Payment Settlement, Invoices & Exports
- Multi-tender payment tracking (**Cash**, **UPI**, **Card**) with transaction reference numbers and unique `ORD-*` / `INV-*` numbering.
- Printable tax invoice view (`@media print`) and native downloadable **PDF Invoices** via **jsPDF**.
- Financial reports summarizing Daily, Weekly, and Monthly sales, GST collected, and discount utilization with **CSV** and **PDF** exports.

### 6. Live Speech-to-Speech Counter Translator
- Real-time bidirectional voice translation drawer powered by `gemini-4-live-translate` over a server-side WebSocket bridge (`/ws/translate`).
- Captures `16 kHz` PCM microphone audio and plays back gapless `24 kHz` PCM translated audio with live bilingual transcripts across 70+ languages.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Chart.js, jsPDF |
| **Backend** | Node.js, Express, WebSocket (`ws`), `@google/genai` |
| **Database & ORM** | Cloud SQL for PostgreSQL, Drizzle ORM, `pg` |
| **Authentication** | Firebase Authentication (`firebase` client + `firebase-admin` token verifier) |
| **Build & Dev** | Vite 8, `tsx`, TypeScript (`tsc`) |

---

## Relational Database Schema

The PostgreSQL schema in `src/db/schema.ts` models 12 normalized tables with foreign key constraints:

- `roles` & `users` — Staff identities, Firebase UIDs, staff codes, and RBAC assignments
- `restaurant_settings` — Restaurant metadata, GSTIN (`29AABCA9941B1Z5`), default GST/service charge rates, and currency symbol (`₹`)
- `categories` & `menu_items` — Course categories, pricing, dietary flags, prep times, and imagery
- `customers` — Guest directory and loyalty points
- `discounts` — Active percentage and fixed-rupee promotional codes
- `orders` & `order_items` — Dine-in/takeaway tickets and itemized line totals
- `bills` — Calculated subtotals, discounts, taxable base, GST, service charges, and grand totals
- `payments` & `invoices` — Payment tenders (`CASH`, `UPI`, `CARD`), transaction references, and issued tax invoices

---

## Project Structure

```text
├── server.ts                  # Express API server, Vite middleware, & /ws/translate bridge
├── src/
│   ├── App.tsx                # Workspace shell, navigation, and state orchestration
│   ├── index.css              # Tailwind CSS v4 tokens, typography, and print styles
│   ├── db/
│   │   ├── schema.ts          # Drizzle ORM PostgreSQL schema (12 tables)
│   │   ├── drizzle.config.ts  # Drizzle Kit configuration
│   │   ├── index.ts           # PostgreSQL connection pool
│   │   └── repository.ts      # Atomic user sync, seeding, and order queries
│   ├── lib/
│   │   ├── billing-engine.ts  # Exact cent-based discount, GST, and total calculations
│   │   ├── firebase.ts        # Client Firebase Auth & authenticated fetch helper
│   │   ├── firebase-admin.ts  # Server Firebase Admin ID token verification
│   │   └── pdfExport.ts       # jsPDF invoice/report generators & CSV export
│   ├── middleware/
│   │   └── auth.ts            # Express Bearer token verification middleware
│   ├── components/
│   │   ├── AuthGate.tsx
│   │   ├── DashboardView.tsx
│   │   ├── MenuView.tsx
│   │   ├── CreateOrderView.tsx
│   │   ├── InvoicesAndBillingView.tsx
│   │   ├── ReportsView.tsx
│   │   ├── SettingsAndUsersView.tsx
│   │   ├── LiveTranslatorDrawer.tsx
│   │   ├── ChartPanel.tsx
│   │   └── DishVisual.tsx
│   └── types/
│       └── pos.ts             # Shared TypeScript domain interfaces
└── package.json
```

---

## Billing Calculation Engine

All financial calculations in `src/lib/billing-engine.ts` run in integer paise (`HALF_UP` rounding) to eliminate floating-point precision errors:

```text
Item Total     = Unit Price × Quantity
Subtotal       = Sum(Item Totals)
Discount       = Percentage (Subtotal × Rate / 100) OR Fixed Amount (capped at Subtotal)
Taxable Amount = Subtotal − Discount
GST            = Taxable Amount × GST % / 100
Service Charge = Taxable Amount × Service Charge % / 100
Grand Total    = Taxable Amount + GST + Service Charge
```

---

## API & WebSocket Endpoints

All `/api/*` endpoints (except `/api/health`) require a verified Firebase ID token via `Authorization: Bearer <token>`.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health check |
| `POST` | `/api/auth/sync` | Sync authenticated Firebase user into PostgreSQL |
| `GET` | `/api/bootstrap` | Load user profile, restaurant settings, categories, menu, discounts, and customers |
| `GET` | `/api/dashboard` | Real-time KPIs, 7-day sales trend, tender mix, popular items, and recent bills |
| `GET` | `/api/menu` | List all menu items |
| `POST` | `/api/menu` | Create a new dish (Admin) |
| `PUT` | `/api/menu/:id` | Update dish details, price, or availability (Admin) |
| `DELETE` | `/api/menu/:id` | Remove or archive a dish (Admin) |
| `GET` | `/api/orders` | List orders with itemized lines, bills, payments, and invoices |
| `POST` | `/api/orders` | Create a dine-in or takeaway order (`PENDING` or `COMPLETED` with instant settlement) |
| `POST` | `/api/orders/:id/settle` | Settle payment (`CASH`, `UPI`, `CARD`) for a pending order and issue an invoice |
| `GET` | `/api/invoices` | List issued tax invoices |
| `GET` | `/api/payments` | List payment transactions |
| `POST` | `/api/discounts` | Create a promotional percentage or fixed-rupee discount code (Admin) |
| `PUT` | `/api/settings` | Update restaurant GSTIN, tax %, service charge %, and contact details (Admin) |
| `GET` | `/api/users` | List staff accounts (Admin) |
| `PATCH` | `/api/users/:id/role` | Update staff role or active status (Admin) |
| `GET` | `/api/reports` | Daily, weekly, monthly, popular-item, and discount analytics |
| `WS` | `/ws/translate` | Bidirectional PCM audio proxy to `gemini-4-live-translate` |

---

## Environment Variables

Configure the following environment variables before running locally (see `.env.example`):

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"

# Cloud SQL PostgreSQL connection parameters
SQL_HOST="127.0.0.1"
SQL_USER="your_db_user"
SQL_PASSWORD="your_db_password"
SQL_DB_NAME="restaurant_billing"
SQL_ADMIN_USER="your_admin_user"
SQL_ADMIN_PASSWORD="your_admin_password"
```

Ensure `firebase-applet-config.json` is present in the project root for Firebase Authentication.

---

## Getting Started

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Push the database schema to PostgreSQL**
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   ```

3. **Start the development server (runs Express + Vite on port 3000)**
   ```bash
   npm run dev
   ```

4. **Type-check, build, and start in production**
   ```bash
   npm run lint
   npm run build
   NODE_ENV=production npm start
   ```
