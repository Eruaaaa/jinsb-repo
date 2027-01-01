// SPDX-License-Identifier: GPL-3.0-only
// CornerFloat. Track a single corner and finger until the gesture ends.
// A lock or Home callback can arrive between any two view updates.
let interruption = 0;
function clearInterruptedFrame() {
  if (!ui || open || drag || closing || editor) return;
  alpha(ui.backdrop, 0);
  alpha(ui.card, 0);
  alpha(ui.resizeRight, 0);
  alpha(ui.pillTarget, 0);
  ui.spinner.stopAnimating();
  if (ui.indicator) transform(ui.indicator, 1);
  for (const f of ui.fans || []) {
    alpha(f.plate, 0);
    transform(f.plate, 0.55);
    if (f.active >= 0) f.layers[f.active].call("setZPosition:", 0);
    for (const icon of f.icons) transform(icon, 1);
    f.text.setHidden_(true);
    f.active = -1;
  }
}
function highlight(fan, next) {
  const previous = fan.active;
  if (previous === next) return;
  fan.active = next;
  if (previous >= 0) {
    transform(fan.icons[previous], 1);
    fan.layers[previous].call("setZPosition:", 0);
  }
  if (next >= 0) {
    fan.layers[next].call("setZPosition:", 1);
    transform(fan.icons[next], 1.19);
    ui.haptic.impactOccurred();
  }
  if (next >= 0) fan.text.setText_(fan.items[next].title);
  if (previous < 0 || next < 0) fan.text.setHidden_(next < 0);
}

function pullIndicator(d, dx) {
  if (d.side !== "right" || !ui.indicatorOpacity) return;
  const matrix = Corner.pull(dx);
  if ((d.offset || 0) === matrix[4]) return;
  d.offset = matrix[4];
  ui.indicator.call("setTransform:", matrix);
}

function hideFan(immediate) {
  const d = drag;
  drag = null;
  if (!d) return;
  const f = d.fan;
  if (ui.showZones) f.edge.setBackgroundColor_(ui.idleColor);
  if (!d.shown && !d.offset) return;
  const finish = () => {
    if (d.offset) transform(ui.indicator, 1);
    if (d.shown) {
      alpha(f.plate, 0);
      transform(f.plate, 0.55);
      alpha(ui.backdrop, 0);
    }
  };
  if (immediate) finish(); else animate(d.offset ? 0.18 : 0.14, 2, finish);
  if (d.shown) highlight(f, -1);
}

// UIKit applies the card transform to hit testing as well as drawing. Keeping
// the hosted content at its original scale avoids a second resize on launch.
function positionCard(factor = 1, drop = 0) {
  const dx = liveBox.x + liveBox.width / 2 - (box.x + box.width / 2);
  const dy = liveBox.y + liveBox.height / 2 - (box.y + box.height / 2);
  transform(ui.card, factor * liveBox.scale / box.scale, dx, dy + drop);
}

function resizeGesture(key, recognizer, state) {
  if (!open || closing || !on || landscape || isLocked || pill) return;
  if (state === 1 && !resizing) {
    resizing = { id: generation, start: liveBox, key, recognizer };
  }
  const r = resizing;
  if (!r || r.id !== generation || r.key !== key) return;
  let next = r.start;
  if (state <= 3) {
    const [dx, dy] = recognizer.call("translationInView:", ui.window);
    if (r !== resizing || !open) return;
    next = Corner.resize(W, H, r.start, key === "resizeLeft", dx, dy);
  }
  if (next.scale !== liveBox.scale) {
    liveBox = next;
    positionCard();
    if (resizing === r && open) followGrip();
  }
  if (state < 3 || r !== resizing || !open) return;
  resizing = null;
  if (state === 3) lastScale = liveBox.scale;
  layoutResizeTargets();
  layoutGrip();
  // Updating a separate keyboard layer on every move would stall the pan.
  if (open && generation === r.id && hosted && hosted.keyboard) fitKeyboard();
}

