# DeviceVault Mobile

A native mobile app project for the Android-first DeviceVault brief. It uses React Native with Expo, a black and white interface, and SQLite for on-device records.

## Run on an Android phone

1. Install Node.js 22.13 or newer.
2. Open a terminal in this folder and run `npm install`.
3. Install the Expo Go app on your Android phone, then run `npx expo start`.
4. Scan the QR code with Expo Go while your computer and phone are on the same network.

If Expo Go on your phone does not support SDK 58, create an Expo development build instead. Building directly with `npx expo run:android` requires Android Studio, Android SDK tools, and Java on the development machine.

## Included screens and actions

- Home dashboard with devices, warranty coverage, documents, repair totals, upcoming warranty dates, and recent activity.
- Device inventory with search, warranty filters, and a detail sheet.
- Add devices with category, model, purchase date, warranty end date, serial number, and purchase price.
- Attach a PDF or image to a device document record and open it from the app.
- Add repair records with service date, provider, notes, and cost.
- Bottom tab navigation and responsive native layouts.

## Local data

Device, document, and repair rows are saved in the app's SQLite database. Attached files are copied to the app's private document folder. The first launch seeds sample records. The app does not yet have accounts, cloud sync, or a shared backend; the data stays on the phone. Example prices use USD.

## Project structure

- `App.tsx` — mobile screens, forms, and navigation.
- `src/database.ts` — SQLite schema, sample records, and local file storage.
- `src/types.ts` — app data types.
- `app.json` — Expo and Android app settings.

## Expo references

- [Create an Expo app](https://docs.expo.dev/tutorial/create-your-first-app/)
- [Expo SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/)
- [Expo DocumentPicker](https://docs.expo.dev/versions/latest/sdk/document-picker/)
