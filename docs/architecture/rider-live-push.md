# Authenticated rider tracking without polling

With push mode enabled, the active rider screen (`/ride/[id]`) loads the booking details and a signed socket credential, then subscribes to the `/rider-live` Socket.IO namespace over WebSocket only. It never polls `/api/booking/[id]/status`, including when disconnected. Control actions such as paying or cancelling, auth, and map directions/tiles are separate. Checkout dispatch timers, driver screens and public tracking links are unchanged.

- On connection or reconnection, the gateway checks the booking owner and sends an authoritative snapshot. Tokens for other users never grant GPS or ride-state access. The web app does not treat legacy notifications as lifecycle truth.
- A single MongoDB booking change stream per gateway watches ride, assignment, payment and safety fields. It reads the current state only for subscribed bookings and shares that read across the booking's tabs. The driver location sensor sets the cadence; the gateway forwards authorized points without polling riders or reading another snapshot per point. Individual dispatch or GPS events are not sent to unrelated rides.
- If the ride feed fails, the rider sees the last known state marked as reconnecting. On stream recovery the gateway re-seeds active subscribers, even if no new change arrives. Once a ride is terminal the feed unsubscribes and late events cannot reopen it.
- This reduces rider HTTP tracking traffic, not all platform traffic. It does not remove the existing GPS authorization database read on the gateway. Capacity and provider uptime still depend on deployment and require load testing.

## Rollout order

1. The web merge is safe with `NEXT_PUBLIC_RIDER_LIVE_PUSH_ENABLED` unset (default) or `false`: the rider keeps the compatible Socket.IO GPS path and the existing three-second status refresh, with the new vehicle markers. The new gateway endpoint is not required by this mode.
2. Deploy and validate this revision of `socketServer` first using a test environment and then the real gateway. Do not change OTP or database settings. Verify `/health` reports `riderLiveReady: true`. The MongoDB user needs read and change-stream access to bookings.
3. Test with a staging web build with `NEXT_PUBLIC_RIDER_LIVE_PUSH_ENABLED=true` and a test rider and driver. Confirm chat/calls, reconnect, moving GPS and absence of status GETs. Run the physical-phone Maps handoff check below.
4. Then set the same flag to `true` for production and rebuild. Only push mode eliminates status polling, including during connection drops. Roll back by reverting the flag and rebuilding the web app before rolling back the gateway.

## Local verification

From `jatri/`, build with `NEXT_PUBLIC_RIDER_LIVE_PUSH_ENABLED=true NEXT_PUBLIC_SOCKET_SERVER=http://127.0.0.1:3951` and run Next at `127.0.0.1:3950` with `AUTH_SECRET=local-fixture-only`. Run `node e2e/rider-live-feed.mjs` with `AUDIT_CHROMIUM` and `AUDIT_DEPS` set to a local Chromium binary and a directory with Playwright and Socket.IO. The fixture uses the actual gateway feed over WebSocket and substitutes a loopback Mongo event cursor. Gateway unit tests cover owner-only fanout and projection, no duplicate read for GPS, terminal cleanup, and recovery when the event feed fails. These checks do not connect to Atlas or mutate real rides.

The rider map draws distinct, directional top-down vehicles (compact car, sedan, SUV, auto, electric rickshaw, motorcycle, scooter and cargo truck). It retains the same driver's last marker through a reconnect even when the server snapshot has no GPS point. After 20 seconds without a new point, the rider sees “Last known location” instead of a live-looking ETA on the marker. That freshness timeout is local only and issues no requests. A different driver starts with a clean map marker.

Run `node e2e/rider-vehicle-markers.mjs` using the same loopback ports and build. It uses two browser contexts to exercise the real driver's geolocation callback, gateway and rider marker, including assignment artwork, direction, reconnection and a pause in driver GPS. Separately check a real test phone switching to Maps and back before release; a web-based driver page may not receive GPS updates while hidden or while the phone is locked.

To verify merge compatibility before deploying the gateway, build without the flag and run the same two-browser fixture with `AUDIT_EXPECT_LEGACY=true`. This uses an older socket protocol and checks that the rider receives legacy GPS and can finish the ride normally.