function present(item, fan) {
  if (!on || isLocked || landscape || closing || open) return;
  const id = ++generation;
  open = true;
  pinned = item.bundle;
  liveBox = Corner.card(W, H, undefined, undefined, lastScale);
  ui.resizeArc.setHidden_(false);
  layoutResizeTargets();
  layoutGrip();
  if (generation !== id || !open) return;
  transform(ui.card, 0.66 * liveBox.scale / box.scale, fan.f.sign * -W * 0.16, clamp(fan.f.y - H / 2, -H * 0.16, H * 0.16));
  ui.spinner.startAnimating();
  animate(0.24, 2, () => {
    alpha(ui.backdrop, 1);
    positionCard();
    alpha(ui.card, 1);
  });
  // Keep the external control independent of the card's opening animation.
  if (id !== generation || !open) return;
  alpha(ui.resizeRight, 1);
  alpha(ui.pillTarget, 1);
  after(0.025, () => {
    if (id === generation && open) beginHosting();
  });
}

// Hand the same app to iOS, keeping its scene in the foreground. A lock,
// app switch or shutdown during the animation must invalidate the launch.
function switchToFullScreen(app, id) {
  if (!app || app === frontApp || !on || isLocked || landscape) return;
  const sb = cls("UIApplication").sharedApplication();
  const blocked = locked();
  if (blocked || !closing || id !== generation) return;
  const h = hosted;
  const restore = h && h.forward;
  if (h) h.forward = false;
  let accepted = false;
  try {
    const result = sb.call("launchApplicationWithIdentifier:suspended:", app, false);
    accepted = result !== false && result !== 0;
  } catch (e) {
    log("CornerFloat fullscreen", String(e));
  } finally {
    if (!accepted && h && hosted === h) h.forward = restore;
  }
}

function dismiss(immediate = false, action = "outside") {
  if (immediate) interruption++;
  if (!ui) return;
  closePicker();
  hideFan(immediate);
  if (!open && !(closing && immediate)) return;
  const id = ++generation, full = action === "full", up = action === "close", app = pinned;
  closing = true;
  open = false;
  resizing = pill = null;
  openId++;
  alpha(ui.resizeRight, 0);
  if (full) ui.resizeArc.setHidden_(true);
  const transition = () => {
    if (full) transform(ui.card, 1 / box.scale);
    else {
      if (up) positionCard(0.06);
      else positionCard(0.91, 18);
      alpha(ui.card, 0);
    }
    alpha(ui.pillTarget, 0);
    alpha(ui.backdrop, 0);
  };
  const finish = () => {
    if (generation !== id) return;
    if (full) {
      switchToFullScreen(app, id);
      if (generation !== id) return;
      alpha(ui.card, 0);
    }
    stopHosting();
    ui.message.setHidden_(true);
    ui.symbol.setHidden_(true);
    ui.spinner.stopAnimating();
    pinned = null;
    closing = false;
    queueRecents();
  };
  const duration = up ? 0.12 : 0.17;
  if (immediate) transition(); else animate(duration, 2, transition);
  if (generation !== id) return;
  if (!immediate) after(duration + 0.02, finish);
  endKeyboard();
  if (immediate) finish();
}

function rebound(id) {
  animate(0.18, 2, () => {
    positionCard();
    followGrip();
  });
  after(0.2, () => {
    if (open && id === generation && !pill && !resizing && hosted && hosted.keyboard) fitKeyboard();
  });
}

function pillGesture(recognizer, state) {
  if (!open || closing || !on || landscape || isLocked || resizing) return;
  if (state === 1 && !pill) pill = { id: generation, key: "pill", recognizer, dy: 0 };
  const current = pill;
  if (!current || current.id !== generation) return;
  if (state > 3) {
    pill = null;
    rebound(current.id);
    return;
  }
  const [dx, dy] = recognizer.call("translationInView:", ui.window);
  if (current !== pill || !open) return;
  if (state <= 2) {
    const distance = Math.abs(dy) >= Math.abs(dx) ? Math.min(150, dy) : 0;
    if (distance === current.dy) return;
    current.dy = distance;
    const frame = Corner.pillFeedback(distance);
    positionCard(frame.scale, frame.offsetY);
    if (current === pill && open) followGrip(frame.scale, frame.offsetY);
    return;
  }
  // Only borderline flicks need a velocity sample.
  const distance = Math.abs(dy);
  const speed = distance >= 14 && distance < 44 && distance >= Math.abs(dx) * 1.2
    ? recognizer.call("velocityInView:", ui.window)[1] : 0;
  if (current !== pill || !open) return;
  pill = null;
  const action = Corner.pillAction(dx, dy, speed, liveBox);
  if (action === "cancel") rebound(current.id);
  else dismiss(false, action);
}

