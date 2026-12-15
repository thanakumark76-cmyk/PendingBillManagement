# Distribution Pending Bill Management System

This is a static HTML, CSS, and JavaScript application backed by a shared Firebase Firestore database.

## Data storage

The application stores accounts, companies, representative allocations, invoices, delivery updates, and activity logs in the `pendingBillApp/data` Firestore document.

All devices using the same Firebase project read and write the same records.

## Default login

- Username: `admin`
- Password: `Admin@123`

Change the Admin password after login.

## Run locally

The app works from GitHub Pages or any static web server. Use HTTPS because Firebase Authentication and Firestore require secure browser contexts.

## GitHub Pages

1. Create a GitHub repository.
2. Upload the complete project.
3. In repository Settings > Pages, deploy from the `main` branch and `/ (root)`.
4. Open the GitHub Pages URL.

The application uses relative paths and can run as static frontend-only hosting.

## Features

- Admin, Manager, Storekeeper, and Representative dashboards
- Company and account management
- One active company allocation per representative
- Pending bill creation and editing before processing
- Storekeeper delivery updates
- Manager delivery confirmation/rejection
- Representative-only invoice visibility
- Completed invoice history
- Activity logs
- CSV export and print reports
- JSON backup download and restore
- Mobile-responsive layout

## Firebase setup

1. In Firebase Console, create or open the `peddingbill` project.
2. Create a Firestore Database in production mode.
3. In Authentication > Sign-in method, enable **Anonymous**.
4. Publish the rules in `firestore.rules` to the Firebase project. With Firebase CLI, run `firebase deploy --only firestore:rules --project peddingbill`.
5. Deploy the project to GitHub Pages.

The Firebase web configuration is stored in `js/store.js`. It is a public browser configuration, not a private server key. Firebase security rules still control database access.
