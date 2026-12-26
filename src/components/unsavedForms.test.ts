import { describe, expect, it } from "vitest";
import { memberUnsaved, newEventNameUnsaved, optionsUnsaved, requestUnsaved } from "./unsavedForms";

describe("a new event's name", () => {
  const opened = { name: "", generated: "T1W1" };

  it("is undone when the generated name is put back or the field is cleared", () => {
    expect(newEventNameUnsaved("T1W1", opened)).toBe(false);
    expect(newEventNameUnsaved("", opened)).toBe(false);
  });

  it("counts a name of its own", () => {
    expect(newEventNameUnsaved("T1W1 picnic", opened)).toBe(true);
    expect(newEventNameUnsaved("T1W1", { name: "", generated: "" })).toBe(true);
  });
});

describe("a saved member", () => {
  const saved = { name: "Abel", email: "abel@example.com", metadata: { campus: "1" }, churchId: null, notes: "" };

  it("ignores spaces in an empty field, and the email's capitals", () => {
    expect(memberUnsaved({ ...saved, metadata: { campus: "1", allergies: "  " } }, saved)).toBe(false);
    expect(memberUnsaved({ ...saved, email: "Abel@example.com " }, saved)).toBe(false);
  });

  it("counts a real change to any part", () => {
    expect(memberUnsaved({ ...saved, metadata: { campus: "1", allergies: "nuts" } }, saved)).toBe(true);
    expect(memberUnsaved({ ...saved, metadata: {} }, saved)).toBe(true);
    expect(memberUnsaved({ ...saved, churchId: "c1" }, saved)).toBe(true);
    expect(memberUnsaved({ ...saved, notes: "late" }, saved)).toBe(true);
  });
});

describe("the grievance form's options", () => {
  it("ignores spaces after an option, and counts wording, order and new ones", () => {
    const saved = ["Safety", "Finance"];
    expect(optionsUnsaved(["Safety ", "Finance"], saved)).toBe(false);
    expect(optionsUnsaved(["Safety first", "Finance"], saved)).toBe(true);
    expect(optionsUnsaved(["Finance", "Safety"], saved)).toBe(true);
    expect(optionsUnsaved(["Safety", "Finance", ""], saved)).toBe(true);
  });
});

describe("a new reimbursement request", () => {
  const prefill = { description: "Pizza", amount: "20.00", department: "Marketing" };

  it("counts a changed department alone", () => {
    expect(requestUnsaved({ ...prefill, department: "Finance" }, prefill, "Marketing")).toBe(true);
    expect(requestUnsaved({ description: "", amount: "", department: "Finance" }, null, "Marketing")).toBe(true);
  });

  it("is quiet as it opened, blank or filled in from an earlier one", () => {
    expect(requestUnsaved(prefill, prefill, "Marketing")).toBe(false);
    expect(requestUnsaved({ description: "", amount: "", department: "Marketing" }, null, "Marketing")).toBe(false);
  });
});
