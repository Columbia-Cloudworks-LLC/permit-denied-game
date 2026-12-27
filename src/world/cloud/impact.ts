import { piece } from './art';
import { face, rod, type Point } from './metal';
import type { DecorPiece } from '../../render/cityDecor';
import { depthKey } from '../iso';

// Each puff begins at the member's actual contact point. Keep the dense
// core low enough to read the silhouette above it even during a pileup.
export function impacts() {
  const contacts: { point: Point; age: number; kind: 'steel' | 'dust' | 'shear'; seed: number }[] = [];
  let index = 0;
  function hit(point: Point, kind: 'steel' | 'dust' | 'shear') {
    contacts.push({ point, kind, age: 0, seed: ++index * 5.913 });
  }
  function step(dt: number) {
    for (let i = contacts.length - 1; i >= 0; i--) if ((contacts[i].age += dt) > 1.56) contacts.splice(i, 1);
  }
  function show(pieces: DecorPiece[]) {
    for (const {
      point: [x, y, z],
      kind,
      age,
      seed,
    } of contacts) {
      const hard = kind === 'shear',
        heavy = kind === 'dust';
      const life = (heavy ? 1.25 : hard ? 0.54 : 0.78) + 0.18 * Math.sin(seed);
      if (age >= life) continue;
      const t = age / life;
      pieces.push(
        piece(
          x - 4,
          y - 4,
          8,
          8,
          z + 7,
          (g) => {
            if (!hard) {
              for (let i = 0; i < (heavy ? 5 : 3); i++) {
                const a = seed + 2.4 * i;
                const reach = (heavy ? 3.1 : 1.9) * (1 - (1 - t) ** 3);
                const radius = (heavy ? 1.38 : 0.88) * (0.09 + 1.27 * Math.sqrt(t)) * (0.86 + 0.14 * Math.sin(a * 12));
                const u = x + reach * Math.cos(a) + t * 0.82,
                  v = y + reach * Math.sin(a);
                const h = z + t * (heavy ? 4.4 : 2.9) * (0.82 + 0.36 * Math.sin(a * 3));
                const ring: Point[] = Array.from({ length: 9 }, (_, k) => {
                  const b = (k * Math.PI * 2) / 9 + 0.15 * a + 0.37 * t;
                  const w = radius * (1 + 0.14 * Math.sin(3 * b + seed));
                  const side = Math.cos(b) * w * 0.71;
                  return [u + side, v - side, Math.max(0.02, h + radius * 0.7 + Math.sin(b) * w * 1.75)];
                });
                face(
                  g,
                  ring,
                  i % 3 === 0 ? 0x928373 : i % 3 === 1 ? 0xb1a28d : 0xe4d3b8,
                  (heavy ? 0.245 : 0.225) * (1 - t) ** 1.5,
                );
              }
            }
            for (let j = 0; j < (hard ? 12 : 4); j++) {
              const a = seed + j * 2.4,
                speed = (hard ? 5.4 : 3.4) + 2.8 * Math.sin(a * 3);
              const launch = (hard ? 5 : 7) + Math.sin(a * 4) * 4;
              const drop = (time: number): Point => [
                x + Math.cos(a) * time * speed,
                y + Math.sin(a) * time * speed,
                z + launch * time - 21 * time * time,
              ];
              const p = drop(age);
              if (p[2] < 0 || age > 0.57) continue;
              rod(
                g,
                drop(Math.max(0, age - (hard ? 0.068 : 0.023))),
                p,
                hard ? 0.111 : 0.121,
                heavy ? (j % 2 ? 0x676760 : 0xc9c5b3) : j % 2 ? 0xffb039 : 0xfff7b0,
                1 - age / 0.59,
              );
            }
          },
          depthKey(x, y, z) + 11500,
        ),
      );
    }
  }
  return { hit, step, show };
}
