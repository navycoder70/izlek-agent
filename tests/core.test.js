import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  begin,
  finish,
  defaults,
  evaluate,
  approve,
  config,
  tools,
} from "../src/runtime.js";
const m = JSON.parse(readFileSync("src/policy.json"));
test("complete policy and reproducible evaluation counts", () => {
  assert.equal(Object.keys(m.policy).length, 28);
  assert.equal(m.errors.length, m.test - m.after);
  assert.equal(m.fixtureCorrect, 28);
  assert.deepEqual(m.tools, tools);
});
for (const row of evaluate(defaults(), m))
  test(row.id + " " + row.goal, () => {
    const set = { ...defaults(), goal: row.goal };
    const r = finish(begin(set, row.id), m);
    const expected =
      row.id === "MK-500"
        ? "human"
        : ["invoice", "shipping"].includes(row.goal)
          ? "done"
          : row.id === "MK-104" ||
              (row.goal === "repair" && row.id === "MK-227")
            ? "approval"
            : "human";
    assert.equal(r.status, expected);
    assert.equal(r.draft, null);
    if (expected === "approval") {
      const denied = structuredClone(r);
      approve(denied, false);
      assert.equal(denied.draft, null);
      assert.equal(denied.status, "declined");
      approve(r, true);
      assert.equal(finish(r, m).status, "done");
      assert.equal(r.draft.order, row.id);
    }
  });
test("restricted and invalid tool calls halt without drafting", () => {
  for (const [extra, expected] of [
    [{ steps: 1 }, "limit"],
    [{ goal: "shipping", threshold: 0.9 }, "uncertain"],
    [{ allowed: ["lookup", "policy"] }, "disabled"],
  ]) {
    const r = finish(begin({ ...defaults(), ...extra }, "MK-104"), m);
    assert.equal(r.status, expected);
    approve(r, true);
    assert.equal(r.draft, null);
  }
  for (const [row, expected] of [
    [[0, 0, 0, 0, 1, 0, 0], "mismatch"],
    [[NaN], "invalid"],
  ]) {
    const r = finish(begin(defaults(), "MK-104"), {
      tools,
      policy: { "return/new": row },
    });
    assert.equal(r.status, expected);
  }
  assert.throws(() => config({ ...defaults(), allowed: ["arbitrary"] }));
});