function cornerGesture(side, recognizer, state) {
  if (open || closing || !on || landscape || isLocked) return;
  if (state === 1 && !drag) {
    const stamp = interruption;
    updateRecentApps();
    if (stamp !== interruption || drag || editor || ui.loadingRecents) return;
    drag = { side, fan: ui.fans[side === "left" ? 0 : 1], shown: false, started: Date.now() };
    if (ui.showZones) drag.fan.edge.setBackgroundColor_(ui.activeColor);
  }
  const d = drag;
  if (!d || d.side !== side) return;
  if (state > 3) return hideFan(false);
  const fan = d.fan;
  if (!d.shown) {
    const diff = recognizer.call("translationInView:", ui.window);
    if (drag !== d) return;
    const intent = Corner.intent(fan.f, diff[0], diff[1]);
    if (intent !== 1) {
      if (state === 3 || intent < 0) hideFan(false);
      else pullIndicator(d, diff[0]);
      return;
    }
    d.initial = diff;
    d.shown = true;
    ui.haptic.prepare();
    animate(0.15, 2, () => {
      alpha(ui.backdrop, 0.72);
      alpha(fan.plate, 1);
      transform(fan.plate, 1);
    });
  }
  if (drag !== d) return;
  const p = recognizer.call("locationInView:", ui.window);
  if (drag !== d) return;
  if (!d.selection) {
    d.selection = Corner.beginSelection(fan.f, p[0] - d.initial[0], p[1] - d.initial[1], d.started);
  }
  // A quick flick may deliver just the begin and end callbacks. Sample
  // UIKit velocity only on release, keeping the live pan on its old budget.
  const speed = state === 3 ? recognizer.call("velocityInView:", ui.window) : null;
  if (drag !== d) return;
  const index = Corner.select(d.selection, p[0], p[1], Date.now(), state === 3, speed);
  if (state !== 3) {
    pullIndicator(d, p[0] - d.selection.x);
    if (drag === d) highlight(fan, index);
    return;
  }
  const item = fan.items[index], stamp = interruption;
  if (item && item.bundle !== frontApp && fan.active !== index) ui.haptic.impactOccurred();
  if (drag !== d) return;
  hideFan(false);
  if (stamp === interruption && item && item.bundle !== frontApp) present(item, fan);
}

// Reuse a name only for the exact recognizer that started this pan.
function gestureInfo(g) {
  const active = resizing || pill;
  if (active && active.recognizer === g) {
    return { name: "cornerfloat." + active.key, state: g.state() };
  }
  if (active && !active.singleReads) {
    try {
      const info = g.call("dictionaryWithValuesForKeys:", ["name", "state"]);
      if (info && typeof info.name === "string" && typeof info.state === "number") return info;
    } catch (_) {}
    active.singleReads = true;
  }
  const name = g.name();
  return { name, state: typeof name === "string" && name.startsWith("cornerfloat.") ? g.state() : 0 };
}

