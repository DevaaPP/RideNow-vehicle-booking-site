# Booking and driver-acceptance state recovery

Driver replacement is not cancellation. The socket gateway can broadcast a directed event to booking viewers, so the backend sends the committed replacement/search state, never an artificial terminal state for the former driver.

Checkout attaches to a single booking. Socket events for that ID only ask it to refresh the authenticated status snapshot. A delayed account-level recovery response cannot replace a booking already attached to the page. Verified terminal outcomes are sticky until the rider explicitly starts a new request. An online payment response alone does not redirect the rider until the booking status confirms the outcome.

The status snapshot exposes the current attempt deadline. Checkout sends that deadline when advancing the current attempt and does not reset it on repeated events. One bounded retry is allowed for a network/server failure or a same-attempt concurrency conflict. Status, candidate index, driver and revision guards ensure older operations cannot overwrite a newer dispatch, acceptance or cancellation.

The booking-create route restores a still-active trip rather than overwriting it on retry. Only a stale search can expire, with the same atomic guard. An unfulfilled prepaid search uses the existing expiry wallet-credit transaction, and records a terminal outcome only if that transaction commits. This does not change payment providers or assert that any previously affected live rides have been reconciled.

## Verification

Typecheck, build and run unit tests. To exercise Checkout with a real local Socket.IO transport and fixture responses, build in `jatri/` with `NEXT_PUBLIC_SOCKET_SERVER=http://127.0.0.1:3941 npm run build` and start with `AUTH_SECRET=local-fixture-only npm run start -- --hostname 127.0.0.1 --port 3940`. Set `AUDIT_DEPS` to a temporary folder containing `playwright-core` and `socket.io`, and set `AUDIT_CHROMIUM` to the local executable. Run `node e2e/checkout-stability.mjs`.

The fixtures cover retrying the same request key, a second booking after explicit reset, delayed active lookup, same-trip and unrelated pushes, replacement not appearing cancelled, duplicate timer hints, and a real cancellation remaining final. Server fixtures cover storage/transition races and refund commit/rollback. There is no live booking or payment activity in these checks.
