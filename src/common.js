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
let liveBox = null, resizing = null, lastScale = null;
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

// One text setting keeps application order stable across gestures.
function readFavorites() {
  const wanted = String(pref("apps") || "").split(/[,，\n]/).map(s => s.trim()).filter(Boolean), found = new Set(), missing = [];
  let names = null, ids = null;
  for (const text of wanted) {
    if (/^[\w-]+(\.[\w-]+)+$/.test(text)) { found.add(text); continue; }
    if (!names) {
      const all = shared("SBApplicationController"), get = key => all.call("valueForKeyPath:", "allInstalledApplications." + key);
      ids = get("bundleIdentifier"); names = get("displayName");
      if (!Array.isArray(ids) || !Array.isArray(names) || ids.length !== names.length) { ids = []; names = []; }
      names = names.map(n => typeof n === "string" ? n.toLowerCase() : "");
    }
    const at = names.indexOf(text.toLowerCase());
    if (at < 0) missing.push(text); else found.add(ids[at]);
  }
  if (missing.length) log("CornerFloat: no app called", missing.join(", "));
  return [...found].slice(0, 5);
}

function applicationList() {
  const ids = readFavorites();
  return (ids.length ? ids : Corner.apps.map(item => item.bundle)).map(bundle => {
    const installed = shared("SBApplicationController").call("applicationWithBundleIdentifier:", bundle);
    const standard = Corner.apps.find(a => a.bundle === bundle);
    const title = (installed && installed.displayName()) || (standard && standard.title) || bundle;
    const image = iconOf(bundle);
    return { title, bundle, image };
  });
}
const iconOf = app => cls("UIImage").call("_applicationIconImageForBundleIdentifier:format:scale:", app, 2, device.scale);
