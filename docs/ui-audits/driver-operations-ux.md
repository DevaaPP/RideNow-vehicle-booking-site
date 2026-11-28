# Driver operations: UX and accessibility review

Scope: driver setup (vehicle, documents, and payout account), onboarding and live dashboard, requests, active trip, trip history, wallet, and the driver/admin video preflight. This is a local implementation and representative test report, not a statement of WCAG conformance.

## Driver journeys and the 20 UX rules

| Rules | What changed or was checked |
| --- | --- |
| 1, 7, 8, 9, 12, 19 | One primary withdrawal action beside the balance, one set of request actions on the active ride, and secondary trip navigation beside the current step. Setup details collapse behind one disclosure on the dashboard. |
| 2, 3, 16 | Setup vehicle type and cancellation reasons use native radio groups; vehicle registration, PINs, and payout fields are named. Keyboard-accessible file pickers have visible focus; the wallet and trip lists use consistent workspace navigation. |
| 4, 5, 11, 17, 20 | Setup steps share a numbered progression; the dashboard shows the current stage and what is complete. Field hints, upload status, payout destination and trip details stay near the action they affect. |
| 6, 10, 15 | Save, verification, and wallet feedback are announced. Empty results are distinct from failed requests. Payout completion stays visible until dismissed. In fixture errors the vehicle, bank details and active ride PIN stay editable. |
| 13, 14, 18 | Vehicle formats with spaces and hyphens are accepted, RC is reused in the document step, and withdrawal suggestions respect the actual withdrawable balance. Completed setup controls are semantically disabled until Edit. Existing trip and payout authorization stays on the server. |

The dashboard also uses native dialogs with named headings for fleet editing and offers. Document upload does not offer the placeholder DigiLocker path. The existing driver verification access policies are unchanged except for deliberately disabling the placeholder route; previous verification records are outside this UI patch.

## Repeatable checks

Run `npm run build` and `npm run typecheck` from `jatri/`. Run `node e2e/operations-accessibility.mjs` against a loopback-only build with `AUTH_SECRET=local-fixture-only` and test Chromium (`AUDIT_DEPS`, `AUDIT_CHROMIUM`, `AUDIT_PORT`); it intercepts API calls and aborts external traffic. The fixture uses a signed test account, no database writes, and no actual OTP, payouts, calls, or GPS transfer.

Automated WCAG-tagged checks are not conformance proof. Production driver dashboard data and approval steps require a seeded account, and timing feedback should be measured on representative real hardware and networks. Also manually check screen readers, text zoom, external map navigation, device pickers and permissions, timed offers, full trip completion, call controls and captions, and the deployed wallet provider flow.
