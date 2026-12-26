// Exterior design envelope in metres, before isometric projection. +X east, +Y south.
// The stock sedan is 2.25 units (4.5 m), the dozer is 2.35 units (4.70 m).
// Plan distances between sites can compress independently. See docs/washington-dc.md.
export const METRES_PER_UNIT = 2;
export const districtSurvey: Record<string, readonly [east: number, south: number, height: number]> = {
  capitol: [87.6, 229, 87.78],
  white: [51.21, 26.06, 21.34],
  west: [38, 41, 11.5],
  east: [36, 31, 10],
  colonnade: [38, 6, 5.2],
  lincoln: [36.1, 57.4, 30.2],
  monument: [16.8, 16.8, 169.29],
  castle: [136.3, 48.8, 44.2],
  natural: [274, 111.9, 43],
  history: [154.3, 66.6, 25],
  nga: [240.4, 94.4, 33.5],
  air: [209.1, 69, 25],
  station: [207.4, 123, 29.3],
  jefferson: [56, 56, 31.4],
  court: [119.5, 93.8, 28],
  library: [134.1, 143.9, 59.7],
  park: [225.5, 267, 43],
  chair: [3.72, 3.72, 5.94],
  atlas: [38.9, 39, 14.8],
  eastern: [27.3, 97.4, 12],
  weaver: [145.5, 145.6, 45],
  forrestal: [220.6, 141.2, 35],
  hoover: [139.1, 178.3, 49],
  corner: [24, 39, 11],
  bens: [6.5, 44.2, 8.9],
  market: [38.7, 17.9, 6.5],
  wharf: [90.1, 115, 37],
  yard: [52, 42, 38],
  flat: [33, 22, 16],
  terrace: [33.46, 14.34, 9.6],
  cross: [14.34, 33.46, 9.6],
  block: [70.56, 54.88, 36],
  row: [16.5, 14.5, 9.6],
  popup: [5.6, 14.5, 12.3],
  studio: [8, 8, 3.6],
  office: [12, 8, 4.5],
  annex: [18, 12, 9.3],
  cart: [3, 2, 2.9],
  speaker: [1, 1, 1.9],
  van: [6, 3, 2.8],
  price: [2, 1, 2.6],
  plaza: [4, 4, 6],
};
export function envelope(id: string) {
  const [w, d, h] = districtSurvey[id];
  return { w: w / METRES_PER_UNIT, d: d / METRES_PER_UNIT, h: h / METRES_PER_UNIT };
}
