import { describe, expect, it } from "vitest";
import { cashAnchor, CashPopups, popupText, POPUP_SECONDS } from "./cashPopups";

describe("cash popups", () => {
  it("groups an aisle of salvage without dropping cash or combining materials", () => {
    const popups = new CashPopups();
    popups.grouped = true;
    for (let i=0;i<12;i++) popups.credit(15,i*4,0,2,"copper");
    popups.credit(20,0,1,2,"mechanical");
    popups.credit(44,1,1,2);
    expect(popups.amounts()).toEqual([180,20,44]);
    popups.draw(POPUP_SECONDS+0.1,1);
    expect(popups.count).toBe(0);
  });
  it("merges nearby credits, stacks distant ones, and releases them after the fade", () => {
    const popups = new CashPopups();
    popups.credit(12, 10, 10, 1);
    popups.credit(8.5, 11, 10, 1);
    popups.credit(30, 40, 40, 2);
    popups.credit(0, 60, 60, 1);
    popups.draw(0.1, 1);
    expect(popups.amounts()).toEqual([20, 30]);
    expect(popups.root.children.map((c) => (c as unknown as { text: string }).text)).toEqual(["+$20", "+$30"]);
    popups.draw(POPUP_SECONDS, 1);
    expect(popups.count).toBe(0);
    expect(popups.root.children).toHaveLength(0);
  });

  it("labels salvage as copper or scrap and keeps it apart from plain cash", () => {
    const popups = new CashPopups();
    popups.credit(40, 10, 10, 1);
    popups.credit(120, 10, 10, 1, "copper");
    popups.credit(30, 10.5, 10, 1, "copper");
    popups.credit(80, 10, 10, 1, "mechanical");
    popups.draw(0.1, 1);
    const nodes = popups.root.children as unknown as { text: string; style: { fill: unknown } }[];
    expect(nodes.map((node) => node.text)).toEqual(["+$40", "+$150 COPPER", "+$80 SCRAP"]);
    expect(new Set(nodes.map((node) => String(node.style.fill))).size).toBe(3);
    expect(popupText(1250, "mechanical")).toBe("+$1,250 SCRAP");
    expect(popupText(7)).toBe("+$7");
  });

  it("anchors on the paying event, else the latest damage", () => {
    expect(cashAnchor([
      { kind: "breach", x: 1, y: 1, z: 1, mag: 1, cash: 5 },
      { kind: "chip", x: 2, y: 2, z: 0, mag: 1 },
    ])).toMatchObject({ x: 1, y: 1 });
    expect(cashAnchor([{ kind: "chip", x: 2, y: 2, z: 0, mag: 1 }, { kind: "scrape", x: 3, y: 3, z: 0, mag: 1 }])).toMatchObject({ x: 2 });
    expect(cashAnchor([{ kind: "scrape", x: 3, y: 3, z: 0, mag: 1 }])).toBeUndefined();
  });
});
