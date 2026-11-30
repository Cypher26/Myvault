# MyVault v2 setup: login + maintenance and repair trackers

## What changed
- `login.html`: email/password sign-in and account creation using Supabase Auth.
- `auth.js`: session check, dashboard gate and sign-out.
- `supabase-config.js`: place for the Supabase project URL and publishable key.
- `MyVault.html`: existing dashboard plus maintenance and repair trackers under the Maintenance menu.
- `index.html`: redirects to the upgraded single-file dashboard.

## Step 1: Create your Supabase project
1. Visit https://supabase.com/ and sign in.
2. Create a new project. Choose a project name and a strong database password; save that password somewhere safe.
3. Wait for the project to finish provisioning.
4. Open Project Settings → API (or API Keys, depending on the dashboard layout).
5. Copy the Project URL and the publishable/anon public key. Do not copy or expose the `service_role` or secret key.

## Step 2: Add the project keys
1. Open `supabase-config.js` in VS Code.
2. Replace `PASTE_YOUR_PROJECT_URL_HERE` with your Project URL.
3. Replace `PASTE_YOUR_PUBLISHABLE_KEY_HERE` with the publishable/anon public key.
4. Save the file. These are browser public credentials; database access must still be protected by proper policies.

## Step 3: Enable email authentication
1. In Supabase, open Authentication → Providers → Email.
2. Make sure Email is enabled.
3. For a class demo, you may turn off email confirmation under Authentication settings so test accounts can sign in immediately. For a real deployment, keep confirmation enabled and configure your email/redirect URLs.
4. Under Authentication → URL Configuration, add your local site URL, e.g. `http://localhost:8000`, to Site URL / Redirect URLs.

## Step 4: Run MyVault locally
1. Keep all files in the same folder.
2. In VS Code, open this folder.
3. Open the terminal and run `python -m http.server 8000`.
4. Visit `http://localhost:8000/login.html`. Do not open the HTML with `file://`; use localhost.
5. Create an account, then sign in. The dashboard should open. If you sign out, it returns to the login page.

## Step 5: Use the trackers
1. Open Maintenance from the sidebar.
2. Use **Add service record** to record a product, service type, date, cost, provider, next service date and notes.
3. Switch to **Repair tracker** to create repair cases.
4. Update repair status directly in the table as the case moves from Reported to Collected.

## Important data/security notes
- The new maintenance and repair records are stored in this browser's localStorage, like the existing product list. They are not yet synced to Supabase, another browser, or the mobile app. Clearing browser storage can remove them.
- Supabase Auth protects dashboard entry once configured, but the existing products, documents, EMI and tracker data are still local-only. The next backend step is to create user-owned tables, enable Row Level Security (RLS), and migrate each feature to Supabase. Do not claim cross-device sync until that is implemented.
- Do not place a Supabase service-role/secret key in any frontend file.
- `index.html` now forwards to `MyVault.html`, which is the maintained single-file app.
