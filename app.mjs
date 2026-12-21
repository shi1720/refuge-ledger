import {asCsv, evaluatePlan, example} from "./ledger.mjs";

const q = (selector, root = document) => root.querySelector(selector);
const form = q("#edit");
const patchList = q("#patches");
const eventList = q("#events");
const status = q("#status");
const findings = q("#findings");
const csv = q("#csv");
const print = q("#print");
const number = new Intl.NumberFormat("en", {maximumFractionDigits: 1});
const field = (row, key) => q(`[data-key="${key}"]`, row);

let nextPatchId = 0;
let currentReport;

function writeStatus(text, type) {
  status.dataset.type = type ?? "";
  status.textContent = text;
}

function stale() {
  currentReport = undefined;
  findings.replaceChildren();
  csv.disabled = true;
  print.disabled = true;
  writeStatus("Plan changed. Check the schedule to update this review.");
}

function makeNode(tag, content) {
  const node = document.createElement(tag);
  node.textContent = content;
  return node;
}

function patchOptions(select, selected = select.value) {
  const options = Array.from(patchList.children, (patch, index) => {
    const name = field(patch, "name").value.trim() || `Patch ${index + 1}`;
    return new Option(name, patch.dataset.patchId);
  });
  select.replaceChildren(new Option("Choose a patch", ""), ...options);
  select.value = selected;
  if (select.selectedIndex < 0) select.value = "";
}

function updateRows() {
  const referenced = new Set();
  for (const [index, wrapper] of Array.from(eventList.children).entries()) {
    q("legend", wrapper).textContent = `Change ${index + 1}`;
    const select = field(wrapper, "patch");
    patchOptions(select);
    referenced.add(select.value);
  }
  for (const [index, row] of Array.from(patchList.children).entries()) {
    q("legend", row).textContent = `Patch ${index + 1}`;
    const used = referenced.has(row.dataset.patchId);
    const button = q("button", row);
    button.disabled = used || patchList.children.length < 2;
    button.title = used ? "Remove its scheduled changes first" : "";
  }
  q("#add-patch").disabled = patchList.children.length >= 24;
  q("#add-event").disabled = eventList.children.length >= 240;
}

function appendPatch(data = {}) {
  const row = q("#patch-template").content.firstElementChild.cloneNode(true);
  row.dataset.patchId = `patch-${nextPatchId++}`;
  field(row, "name").value = data.name ?? "";
  field(row, "area").value = data.area ?? "";
  field(row, "refuge").checked = data.refuge ?? true;
  q("button", row).addEventListener("click", () => {
    row.remove();
    updateRows();
    stale();
    q("#add-patch").focus();
  });
  patchList.append(row);
  return row;
}

function appendEvent(data = {}, patchId = "") {
  const row = q("#event-template").content.firstElementChild.cloneNode(true);
  field(row, "date").value = data.date ?? "";
  field(row, "action").value = data.action ?? "cut";
  patchOptions(field(row, "patch"), patchId);
  q("button", row).addEventListener("click", () => {
    row.remove();
    updateRows();
    stale();
    q("#add-event").focus();
  });
  eventList.append(row);
  return row;
}

function showPlan(plan) {
  q("#site").value = plan.name;
  q("#floor").value = plan.floor;
  patchList.replaceChildren();
  eventList.replaceChildren();
  const ids = new Map();
  for (const patch of plan.patches) ids.set(patch.name.trim(), appendPatch(patch).dataset.patchId);
  for (const event of plan.events) appendEvent(event, ids.get(event.patch));
  updateRows();
  run();
}

function readPlan() {
  const patchNames = new Map();
  const patches = Array.from(patchList.children, (row) => {
    const name = field(row, "name").value.trim();
    patchNames.set(row.dataset.patchId, name);
    return {name, area: field(row, "area").valueAsNumber, refuge: field(row, "refuge").checked};
  });
  const events = Array.from(eventList.children, (row) => ({
    date: field(row, "date").value,
    patch: patchNames.get(field(row, "patch").value) ?? "",
    action: field(row, "action").value,
  }));
  return {name: q("#site").value.trim(), floor: q("#floor").valueAsNumber, patches, events};
}

