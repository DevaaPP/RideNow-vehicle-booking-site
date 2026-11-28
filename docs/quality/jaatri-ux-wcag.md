# Jaatri UX and accessibility review

Target: Devaa’s 20 UX rules and [WCAG 2.2 level AA](https://www.w3.org/TR/WCAG22/). This is a scoped engineering evaluation, not a statement of conformance. WCAG requires full pages (including responsive variations) and complete processes, and [W3C recommends combining automated evaluation with human testing](https://www.w3.org/WAI/test-evaluate/).

## Scope

The inventory covers public shopping and information, rider planning/price review/payment entry/active and completed ride/shared tracking/recovery/settings/profile/wallet/referrals/groups, driver setup/workspace/ride offers/active and past trips/wallet/video verification, and admin queues/fare policy/driver and vehicle review. Route aliases are tested as redirects where practical. Tests use synthetic users and data and block external network traffic. A 404, empty queue, in-flight action, and error state count as different coverage from a populated successful page.

## The 20 rules: check, evidence, and remaining verification

| # | Rule | Evidence or check in this review |
|---|---|---|
| 1 | Reduce choices per screen | Booking shows a small initial ride set; secondary options expand. Search hands off to the planner rather than creating a second booking route. Reviewed scope screens for competing options; judgement, not a mechanical pass. |
| 2 | Large targets | Shared menu/notification controls and primary ride/driver actions use 44 CSS px where practical. Checked sampled controls and axe 24 CSS px target-size rule; this does not measure every control in every state. |
| 3 | Familiar patterns | Native disclosures/dialogs for key shared settings/account, conventional links, status labels and form controls. Tested keyboard activation, Escape, and focus return in shared controls. |
| 4 | Group related information | Reviewed route summaries, fare breakdown, resolution queues and filters, and provider/account choices. Developer review does not replace observed user behaviour. |
| 5 | Chunk information | Driver setup, student verification and checkout break work into labeled steps. Confirm progression on real staging integrations as well as local fixtures. |
| 6 | Feedback within 400 ms | Local browser measures feedback from the appearance control; separate delayed mock cases check that busy states appear before the server responds. This is feedback, not completion time. No mobile-device or production timing guarantee. |
| 7 | One visually dominant action | Review/request trip, offer acceptance, explicit group join and upload/continue take precedence. Deferred secondary forms and fare details stay accessible. |
| 8 | Nearby actions | Checked grouped fare/ride CTAs, actions beside admin rows and close/cancel controls beside dialog decisions. Check sticky actions with the real mobile keyboard. |
| 9 | Essentials first | Status and next meaningful action precede background information, and completion summaries finish with a next step. Verified by source order and selected keyboard sequences. |
| 10 | End flows clearly | Checked simulated group join, report completion, retry/recovery and write confirmations. Live booking, identity, payment and payout finishes still require approved staging fixtures. |
| 11 | Show progress | Checkout and onboarding expose named steps; the student form indicates progress. Cross-device resume and long interrupted cases are not claimed. |
| 12 | Recognizable hierarchy | Flatter ride options and responsive public content preserve a visible hierarchy without hiding the main action or flattening headings. |
| 13 | Sensible defaults | Retained verified contact, appearance follows device by default, and group/financial actions do not commit on page entry. Defaults are checked separately from mutations. |
| 14 | Prevent errors | Explicitly confirm group participation and risky actions; maintain field instructions and button guards. An unavailable identity provider no longer presents a successful verification. |
| 15 | Recoverable errors | OTP retry keeps the number and itinerary; admin fare conflicts preserve drafts for review. Check further live-provider, low-network and interrupted cases on staging. |
| 16 | Consistent patterns | Shared modal name, Escape, focus return, theme-option selection, and task feedback carry across routes; do not claim consistency for embedded third-party controls. |
| 17 | Visually connect related controls | Review grouped route stops, ride choices, search and form labels, fare headings, and decision actions. Verified by source and fixture rendering. |
| 18 | Reduce completion effort | Reuse verified account details and itinerary; route users through one booking path; put setup/queue actions where needed. No measured task-completion improvement is claimed. |
| 19 | Reveal complexity gradually | Optional ride/fare details and settings/decision disclosures can be opened with keyboard; advanced driver/admin actions are secondary to core tasks. |
| 20 | Make progress visible | Checkout, onboarding, and student verification expose completed/current/remaining work; final real-device tests should verify interruptions and return visits. |

## WCAG checks and limits

- **Perceivable (1.x):** axe checks eligible contrast, language, semantics and alternative text; the grid includes both themes. 320 CSS px reflow is separately checked for page overflow. Overlaid text/imagery, isolated component clipping, alternate descriptions, actual zoom, and text spacing require manual inspection; contrast marked incomplete by axe is not a pass. Real video calls and captions are not established by the self-preview fixture.
- **Operable (2.x):** tab to skip link, keyboard activation, native modal focus restoration, selected disclosures, scrolling/focus and representative target dimensions. Fixed nav, keyboard overlap, accessible map operation, touch alternatives, screen-reader operation on actual devices, and keyboard traversal of every live state remain separate checks.
- **Understandable (3.x):** page/section language, expected navigation and visible labels, field feedback, preserving entered information, and explicit review for consequential actions. OTP fallback and form recovery are fixture-tested; actual provider login, payment/identity flows and additional languages are not fully verified.
- **Robust (4.x):** roles/names/state and announcement markup examined with axe and keyboard-oriented tests. Native screen-reader announcements on TalkBack, VoiceOver and NVDA are not inferred from markup or synthetic automation.

### Reproduce

Use a clean development install of the app and install **Playwright Core 1.57.0** and **axe-core 4.11.4** in a separate test-tools directory. Set `AUDIT_DEPS` to that directory and `AUDIT_CHROMIUM` to a compatible Chromium executable. Do not use production credentials. Start the application locally with `AUTH_SECRET=local-fixture-only` and `NEXT_PUBLIC_SOCKET_SERVER` pointing to loopback. Use the same shell/network namespace for browser and server if running in a sandbox.

From `jatri/` run `npm test`, `npm run build`, and `AUDIT_PORT=3993 node e2e/sitewide-ux-audit.mjs`. The route scan prints one JSON line per case: intended/reached route, response, landmark, heading, horizontal overflow, confirmed axe violations and manual-review candidates. Use `AUDIT_SHARED=1` for the separate keyboard and feedback tests. `AUDIT_FILTER` accepts a regular expression on role and URL, `AUDIT_FAST=1` reduces theme/viewport combinations, and `AUDIT_TEXT_SPACING=1` applies a text-spacing stress test. The audit reports findings rather than declaring the site conforms; the existing and new focused journey scripts provide behavioural assertions.
