// The six historical routes share their poses, sun and zoom with capture-neighborhoods.
export const scenes = {
  minimal: { asset: "ranch", zoom: 1.15, idle: true },
  suburb: { county: "WI4", zoom: 1 },
  canopy: { county: "WI4", zoom: 1.65, start: [44, 50, 0], community: "historic" },
  block: { county: "WI4", zoom: .78, idle: true },
  dense: { county: "IL5", zoom: 1.25 },
  chicago: { county: "IL6", zoom: .88 },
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
  if (s.county) {
    if (!/^[A-Z]{2}[1-7]$/.test(s.county)) throw Error("Use WI4, IL5, ON4 etc.");
    query.set("region", (s.country ?? "US") + "-" + s.county.slice(0, 2));
    query.set("county", s.county[2]);
  } else query.set("demo", s.asset);
  if (s.seed != null) query.set("seed", String(s.seed));
  if (s.community) query.set("community", s.community);
  return { ...s, query: query.toString() };
}
