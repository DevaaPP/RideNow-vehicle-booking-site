# Multi-ride batching: tested planner, no active queue

[Uber's public matching overview](https://www.uber.com/us/en/marketplace/matching/) describes evaluating groups of riders and drivers together. The [H3 grid reference](https://h3geo.org/docs/api/traversal/) gives the neighbor search operation, not an assignment algorithm. [Uber's published ETA work](https://www.uber.com/us/en/blog/deepeta-how-uber-predicts-arrival-times/) uses more data than a static route matrix. This implementation is not a replica of their private dispatch.

Jaatri has two distinct uses of a batch:

1. A single request can shortlist eligible drivers by expanding cells, ask a configured route table for several pickup ETAs in one call, and keep a short ordered offer queue. The feature-gated candidate offers to one driver at a time, using the existing window. This does not wait for other riders.
2. A future worker can group simultaneous pending riders and use `planDriverAssignmentBatch` to propose distinct drivers. It first maximizes the number of riders with a viable offer, then minimizes total estimated time to pickup. At equal costs it is deterministic. It supports up to 12 riders and 16 prefiltered candidates per rider. It performs no I/O, sends no offers and makes no reservations.

## Requirements before activating a live multi-ride window

- Persist pending work outside the web process. Each request should receive the same existing booking identity and idempotency protection, and should not need extra rider polling. Do not implement the window with per-process state or a timer on the web request path.
- Recheck the latest GPS/approval, actual owned vehicle, safety preferences, driver availability and booking state before committing a proposal. Reuse the shortlists and patchy or unavailable route-table results without representing distance estimates as routed ETAs.
- Reserve the driver generation/lease and observed booking state together in the database. One driver must have at most one accepted active assignment across different bookings, even across multiple workers. The planner's uniqueness is only for its one input window; it does not enforce this cross-worker rule.
- Make offers, timeouts, cancellation, release and notification retry idempotent. If a reserve loses a race, replan the affected item rather than sending an offer. Keep audit trails and recognizable rider/driver states identical through retry.
- Apply an age/deadline policy before batching to prevent starvation under asymmetric supply. Monitor pickup ETA distribution, expiry, abandonment and late acceptance in a small cohort; no configured wait window has been selected here.
- Stage synthetic simultaneous requests, reassignment after decline/expiry, process restart, routing outage, stale location and capacity stress before turning on any queue traffic.

The planner has feature-independent unit tests, including differential tests against exhaustive search on small matrices. It is not wired into the booking API or a running dispatch worker.
