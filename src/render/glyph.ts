/** Mechanical silhouettes, shared by the cab and the live fire controls. */
const paths = {
  armor: 'M12 2 3 5v6q0 7 9 11 9-4 9-11V5zM7 8l5-2 5 2v4q0 3-5 6',
  engine: 'M3 10h3l3-4h7l2 4h3v8h-3l-2 2H9l-3-4H3zm9-4V3m-4 0h8M3 13H1m0-4v8M12 10l-2 4h4l-2 3',
  heat: 'M10 14V5a3 3 0 1 1 6 0v9a5 5 0 1 1-6 0zm3-7v10m0 0v1M5 6h2m-2 4h2m11-5h3m-3 4h3',
  track: 'M8 6h9a6 6 0 0 1 0 12H7A6 6 0 0 1 7 6zM7 10a2 2 0 1 0 .01 0m5 0a2 2 0 1 0 .01 0m5 0a2 2 0 1 0 .01 0M8 4v2m4-2v2m4-2v2M8 18v2m4-2v2m4-2v2',
  beacon: 'M3 19h18v2H3zM6 16l1-7q5-6 10 0l1 7zm4-4v-2M12 1v2M2 6l2 1M22 6l-2 1',
  timer: 'M12 5a8.5 8.5 0 1 0 .1 0M10 2h4m-2 0v3m7 0 2 2M12 9v5l3 1',
  ballast: 'M9 6a3 3 0 1 1 6 0v1H9zM5 8h14l3 13H2zM9 13h6m-6 4h6',
  drone: 'M9 9h6v7H9zM9 11 5 5m10 6 4-6M9 14l-4 5m10-5 4 5M2 5a3 3 0 1 1 6 0m8 0a3 3 0 1 1 6 0M2 19a3 3 0 1 0 6 0m8 0a3 3 0 1 0 6 0',
  hydraulic: 'm3 18 10-10 4 4-10 10zM15 10l5-5m-2-2 4 4M4 14l6 6M4 4l3 3M4 4h5M4 4v5',
  paint: 'M3 3h15v6H3zM18 6h3v6h-9v3m-2 0h4v6h-4z',
  cash: 'M2 5h20v14H2zM7 12H6m12 0h-1m-5-4a3 4 0 1 1-.01 0',
  sun: 'M12 7a5 5 0 1 0 .1 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  screen: 'M2 4h20v13H2zm10 13v4m-5 0h10M6 13l5-5m0 5 4-4',
  weather: 'M5 15a4 4 0 0 1 0-8 6 6 0 0 1 12 1 3.5 3.5 0 1 1 1 7zM7 18l-1 3m6-3-1 3m6-3-1 3',
  trophy: 'M6 3h12v5q0 7-6 8-6-1-6-8zM6 5H2q0 7 6 7M18 5h4q0 7-6 7m-4 4v5m-5 0h10',
  wings: 'M12 2l2 6 5 3-1 1-6-1-6 1-1-1 5-3zM5 14l1 3 3 2-4-1-4 1 3-2zm14 0 1 3 3 2-4-1-4 1 3-2z',
  flood: 'M3 5h18M5 2v11m14-11v11M9 6v4m3-4v7m3-7v4M2 16q3 3 6 0 4-3 8 0 3 3 6 0M2 20q3 3 6 0 4-3 8 0 3 3 6 0',
  convoy: 'M2 7h12v9H2zM14 10h4l4 4v2h-8M3 4h8M6 16a2 2 0 1 1-.01 0m12 0a2 2 0 1 1-.01 0',
  cover: 'M12 2 3 5v7q1 6 9 10 8-4 9-10V5zM6 12h12M12 6v12',
  sweep: 'M2 17h12l2 4H3a2 2 0 0 1-1-4Zm2-3V8h5l2-4h4l2 10zm6-6v6M3 11h4m10 5 5-6v11h-3z',
  flush: 'M7 21V8h10v13M5 21h14M6 8h12M8 5q4-5 8 0M3 10v6m0-3h4m14-3v6m0-3h-4M11 13h2v2h-2z',
  trip: 'M14 1 3 14h8l-1 9L21 9h-8z',
  herd: 'm3 3 1 6 6 3m-4-2V5m15-2-1 6-6 3m4-2V5M9 11l6 0-1 8-2 2-2-2zm0 4-6-3m12 3 6-3',
  shell: 'm5 12 8-8 6-2 3 3-2 6-8 8zm5 6-4 4-4-4 4-4m5-8 7 7M2 10l3-3m9 15 3-3',
  winch: 'M6 21V3l12 2v8L6 11M2 21h9m2 0 3-3-3-3m5 6 3-3-3-3',
  link: 'm10 7 3-3a5 5 0 0 1 7 7l-3 3m-3 3-3 3a5 5 0 1 1-7-7l3-3m1 6 8-8',
  angle: 'M3 11a9 9 0 0 1 15-6l2 2m0-5v5h-5M21 13a9 9 0 0 1-15 6l-2-2m0 5v-5h5M9 15l6-6',
  next: 'M9 5a7 7 0 1 0 .01 0M9 3v4m0 10v4m-9-9h4m10 0h3m-8 0h.1m10-5 4 5-4 5',
  cancel: 'M5 5l14 14M5 19 19 5',
  wrench: 'M14 5a6 6 0 0 0-2 7L3 19a2 2 0 0 0 3 3l7-9a6 6 0 0 0 8-7l-4 4-3-3 4-4a6 6 0 0 0-4 2Z',
  compare: 'M12 2v20M9 6H4v12h5M15 6h5v12h-5M7 9l-3 3 3 3m10-6 3 3-3 3',
  lock: 'M5 10h14v11H5zm3 0V7a4 4 0 0 1 8 0v3m-4 4v3',
  overview: 'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6M6 16v-5h4V7h4v6h4v3z',
  guide:
    'M19 21H6a2 2 0 0 1 0-4h13V2H6a2 2 0 0 0-2 2v15m13-2v4m-8-8q3-6 6 0l-3-.5zM8 9l-.6-1M11 7V6m3 1 .3-1m1.5 3 .6-1',
  map: 'M2 5l7-2 6 2 7-2v16l-7 2-6-2-7 2zm7-2v16m6-14v16',
  tow: 'M9 2h6v5H9zm3 5v5a5 5 0 1 1-5 5l3 1m2-16V0',
  blade: 'm3 7 9 4 9-4-1 10-8 4-8-4zM4 14l8 4 8-4M9 5l3 3 3-3m-3 3V2',
  charge: 'm4 16 5-3-6-6 7 1L12 1l3 7 6-1-6 6 5 3M2 15v4l10 3 10-3v-4M12 11v3',
  jato: 'M8 13V7l4-6 4 6v6zm0-4-4 4v4l4-2m8-6 4 4v4l-4-2m-7 2 3 6 3-6m-3-9v1',
  ripper: 'M3 4h18v4H3zM6 8l4 8-5 4m8-12 4 8-5 4M2 21h3m3 0h6m3 0h5',
  harpoon: 'M3 21 20 4M9 7l12-4-4 12-2-6zM3 13v8h8',
  reset: 'M4 8a9 9 0 1 1-1 7M4 2v7h7',
  book: 'M12 6Q7 3 2 4v15q5-1 10 2 5-3 10-2V4q-5-1-10 2v15',
  radar: 'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5m-5 0 9-9M6 21h12',
  target: 'M12 2v5m0 10v5M2 12h5m10 0h5M12 4a8 8 0 1 1 0 16 8 8 0 1 1 0-16zm0 8h.1',
};
export function glyph(name: keyof typeof paths) {
  return (
    '<svg aria-hidden="true" class="cab-symbol" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" stroke="currentColor" stroke-width="1.85" fill="none"><path d="' +
    paths[name] +
    '"/></svg>'
  );
}
