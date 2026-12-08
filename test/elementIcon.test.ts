import { describe, expect, it } from "vitest";
import type * as L from "leaflet";
import { withElement } from "../src/ui/elementIcon";

/** Behaves like Leaflet's DivIcon.createIcon in the main window: only an element of ITS realm is appended. */
function leafletLikeIcon(foreign: unknown) {
  const icon = {
    options: { html: foreign as unknown },
    createIcon(old?: { children: unknown[]; innerHTML: string }) {
      const div = old ?? { children: [] as unknown[], innerHTML: "", appendChild(c: unknown) { this.children.push(c); } };
      // A foreign element fails `instanceof Element`, so Leaflet writes its string form.
      div.innerHTML = icon.options.html !== false ? String(icon.options.html) : "";
      return div;
    },
  };
  return icon;
}

describe("withElement (pop-out windows)", () => {
  it("appends the element and never writes its string form", () => {
    const element = { tag: "div" } as unknown as HTMLElement;
    const icon = withElement(leafletLikeIcon(element) as unknown as L.DivIcon, element);
    const div = icon.createIcon() as unknown as { children: unknown[]; innerHTML: string };
    expect(div.innerHTML).toBe("");
    expect(div.children).toEqual([element]);
  });

  it("keeps the element in the html option, so the model of the icon stays readable", () => {
    const element = { tag: "div" } as unknown as HTMLElement;
    const icon = withElement(leafletLikeIcon(element) as unknown as L.DivIcon, element);
    icon.createIcon();
    expect(icon.options.html).toBe(element);
  });

  it("leaves an icon without createIcon as it is", () => {
    const element = { tag: "div" } as unknown as HTMLElement;
    const icon = { options: {} } as unknown as L.DivIcon;
    expect(withElement(icon, element).options.html).toBe(element);
  });
});
