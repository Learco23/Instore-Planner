# DOOH Planning Tool - Product Requirements Document

## Original Problem Statement
Build a DOOH (Digital Out-of-Home) Planning Tool with database tables, core logic calculations, dynamic pricing, availability & booking, geo filtering, UI components, forecast dashboard, data import/export functionality.

## User Personas
1. **Media Planners** - Create and manage advertising campaigns
2. **Sales Teams** - Generate offers and pricing quotes for clients
3. **Administrators** - Configure pricing, countries, surcharges, and system settings

## Core Requirements (Static)
- JWT-based authentication
- Campaign management with line items
- Dynamic pricing calculations (CPM-based)
- Store management with geo coordinates
- Leaflet map integration
- Excel import/export functionality
- Forecast dashboard with analytics

## What's Been Implemented (March 26, 2026)

### Backend (FastAPI + MongoDB)
- ✅ User authentication (register, login, JWT tokens)
- ✅ Countries CRUD with currency support
- ✅ Stores CRUD with geo data (lat/lng)
- ✅ Customers CRUD
- ✅ Campaigns CRUD with customer/country association
- ✅ Line Items with pricing calculations
- ✅ CPM Settings per country
- ✅ Surcharges configuration (time, geo, seasonal)
- ✅ Season Rules for multipliers
- ✅ Loop Settings (loop length, ad share %)
- ✅ Multipliers import
- ✅ Availability tracking
- ✅ Reservations management
- ✅ Pricing calculation engine
- ✅ Forecast summary API
- ✅ Time series data API
- ✅ Heatmap data API
- ✅ Country comparison API
- ✅ Store import (JSON/CSV/Excel)
- ✅ Campaign export to Excel

### Frontend (React + Tailwind + Shadcn)
- ✅ Login/Register pages with JWT
- ✅ Dashboard with stats overview
- ✅ Campaigns list with filters
- ✅ Campaign Builder with customer creation
- ✅ Line Item editor with store selection
- ✅ Stores page with Leaflet map
- ✅ Admin Panel (Countries, CPM, Surcharges, Seasons, Loop Settings)
- ✅ Forecast Dashboard with charts
- ✅ Import page for stores/multipliers
- ✅ Excel export functionality

### Core Business Logic
- ✅ slots_per_loop = (loop_length_seconds × ad_share_percentage) / spot_length
- ✅ playouts = slots_per_loop × hours × days × stores
- ✅ impressions = playouts × multiplier_value
- ✅ base_cpm = base_cpm_10s × (spot_length / 10)
- ✅ Targeting surcharges (time, geo)
- ✅ Seasonal multipliers
- ✅ gross_price = (impressions / 1000) × cpm

## Prioritized Backlog

### P0 (Critical - Done)
- [x] Authentication system
- [x] Campaign creation flow
- [x] Pricing calculations
- [x] Store management with map
- [x] Admin settings panel

### P1 (High Priority - Pending)
- [ ] Minimum order value validation (€3,000 warning/block)
- [ ] Reservation expiration (7-day auto-expire)
- [ ] Share of Voice = 1 constraint
- [ ] Availability blocking during booking

### P2 (Medium Priority)
- [ ] Advanced time slot selection for time targeting
- [ ] ZIP code radius filtering for geo targeting
- [ ] Bulk operations for line items
- [ ] Campaign status workflow (draft → active → completed)

### P3 (Nice to Have)
- [ ] User roles and permissions
- [ ] Campaign templates
- [ ] API rate limiting
- [ ] Audit logs

## Next Tasks
1. Implement reservation expiration cron job
2. Add availability validation before booking confirmation
3. Enhance line item editor with real-time pricing preview
4. Add time slot picker for time targeting
5. Implement ZIP radius filtering for geo targeting

## Technical Stack
- **Backend**: FastAPI, Motor (async MongoDB), PyJWT, pandas, openpyxl
- **Frontend**: React 19, TailwindCSS, Shadcn UI, Leaflet, Recharts
- **Database**: MongoDB
- **Auth**: JWT tokens (24-hour expiry)
