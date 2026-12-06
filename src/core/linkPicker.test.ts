import { describe, expect, it } from "vitest";
import { linkChoices, parsePickerQuery, pickNote, sectionChoices } from "./linkPicker";

const files = ["Places/Westmarch.md", "Zed/Westmarch.md", "Notes/Inn.md", "Maps/a.png", "Maps/Westmarch.map"];
const fake = (path: string): string => {
  const name = path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/, "");
  const dupes = files.filter((f) => f.endsWith(`/${name}.md`)).length;
  return dupes > 1 ? path.replace(/\.md$/, "") : name;
};

describe("linkChoices", () => {
  it("lists only markdown notes, sorted, with shortest unambiguous linktext", () => {
    expect(linkChoices(files, "Maps/Westmarch.map", fake)).toEqual([
      { path: "Notes/Inn.md", linktext: "Inn" },
      { path: "Places/Westmarch.md", linktext: "Places/Westmarch" },
      { path: "Zed/Westmarch.md", linktext: "Zed/Westmarch" },
    ]);
  });

  it("passes the map path so linktext is relative to it", () => {
    const seen: string[] = [];
    linkChoices(["A.md"], "Maps/x.map", (_p, m) => {
      seen.push(m);
      return "A";
    });
    expect(seen).toEqual(["Maps/x.map"]);
  });

  it("does not mutate its input", () => {
    const input = ["b.md", "a.md"];
    linkChoices(input, "m.map", (p) => p);
    expect(input).toEqual(["b.md", "a.md"]);
  });
});

describe("parsePickerQuery", () => {
  it("splits at the first #", () => {
    expect(parsePickerQuery("west")).toEqual({ note: "west", section: null });
    expect(parsePickerQuery("west#")).toEqual({ note: "west", section: "" });
    expect(parsePickerQuery("west#Docks#Inn")).toEqual({ note: "west", section: "Docks#Inn" });
  });
});

describe("pickNote", () => {
  const choices = [
    { path: "Places/Westmarch Sewers.md", linktext: "Westmarch Sewers" },
    { path: "Places/Westmarch.md", linktext: "Westmarch" },
  ];
  const score = (path: string) => (path.includes("Sewers") ? 2 : 1);

  it("prefers an exact linktext or path over a better score", () => {
    expect(pickNote(choices, "westmarch", score)?.linktext).toBe("Westmarch");
    expect(pickNote(choices, "places/westmarch", score)?.linktext).toBe("Westmarch");
    expect(pickNote(choices, "Places/Westmarch.md", score)?.linktext).toBe("Westmarch");
  });

  it("falls back to the best score, and to nothing", () => {
    expect(pickNote(choices, "west", score)?.linktext).toBe("Westmarch Sewers");
    expect(pickNote(choices, "zzz", () => null)).toBeNull();
    expect(pickNote(choices, "  ", score)).toBeNull();
  });
});

describe("sectionChoices", () => {
  const strip = (h: string) => h.replace(/[:#|^[\]]/g, " ").replace(/ +/g, " ").trim();
  const subpaths = (headings: [string, number][]) =>
    sectionChoices(headings.map(([heading, level]) => ({ heading, level })), strip).map((c) => c.subpath);

  it("lists the whole note first, then headings in order", () => {
    expect(subpaths([["Docks", 2], ["Market", 2]])).toEqual(["", "#Docks", "#Market"]);
    expect(subpaths([])).toEqual([""]);
  });

  it("adds parent headings only to repeated text", () => {
    expect(subpaths([["Docks", 2], ["Taverns", 3], ["Market", 2], ["Taverns", 3], ["Keep", 2]])).toEqual([
      "",
      "#Docks",
      "#Docks#Taverns",
      "#Market",
      "#Market#Taverns",
      "#Keep",
    ]);
  });

  it("strips characters links cannot hold, keeping the real heading text", () => {
    const [, choice] = sectionChoices([{ heading: "Docks: east", level: 1 }], strip);
    expect(choice).toEqual({ subpath: "#Docks east", heading: "Docks: east", level: 1 });
  });

  it("skips a heading with nothing left to link to", () => {
    expect(subpaths([["::", 1], ["Docks", 2]])).toEqual(["", "#Docks"]);
  });
});
