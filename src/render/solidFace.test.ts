import { Graphics, Texture } from "pixi.js";
import { it, expect } from "vitest";
import { solidFace, vehiclePanel } from "./solidFace";
import { distantView } from "./buildingLod";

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
  let distant = false;
  for (const zoom of [.59, .54, .56, .53]) expect(distant = distantView(zoom, distant)).toBe(false);
  for (const zoom of [.51, .54]) expect(distant = distantView(zoom, distant)).toBe(true);
  expect(distantView(.55, distant)).toBe(false);
});
