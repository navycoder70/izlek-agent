import { spawn } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { readFileSync } from "node:fs";
import { defaults, begin, advance, approve, tools } from "./src/runtime.js";
const report = JSON.parse(readFileSync("src/policy.json"));
const [goal = "return", id = "MK-104", file] = process.argv.slice(2);
const config = file ? JSON.parse(readFileSync(file)) : defaults();
const run = begin(
  { ...(config.settings || config), goal: goal === "check" ? "return" : goal },
  id,
);
const child = spawn(process.env.PYTHON || "python", ["-u", "infer.py"], {
  stdio: ["pipe", "pipe", "inherit"],
});
child.on("error", (e) => console.error(e.message));
const rows = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
async function query(key) {
  child.stdin.write(JSON.stringify(key) + "\n");
  const { done, value } = await rows.next();
  if (done) throw Error("Model worker stopped");
  return JSON.parse(value);
}
try {
  if (goal === "check") {
    let max = 0;
    for (const [key, expected] of Object.entries(report.policy)) {
      const actual = await query(key);
      if (
        actual.indexOf(Math.max(...actual)) !==
        expected.indexOf(Math.max(...expected))
      )
        throw Error(key);
      max = Math.max(max, ...actual.map((v, i) => Math.abs(v - expected[i])));
    }
    console.log("28/28 actions matched. Maximum score delta:", max);
  } else {
    while (run.status === "running") {
      const key = goal + "/" + run.state;
      advance(run, { tools, policy: { [key]: await query(key) } });
      console.log(run.trace.at(-1));
      if (run.status === "approval") {
        const rl = createInterface({
          input: process.stdin,
          output: process.stdout,
        });
        try {
          approve(
            run,
            (await rl.question("Create local mock draft? [yes/no] ")) === "yes",
          );
        } finally {
          rl.close();
        }
      }
    }
    console.log(run.status, run.draft);
  }
} finally {
  child.stdin.end();
  child.kill();
}