function amount(area, total) {
  return `${number.format(area)} m² (${number.format(area * 100 / total)}%)`;
}

function addRow(table, values, warning = false) {
  const tr = document.createElement("tr");
  tr.dataset.warning = warning;
  for (const [position, value] of values.entries()) {
    const cell = makeNode(position === 0 ? "th" : "td", value);
    if (position === 0) cell.scope = "row";
    tr.append(cell);
  }
  table.append(tr);
}

function showReport(data) {
  findings.replaceChildren();
  const alerts = data.records.filter((row) => row.belowFloor).length;
  const totalFlags = alerts + Number(data.baselineBelowFloor);
  const message = totalFlags
    ? `${totalFlags} ${totalFlags === 1 ? "point falls" : "points fall"} below the ${data.floor}% refuge floor.`
    : `All modeled points meet the ${data.floor}% refuge floor.`;
  writeStatus(message, totalFlags ? "warning" : "success");
  const summary = makeNode("p", `${data.name} · ${number.format(data.total)} m² · Lowest: ${amount(data.lowest, data.total)}`);
  findings.append(summary);

  const wrapper = document.createElement("div");
  wrapper.className = "table-scroll";
  wrapper.tabIndex = 0;
  wrapper.setAttribute("role", "region");
  wrapper.setAttribute("aria-label", "Refuge area by date");
  const table = document.createElement("table");
  table.append(makeNode("caption", "Cut areas are deducted before same-day returns."));
  const heading = table.createTHead().insertRow();
  for (const name of ["Date", "Scheduled changes", "Lowest refuge", "At end of day", "Review"]) {
    const column = makeNode("th", name);
    column.scope = "col";
    heading.append(column);
  }
  const rows = table.createTBody();
  addRow(rows, ["Baseline", "Starting patch states", amount(data.baseline, data.total),
    "—", data.baselineBelowFloor ? "Below floor" : "Meets floor"], data.baselineBelowFloor);
  for (const row of data.records) {
    const changes = [
      row.cuts.length ? `Cut: ${row.cuts.join(", ")}` : "",
      row.restored.length ? `Return: ${row.restored.join(", ")}` : "",
    ].filter(Boolean).join(" · ");
    addRow(rows, [row.date, changes, amount(row.lowest, data.total), amount(row.end, data.total),
      row.belowFloor ? "Below floor" : "Meets floor"], row.belowFloor);
  }
  wrapper.append(table);
  findings.append(wrapper);
}

function run() {
  try {
    currentReport = evaluatePlan(readPlan());
    showReport(currentReport);
    csv.disabled = false;
    print.disabled = false;
  } catch (error) {
    stale();
    writeStatus(error.message, "error");
  }
}

function download(contents, type, filename) {
  const url = URL.createObjectURL(new Blob([contents], {type}));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  run();
  q("#report-title").focus();
});
form.addEventListener("input", (event) => {
  if (event.target.matches('[data-key="name"],[data-key="patch"]')) updateRows();
  stale();
});
q("#add-patch").addEventListener("click", () => {
  const row = appendPatch();
  updateRows();
  stale();
  field(row, "name").focus();
});
q("#add-event").addEventListener("click", () => {
  const row = appendEvent();
  updateRows();
  stale();
  field(row, "date").focus();
});
q("#example").addEventListener("click", () => showPlan(example));
q("#save").addEventListener("click", () => {
  try {
    const plan = readPlan();
    evaluatePlan(plan);
    download(JSON.stringify(plan, null, 2) + "\n", "application/json", "refuge-plan.json");
  } catch (error) {
    writeStatus(error.message, "error");
  }
});
q("#import").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 262144) throw new Error("Choose a saved plan smaller than 256 KiB.");
    const plan = JSON.parse(await file.text());
    evaluatePlan(plan);
    showPlan(plan);
  } catch (error) {
    writeStatus(`Plan could not be opened. ${error.message}`, "error");
  } finally {
    event.target.value = "";
  }
});
csv.addEventListener("click", () => download(asCsv(currentReport), "text/csv;charset=utf-8", "refuge-review.csv"));
print.addEventListener("click", () => window.print());

showPlan(example);
