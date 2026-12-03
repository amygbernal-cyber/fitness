# December Thirty

Amy, Cassie and Julia's 30-minutes-a-day workout calendar for December 2026.
Tap a day to log a workout by hand, or import a Peloton workouts export (.csv).

## Files
- `index.html` – page and styles
- `app.js` – calendar logic, Peloton CSV import, storage
- `firebase-config.js` – your Firebase web config (shared mode)
- `firestore.rules` – database rules to paste into Firebase
- `quotes.js` – the quotes shown after each logged workout; add your favorite instructor quotes there

## Turn on shared saving (Firebase, free)
1. Go to https://console.firebase.google.com and choose **Create a project** (Analytics can be off).
2. **Build → Firestore Database → Create database**. Pick a nearby location, start in **production mode**.
3. In Firestore, open the **Rules** tab, replace everything with the contents of `firestore.rules`, and **Publish**.
4. **Project settings (gear) → Your apps → Web (</>)**. Register an app (no hosting needed) and copy the `firebaseConfig` object.
5. Paste it into `firebase-config.js` in place of `null`, commit, and push.

Until step 5 the page runs in setup mode and saves in each person's own browser only.

## Who can edit
Anyone with the page link can log or remove workouts; there are no logins. Keep the link among the three of you.
The rules only allow December 2026 entries for the three people and the names list.

## Peloton import
On members.onepeloton.com: profile → Workouts → Download Workouts. Then use **Import from Peloton** on the page.
Peloton has no public API, so this file import is how workouts come in.
