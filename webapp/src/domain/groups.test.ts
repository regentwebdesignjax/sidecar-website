import { describe, expect, it } from "vitest";
import { groupNameProblem, inOrder, nudge } from "./groups";

const groups = [
  { id: "a", name: "Everyday" },
  { id: "b", name: "Bills" },
];

describe("a group's name", () => {
  it("must be there, and not be taken in any case", () => {
    expect(groupNameProblem("  ", groups)).toBe("Give the group a name.");
    expect(groupNameProblem(" bills ", groups)).toBe("There's already a group called bills.");
    expect(groupNameProblem("Savings", groups)).toBeNull();
  });

  it("can keep its own name with different capitals", () => {
    expect(groupNameProblem("BILLS", groups, "b")).toBeNull();
  });

  it("counts characters as the database does", () => {
    expect(groupNameProblem("🏡".repeat(40), groups)).toBeNull();
    expect(groupNameProblem("x".repeat(41), groups)).toBe("Keep the name to 40 characters.");
  });
});

it("puts items the order doesn't know of last, in the order they came", () => {
  const items = ["new", "b", "a", "newer"].map((id) => ({ id }));
  expect(inOrder(items, ["a", "gone", "b"]).map((i) => i.id)).toEqual(["a", "b", "new", "newer"]);
});

it("nudges one place, and not past either end", () => {
  expect(nudge(["a", "b", "c"], "c", -1)).toEqual(["a", "c", "b"]);
  expect(nudge(["a", "b", "c"], "a", -1)).toEqual(["a", "b", "c"]);
  expect(nudge(["a", "b", "c"], "c", 1)).toEqual(["a", "b", "c"]);
});
