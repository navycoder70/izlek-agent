export const tools = [
  "lookup",
  "track",
  "policy",
  "invoice",
  "draft",
  "reply",
  "escalate",
];
export const intents = ["return", "repair", "shipping", "invoice"];
export const tickets = [
  {
    id: "MK-104",
    days: 6,
    delivered: true,
    item: ["Keten gömlek", "Linen shirt"],
    repair: true,
  },
  {
    id: "MK-227",
    days: 24,
    delivered: true,
    item: ["Sırt çantası", "Backpack"],
    repair: true,
  },
  {
    id: "MK-318",
    days: 2,
    delivered: false,
    item: ["Yağmurluk", "Raincoat"],
    repair: false,
  },
  {
    id: "MK-454",
    days: 45,
    delivered: true,
    item: ["Spor ayakkabı", "Trainers"],
    repair: false,
  },
  { id: "MK-500", missing: true, item: ["Kayıp kayıt", "Missing order"] },
];
export const defaults = () => ({
  name: "Nova",
  goal: "return",
  allowed: [...tools],
  threshold: 0.55,
  steps: 5,
});
export function config(value) {
  const c = value;
  if (
    !c ||
    typeof c.name !== "string" ||
    !c.name.trim() ||
    c.name.length > 36 ||
    !intents.includes(c.goal) ||
    !Number.isInteger(c.steps) ||
    c.steps < 1 ||
    c.steps > 7 ||
    !Number.isFinite(c.threshold) ||
    c.threshold < 0 ||
    c.threshold > 1 ||
    !Array.isArray(c.allowed) ||
    c.allowed.length > 7 ||
    !c.allowed.every((k) => tools.includes(k))
  )
    throw Error("invalid config");
  return {
    name: c.name.trim(),
    goal: c.goal,
    allowed: [...new Set(c.allowed)],
    threshold: c.threshold,
    steps: c.steps,
  };
}
export function begin(settings, id) {
  const ticket = tickets.find((x) => x.id === id);
  if (!ticket) throw Error("ticket");
  return {
    settings: config(settings),
    ticket,
    state: "new",
    status: "running",
    trace: [],
    draft: null,
  };
}
function permitted(goal, state) {
  if (state === "found")
    return {
      shipping: "track",
      return: "policy",
      repair: "policy",
      invoice: "invoice",
    }[goal];
  return {
    new: "lookup",
    missing: "escalate",
    blocked: "escalate",
    eligible: "draft",
    retrieved: "reply",
    drafted: "reply",
  }[state];
}
function execute(run, tool) {
  const { ticket: x, settings: c } = run;
  if (tool === "lookup") return x.missing ? "missing" : "found";
  if (tool === "track" || tool === "invoice") return "retrieved";
  if (tool === "policy")
    return x.delivered && (c.goal === "repair" ? x.repair : x.days <= 14)
      ? "eligible"
      : "blocked";
  if (tool === "draft") {
    run.draft = { reference: "DEMO-" + x.id, order: x.id, kind: c.goal };
    return "drafted";
  }
  if (tool === "escalate") return "human";
  return "done";
}
export function advance(run, model) {
  if (run.status !== "running") return;
  const { settings: c, state } = run;
  if (run.trace.length >= c.steps) {
    run.status = "limit";
    return;
  }
  const row = model.policy[c.goal + "/" + state];
  if (
    !Array.isArray(row) ||
    row.length !== tools.length ||
    row.some((p) => !Number.isFinite(p) || p < 0 || p > 1) ||
    Math.abs(row.reduce((a, b) => a + b, 0) - 1) > 0.00001 ||
    model.tools?.join() !== tools.join()
  ) {
    run.status = "invalid";
    return;
  }
  const score = Math.max(...row),
    tool = tools[row.indexOf(score)];
  const entry = { state, tool, score };
  run.trace.push(entry);
  if (tool !== permitted(c.goal, state)) run.status = "mismatch";
  else if (!c.allowed.includes(tool)) run.status = "disabled";
  else if (score < c.threshold) run.status = "uncertain";
  else if (tool === "draft") run.status = "approval";
  else {
    run.state = execute(run, tool);
    if (["done", "human"].includes(run.state)) run.status = run.state;
  }
  entry.result = run.status === "running" ? run.state : run.status;
}
export function approve(run, ok) {
  if (
    run.status !== "approval" ||
    run.state !== "eligible" ||
    run.trace.at(-1)?.tool !== "draft" ||
    !run.settings.allowed.includes("draft")
  )
    return;
  run.status = ok ? "running" : "declined";
  if (ok) run.state = execute(run, "draft");
  Object.assign(run.trace.at(-1), {
    approved: !!ok,
    result: ok ? run.state : run.status,
  });
}
export function finish(run, model) {
  while (run.status === "running") advance(run, model);
  return run;
}
export function evaluate(c, model) {
  return intents.flatMap((goal) =>
    tickets.map((ticket) => {
      const r = finish(begin({ ...c, goal }, ticket.id), model);
      return {
        goal,
        id: ticket.id,
        status: r.status,
        actions: r.trace.map((x) => x.tool),
      };
    }),
  );
}
