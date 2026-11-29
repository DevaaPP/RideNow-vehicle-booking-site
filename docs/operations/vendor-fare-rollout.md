# Vendor fare rollout

The 10% vendor fare split is dormant by default. Only new bookings get a
versioned split when `VENDOR_FARE_V1_ENABLED=true` is explicitly set. Existing
bookings and historical balances are not repriced. Removing the flag stops
creating new snapshots; any already-issued split must still be honored.

Before production activation, verify the staging branch is isolated: grant its
MongoDB account access only to a disposable staging database; use Razorpay Test
Mode keys and a test-only webhook; use isolated realtime/notification settings
or keep them disabled. Keep the production flag unset during validation.
Verify the wallet indexes and run cash, wallet-only, mixed wallet/cash, and
Razorpay checkout to ride completion. Reconcile commission, customer booking
fee and tax, net driver earnings, cash received, and changes to wallet balance
and outstanding dues. Do not adjust historical records under this rollout.
