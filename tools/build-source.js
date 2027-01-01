// SPDX-License-Identifier: GPL-3.0-only
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { Script } = require("node:vm");
const root = path.resolve(__dirname, "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");
const json = o => JSON.stringify(o, null, 2) + "\n";

function source() {
  const { prefs, ...entry } = JSON.parse(read("src/package.json"));
  const modules = ["geometry", "common", "host", "window", "picker", "gestures"];
  const script = modules.map(name => read("src/" + name + ".js")).join("\n");
  new Script(script, { filename: "CornerFloat.js" });
  const out = path.join(root, "public");
  fs.mkdirSync(path.join(out, "packages"), { recursive: true });
  const payload = Buffer.from(json({ ...entry, prefs, script }));
  const file = "packages/" + entry.id + "-" + entry.version + ".json";
  const sha256 = createHash("sha256").update(payload).digest("hex");
  fs.writeFileSync(path.join(out, file), payload);
  const repo = { name: "Eruaaaa 的插件源", description: "jinsb · 角落小窗 CornerFloat", packages: [{ ...entry, file, sha256 }] };
  fs.writeFileSync(path.join(out, "repo.json"), json(repo));
  console.log(file, payload.length, "bytes", sha256.slice(0, 12));
}

source();
