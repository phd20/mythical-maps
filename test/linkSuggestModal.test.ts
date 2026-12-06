import { describe, expect, it } from "vitest";
import type { App as ObsidianApp } from "obsidian";
import { App, SuggestModal, TFile } from "./mocks/obsidian";
import { CLEAR_LINK_TITLE, LinkSuggestModal, WHOLE_NOTE_TITLE, type LinkItem } from "../src/obsidian/linkSuggestModal";

const WESTMARCH = "Places/Westmarch.md";
const HEADINGS = [
  { heading: "Docks", level: 2 },
  { heading: "Taverns", level: 3 },
  { heading: "Market", level: 2 },
  { heading: "Taverns", level: 3 },
];

function open(hasLink = false, initialQuery = "") {
  const app = new App();
  const files = [WESTMARCH, "Places/Westmarch Sewers.md", "Inn.md"].map((p) => new TFile(p));
  app.vault.getMarkdownFiles = () => files;
  app.vault.getFileByPath = (path: string) => files.find((f) => f.path === path) ?? null;
  app.metadataCache.fileToLinktext = (file: TFile) => file.basename;
  app.metadataCache.getFileCache = (file: TFile) => (file.path === WESTMARCH ? { headings: HEADINGS } : {});
  const chosen: [string | null, string | undefined][] = [];
  const modal = new LinkSuggestModal(app as unknown as ObsidianApp, "Maps/a.map", hasLink, (l, h) => chosen.push([l, h]), initialQuery);
  modal.open();
  return { modal: modal as unknown as SuggestModal<LinkItem>, chosen };
}

describe("notes", () => {
  it("lists notes, with Clear link first only when a link is set", () => {
    expect(open().modal.rows("")).toEqual(["Inn.md", "Places/Westmarch Sewers.md", WESTMARCH]);
    expect(open(true).modal.rows("")[0]).toBe(CLEAR_LINK_TITLE);
  });

  it("filters by the query and gives the note's linktext without a heading", () => {
    const { modal, chosen } = open();
    expect(modal.rows("westm")).toEqual([WESTMARCH, "Places/Westmarch Sewers.md"]);
    modal.choose("westm");
    expect(chosen).toEqual([["Westmarch", undefined]]);
  });

  it("gives null for Clear link", () => {
    const { modal, chosen } = open(true);
    modal.choose("");
    expect(chosen).toEqual([[null, undefined]]);
  });
});

describe("headings", () => {
  it("lists the whole note and then the headings of the named note", () => {
    const rows = open(true).modal.rows("westmarch#");
    expect(rows).toHaveLength(5);
    expect(rows[0]).toBe(`${WHOLE_NOTE_TITLE} ${WESTMARCH}`);
    expect(rows[1]).toContain("Docks");
  });

  it("filters headings and stores the chosen one", () => {
    const { modal, chosen } = open();
    modal.choose("westmarch#do");
    expect(chosen).toEqual([["Westmarch#Docks", "Docks"]]);
  });

  it("stores the parent path of a repeated heading", () => {
    const { modal, chosen } = open();
    modal.choose("westmarch#tav", 1);
    expect(chosen).toEqual([["Westmarch#Market#Taverns", "Taverns"]]);
  });

  it("links the note itself from the whole-note row", () => {
    const { modal, chosen } = open();
    modal.choose("westmarch#");
    expect(chosen).toEqual([["Westmarch", undefined]]);
  });

  it("offers only the whole note when there are no headings, nothing for no note", () => {
    expect(open().modal.rows("inn#")).toEqual([`${WHOLE_NOTE_TITLE} Inn.md`]);
    expect(open().modal.rows("zzz#")).toEqual([]);
  });

  it("starts with the initial query when given one", () => {
    const { modal } = open(false, `${WESTMARCH}#`);
    expect(modal.inputEl.value).toBe(`${WESTMARCH}#`);
  });
});
