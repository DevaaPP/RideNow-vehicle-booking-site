import { describe, expect, it } from "vitest";
import { mapVehicleType, vehicleMarkerShape } from "@/features/maps/components/vehicleMarkerArt";

describe("map vehicle artwork", () => {
  it("distinguishes the vehicle silhouettes and maps category aliases", () => {
    const inputs = ["car", "mini", "suv", "auto", "e-rickshaw", "bike", "scooty", "loading"];
    const shapes = inputs.map(input => vehicleMarkerShape(input));
    expect(new Set(shapes.map(value => value.svg)).size).toBe(8);
    expect(vehicleMarkerShape("AUTO-rickshaw").shape).toBe("auto");
    expect(vehicleMarkerShape("Pickup Truck").shape).toBe("truck");
    expect(vehicleMarkerShape("constructor").shape).toBe("car");
  });

  it("shows the actual known SUV model without overriding a specific booking category", () => {
    expect(mapVehicleType("car", "Toyota Innova Crysta")).toBe("suv");
    expect(mapVehicleType("intercity", "Mahindra XUV700")).toBe("suv");
    expect(mapVehicleType("car", "Maruti Dzire")).toBe("car");
    expect(mapVehicleType("auto", "Auto SUV")).toBe("auto");
  });
});
