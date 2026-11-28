/** Home and Work must use the same values the rider saves in Settings. */
export function readSavedPlaceShortcut(kind: "home" | "work", storage: Pick<Storage, "getItem">): string | null {
  try {
    const direct = storage.getItem(`jaatri_${kind}_address`);
    if (direct !== null) return direct.trim() || null;
    const places: unknown = JSON.parse(storage.getItem("jaatri_saved_places") || "[]");
    if (!Array.isArray(places)) return null;
    const labels = kind === "home" ? ["home"] : ["work", "office"];
    const saved = places.find((item) => typeof item?.label === "string" && labels.includes(item.label.trim().toLowerCase()));
    return typeof saved?.address === "string" ? saved.address.trim() || null : null;
  } catch {
    return null;
  }
}
