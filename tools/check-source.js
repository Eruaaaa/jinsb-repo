// SPDX-License-Identifier: GPL-3.0-only
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { Script } = require("node:vm");
const dir = path.resolve(__dirname, "../public");
const index = JSON.parse(fs.readFileSync(path.join(dir,"repo.json"),"utf8"));
assert(index.name && index.packages.length);
const ids = new Set();
for (const entry of index.packages) {
  assert(/^[A-Za-z0-9._-]+$/.test(entry.id) && !ids.has(entry.id));
  ids.add(entry.id);
  assert(/^packages\/[A-Za-z0-9._-]+\.json$/.test(entry.file));
  const bytes = fs.readFileSync(path.join(dir, entry.file));
  assert(bytes.length < 2 * 1024 * 1024);
  assert.equal(createHash("sha256").update(bytes).digest("hex"),entry.sha256);
  const pkg = JSON.parse(bytes);
  assert.equal(pkg.id,entry.id);
  assert.equal(pkg.version,entry.version);
  assert(pkg.name && pkg.script.trim() && Array.isArray(pkg.prefs));
  new Script(pkg.script);
  console.log("Verified",pkg.name,pkg.version);
}
