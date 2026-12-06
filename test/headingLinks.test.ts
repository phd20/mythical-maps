import { describe, expect, it } from "vitest";
import type { App as ObsidianApp } from "obsidian";
import { App, Menu, TFile } from "./mocks/obsidian";
import { createLinkInteractions, linkStatusOf, RELINK_TITLE, type LinkActionContext } from "../src/obsidian/linkActions";
import type { Feature } from "../src/core/schema";

const MAP_PATH = "Maps/westmarch.map";
const NOTE = "Places/Westmarch.md";

function harness(headings: string[] | null = ["Docks"]) {
  const app = new App();
  const file = new TFile(NOTE);
  app.metadataCache.getFirstLinkpathDest = (linkpath: string) => (linkpath === file.basename ? file : null);
  app.vault.getFileByPath = (path: string) => (path === NOTE ? file : null);
  app.metadataCache.getFileCache = () => (headings === null ? null : { headings: headings.map((heading) => ({ heading, level: 2 })) });
  const hovers: { linktext: string }[] = [];
  app.workspace.on("hover-link", (payload: { linktext: string }) => hovers.push(payload));
  const relinked: string[] = [];
  const ctx: LinkActionContext = {
    app: app as unknown as ObsidianApp,
    hoverParent: { hoverPopover: null },
    sourcePath: () => MAP_PATH,
    isEditing: () => false,
    onSelect: () => {},
    notify: () => {},
    relink: (f) => relinked.push(f.id),
  };
  return {
    app,
    hooks: createLinkInteractions(ctx),
    hovers,
    relinked,
    status: (link: string) => linkStatusOf(app as unknown as ObsidianApp, link, MAP_PATH),
    opened: () => app.workspace.openedLinks.map((o) => o.linktext),
  };
}

const pin = (link: string): Feature => ({ id: "ppin0001", type: "pin", rank: "a0", pos: [0, 0], link });
const click = { button: 0, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false } as MouseEvent;

describe("link status in Obsidian", () => {
  it("reads headings from the metadata cache", () => {
    expect(harness().status("Westmarch#Docks")).toBe("ok");
    expect(harness().status("Westmarch#Keep")).toBe("missing-section");
    expect(harness().status("Westmarch#^abc123")).toBe("missing-section");
    expect(harness().status("Gone#Docks")).toBe("missing-note");
  });

  it("does not report a note that is not indexed yet", () => {
    expect(harness(null).status("Westmarch#Keep")).toBe("ok");
  });
});

describe("a pin with a missing heading", () => {
  it("opens and previews the note itself", () => {
    const h = harness();
    h.hooks.onHover?.(pin("Westmarch#Keep"), click, null);
    h.hooks.onClick?.(pin("Westmarch#Keep"), click);
    expect(h.hovers.map((x) => x.linktext)).toEqual(["Westmarch"]);
    expect(h.opened()).toEqual(["Westmarch"]);
  });

  it("keeps the whole linktext when the heading exists", () => {
    const h = harness();
    h.hooks.onClick?.(pin("Westmarch#Docks"), click);
    expect(h.opened()).toEqual(["Westmarch#Docks"]);
  });

  it("offers Relink… in the context menu", () => {
    const original = Menu.prototype.showAtMouseEvent;
    const shown: Menu[] = [];
    Menu.prototype.showAtMouseEvent = function (this: Menu, e: unknown) {
      shown.push(this);
      return original.call(this, e);
    };
    try {
      const h = harness();
      h.hooks.onContextMenu?.(pin("Westmarch#Keep"), { preventDefault: () => {} } as unknown as MouseEvent);
      expect(shown[0]?.items.map((i) => i.title)).toEqual([RELINK_TITLE]);
    } finally {
      Menu.prototype.showAtMouseEvent = original;
    }
  });
});
