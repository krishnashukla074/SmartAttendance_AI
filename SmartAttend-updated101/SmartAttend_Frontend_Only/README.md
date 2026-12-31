# SmartAttend AI for Pratham
Original SmartAttend by Pratham, https://github.com/pratham-creates/smartattend
All rights reserved by the original owner. Keep third-party notices with the app.

## Test before replacing any site
Extract the ZIP. Use SmartAttend_Frontend_Only as the static site directory. Its index.html opens the app. Keep calculator/index.html inside calculator. No build command is needed. Use a separate preview approved by the owner.

Google sign-in uses the original smartattend-719 Firebase web app. Verify that Google sign-in is enabled and that the preview host and its exact HTTPS origin are authorized by the owner in Firebase Authentication and the Google OAuth web client respectively. Test sign-in, reload, and sign-out. Sign-in is optional on setup and in Settings. Reopen Settings to find Account.

Sign-in establishes identity only. Records stay in this browser even after sign-out and are visible to others using that browser profile. Use a private device. Firestore sync is off. This version uses smartattend7.v1 separately from the original smartattend.v1. Export a backup from the original first and test restoring it here. Check photos separately. Do not replace the original site before checking migration.

Fast Local handles attendance, schedule and task commands offline after first load. Optional browser AI needs a compatible device and model. The configured Worker must advertise authenticated preset-only access and confirm eligibility. The current public Worker does not satisfy that contract, so Gemini stays unavailable. No private key or Worker source is included. Do not put secrets in frontend files.

## Dashboard preview
Serve the static directory over HTTP and open /?preview&today=2026-12-31 to try a temporary sample. Preview attendance edits last until reload. The Stealth button or H covers the page with a clock. Press Escape to return. Anyone with access to the browser profile can still read the data.
