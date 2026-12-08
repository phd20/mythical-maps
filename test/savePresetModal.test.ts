import { describe, expect, it } from "vitest";
import { App, MockElement } from "./mocks/obsidian";
import { LOCKED_SCOPE_REASON, SAVE_PRESET_BUTTON, SavePresetModal, type SavePresetRequest } from "../src/obsidian/savePresetModal";
import { NAME_REQUIRED, type SaveScope } from "../src/core/presetLibrary";

function open(request: Partial<SavePresetRequest> = {}) {
  const calls: Array<[string, SaveScope]> = [];
  const modal = new SavePresetModal(new App() as never, {
    defaultName: "Inn",
    locked: false,
    submit: (name, scope) => {
      calls.push([name, scope]);
      return null;
    },
    ...request,
  });
  modal.open();
  const root = modal.contentEl as unknown as MockElement;
  const name = root.findAll((e) => e.tag === "input")[0] as MockElement & { value: string };
  const scope = root.findAll((e) => e.tag === "select")[0] as MockElement & { value: string };
  const options = () => scope.findAll((e) => e.tag === "option") as Array<MockElement & { value: string; disabled?: boolean }>;
  const press = () => {
    const button = root.findAll((e) => e.tag === "button" && e.text === SAVE_PRESET_BUTTON)[0]!;
    for (const cb of button.listeners.click ?? []) cb({ type: "click" });
  };
  const errorText = () => root.findAll((e) => e.tag === "p").map((p) => p.text).join("|");
  return { modal, calls, name, scope, options, press, errorText };
}

describe("SavePresetModal", () => {
  it("starts with the pin's name and the scope This map", () => {
    const { name, scope, options } = open();
    expect(name.value).toBe("Inn");
    expect(scope.value).toBe("map");
    expect(options().map((o) => o.value)).toEqual(["map", "library", "both"]);
    expect(options().some((o) => o.disabled)).toBe(false);
  });

  it("sends the name and chosen scope, then closes", () => {
    const { modal, calls, name, scope, press } = open();
    name.value = "Dungeon";
    scope.value = "both";
    press();
    expect(calls).toEqual([["Dungeon", "both"]]);
    expect((modal as unknown as { isOpen: boolean }).isOpen).toBe(false);
  });

  it("does not save an empty name, says a name is needed, and stays open", () => {
    const { modal, calls, name, press, errorText } = open();
    name.value = "   ";
    press();
    expect(calls).toEqual([]);
    expect(errorText()).toContain(NAME_REQUIRED);
    expect((modal as unknown as { isOpen: boolean }).isOpen).toBe(true);
  });

  it("keeps the dialog open and shows the refusal from the save", () => {
    const { modal, press, errorText } = open({ submit: () => "refused" });
    press();
    expect(errorText()).toContain("refused");
    expect((modal as unknown as { isOpen: boolean }).isOpen).toBe(true);
  });

  it("disables the map scopes with a reason while locked, and starts on the library", () => {
    const { scope, options, errorText } = open({ locked: true });
    expect(scope.value).toBe("library");
    expect(options().filter((o) => o.disabled).map((o) => o.value)).toEqual(["map", "both"]);
    expect(errorText()).toContain(LOCKED_SCOPE_REASON);
  });
});
