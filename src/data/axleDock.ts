export const products = [
  {
    id: "rovyqo",
    name: "Rovyqo",
    group: "Fleet & delivery",
    focus: "Same-day couriers",
    caption:
      "UK couriers can plan same-day van deliveries and find loads that fit the journey back to base.",
  },
  {
    id: "fleetsora",
    name: "FleetSora",
    group: "Fleet & delivery",
    focus: "Fleet management",
    caption:
      "Delivery teams can plan routes, match riders to vehicles and check which documents need renewing.",
  },
  {
    id: "yetkiva",
    name: "Yetkiva",
    group: "Fleet & delivery",
    focus: "Merchant dispatch",
    caption:
      "Merchants in Uzbekistan can match a delivery to the right rider and follow the order to the doorstep.",
  },
  {
    id: "onyngo-drop",
    name: "OnýnGo Drop",
    group: "Fleet & delivery",
    focus: "Parcel delivery",
    caption:
      "Senders can match the size of a parcel to a motorbike, car or van and review the delivery estimate.",
  },
  {
    id: "motoresq",
    name: "MotoResQ",
    group: "Drivers & travel",
    focus: "Roadside assistance",
    caption:
      "Drivers can compare roadside assistance quotes and keep track of service dates in My Garage.",
  },
  {
    id: "bidrive",
    name: "BIDRIVE",
    group: "Drivers & travel",
    focus: "Ride comparison",
    caption:
      "Passengers can compare private hire bids by pickup time, driver rating and fare.",
  },
  {
    id: "viazeno",
    name: "Viazeno",
    group: "Drivers & travel",
    focus: "Airport transfers",
    caption:
      "Travellers and hotel teams can compare airport transfer offers for the number of people and bags travelling.",
  },
  {
    id: "parkpunkt",
    name: "ParkPunkt",
    group: "Drivers & travel",
    focus: "Parking discovery",
    caption:
      "Drivers can compare nearby car parks and preview the cost of a stay before choosing where to park.",
  },
  {
    id: "autohashi",
    name: "AutoHashi",
    group: "Trade & logistics",
    focus: "Vehicle imports",
    caption:
      "UK importers can follow a vehicle from a Japanese auction to their forecourt, with the paperwork in one place.",
  },
  {
    id: "zivvo",
    name: "Zivvo",
    group: "Trade & logistics",
    focus: "Vehicle marketplace",
    caption:
      "Buyers can shortlist cars. Dealers and private sellers can list vehicles and respond to enquiries.",
  },
  {
    id: "sparesgrid",
    name: "SparesGrid",
    group: "Trade & logistics",
    focus: "Dismantling & parts",
    caption:
      "Vehicle dismantlers can trace a recovered part to its donor vehicle and find it on the shelf for dispatch.",
  },
  {
    id: "depotmesh",
    name: "DepotMesh",
    group: "Trade & logistics",
    focus: "Warehouse operations",
    caption:
      "Warehouse teams can follow goods from arrival through storage and check the release record before collection.",
  },
];

export type Brand = (typeof products)[number];
export const platform: Brand = {
  id: "axledock",
  name: "AxleDock",
  group: "Ardenswick Automotive",
  focus: "Automotive platform",
  caption: "Software for fleet operators, drivers and the motor trade.",
};

const aliases: Record<string, string[]> = {
  bidrive: ["BIDDRIVE", "RideFairUK"],
  motoresq: ["All Road Aid", "MotoResQ Mobile"],
  fleetsora: ["FleetOS", "Fleetora", "ddelivery3pl"],
  zivvo: ["Zivvo UK", "Zivvo Germany", "Zivvo DE", "AutoSouq"],
  "onyngo-drop": ["OnynGo"],
};
export const normalise = (s: string) =>
  s
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\s*-\s*on\s*$/, "")
    .replace(/[^a-z0-9]/g, "");

export function namesFor(brand: Brand) {
  return [brand.name, brand.id, ...(aliases[brand.id] ?? [])];
}

// Show every candidate. Never merge regional projects or roll up ambiguous matches.
export function candidates<T extends { name: string; code: string | null }>(
  brand: Brand,
  rows: T[],
) {
  const keys = new Set(namesFor(brand).map(normalise));
  return rows.filter(
    (row) =>
      keys.has(normalise(row.name)) || keys.has(normalise(row.code ?? "")),
  );
}
