type Paint = (points: number[][], color: number) => void;
const navy = 0x193954,
  red = 0xb63739,
  frost = 0xf7f2d9;

/** A single set of stencils, in local paint coordinates. Callers bend
 * the design to the hangar barrel or project it onto a flat apron. */
export function serviceMark(canada: boolean, paint: Paint) {
  if (canada) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const u = 2 - i * 0.28,
          v = -0.57 + i * 0.25;
        paint(
          [
            [0.7 * side, v + 0.11],
            [u * side, v - 0.19],
            [(u - 0.18) * side, v + 0.04],
            [0.7 * side, v + 0.3],
          ],
          i === 1 ? red : navy
        );
      }
    }
    const shield = (r: number, color: number) =>
      paint(
        [
          [0, -1],
          [0.91, -0.72],
          [0.79, 0.4],
          [0.49, 0.76],
          [0, 1.11],
          [-0.49, 0.76],
          [-0.79, 0.4],
          [-0.91, -0.72],
        ].map(([x, y]) => [x * r, y * r]),
        color
      );
    shield(1, navy);
    shield(0.88, frost);
    const half = [
      [0, -0.71],
      [0.16, -0.4],
      [0.3, -0.47],
      [0.23, -0.01],
      [0.49, -0.27],
      [0.51, -0.14],
      [0.68, -0.15],
      [0.59, 0.06],
      [0.65, 0.12],
      [0.31, 0.39],
      [0.36, 0.5],
      [0.043, 0.45],
      [0.047, 0.73],
    ];
    paint(
      [
        ...half,
        ...half
          .slice(1)
          .reverse()
          .map(([x, y]) => [-x, y]),
      ],
      red
    );
  } else {
    const bar = (w: number, h: number, c: number) =>
      paint(
        [
          [-w, -h],
          [w, -h],
          [w, h],
          [-w, h],
        ],
        c
      );
    bar(2, 0.413, navy);
    bar(1.9, 0.301, frost);
    bar(1.9, 0.096, red);
    const disc = (n: number, k: number, c: number) =>
      paint(
        Array.from({ length: n }, (_, i) => {
          const a = (2 * Math.PI * i) / n;
          const r = n === 10 && i % 2 ? 0.382 * k : k;
          return [r * Math.sin(a), -r * Math.cos(a)];
        }),
        c
      );
    disc(24, 1, navy);
    disc(10, 0.926, frost);
  }
}
