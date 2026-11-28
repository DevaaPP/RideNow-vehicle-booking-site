# Jaatri WCAG 2.2 A and AA evidence ledger

See the [W3C recommendation](https://www.w3.org/TR/WCAG22/) for normative text. This ledger distinguishes evidence from missing verification. **Sampled** means a scanner, source inspection, or a fixture confirmed a specific case, not the criterion across every page. **Open** means manual, device, integration, or content-inventory verification is incomplete. The exact route and interaction results are recorded in the [UX review](jaatri-ux-wcag.md).

| Criteria | Evidence available and what is still open |
|---|---|
| 1.1.1 | Sampled: contrast-independent text labels and decorative SVG handling, image alternatives in eligible axe checks. Open: semantic adequacy of all imagery, real maps, uploaded evidence and third-party widgets. |
| 1.2.1, 1.2.2, 1.2.3, 1.2.5 | Open: confirm published prerecorded-media inventory and alternatives before classifying these as absent. The tested camera self-preview contains no programme audio. |
| 1.2.4 | Open: live video verification/call support, caption availability, or an equivalent accessible verification path have not been verified with actual providers. |
| 1.3.1 | Sampled: semantics, labels, definition lists, headings, routes and queue structures. Open: remaining empty, error and live states and actual assistive reading. |
| 1.3.2, 1.3.3 | Sampled: DOM order before secondary information, explicit verbal next actions and route/status labels. Open: complete reading order and instructions on every variant. |
| 1.3.4 | Open: responsive viewport width checks do not replace rotating physical devices in each step. |
| 1.3.5 | Sampled: contact and verification fields use recognized autocomplete purposes in key forms. Open: field-purpose inventory and actual autofill. |
| 1.4.1, 1.4.3, 1.4.11 | Sampled: state text accompanies visual cues; automated text contrast in both themes where calculable. Open: imagery/map overlays, incomplete axe results, manual focus/control/icon contrast and forced-colour verification. |
| 1.4.2 | Sampled: camera self-preview is muted. Open: audit actual embedded calls/alerts and the whole audio inventory. |
| 1.4.4, 1.4.5 | Open: actual 200% text resize and all product-copy-in-images decisions are not exhaustively verified. Normal live-text layouts and labels were sampled. |
| 1.4.10 | Sampled: horizontal page overflow at 320 CSS px; isolated required two-dimensional regions still require manual evaluation and keyboard testing. |
| 1.4.12, 1.4.13 | Open: apply text spacing in all relevant states and manually inspect clipped controls, focus/hover behaviours, selectors and popovers. No inference from ordinary reflow. |
| 2.1.1, 2.1.2 | Sampled: keyboard for shared navigation, ride preferences, option selection, forms and tested dialogs; Escape/focus return. Open: traverse all interactive states including maps, external components and payment. |
| 2.1.4 | Open: complete keyboard-shortcut inventory, especially embedded maps, media and any single-character bindings. |
| 2.2.1, 2.2.2 | Sampled: driver-offer countdown/pending interaction and reduced-motion stylesheet. Open: timing exception assessment, ongoing updates, timeouts and assistive experience across full flows. |
| 2.3.1 | Open: no threshold measurement of all animation/media content. Reduced-motion support is not proof of flash-safety conformance. |
| 2.4.1, 2.4.2 | Sampled: global skip link and programmatic focus in fixture; titles and main regions logged in route grid. Open: verify titles and bypass on all alternate states, including hosted third parties. |
| 2.4.3, 2.4.4, 2.4.6 | Sampled: focused next element on shared dialogs, heading/landmark inventory and sampled contextual links. Open: complete keyboard order and link purpose by route, in actual assistive products. |
| 2.4.5 | Sampled: nav/footer and multiple entry routes to main public functions. Open: inventory of alternate routes or applicability for task-only pages. |
| 2.4.7, 2.4.11 | Sampled: focus styling, shared dialog return and offsets for fixed chrome. Open: visibility in mobile keyboard, landscape, zoom and every sticky overlay. |
| 2.5.1, 2.5.2, 2.5.7 | Sampled: booking location fields provide a non-drag path; tested paths use standard click/keys. Open: map zoom, pan and gestures, toggle/drag interactions and pointer cancellation with touch on actual devices. |
| 2.5.3 | Sampled: label to accessible-name eligibility where testable; public and common action labels reviewed. Open: voice-control trials and dynamic icon/text variants. |
| 2.5.4 | Open: confirm no device-motion-only interactions, including third-party integrations. |
| 2.5.8 | Sampled: eligible axe rules and selected 44 CSS px controls (44 px is the UX design target, not the AA numeric requirement). Open: fully inspect spacing exceptions and targets that cannot be measured in unloaded states. |
| 3.1.1, 3.1.2 | Sampled: document language and selected localized elements. Open: mixed English/Assamese/Hindi/Bengali content and fallback text in all states with real screen readers. |
| 3.2.1, 3.2.2 | Sampled: explicit search/join actions and familiar dialogs; checking input does not itself commit a group join. Open: all form focus/change handlers and embedded integrations. |
| 3.2.3, 3.2.4, 3.2.6 | Sampled: reusable shell controls, equivalent theme/language patterns, and multiple public help routes. Open: review help availability and relative order across protected flows and mobile. |
| 3.3.1, 3.3.2, 3.3.3 | Sampled: OTP retry, group join, driver upload/setup, booking and admin error/retry paths; labels, progress and error messages. Open: actual provider failures, form-level focus/announcements and locale coverage. |
| 3.3.4 | Sampled: explicit review and confirmation for selected payment entry, account and ops actions; form drafts retained on known failures. Open: end-to-end refunds, withdrawals, payment and identity with authorized staging data. |
| 3.3.7 | Sampled: reused booking inputs and verified phone; no repeated per-ride phone prompt. Open: all supported interruption, resume, recovery and device changes. |
| 3.3.8 | Sampled: OTP offers paste and one-time-code input hint; fallback tells users where to look. Open: physical device autofill, actual provider login flows and accessible alternatives. |
| 4.1.2, 4.1.3 | Sampled: axe names/roles/values, modal names, explicit toggle state and live-region markup for outcomes. Open: screen-reader output, timing and announcements in real browser/provider combinations. |
