import { Graphics, Texture } from "pixi.js";
import { it, expect } from "vitest";
import { solidFace, vehiclePanel } from "./solidFace";
import { detailZoom, distantBuilding } from "./buildingLod";

it("uses the projected corners and independent material alpha, including a reflected face", () => {
  const g = new Graphics();
  solidFace(g, 4, 7, 8, 9, 4, 2, 0xcbd4d6, .38);
  vehiclePanel(g, [0, 0, 3, 0, 4, 2, 1, 2], 0);
  vehiclePanel(g, [0, 0, 3, 0, 4, 1.2, 1, 2], 0xb25c41);
  const [face, panel, damage] = g.context.instructions;
  expect(face!.action).toBe("texture");
  if (face!.action !== "texture") throw Error("missing projected face");
  expect(face.data.image).toBe(Texture.WHITE);
  expect(face.data.transform.apply({ x:1, y:1 })).toMatchObject({ x:8, y:4 });
  expect(face.data).toMatchObject({ style:0xcbd4d6, alpha:.38 });
  expect(panel).toMatchObject({ action:"texture", data:{ style:0, alpha:1 } });
  expect(damage!.action).toBe("fill");
  g.destroy({context:true});
});

it("holds detail on shallow reversals and always returns to street detail by .55", () => {
  let detail = 1;
  for (const zoom of [.59, .54, .56, .53]) {
    detail = detailZoom(zoom, detail);
    expect(detail).toBeGreaterThanOrEqual(.55);
  }
  const buildings = Array.from({ length: 17 }, (_, id) => id);
  const count = (zoom: number) => buildings.filter(id => distantBuilding(zoom, id)).length;
  expect(count(detailZoom(.45, detail))).toBe(17);
  expect(count(detailZoom(.51, .45))).toBeGreaterThan(0);
  expect(count(detailZoom(.51, .45))).toBeLessThan(17);
  expect(count(detailZoom(.55, .51))).toBe(0);
});
