export const example = {
  name: "Example school meadow",
  floor: 55,
  patches: [
    {name: "East edge", area: 120, refuge: true},
    {name: "Pond margin", area: 80, refuge: true},
    {name: "South strip", area: 60, refuge: true},
  ],
  events: [
    {date: "2027-04-04", patch: "East edge", action: "cut"},
    {date: "2027-04-11", patch: "Pond margin", action: "cut"},
    {date: "2027-04-25", patch: "East edge", action: "restore"},
    {date: "2027-05-16", patch: "Pond margin", action: "restore"},
  ],
};

const format = new Intl.NumberFormat("en", {maximumFractionDigits: 1});

function label(value, key, length) {
  if (typeof value !== "string" || value.trim().length === 0 || value.trim().length > length) {
    throw new Error(`${key} must contain 1–${length} characters.`);
  }
  return value.trim();
}

function integer(value, key, max) {
  if (!Number.isSafeInteger(value) || value < 1 || value > max) {
    throw new Error(`${key} must be a whole number between 1 and ${format.format(max)}.`);
  }
  return value;
}

function calendarDate(value, key) {
  if (typeof value !== "string" || !/^[2-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(value)) {
    throw new Error(`${key} must use YYYY-MM-DD.`);
  }
  const instant = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(instant.getTime()) || instant.toISOString().slice(0, 10) !== value) {
    throw new Error(`${key} is not a calendar date.`);
  }
  return value;
}

export function evaluatePlan(plan) {
  if (!plan || typeof plan !== "object" || Array.isArray(plan)) {
    throw new Error("The plan must be a JSON object.");
  }
  const name = label(plan.name, "Site name", 80);
  const floor = integer(plan.floor, "Refuge floor (%)", 100);
  if (!Array.isArray(plan.patches) || plan.patches.length < 1 || plan.patches.length > 24) {
    throw new Error("Enter 1–24 patches.");
  }
  if (!Array.isArray(plan.events) || plan.events.length > 240) {
    throw new Error("Enter at most 240 scheduled changes.");
  }

  const patches = new Map();
  const names = new Set();
  let total = 0;
  let retained = 0;
  for (const [index, patch] of plan.patches.entries()) {
    const heading = `Patch ${index + 1}`;
    if (!patch || typeof patch !== "object") throw new Error(`${heading} is incomplete.`);
    const patchName = label(patch.name, `${heading} name`, 50);
    if (names.has(patchName.toLocaleLowerCase("en"))) throw new Error(`Duplicate patch name: ${patchName}.`);
    names.add(patchName.toLocaleLowerCase("en"));
    const area = integer(patch.area, `${heading} area (m²)`, 1_000_000);
    if (typeof patch.refuge !== "boolean") throw new Error(`${heading} needs a starting refuge status.`);
    patches.set(patchName, {area, refuge: patch.refuge});
    total += area;
    if (patch.refuge) retained += area;
  }

  const groups = new Map();
  for (const [index, event] of plan.events.entries()) {
    const heading = `Change ${index + 1}`;
    if (!event || typeof event !== "object") throw new Error(`${heading} is incomplete.`);
    const date = calendarDate(event.date, `${heading} date`);
    if (!patches.has(event.patch)) throw new Error(`${heading} references an unknown patch.`);
    if (event.action !== "cut" && event.action !== "restore") {
      throw new Error(`${heading} action must cut or restore the selected patch.`);
    }
    if (!groups.has(date)) groups.set(date, new Map());
    const day = groups.get(date);
    if (day.has(event.patch)) throw new Error(`Enter only one change to ${event.patch} on ${date}.`);
    day.set(event.patch, event.action);
  }

  const baseline = retained;
  const records = [];
  for (const date of [...groups.keys()].sort()) {
    const day = groups.get(date);
    const cuts = [];
    const restored = [];
    for (const [patchName, action] of day) {
      const patch = patches.get(patchName);
      const newStatus = action === "restore";
      if (patch.refuge === newStatus) {
        const explanation = newStatus ? "is already counted as refuge" : "is already out of refuge";
        throw new Error(`${patchName} ${explanation} at the start of ${date}.`);
      }
      patch.refuge = newStatus;
      (newStatus ? restored : cuts).push({name: patchName, area: patch.area});
    }

    // No hour information is supplied. Test the lowest possible daily area
    // by applying cuts before any same-day returns to refuge.
    const lowest = retained - cuts.reduce((sum, patch) => sum + patch.area, 0);
    retained = lowest + restored.reduce((sum, patch) => sum + patch.area, 0);
    records.push({
      date,
      cuts: cuts.map((patch) => patch.name),
      restored: restored.map((patch) => patch.name),
      lowest,
      end: retained,
      belowFloor: lowest * 100 < floor * total,
    });
  }
  return {
    name,
    floor,
    total,
    baseline,
    records,
    baselineBelowFloor: baseline * 100 < floor * total,
    lowest: records.reduce((min, row) => Math.min(min, row.lowest), baseline),
  };
}

export function asCsv(report) {
  const protect = (value) => {
    let cell = String(value);
    if (/^[\s\uFEFF]*[=+@-]/.test(cell)) cell = "'" + cell;
    return '"' + cell.replaceAll('"', '""') + '"';
  };
  const rows = [
    ["Date", "Site", "Cut patches", "Returned to refuge", "Lowest refuge m²", "End-of-day refuge m²", "Total m²", "Below owner floor"],
    ["Baseline", report.name, "", "", report.baseline, report.baseline, report.total, report.baselineBelowFloor ? "Yes" : "No"],
    ...report.records.map((row) => [
      row.date, report.name, row.cuts.join(", "), row.restored.join(", "), row.lowest,
      row.end, report.total, row.belowFloor ? "Yes" : "No",
    ]),
  ];
  return rows.map((row) => row.map(protect).join(",")).join("\r\n") + "\r\n";
}
