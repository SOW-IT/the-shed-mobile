import { expect, test } from "vitest";
import { openBankForm } from "./bankForm";

const accounts = [{ id: "a" }, { id: "b" }];

test("the form closes when the account being edited is deleted on another device", () => {
  expect(openBankForm("edit", "gone", accounts)).toBe("none");
  expect(openBankForm("edit", "gone", [])).toBe("none");
});

test("otherwise the form stays as it was, also while the accounts load or you are signed out", () => {
  expect(openBankForm("edit", "a", accounts)).toBe("edit");
  expect(openBankForm("edit", "a", undefined)).toBe("edit");
  expect(openBankForm("edit", "a", null)).toBe("edit");
  expect(openBankForm("add", null, [])).toBe("add");
  expect(openBankForm("none", null, accounts)).toBe("none");
});
