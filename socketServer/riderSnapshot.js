import { riderLiveFields } from "./riderLiveFeed.js";

// Never spread raw documents: this feed is private to the named rider, and even
// they only receive the fields the ride screen needs.
export async function readRiderSnapshot(db, objectId, users) {
  const projection = Object.fromEntries([...riderLiveFields, "user"].map((key) => [key, 1]));
  const booking = await db.collection("bookings").findOne({ _id: objectId }, { projection, maxTimeMS: 5_000 });
  if (!booking || !users.has(String(booking.user))) return null;
  const [driver, vehicle] = await Promise.all([
    booking.driver && db.collection("users").findOne(
      { _id: booking.driver }, { projection: { name: 1, mobileNumber: 1, location: 1 }, maxTimeMS: 5_000 },
    ),
    booking.vehicle && db.collection("vehicles").findOne(
      { _id: booking.vehicle }, { projection: { vehicleModel: 1, number: 1, plateNumber: 1, type: 1 }, maxTimeMS: 5_000 },
    ),
  ]);
  const details = Object.fromEntries(riderLiveFields.filter((key) => !["driver", "vehicle", "stops"].includes(key))
    .map((key) => [key, booking[key] ?? null]));
  return {
    ownerId: String(booking.user),
    driverId: booking.driver ? String(booking.driver) : null,
    snapshot: {
      ...details,
      bookingId: String(booking._id),
      driverMobileNumber: driver?.mobileNumber || "",
      driver: driver ? { _id: String(driver._id), name: driver.name || "Driver" } : null,
      vehicle: vehicle ? { vehicleModel: vehicle.vehicleModel, number: vehicle.number || vehicle.plateNumber, type: vehicle.type } : null,
      stops: Array.isArray(booking.stops) ? booking.stops.map((stop) => ({
        address: stop.address, location: { coordinates: stop.location?.coordinates }, order: stop.order, completed: Boolean(stop.completed),
      })) : null,
      // Avoid restoring the previous driver's position. Older positions can be
      // displayed as last known until a fresh GPS event arrives.
      driverLocation: driver?.location?.coordinates?.slice(0, 2).reverse() ?? null,
    },
  };
}
