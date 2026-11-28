# Task-first interface pass

This pass applies Jaatri’s UX rules to the main paths. It preserves the current imagery, theme, routes, and booking/payment rules.

| User goal | What changed |
| --- | --- |
| Start planning a trip | Desktop and mobile let visitors reach the planner before sign-in. Home and Work use the corresponding Settings entry. Desktop shortcut targets are at least 44 CSS px high. |
| Plan and review | Shared progress: Plan trip → Review ride → Confirmation. The contact number is near ride selection and accepts a pasted +91 number. Advanced rider and scheduling options stay available without competing with the primary Review action. |
| Confirm and recover | Checkout keeps a prominent request/pay action, one route edit beside the route, a visible total, and optional costs/group/driver details. Payment and cancellation report errors in place; cancellation only shows success after the server confirms it. An unconfirmed charge sends the rider to trip status rather than guessing it failed. |
| Save a preference | Settings groups saved places, display, privacy/notifications, and trip preferences by job. Saving an address works with Enter or the Save action. A failed browser storage write leaves the input in place. |
| Manage wallet funds | One primary Add money action beside the balance. The amount has a label and visible limits. Invalid amounts cannot open payment, and current choices have a selected state. |
| Report a completed trip issue | Bookings → View trip → Report a trip issue. A native dialog handles focus and keyboard navigation, retains notes after a failed request, and shows the real report reference until dismissal. It does not promise that someone is investigating. |
| Finish driver setup | Reusable progress tells drivers what is complete and what comes next. Save/continue labels name the destination and provide a saving state. |
| Respond to a driver offer | Accept and Decline show pending text and do not silently disappear. A countdown cannot auto-decline the same offer while acceptance is pending; an unconfirmed response links to active-ride status. |
| Review admin work | Queue announces loading and record count; destructive/review confirmation names the action and states its requirements. |

The app manifest no longer requests portrait-only display. Actual installed Android and iOS behavior still needs device verification.

## Verification

Run typecheck, unit tests, and the production build. Start locally with `AUTH_SECRET=local-fixture-only npm run start -- --hostname 127.0.0.1 --port 3930`, then run `node e2e/clear-ux.mjs` from `jatri/` with `AUDIT_DEPS` pointing to a temporary directory containing `playwright-core` and `AUDIT_CHROMIUM` pointing to Chromium. The script uses fake accounts, bookings, reports and admin records, checks key interaction sizes and runs targeted axe checks on 360px dark and 1280px light. These checks do not certify site-wide WCAG or test live payments, reporting, or support staffing.
