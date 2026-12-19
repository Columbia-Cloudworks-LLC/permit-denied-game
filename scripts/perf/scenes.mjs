// The six historical routes share their poses, sun and zoom with capture-neighborhoods.
export const scenes = {
  ...Object.fromEntries(["farmland", "valley", "urban", "bluff", "hollywood"].map(terrain =>
    [terrain, { terrain, seed: 43179, zoom: .88, preset: "normal", daylight: "late-afternoon" }])),
  laDowntown: { county: "CA6", camera: [109, 150, 25], zoom: .55, daylight: "midday", idle: true },
  laEdge: { county: "CA6", start: [44, 223.9, 1], camera: [44, 218, 2], zoom: 1, daylight: "midday", idle: true },
  laBridge: { county: "CA6", start: [13, 198, 0], zoom: 1, daylight: "midday" },
  laDrive: { county: "CA6", start: [44, 192, 1], zoom: 1, daylight: "midday" },
  rush: { county: "IL6", camera: [49, 33, 1.3], zoom: 1.32, preset: "rush", idle: true },
  midtown: { county: "NY6", camera: [64, 66, 1.3], zoom: 1.12, preset: "rush", idle: true },
  strip: { county: "NV6", camera: [56, 164, 3], zoom: .96, preset: "rush", idle: true },
  sound: { county: "WA6", camera: [31, 118, 2], zoom: 1.07, preset: "rush", idle: true },
  rooftops: { county: "IL6", camera: [99, 119, 15], zoom: 2.1, idle: true },
  afternoon: { county: "WI4", camera: [54, 57, 1.2], zoom: 1.9, preset: "busy", idle: true },
  idle: { county: "WI4", camera: [46, 52, .7], zoom: 1.2, preset: "rush", idle: true },
  blocked: { county: "WI4", start: [46, 47, 1], camera: [46, 51, .5], zoom: 1.54, preset: "rush", disturbance: "dozer", idle: true },
  detour: { county: "IL6", camera: [49, 33, 1.3], zoom: 1.32, preset: "rush", disturbance: "piles", idle: true },
  bridge: { county: "TX6", camera: [98, 154, .6], zoom: 1.14, preset: "rush", disturbance: "pier", idle: true },
  parking: { county: "WI4", zoom: 1.42, preset: "busy", disturbance: "parked", idle: true },
  tower: { county: "IL6", zoom: .77, towers: 1, delay: 3, preset: "rush", idle: true },
  gridlock: { county: "MN6", camera: [88, 50, 1.4], zoom: 1.23, preset: "gridlock", idle: true },
  active: { county: "IL6", camera: [103, 78, 1.2], zoom: 1.12, preset: "rush", idle: true },
  minimal: { asset: "ranch", zoom: 1.15, idle: true },
  suburb: { county: "WI4", zoom: 1 },
  canopy: { county: "WI4", zoom: 1.65, start: [44, 50, 0], community: "historic" },
  block: { county: "WI4", zoom: .78, idle: true },
  dense: { county: "IL5", zoom: 1.25 },
  chicago: { county: "IL6", zoom: .88 },
  chicagoMax: { county: "IL6", zoom: .88, blade: true, maxCore: true },
  chicagoTower: { county: "IL6", zoom: .88, blade: true, start: [72, 102, 0] },
  chicagoTowerMax: { county: "IL6", zoom: .88, blade: true, start: [72, 102, 0], maxCore: true },
  overview: { county: "IL6", zoom: .52, idle: true },
  manhattan: { county: "NY6", zoom: .74 },
  collapse: { county: "WI6", zoom: .77, towers: 1, idle: true },
  multi: { county: "WI6", zoom: .63, towers: 3, idle: true },
  yards: { county: "WI4", zoom: 1.76, start: [49, 37.1, 0], community: "working", blade: true },
  breach: { county: "WI3", zoom: 3, start: [44.4, 35.7, 1] },
  tandem: { county: "WA4", zoom: 3.2, start: [80.2, 67.6, 2], blade: true },
  forest: { county: "MN1", zoom: 1.55, trees: 12, idle: true },
  traffic: { county: "MN6", zoom: .86, traffic: 1, idle: true },
  pan: { county: "IL5", zoom: 1, idle: true },
  restarts: { county: "WI3", zoom: 3 },
  endurance: { county: "WI4", zoom: 1.15 },
  parked: { county: "WI4", zoom: .76, parked: 200, idle: true },
  props: { county: "WI4", zoom: .76, props: 600, idle: true },
  vegas: { county: "NV6", zoom: .82 },
  industrial: { county: "OH4", zoom: 1.8, focus: "industrial", idle: true },
  farm: { county: "MN1", zoom: 1.32, focus: "field", idle: true },
  coast: { county: "HI6", zoom: .82, focus: "water", idle: true },
  winter: { county: "WI4", zoom: 1.8, season: "winter", lot: "lot19", idle: true },
  golden: { county: "WI4", zoom: 1.65, lot: "lot19", idle: true, community: "historic" },
  cloud: { county: "IL6", zoom: .82, daylight: "overcast" },
  inside: { county: "WI4", zoom: 2.6, focus: "interior", idle: true },
  damage: { county: "WI4", zoom: 2.4, focus: "damage", idle: true },
  pool: { county: "WI3", zoom: 3.12, lot: "lot15", idle: true, daylight: "late-afternoon" },
};

export function scenario(id, overrides = {}) {
  if (!Object.hasOwn(scenes, id)) throw Error("Unknown scenario " + id);
  const s = { id, ...scenes[id], ...overrides };
  const query = new URLSearchParams({
    mode: "sandbox", debug: "1", season: s.season ?? "summer",
    weather: s.weather ?? "clear", daylight: s.daylight ?? "golden-hour",
  });
  if (s.terrain) query.set("terrain", s.terrain);
  else if (s.county) {
    if (!/^[A-Z]{2}[1-7]$/.test(s.county)) throw Error("Use WI4, IL5, ON4 etc.");
    query.set("region", (s.country ?? "US") + "-" + s.county.slice(0, 2));
    query.set("county", s.county[2]);
  } else query.set("demo", s.asset);
  if (overrides.traffic != null) delete s.preset;
  if (overrides.preset != null) delete s.traffic;
  if (s.preset) {
    if (!["deserted", "quiet", "normal", "busy", "rush", "gridlock"].includes(s.preset)) throw Error("Unknown traffic preset");
    query.set("traffic", s.preset);
  }
  if (s.seed != null) query.set("seed", String(s.seed));
  if (s.community) query.set("community", s.community);
  return { ...s, query: query.toString() };
}
