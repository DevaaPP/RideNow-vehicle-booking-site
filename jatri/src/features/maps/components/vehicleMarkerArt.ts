// Original top-down silhouettes. On the map the nose points north until a
// bearing is available. Keep the palette and outlines legible over map tiles.
const outlines = {
  car: `<path fill="#f5fbfa" d="M15 5Q24 1 33 5l4 11v24l-3 7H14l-3-7V16z"/>
<path fill="#8db6bc" stroke="none" d="M12 31h24v8l-3 7H15l-3-7z"/>
<path fill="#244b5b" d="m15 17 4-6h10l4 6-3 4H18zM17 32h14l2 6H15z"/>
<path fill="#97c7cb" stroke="none" d="m15 23 3 1v6l-3 2zm18 0-3 1v6l3 2z"/>
<path fill="none" stroke="#fff" d="m14 9 4-2m12 0 4 2"/><path fill="none" stroke="#b74645" d="M15 42h3m12 0h3"/>`,
  mini: `<path fill="#fff4cf" d="M15 8q9-6 18 0l4 10v19l-5 7H16l-5-7V18z"/>
<path fill="#d6ad65" stroke="none" d="M12 31h24v5l-5 7H17l-5-7z"/>
<path fill="#37505d" d="m16 17 3-5h10l3 5-2 4H18zm1 14h14l2 6H15z"/>
<path fill="none" stroke="#fff" d="M16 10l3-1m10 0 3 1"/><path fill="none" stroke="#a7323b" d="M16 39h3m10 0h3"/>`,
  suv: `<path fill="#dfeaf6" d="M14 5h20l5 9v26l-4 7H13l-4-7V14z"/>
<path fill="#829ebd" stroke="none" d="M10 23h4v19h20V23h4v17l-4 6H14l-4-6z"/>
<path fill="#1d3855" d="M15 17l4-7h10l4 7-3 4H18zM17 34h14v6H17z"/>
<path fill="none" stroke="#7190aa" d="M17 22v10m14-10v10"/><path fill="none" stroke="#fff" d="M13 8h4m14 0h4"/><path fill="none" stroke="#ad424f" d="M14 42h4m12 0h4"/>`,
  auto: `<path fill="#182b35" d="M22 5h4v10h-4zM9 35h5v9H9zm25 0h5v9h-5z"/>
<path fill="#3b9467" d="M19 11h10l5 9 4 12v12l-4 4H14l-4-4V32l4-12z"/>
<path fill="#f8d474" d="M19 11h10l5 9 3 15H11l3-15z"/>
<path fill="#2b505b" d="M19 16h10l3 7H16z"/>
<path fill="none" stroke="#ffe7a2" d="m18 30 1-4m10 0 1 4"/><path fill="none" stroke="#effaf4" d="M17 13h3m8 0h3"/>`,
  erickshaw: `<path fill="#182b35" d="M22 5h4v10h-4zM9 34h5v10H9zm25 0h5v10h-5z"/>
<path fill="#2f8e8c" d="M18 11h12l5 8 3 12v13l-4 4H14l-4-4V31l3-12z"/>
<path fill="#b1ece0" d="M16 23h16l4 6v13H12V29z"/>
<path fill="#254b63" d="M19 15h10l3 7H16z"/>
<path fill="none" stroke="#459f99" d="M15 32h18m-18 5h18"/>
<path fill="none" stroke="#fff" d="M19 13h2m6 0h2"/>`,
  bike: `<rect x="20.5" y="4" width="7" height="12" rx="3.5" fill="#1d2934"/><rect x="20" y="37" width="8" height="11" rx="3.5" fill="#1d2934"/>
<path fill="#ed8173" d="m19 15 5-5 5 5 3 9-3 7-1 10h-8l-1-10-3-7z"/>
<path fill="#222f3d" d="M20 27q4-3 8 0l-1 10h-6z"/><path fill="none" stroke="#1d2934" d="M15 18l9-4 9 4"/>
<path stroke="#fff" d="M22 13h4"/><path fill="none" stroke="#ffb8ae" d="m20 20 2-3"/>`,
  scooter: `<rect x="21" y="4" width="6" height="12" rx="3" fill="#172f43"/><rect x="20.5" y="37" width="7" height="11" rx="3.5" fill="#172f43"/>
<path fill="#91e0cc" d="M18 12q6-4 12 0l4 7-3 5 1 12-4 8h-8l-4-8 1-12-3-5z"/>
<path fill="#2a5761" d="M20 22q4-3 8 0l-1 15h-6z"/>
<path fill="none" stroke="#172f43" d="m15 17 9-4 9 4"/><path fill="none" stroke="#fff" d="M22 12h4"/>`,
  truck: `<path fill="#203040" d="M8 16h5v8H8zm27 0h5v8h-5zM8 34h5v11H8zm27 0h5v11h-5z"/>
<path fill="#d9e5f2" d="M14 5h20l4 7v10H10V12z"/><path fill="#345971" d="m15 12 2-4h14l2 4v4H15z"/>
<path fill="#dfaa6d" d="M10 23h28v23H10z"/><path fill="#f9daaa" d="M14 27h20v15H14z"/>
<path fill="none" stroke="#ad7446" d="M17 30h14m-14 4h14m-14 4h14"/><path fill="none" stroke="#fff" d="M13 8h3m16 0h3"/>`,
} as const;

type Shape = keyof typeof outlines;
const aliases: Record<string, Shape> = {
  bike: "bike", motorcycle: "bike", motorbike: "bike", scooty: "scooter", scooter: "scooter",
  auto: "auto", autorickshaw: "auto", rickshaw: "auto", tuk: "auto", tuktuk: "auto",
  erickshaw: "erickshaw", electricauto: "erickshaw", mini: "mini", hatchback: "mini",
  suv: "suv", xl: "suv", muv: "suv", mpv: "suv", ertiga: "suv", innova: "suv",
  truck: "truck", loading: "truck", pickuptruck: "truck", cargo: "truck",
};
const names: Record<Shape, string> = {
  bike: "Motorbike", scooter: "Scooter", auto: "Auto-rickshaw", erickshaw: "Electric rickshaw",
  mini: "Compact car", suv: "SUV", truck: "Cargo truck", car: "Car",
};

export function mapVehicleType(type?: string, model?: string): string | undefined {
  const category = type?.toLowerCase().trim();
  if ((!category || ["car", "priority", "intercity"].includes(category)) &&
      /\b(?:suv|muv|mpv|ertiga|innova|scorpio|fortuner|bolero|xuv\s*\d+|creta|seltos|safari|carens|hector)\b/i.test(model ?? "")) {
    return "suv";
  }
  return type;
}

export function vehicleMarkerShape(type?: string): { shape: Shape; name: string; svg: string } {
  const key = type?.toLowerCase().replace(/[^a-z0-9]/g, "") ?? "";
  const shape = Object.hasOwn(aliases, key) ? aliases[key] : "car";
  // White edge below the artwork keeps the silhouette readable against dark
  // tiles and traffic lines; the navy upper pass holds edges on light tiles.
  const art = outlines[shape];
  return {
    shape, name: names[shape],
    svg: `<svg viewBox="0 0 48 52" aria-hidden="true" focusable="false"><g stroke="#fff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round">${art}</g><g stroke="#162d40" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">${art}</g></svg>`,
  };
}
