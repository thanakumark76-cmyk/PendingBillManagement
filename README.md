# Distribution Pending Bill Management System

This is a browser-only HTML, CSS, and JavaScript application. It does not use Supabase, Node.js, PHP, or a database.

## Data storage

The application stores accounts, companies, representative allocations, invoices, delivery updates, and activity logs in browser `localStorage`.

Data persists after refresh in the same browser and origin. Clearing browser data removes the application records.

## Default login

- Username: `admin`
- Password: `Admin@123`

Change the Admin password after login.

## Run locally

Open `login.html` directly in Chrome. The JavaScript files are loaded as classic scripts, so ES module restrictions for `file://` pages do not apply.

The app also works from GitHub Pages or any static web server.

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

## Browser limitation

`localStorage` is local to each browser/device and is not synchronized between users. This version is suitable for local or single-browser demonstration and operation, not for simultaneous multi-user database operations.
