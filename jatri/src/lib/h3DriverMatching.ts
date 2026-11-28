import { Types } from "mongoose";
import User from "@/models/user.model";
import Vehicle from "@/models/vehicle.model";
import Booking from "@/models/booking.model";
import Wallet from "@/models/wallet.model";
import { evaluateSafetyMatch, isDriverVerifiedWoman, type DriverPassengerPolicy } from "@/lib/safetyMatching";
import { DISPATCH_ATTEMPT_MS } from "@/lib/bookingStateMachine";
import {
  DISPATCH_FRESHNESS_MS, DISPATCH_OFFER_BATCH_SIZE, FALLBACK_RADIUS_KM, H3_DISPATCH_POLICY,
  rankPickup, shortlistPickup, validDispatchPoint,
} from "@/lib/dispatchRanking";
import type { MatchingOptions, MatchingResult } from "@/lib/driverMatchingEngine";

const MAX_SCANNED_DRIVERS = 500;
const PLATFORM_DUES_LIMIT = 300;
const LEGACY_CAR_TYPES = ["car", "mini", "priority", "intercity", "premier", "cab", "sedan"];
const VEHICLE_ALIASES: Record<string, string[]> = {
  car: LEGACY_CAR_TYPES, mini: LEGACY_CAR_TYPES, intercity: LEGACY_CAR_TYPES, premier: LEGACY_CAR_TYPES,
  priority: [...LEGACY_CAR_TYPES, "suv"],
  scooty: ["scooty", "bike", "two-wheeler", "scooter"],
  bike: ["bike", "scooty", "two-wheeler", "motorcycle"],
  auto: ["auto", "three-wheeler", "rickshaw"],
  "e-rickshaw": ["e-rickshaw", "toto", "erickshaw", "electric-rickshaw"],
  toto: ["e-rickshaw", "toto", "erickshaw", "electric-rickshaw"],
  loading: ["loading", "truck", "commercial", "express"],
  truck: ["truck", "loading", "commercial", "heavy"],
};
type OnlineDriver = {
  _id: Types.ObjectId;
  name?: string;
  mobileNumber?: string;
  location?: { coordinates?: number[] };
  safetyMatching?: { driverCategory?: string; driverVerificationStatus?: string };
  driverPassengerPolicy?: string;
};
type MatchingVehicle = { _id: Types.ObjectId; owner: Types.ObjectId; type?: string; vehicleModel?: string; number?: string };