// The gesture-target convention is adapted from PullOver Pro 1.1.2.
// Only our recognizers have this prefix. Leave iOS's own actions alone.
hook(TARGET, ACTION, (self, orig, g) => {
  const stamp = interruption, { name, state } = gestureInfo(g);
  if (typeof name !== "string" || !name.startsWith("cornerfloat.")) return orig();
  try {
    if (!ui || !on) return;
    const key = name.slice("cornerfloat.".length);
    if (stamp !== interruption || !ui.sides) return;
    // A recognizer may deliver one last event while its edge is being hidden.
    if ((key === "left" || key === "editLeft") && !ui.sides.left) return;
    if ((key === "right" || key === "editRight") && !ui.sides.right) return;
    if (editor) {
      if (key.startsWith("reorder")) reorderPicker(key, g, state);
      else if (state === 3) pickerAction(key);
      return;
    }
    if ((key === "editLeft" || key === "editRight") && state === 1) openPicker();
    else if (key === "right" || key === "left") cornerGesture(key, g, state);
    else if (key === "resizeLeft" || key === "resizeRight") resizeGesture(key, g, state);
    else if (key === "pill") pillGesture(g, state);
    else if (state === 3 && key === "outside" && !resizing && !pill) dismiss();
  } catch (e) {
    log("CornerFloat gesture error", String(e));
    dismiss(true);
  } finally {
    if (stamp !== interruption) clearInterruptedFrame();
  }
});

function syncVisibility(restore = false) {
  if (!ui) return;
  isLocked = !!locked();
  landscape = cls("UIApplication").sharedApplication().activeInterfaceOrientation() >= 3;
  return updateVisibility(restore);
}
function updateVisibility(restore = false) {
  if (!ui) return;
  let ready = true;
  if (!on || landscape || isLocked || !anyEdgeEnabled()) dismiss(true);
  else if (restore) ready = restoreWindow();
  // Another lock or disable may have arrived during the window calls.
  ui.window.setHidden_(!on || landscape || isLocked || !anyEdgeEnabled());
  return ready;
}
// A foreground notification can precede the end of the display transition.
// Allow one retry if the display is still between scenes.
let displayChange = 0;
function restoreAfterTransition() {
  const revision = ++displayChange;
  if (!ui || !on) return;
  function check(retry) {
    if (revision !== displayChange || !on) return;
    if (syncVisibility(true) === false && retry) after(0.5, () => check(false));
  }
  after(0.4, () => check(true));
}
hook("SBLockStateAggregator", "_updateLockState", (self, orig) => {
  orig();
  isLocked = !!locked();
  updateVisibility();
  if (!isLocked) { queueRecents(); restoreAfterTransition(); }
});
hook("SBWallpaperController", "activeInterfaceOrientationDidChangeToOrientation:willAnimateWithDuration:fromOrientation:", (self, orig, to) => {
  orig();
  landscape = to >= 3;
  updateVisibility();
  if (!landscape) restoreAfterTransition();
});
hook("SBFluidSwitcherViewController", "layoutStateTransitionCoordinator:transitionDidBeginWithTransitionContext:", (self, orig, coordinator, context) => {
  orig();
  queueRecents();
  if (!open && !drag && !closing && !editor) return;
  const mode = s => has(s, "unlockedEnvironmentMode") ? s.unlockedEnvironmentMode() : 0;
  const to = mode(context.toLayoutState()), from = mode(context.fromLayoutState());
  if (to === 1 || (from > 1 && to > 1 && from !== to)) dismiss(true);
});
hook("SpringBoard", "frontDisplayDidChange:", (self, orig, display) => {
  orig();
  const next = has(display, "bundleIdentifier") ? display.bundleIdentifier() : null;
  const changed = next !== frontApp;
  frontApp = next;
  if (changed) dismiss(true);
  queueRecents();
  restoreAfterTransition();
});
hook("SBControlCenterController", "_willPresent", (self, orig) => { dismiss(true); orig(); });
hook("SBCoverSheetPresentationManager", "_prepareForPresentationTransitionForUserGesture:", (self, orig) => { dismiss(true); orig(); });
hook("SBApplication", "_didExitWithContext:", (self, orig) => {
  orig();
  if ((open || closing) && self.bundleIdentifier() === pinned) dismiss(true);
  queueRecents();
});
function refresh() {
  if (!ui) return build();
  dismiss(true);
  displayChange++;
  if (on) installFans();
  else ui.appSetting = null;
  if (syncVisibility(true) === false) restoreAfterTransition();
}
onPrefs(refresh);
onSwitch(value => { on = !!value; refresh(); });
after(1, build);
