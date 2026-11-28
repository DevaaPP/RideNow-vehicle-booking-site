import { describe, expect, it } from "vitest";
import { readSavedPlaceShortcut } from "@/lib/savedPlaceShortcut";

const storage = (values: Record<string, string>) => ({ getItem: (key: string) => values[key] ?? null });

describe("home and work booking shortcuts", () => {
  it("uses the value saved in the dedicated settings row before custom places", () => {
    const values = { jaatri_home_address: " New home ", jaatri_saved_places: '[{"label":"Home","address":"Old home"}]' };
    expect(readSavedPlaceShortcut("home", storage(values))).toBe("New home");
  });
  it("recognizes an existing Office custom shortcut but not unrelated labels", () => {
    const values = { jaatri_saved_places: '[{"label":"Workshop","address":"Wrong"},{"label":"Office","address":"Workplace"}]' };
    expect(readSavedPlaceShortcut("work", storage(values))).toBe("Workplace");
  });
  it("recovers from unavailable storage without preventing navigation", () => {
    expect(readSavedPlaceShortcut("work", { getItem() { throw new Error("unavailable"); } })).toBeNull();
  });
});