export const h3VehicleQuery = (type: string) => {
  const normalized = type.toLowerCase();
  const allowed = Object.hasOwn(VEHICLE_ALIASES, normalized) ? VEHICLE_ALIASES[normalized] : [normalized];
  return {
    type: { $in: allowed.map((value) => new RegExp(`^${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i")) },
    status: "approved",
    isActive: true,
  };
};

/** Feature-gated read-only search over the existing Mongo location index. */
export async function findH3Candidates(options: MatchingOptions): Promise<MatchingResult> {
  const pickup = [options.pickupLng, options.pickupLat];
  const requestedKm = Math.min(30, Math.max(0.1, options.maxRadiusKm ?? 10));
  const maxRadius = Math.max(FALLBACK_RADIUS_KM, requestedKm);
  const limit = Math.min(DISPATCH_OFFER_BATCH_SIZE, Math.max(0, options.maxCandidates ?? DISPATCH_OFFER_BATCH_SIZE));
  const logs: string[] = [];
  const empty = (radiusKm = requestedKm): MatchingResult => ({
    success: false, candidates: [], totalEligibleFound: 0, searchRadiusKm: radiusKm, logs,
    matchingPolicyVersion: H3_DISPATCH_POLICY,
  });
  if (!validDispatchPoint(pickup) || !Number.isFinite(requestedKm) || !limit) return empty();
  const now = Date.now();
  const fresh = new Date(now - DISPATCH_FRESHNESS_MS);
  const allowedIds = options.onlyDriverIds?.map(String).filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));
  if (allowedIds?.length === 0) return empty();
  const excludeIds = [...(options.excludeDriverIds ?? []), options.passengerId]
    .map(String).filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));
  const vendors = await User.aggregate<OnlineDriver>([
    { $geoNear: {
      near: { type: "Point", coordinates: pickup }, key: "location", distanceField: "distanceM",
      spherical: true, maxDistance: maxRadius * 1000 + 5, query: {
        _id: { $nin: excludeIds, ...(allowedIds ? { $in: allowedIds } : {}) },
        role: { $in: ["vendor", "driver"] }, isOnline: true, vendorStatus: "approved",
        isVendorBlocked: { $ne: true }, lastLocationUpdate: { $gte: fresh },
        $and: [
          { $or: [{ lastHeartbeat: { $gte: fresh } }, { lastHeartbeat: null }] },
          { $or: [{ dispatchBlockedUntil: { $lte: new Date(now) } }, { dispatchBlockedUntil: null }] },
        ],
      },
    } },
    { $limit: MAX_SCANNED_DRIVERS },
    { $project: { name: 1, mobileNumber: 1, location: 1, safetyMatching: 1, driverPassengerPolicy: 1 } },
  ]);
  if (!vendors.length) return empty(maxRadius);
  if (vendors.length === MAX_SCANNED_DRIVERS) logs.push("Geospatial candidate budget reached.");
  const ids = vendors.map((row) => row._id);
  const openStatuses = ["confirmed", "driver_assigned", "driver_arriving", "driver_arrived", "started", "ride_started", "ride_in_progress"];
  const [vehicles, unavailableDriverIds, delinquent, passenger] = await Promise.all([
    Vehicle.find({ owner: { $in: ids }, ...h3VehicleQuery(options.vehicleType) })
      .select({ owner: 1, type: 1, vehicleModel: 1, number: 1 }).sort({ _id: 1 }).lean() as unknown as Promise<MatchingVehicle[]>,
    Booking.find({ driver: { $in: ids }, $or: [
      { status: { $in: openStatuses }, updatedAt: { $gte: new Date(now - 3 * 60 * 60_000) } },
      { status: "awaiting_payment", updatedAt: { $gte: new Date(now - 10 * 60_000) } },
      { status: { $in: ["requested", "searching_driver"] }, updatedAt: { $gte: new Date(now - DISPATCH_ATTEMPT_MS) } },
    ] }).distinct("driver"),
    Wallet.find({ userId: { $in: ids }, platformDues: { $gt: PLATFORM_DUES_LIMIT } }).select("userId").lean(),
    options.passengerId ? User.findById(options.passengerId).select("safetyMatching").lean() : null,
  ]);
  const unavailable = new Set([...unavailableDriverIds, ...delinquent.map((row) => row.userId)].map(String));
  const exactType = options.vehicleType.toLowerCase();
  const vehicleForDriver = new Map<string, MatchingVehicle>();
  for (const vehicle of vehicles) {
    const owner = String(vehicle.owner);
    if (!vehicleForDriver.has(owner) || (vehicleForDriver.get(owner)?.type?.toLowerCase() !== exactType && vehicle.type?.toLowerCase() === exactType)) {
      vehicleForDriver.set(owner, vehicle);
    }
  }
  const candidates = vendors.flatMap((driver) => {
    const id = String(driver._id);
    const vehicle = vehicleForDriver.get(id);
    const point = driver.location?.coordinates;
    if (unavailable.has(id) || !vehicle || !validDispatchPoint(point) || !evaluateSafetyMatch({
      passengerDriverPreference: options.driverPreference ?? "any",
      driverPassengerPolicy: (driver.driverPassengerPolicy ?? "all_eligible") as DriverPassengerPolicy,
      driverIsVerifiedWoman: isDriverVerifiedWoman(driver),
      passengerEligibleForWomenOnly: Boolean(passenger?.safetyMatching?.womenOnlyEligible),
    }).allowed) return [];
    return [{ id, point, driver, vehicle }];
  });
  const shortlist = shortlistPickup(pickup, candidates, requestedKm);
  if (!shortlist.rows.length) return empty(shortlist.radiusKm);
  const ranked = await rankPickup(pickup, shortlist.rows, options.onlyDriverIds ? async () => [] : undefined);
  logs.push(`H3 search: ${shortlist.eligibleCount} eligible, ${ranked.length} shortlisted, ${ranked.filter((row) => row.etaSource === "road_matrix").length} with road ETA.`);
  return {
    success: true, totalEligibleFound: shortlist.eligibleCount, searchRadiusKm: shortlist.radiusKm, logs, matchingPolicyVersion: H3_DISPATCH_POLICY,
    candidates: ranked.slice(0, limit).map(({ driver, vehicle, etaSource, etaSeconds, distanceKm }) => ({
      driverId: driver._id, driverName: driver.name || "Driver", driverMobile: driver.mobileNumber || "",
      distanceKm: Number(distanceKm.toFixed(2)), estimatedEtaMinutes: Math.ceil(etaSeconds / 60), etaSource,
      vehicleId: vehicle._id, vehicleModel: vehicle.vehicleModel || "Vehicle", vehicleNumber: vehicle.number || "",
    })),
  };
}
