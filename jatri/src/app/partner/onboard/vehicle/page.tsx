"use client";

import { PartnerSetupFrame, PartnerSetupTitle } from "@/features/partner/components/PartnerWorkspace";

import { motion } from "framer-motion";
import {
  ArrowRight,
  Bike,
  Car,
  Truck,
  Package,
  CheckCircle,
  Pencil,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import axios from "axios";
import { useSession } from "next-auth/react";

/* ================= CONFIG ================= */

const VEHICLES = [
  { id: "scooty", label: "Scooty", icon: Bike, desc: "2-Wheeler Lightweight Commute" },
  { id: "bike", label: "Bike / Moto", icon: Bike, desc: "2-Wheeler Solo Motorcycle" },
  { id: "auto", label: "Auto", icon: Car, desc: "3-Wheeler Doorstep Transit" },
  { id: "e-rickshaw", label: "Toto (E-Rickshaw)", icon: Car, desc: "3-Wheeler Electric Eco Commute" },
  { id: "mini", label: "Mini (Hatchback)", icon: Car, desc: "4-Wheeler Compact AC (WagonR, Tiago)" },
  { id: "car", label: "Premier (Sedan / Cab)", icon: Car, desc: "4-Wheeler Executive AC (Dzire, Amaze)" },
  { id: "priority", label: "XL Priority (SUV)", icon: Car, desc: "6-Seater Spacious SUV (Ertiga, Innova)" },
  { id: "loading", label: "Loading (Cargo Mini)", icon: Package, desc: "Commercial Light Goods (Tata Ace)" },
  { id: "truck", label: "Truck (Heavy Transport)", icon: Truck, desc: "Heavy Commercial Transport Fleet" },
];

const VEHICLE_REGEX =
  /^[A-Z]{2}[0-9]{1,2}[A-Z]{0,2}[0-9]{4}$/;

/* ================= PAGE ================= */

export default function PartnerVehiclePage() {
  const router = useRouter();
  const { update } = useSession();

  const [vehicleType, setVehicleType] = useState<string>("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [vehicleModel, setVehicleModel] = useState("");

  const [completed, setCompleted] = useState(false);
  const [editMode, setEditMode] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* ================= FETCH VEHICLE (AUTO-FILL) ================= */

  useEffect(() => {
    async function load() {
      try {
        const res = await axios.get("/api/partner/vehicle");

        const { user, vehicle } = res.data;

        if (user?.vendorOnboardingStep >= 1) {
          setCompleted(true);
        }

        if (vehicle) {
          setVehicleType(vehicle.type);
          setVehicleNumber(vehicle.number);
          setVehicleModel(vehicle.model);
        }
      } catch (err) {
        console.error("Vehicle fetch failed");
      }
    }

    load();
  }, []);

  /* ================= SUBMIT ================= */

  const submitVehicle = async () => {
    if (completed && !editMode) {
      router.push("/partner/onboard/documents");
      return;
    }

    if (!vehicleType) {
      setError("Please select a vehicle category.");
      return;
    }

    const normalizedNumber = vehicleNumber.replace(/[\s-]+/g, "").toUpperCase();
    if (!VEHICLE_REGEX.test(normalizedNumber)) {
      setError("Invalid registration number format (e.g. MH12AB1234 or DL01XY5678).");
      return;
    }

    if (vehicleModel.trim().length < 3) {
      setError("Please enter a valid vehicle model/capacity specification.");
      return;
    }

    setError(null);
    setLoading(true);

    try {
      await axios.post("/api/partner/vehicle", {
        type: vehicleType,
        number: normalizedNumber,
        vehicleModel,
      });

      await update({ role: "vendor" });

      router.push("/partner/onboard/documents");
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to save vehicle details.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <PartnerSetupFrame>
      <header className="mb-6 border-b border-[var(--border-default)] pb-5">
        <PartnerSetupTitle
          step={1}
          title="Add your vehicle"
          description="Choose your vehicle type and enter the details on its registration certificate."
          onBack={() => router.back()}
        />

          {completed && !editMode && (
            <div className="mt-4 p-3 bg-[var(--surface-raised)] border border-[var(--border-default)] rounded-[8px] flex items-center justify-between ">
              <div className="flex items-center gap-2 text-[var(--text-primary)] text-xs font-semibold">
                <CheckCircle size={15} className="text-[var(--accent-ink)]" />
                <span>Vehicle details recorded on file</span>
              </div>

              <button
                type="button"
                onClick={() => setEditMode(true)}
                className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-semibold text-[var(--accent-ink)] underline"
              >
                <Pencil size={12} />
                Edit
              </button>
            </div>
          )}
      </header>

        <form onSubmit={(event) => { event.preventDefault(); if (!loading) void submitVehicle(); }}>
          <div role="status" className="sr-only">{loading ? "Saving vehicle…" : ""}</div>
        <fieldset disabled={completed && !editMode || loading} className="min-w-0 space-y-6">
          {/* VEHICLE TYPE */}
          <fieldset className="min-w-0">
            <legend className="mb-2.5 text-sm font-semibold text-[var(--text-primary)]">Vehicle type</legend>

            <div className="grid grid-cols-1 gap-2 min-[375px]:grid-cols-2 sm:grid-cols-3">
              {VEHICLES.map((v) => {
                const Icon = v.icon;
                const active = vehicleType === v.id;

                return (
                  <label
                    key={v.id}
                    className={`min-h-11 min-w-0 rounded-[10px] border p-3.5 flex flex-col items-start gap-2 transition-colors text-left cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus-ring)]
                      ${
                        active
                          ? "bg-[var(--midnight)] dark:bg-[#263b56] text-white border-[var(--midnight)] dark:border-[#263b56] "
                          : "border-[var(--border-default)] hover:border-[var(--midnight)]/40 dark:hover:border-[#263b56]/50 bg-[var(--surface-raised)] text-[var(--text-primary)]"
                      }`}
                  >
                    <input type="radio" name="driver-vehicle-type" value={v.id} checked={active}
                      aria-label={v.label} aria-describedby={`driver-vehicle-type-${v.id}`}
                      onChange={() => setVehicleType(v.id)} className="sr-only" />
                    <div
                      className={`w-7 h-7 rounded-[6px] flex items-center justify-center shrink-0
                        ${
                          active
                            ? "bg-white/20 text-white"
                            : "bg-[var(--surface-subtle)] text-[var(--accent-ink)]"
                        }`}
                    >
                      <Icon size={15} aria-hidden="true" />
                    </div>

                    <div>
                      <p className="text-xs sm:text-sm font-bold leading-tight">
                        {v.label}
                      </p>
                      <p id={`driver-vehicle-type-${v.id}`}
                        className={`text-[10px] leading-tight mt-0.5 tabular-nums ${
                          active ? "text-[var(--ice)]" : "text-[var(--text-secondary)]"
                        }`}
                      >
                        {v.desc}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* VEHICLE NUMBER */}
          <div>
            <label htmlFor="driver-vehicle-registration" className="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">
              Registration Certificate (RC) Number
            </label>
            <input
              id="driver-vehicle-registration"
              aria-describedby="driver-vehicle-registration-help"
              value={vehicleNumber}
              onChange={(e) =>
                setVehicleNumber(e.target.value.toUpperCase())
              }
              placeholder="e.g. AS01AB1234"
              className="w-full border border-[var(--border-interactive)] rounded-[8px] p-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] focus:border-[var(--focus-ring)] transition-colors bg-[var(--surface-raised)] text-[var(--text-primary)] uppercase tabular-nums tracking-wider"
            />
            <p id="driver-vehicle-registration-help" className="mt-1 text-xs text-[var(--text-secondary)]">
              Must match the vehicle RC document uploaded in Step 2.
            </p>
          </div>

          {/* VEHICLE MODEL */}
          <div>
            <label htmlFor="driver-vehicle-model" className="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">
              Vehicle model
            </label>
            <input
              id="driver-vehicle-model"
              value={vehicleModel}
              onChange={(e) => setVehicleModel(e.target.value)}
              placeholder="e.g. Maruti Suzuki WagonR 2023 / Tata Ace 1.5T"
              className="w-full border border-[var(--border-interactive)] rounded-[8px] p-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] focus:border-[var(--focus-ring)] transition-colors bg-[var(--surface-raised)] text-[var(--text-primary)]"
            />
          </div>
        </fieldset>

        {/* ERROR */}
        {error && (
          <div role="alert" className="mt-4 p-3 rounded-[8px] bg-[#992f22]/10 dark:bg-red-950/30 border border-[#992f22] dark:border-red-900/50 text-xs text-[#992f22] dark:text-[#ffab9c] tabular-nums">
            {error}
          </div>
        )}

        {/* CTA */}
        <motion.button
          whileTap={{ scale: 0.99 }}
          disabled={loading}
          type="submit"
          className="mt-8 w-full min-h-12 rounded-[8px] px-3 py-2 bg-[var(--action-bg)] hover:opacity-90 text-[var(--action-fg)] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer "
        >
          <span>{loading ? "Saving vehicle…" : completed && !editMode ? "Continue to documents" : "Save and continue to documents"}</span>
          <ArrowRight size={16} />
        </motion.button>
        </form>
    </PartnerSetupFrame>
  );
}
