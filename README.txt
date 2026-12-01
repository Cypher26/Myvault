MyVault — Complete Local Project
================================

Run with the local backend (recommended)
1. Install Node.js 18 or later.
2. Extract the project ZIP.
3. Double-click start-server.bat, or open a terminal in this folder and run: npm start
4. Open http://localhost:8000

The first launch includes an iPhone 18 Pro Max example with ₹30,000 down payment and a 12-month EMI estimate at illustrative 12% APR. You can open MyVault.html for a standalone browser version, or use the local backend below for login and per-account saving. The app includes local email/password registration and login. Passwords are stored as salted scrypt hashes. Each account's product data, documents metadata, EMI calculator plans with first due date/time, installment count and payment history, insurance policies, and reminder settings are saved separately under data/users/. Account profiles are saved in data/accounts.json. A health endpoint is available at http://localhost:8000/api/health.

Use the download icon beside the notification bell to export one product with its related records as JSON, all product details as CSV, or a vault-data JSON backup.

Files
- index.html: Main app page.
- myvault-upgrade.js: EMI, insurance, scanner, notification, and API integration.
- server.js: Local API and static file server; no npm dependencies.
- package.json: Start command.
- MyVault.html: Single-file browser-only version.
- start-server.bat: Windows launcher.

Important limits
This is a local backend, not a hosted production service. It does not include email verification, Google sign-in, password-reset emails, cloud sync, email delivery, or a hosted PostgreSQL database. Sessions are held in server memory and end when the server restarts. Product photos and policy files are stored in this browser's IndexedDB; the server stores their metadata. Catalog image search sends the product name, brand, and model to UPCitemdb after confirmation. The catalog scanner and OCR load libraries/services from the internet. Barcode camera scanning requires opening the localhost address.
