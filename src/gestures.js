// SPDX-License-Identifier: GPL-3.0-only
// CornerFloat. Track a single corner and finger until the gesture ends.
// A lock or Home callback can arrive between any two view updates.
let interruption = 0;
function clearInterruptedFrame() {
  if (!ui || open || drag || closing) return;
  alpha(ui.backdrop, 0);
  alpha(ui.card, 0);
  ui.pillTarget.setHidden_(true);
  ui.spinner.stopAnimating();
  for (const f of ui.fans || []) {
    alpha(f.plate, 0);
    transform(f.plate, 0.55);
    for (const icon of f.icons) transform(icon, 1);
    f.text.setHidden_(true);
    f.active = -1;
  }
}
function highlight(fan, next) {
  const previous = fan.active;
  if (previous === next) return;
  fan.active = next;
  if (previous >= 0) transform(fan.icons[previous], 1);
  if (next >= 0) {
    transform(fan.icons[next], 1.19);
    ui.haptic.impactOccurred();
  }
  if (next >= 0) fan.text.setText_(fan.items[next].title);
  if (previous < 0 || next < 0) fan.text.setHidden_(next < 0);
}

function hideFan(immediate) {
  const d = drag;
  drag = null;
  if (!d) return;
  const f = d.fan;
  if (ui.showZones) f.edge.setBackgroundColor_(ui.idleColor);
  if (!d.shown) return;
  const finish = () => {
    alpha(f.plate, 0);
    transform(f.plate, 0.55);
    alpha(ui.backdrop, 0);
  };
  if (immediate) finish(); else animate(0.14, 2, finish);
  highlight(f, -1);
}

function present(item, fan) {
  if (!on || isLocked || landscape || closing || open) return;
  const id = ++generation;
  open = true;
  pinned = item.bundle;
  transform(ui.card, 0.66, fan.f.sign * -W * 0.16, clamp(fan.f.y - H / 2, -H * 0.16, H * 0.16));
  ui.spinner.startAnimating();
  animate(0.24, 2, () => {
    alpha(ui.backdrop, 1);
    transform(ui.card, 1);
    alpha(ui.card, 1);
  });
  if (id === generation && open) ui.pillTarget.setHidden_(false);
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
  hideFan(immediate);
  if (!open && !closing) return;
  if (closing && !immediate) return;
  const id = ++generation, full = action === "full", app = pinned;
  closing = true;
  open = false;
  pill = null;
  openId++;
  const closingUp = action === "close";
  const transition = () => {
    if (full) {
      transform(ui.card, 1 / box.scale);
    } else {
      if (closingUp) transform(ui.card, 0.06);
      else transform(ui.card, 0.91, 0, 18);
      alpha(ui.card, 0);
    }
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
  };
  const duration = closingUp ? 0.12 : 0.17;
  // Start the native animation before relinquishing keyboard focus.
  if (immediate) transition(); else animate(duration, 2, transition);
  if (generation !== id) return;
  ui.pillTarget.setHidden_(true);
  if (generation !== id) return;
  if (!immediate) after(duration + 0.02, finish);
  endKeyboard();
  if (immediate) finish();
}
function cornerGesture(side, recognizer, state) {
  if (open || closing || !on || landscape || isLocked) return;
  if (state === 1 && !drag) {
    drag = { side, fan: ui.fans[side === "left" ? 0 : 1], shown: false, rejected: false };
    if (ui.showZones) drag.fan.edge.setBackgroundColor_(ui.activeColor);
  }
  const d = drag;
  if (!d || d.side !== side) return;
  if (state > 3 || d.rejected) {
    if (state >= 3) hideFan(false);
    return;
  }
  const fan = d.fan;
  if (!d.shown) {
    const diff = recognizer.call("translationInView:", ui.window);
    if (drag !== d) return;
    const intent = Corner.intent(fan.f, diff[0], diff[1]);
    if (intent !== 1) {
      d.rejected = intent < 0;
      if (state === 3) hideFan(true);
      return;
    }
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
  const index = Corner.hit(fan.f, p[0], p[1], fan.active);
  if (drag !== d) return;
  if (state !== 3) return highlight(fan, index);
  const item = fan.items[index], stamp = interruption;
  hideFan(false);
  if (stamp === interruption && item && item.bundle !== frontApp) present(item, fan);
}

function rebound(current) {
  animate(0.18, 2, () => transform(ui.card, 1));
  if (current.checkFocus) after(0.2, current.checkFocus);
}

function pillGesture(recognizer, state) {
  if (!open || closing) return;
  if (state === 1) pill = { id: generation, recognizer, dy: 0 };
  const current = pill;
  if (!current || current.id !== generation) return;
  if (state > 3) {
    pill = null;
    rebound(current);
    return;
  }
  const [dx, dy] = recognizer.call("translationInView:", ui.window);
  if (current !== pill || !open) return;
  if (state <= 2) {
    const distance = Math.abs(dy) >= Math.abs(dx) ? Math.min(150, dy) : 0;
    if (distance === current.dy) return;
    current.dy = distance;
    const frame = Corner.pillFeedback(distance);
    transform(ui.card, frame.scale, 0, frame.offsetY);
    return;
  }
  // Only borderline flicks need a velocity sample.
  const distance = Math.abs(dy);
  const speed = distance >= 14 && distance < 44 && distance >= Math.abs(dx) * 1.2
    ? recognizer.call("velocityInView:", ui.window)[1] : 0;
  if (current !== pill || !open) return;
  pill = null;
  const action = Corner.pillAction(dx, dy, speed);
  if (action === "cancel") rebound(current);
  else dismiss(false, action);
}

// A bridge can hand the same UIKit gesture back as a different JS object.
// Check ownership on every unfamiliar object, including during a pill drag.
let batchGesture = true;
function gestureInfo(g) {
  if (pill && pill.recognizer === g) return { name: "cornerfloat.pill", state: g.state() };
  if (pill && batchGesture) {
    try {
      const info = g.call("dictionaryWithValuesForKeys:", ["name", "state"]);
      if (info && typeof info.name === "string" && typeof info.state === "number") return info;
    } catch (_) {}
    batchGesture = false;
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
    if (stamp !== interruption) return;
    if (key === "right" || key === "left") cornerGesture(key, g, state);
    else if (key === "pill") pillGesture(g, state);
    else if (state === 3 && key === "outside") dismiss();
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
  if (!on || landscape || isLocked) dismiss(true);
  else if (restore) ready = restoreWindow();
  // Another lock or disable may have arrived during the window calls.
  ui.window.setHidden_(!on || landscape || isLocked);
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
  if (!isLocked) restoreAfterTransition();
});
hook("SBWallpaperController", "activeInterfaceOrientationDidChangeToOrientation:willAnimateWithDuration:fromOrientation:", (self, orig, to) => {
  orig();
  landscape = to >= 3;
  updateVisibility();
  if (!landscape) restoreAfterTransition();
});
hook("SBFluidSwitcherViewController", "layoutStateTransitionCoordinator:transitionDidBeginWithTransitionContext:", (self, orig, coordinator, context) => {
  orig();
  if (!open && !drag && !closing) return;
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
  restoreAfterTransition();
});
hook("SBControlCenterController", "_willPresent", (self, orig) => { dismiss(true); orig(); });
hook("SBCoverSheetPresentationManager", "_prepareForPresentationTransitionForUserGesture:", (self, orig) => { dismiss(true); orig(); });
hook("SBApplication", "_didExitWithContext:", (self, orig) => {
  orig();
  if ((open || closing) && self.bundleIdentifier() === pinned) dismiss(true);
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
