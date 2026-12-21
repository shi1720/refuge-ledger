import test from "node:test";
import assert from "node:assert/strict";
import {asCsv, evaluatePlan, example} from "./ledger.mjs";

test("example identifies the expected low point without changing the input", () => {
  const input = structuredClone(example);
  const report = evaluatePlan(input);
  assert.deepEqual(input, example);
  assert.equal(report.total, 260);
  assert.equal(report.baseline, 260);
  assert.equal(report.lowest, 60);
  assert.deepEqual(report.records.filter((row) => row.belowFloor).map((row) => row.date),
    ["2027-04-04", "2027-04-11", "2027-04-25"]);
  assert.equal(report.records[2].end, 180);
});
test("checks cuts before same-day returns regardless of row order", () => {
  const input = {
    name: "Boundary", floor: 45,
    patches: [{name: "A", area: 50, refuge: true}, {name: "B", area: 50, refuge: false}],
    events: [{date: "2027-04-07", patch: "B", action: "restore"}, {date: "2027-04-07", patch: "A", action: "cut"}],
  };
  const report = evaluatePlan(input);
  const [row] = report.records;
  assert.equal(row.lowest, 0);
  assert.equal(row.end, 50);
  assert.equal(row.belowFloor, true);
  input.events.reverse();
  assert.deepEqual(evaluatePlan(input), report);
});
test("equality at the owner floor passes without relying on display rounding", () => {
  const input = {
    name: "Boundary", floor: 50,
    patches: [{name: "A", area: 50, refuge: true}, {name: "B", area: 50, refuge: false}],
    events: [],
  };
  assert.equal(evaluatePlan(input).baselineBelowFloor, false);
  input.patches[1].area = 51;
  assert.equal(evaluatePlan(input).baselineBelowFloor, true);
});
test("requires a real date, named patches and valid transitions", () => {
  const testCases = [
    ["2027-02-29", "East edge", "cut", /not a calendar date/],
    ["2027-11-08", "Rooftop", "cut", /unknown patch/],
    ["2027-11-08", "East edge", "restore", /already counted/],
    ["2027-11-08", "East edge", "unknown", /action must/],
  ];
  for (const [date, patch, action, reason] of testCases) {
    const input = {...example, events: [{date, patch, action}]};
    assert.throws(() => evaluatePlan(input), reason);
  }
});
test("rejects duplicate names and repeated same-day actions for one patch", () => {
  assert.throws(() => evaluatePlan({...example, patches: [...example.patches, {name: " east edge ", area: 40, refuge: false}]}),
    /Duplicate patch name/);
  assert.throws(() => evaluatePlan({...example, events: [example.events[0], example.events[0]]}),
    /only one change/);
});
test("accepts an explicitly unretained patch and no scheduled changes", () => {
  const report = evaluatePlan({
    name: "Empty refuge", floor: 20,
    patches: [{name: "A", area: 60, refuge: false}], events: [],
  });
  assert.equal(report.lowest, 0);
  assert.equal(report.baselineBelowFloor, true);
  assert.equal(report.records.length, 0);
});
test("CSV is quoted and treats names resembling formulas as text", () => {
  const report = evaluatePlan({...example, name: '=1+2, "Field"'});
  assert.match(asCsv(report), /"Baseline","'=1\+2, ""Field"""/);
  assert.match(asCsv(report), /"2027-04-11".*"60","60","260","Yes"/);
});
