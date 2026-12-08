# Taxi Tracker Pro

![Taxi Tracker Pro — driver and earnings dashboard](screenshots/preview.png)

A fleet-operations dashboard for minibus-taxi owners to track drivers, daily
takings, running costs and maintenance in one place.

## Features

- **Accounts** — owners sign up with email/password or Google. Each fleet's
  data is private to its owner, enforced by Firestore security rules.
- **Taxis** — registration, route, odometer, service counter, and expiry
  dates for the licence disc, roadworthy, insurance and operating permit.
  Scan a licence disc with the camera or from a photo to fill in the
  registration, make and model, and disc expiry.
- **Drivers** — phone, assigned taxi and a daily cash-in target.
- **Daily cash-in** — the hard cash each driver handed over, plus the petrol
  and other expenses paid from the fares that day. Total made is the two added
  together; targets and shortfalls are measured against the hard cash.
- **Driver logins** — invite a driver with a one-time link. They send in their
  own amounts, which only count once the owner confirms them. Per-driver
  restrictions: today only, own taxi only, hide target and shortfall.
- **Costs** — maintenance plus rank, association, insurance, tracking and
  finance payments, per taxi or for the whole fleet.
- **Dashboard** — this week's cash-in, shortfall, costs and net profit, plus
  alerts for expiring documents, services due and missing cash-ins.
- **Reports** — any date range; profit by taxi and driver performance;
  export to Excel (CSV) or print / save as PDF.
- **Offline-first** — data is cached on the device and changes made without
  signal sync automatically when the connection returns.

## Tech

`React 19` · `TypeScript` · `Vite` · `React Router` · `Chart.js` · `Firebase`

## Getting started

```bash
npm install
npm run dev
```

## Firebase setup

1. In the [Firebase console](https://console.firebase.google.com/) for the
   project, open **Authentication → Sign-in method** and enable
   **Email/Password** and **Google**.
2. Under **Authentication → Settings → Authorized domains**, add the domain
   the app is deployed to (e.g. your Vercel domain).
3. Deploy the security rules:

   ```bash
   firebase deploy --only firestore:rules
   ```

Data is stored under `fleets/{ownerUid}/` (`vehicles`, `drivers`,
`daily_entries`, `maintenance`, `fees`, `driver_access`, `submissions`).
Driver logins also use the top-level `invites` and `members` collections.

Deploy the security rules before releasing a version that changes them.
