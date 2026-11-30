MyVault v2 — Website project
============================

Start here
- login.html: Supabase email login and account creation
- MyVault.html: upgraded dashboard with maintenance + repair trackers
- index.html: redirects to MyVault.html
- auth.js: authentication/session handling
- supabase-config.js: your Supabase project URL and publishable key
- SETUP.md: full setup instructions

Quick start
1. Configure Supabase keys in supabase-config.js (see SETUP.md).
2. In the project folder run: python -m http.server 8000
3. Open http://localhost:8000/login.html

Trackers
Maintenance records capture product, service type, date, cost, provider, next service date and notes. Repair cases capture product, issue, date, status, cost, service centre and notes.

Important
The login uses Supabase Auth after configuration. Product, document, EMI, maintenance and repair records remain in browser storage for now. They do not sync across devices or with the mobile app until a Supabase database + Row Level Security integration is added. Never put a service_role/secret key in frontend code.
