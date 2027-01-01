// SPDX-License-Identifier: GPL-3.0-only
// CornerFloat, 2027-01-01. Adapted from PullOver Pro 1.1.2 by Jond_ie.
// Original copyright c1d3r (Will Smillie), changes by Jond_ie.
// https://github.com/Jond-ie/jinsb-repo/tree/2cc159660f6ba7f12e52a61f31c660c9ec861c8b/tweaks/PullOverPro
// The corner menu, layout, window controls and lifecycle are changed here.
const shared = (name, accessor) => { const c = cls(name); return c ? c.call(accessor || "sharedInstance") : null; };
const has = (obj, sel) => !!obj && !!obj.call("respondsToSelector:", sel);
const make = name => cls(name).alloc();
const color = name => cls("UIColor").call(name);
const clamp = (v, low, high) => Math.min(Math.max(v, low), high);

let ui = null, W = 0, H = 0, box = null;
let on = true, open = false, landscape = false, isLocked = false;
let pinned = null, frontApp = null, hosted = null, openId = 0;
let drag = null, generation = 0, closing = false;
// box is the immutable hosting frame. liveBox includes the card transform.
let liveBox = null, resizing = null, lastScale = null, pill = null;
const pointFrame = (view, rect) => view.call("setFrame:", rect);
const alpha = (view, n) => view.call("setAlpha:", n);
const transform = (v, k, dx = 0, dy = 0) => v.call("setTransform:", [k, 0, 0, k, dx, dy]);
const shade = a => color("blackColor").call("colorWithAlphaComponent:", a);
const locked = () => shared("SBLockScreenManager").isUILocked();
// The block-based animation methods can't be used from a script.
function animate(seconds, curve, change) {
  const view = cls("UIView");
  view.call("beginAnimations:context:", null, null);
  try {
    view.call("setAnimationDuration:", seconds);
    view.call("setAnimationCurve:", curve);                   // 0 ease in and out, 2 ease out
    view.call("setAnimationBeginsFromCurrentState:", true);
    change();
  } finally { view.call("commitAnimations"); }
}

function each(list, fn) {
  if (Array.isArray(list)) list.forEach(fn);
  else if (list) for (let i = 0, n = list.count(); i < n; i++) fn(list.call("objectAtIndex:", i));
}

// The editor stores its ordered list in its own defaults suite. A later
// manual change in jinsb supersedes the list without resetting it on a slider edit.
let appStore = null, savedSelection = null;
const manualApps = () => String(pref("apps") || "").trim();
const isAppId = id => typeof id === "string" && /^[\w-]+(\.[\w-]+)+$/.test(id) &&
  id.toLowerCase() !== "com.apple.springboard";
const iconOf = app => cls("UIImage").call("_applicationIconImageForBundleIdentifier:format:scale:", app, 2, device.scale);
const appImage = item => item.image || (item.image = iconOf(item.bundle) || cls("UIImage").call("systemImageNamed:", "app"));

function loadSelection() {
  try {
    appStore = make("NSUserDefaults").call("initWithSuiteName:", "local.cornerfloat.jinsb");
    const value = appStore.call("stringForKey:", "favorites");
    if (!value) return;
    const data = JSON.parse(value);
    if (data && Array.isArray(data.ids) && data.ids.length && data.ids.length <= Corner.maxFavorites &&
        data.ids.every(isAppId) && typeof data.manual === "string") savedSelection = data;
  } catch (_) { log("CornerFloat: could not read favorites"); }
}
function storeSelection(data) {
  if (appStore) appStore.call("setObject:forKey:", data ? JSON.stringify(data) : "", "favorites");
  savedSelection = data;
}

// Bulk reads keep the picker responsive on phones with many installed apps.
// Load icons only for visible rows. Never send the app catalogue off device.
function installedApps() {
  const all = shared("SBApplicationController");
  const get = key => all.call("valueForKeyPath:", "allInstalledApplications." + key);
  let ids, names;
  try {
    ids = get("bundleIdentifier");
    names = get("displayName");
  } catch (_) { return []; }
  if (!Array.isArray(ids) || !Array.isArray(names) || ids.length !== names.length) return [];
  const seen = new Set(), apps = [];
  for (let i = 0; i < ids.length; i++) {
    const bundle = ids[i], title = typeof names[i] === "string" ? names[i].trim() : "";
    if (!isAppId(bundle) || !title || seen.has(bundle)) continue;
    if (/^com\.apple\..*(UIService|ViewService|WebContent|\.extension)$/i.test(bundle)) continue;
    seen.add(bundle);
    apps.push({ bundle, title });
  }
  return apps.sort((a,b) => a.title.localeCompare(b.title) || a.bundle.localeCompare(b.bundle));
}

function readFavorites(text) {
  if (savedSelection && savedSelection.manual === text) return savedSelection.ids;
  if (savedSelection) storeSelection(null);
  const found = new Set();
  let apps;
  for (const entry of text.split(/[,，\n]/)) {
    const name = entry.trim();
    if (!name) continue;
    if (isAppId(name)) found.add(name);
    else {
      if (!apps) apps = installedApps();
      const match = apps.find(a => a.title.toLowerCase() === name.toLowerCase());
      if (match) found.add(match.bundle);
    }
    if (found.size === Corner.maxFavorites) break;
  }
  return [...found];
}

function resolveApp(bundle) {
  const app = shared("SBApplicationController").call("applicationWithBundleIdentifier:", bundle);
  if (!app) return null;
  const standard = Corner.apps.find(a => a.bundle === bundle);
  return { bundle, title: app.displayName() || (standard && standard.title) || bundle };
}
function favoriteApps(text) {
  const items = readFavorites(text).map(resolveApp).filter(Boolean);
  return items.length ? items : Corner.apps.map(a => resolveApp(a.bundle) || { ...a });
}

// The first display callback can arrive after the very first gesture.
function initialFrontApp() {
  const sb = cls("UIApplication").sharedApplication();
  for (const getter of ["frontmostApplication", "frontDisplay"]) {
    if (!has(sb, getter)) continue;
    const app = sb.call(getter);
    if (has(app, "bundleIdentifier")) return app.bundleIdentifier();
  }
  return null;
}

function* nativeItems(list) {
  if (!list) return;
  if (!Array.isArray(list) && has(list, "allObjects")) list = list.allObjects();
  if (Array.isArray(list)) yield* list;
  else if (has(list, "objectAtIndex:")) {
    for (let i=0, n=list.count(); i<n; i++) yield list.call("objectAtIndex:",i);
  }
}

// Use the same switcher layout objects as PullOver Pro's recent-app list.
// Snapshot both rings before a drag, never look up live apps during a move.
function recentApps(fixed, previous) {
  const result = [], seen = new Set([frontApp, ...fixed.map(a => a.bundle)]);
  try {
    const switcher = shared("SBMainSwitcherControllerCoordinator");
    if (!has(switcher, "recentAppLayouts")) return result;
    for (const layout of nativeItems(switcher.recentAppLayouts())) {
      if (!has(layout, "allItems")) continue;
      for (const item of nativeItems(layout.allItems())) {
        if (!has(item, "bundleIdentifier")) continue;
        const bundle = item.bundleIdentifier();
        if (!isAppId(bundle) || seen.has(bundle)) continue;
        seen.add(bundle);
        const app = previous.find(a => a.bundle === bundle) || resolveApp(bundle);
        if (app) result.push(app);
        if (result.length === 5) return result;
      }
    }
  } catch (_) { log("CornerFloat: recent apps unavailable"); }
  return result;
}
