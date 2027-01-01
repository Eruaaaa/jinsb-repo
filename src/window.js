// SPDX-License-Identifier: GPL-3.0-only
// CornerFloat UI. The pass-through window and gesture target use the
// conventions of Jond_ie's PullOver Pro 1.1.2 (C) c1d3r and Jond_ie.
const TARGET = "SBCaptureHardwareButton";
const ACTION = "_captureButtonGestureRecognizerAction:";
const tap = "UITapGestureRecognizer", pan = "UIPanGestureRecognizer";
function gesture(view, kind, name) {
  const g = make(kind).call("initWithTarget:action:", ui.target, ACTION);
  g.setName_("cornerfloat." + name);
  if (kind === pan) g.setMaximumNumberOfTouches_(1);
  view.addGestureRecognizer_(g);
  return g;
}
function add(parent, frame, kind = "UIView") {
  const v = make(kind).call("initWithFrame:", frame);
  parent.addSubview_(v);
  return v;
}
function rounded(view, radius) {
  view.layer().call("setCornerRadius:", radius);
  view.setClipsToBounds_(true);
}
function label(parent, frame, size, value, ink = "labelColor") {
  const v = add(parent, frame, "UILabel");
  v.setText_(value);
  v.setFont_(cls("UIFont").call("systemFontOfSize:weight:", size, 0.28));
  v.setTextColor_(color(ink));
  v.setTextAlignment_(1);
  v.setAdjustsFontSizeToFitWidth_(true);
  v.setMinimumScaleFactor_(0.68);
  return v;
}

function makeFan(f) {
  // Reuse the same views across foreground changes and picker saves.
  const R = 360, d = 2 * R, size = f.size;
  const plate = add(ui.window, [f.x - R, f.y - R, d, d]);
  plate.setUserInteractionEnabled_(false);
  plate.setBackgroundColor_(color("clearColor"));
  alpha(plate, 0);
  transform(plate, 0.55);
  const images = [];
  const icons = Array.from({ length: Corner.maxFavorites + 5 }, () => {
    const tile = add(plate, [0, 0, size, size]);
    const layer = tile.layer();
    layer.call("setShadowOpacity:", 0.28);
    layer.call("setShadowRadius:", 6);
    layer.call("setShadowOffset:", [0, 3]);
    const image = add(tile, [0, 0, size, size], "UIImageView");
    images.push(image);
    tile.setHidden_(true);
    rounded(image, size * 0.235);
    return tile;
  });
  const text = label(plate, [0, 0, 92, 28], 14, "", "whiteColor");
  text.setBackgroundColor_(shade(0.64));
  rounded(text, 14);
  text.setHidden_(true);
  return { f, plate, icons, images, text, items: [], active: -1, R };
}

// As the trigger moves the fan can rotate, so update individual centres too.
function placeFan(fan, f, items) {
  const R = fan.R, resizeTiles = fan.f.size !== f.size;
  const local = ([x, y]) => [R + x - f.x, R + y - f.y];
  fan.f = f;
  fan.plate.call("setCenter:", [f.x, f.y]);
  fan.icons.forEach((tile, i) => {
    const item = items[i], prior = fan.items[i];
    if (resizeTiles) {
      const square = [0, 0, f.size, f.size];
      pointFrame(tile, square);
      pointFrame(fan.images[i], square);
      fan.images[i].layer().call("setCornerRadius:", f.size * 0.235);
    }
    if (!!item !== !!prior) tile.setHidden_(!item);
    if (!item) return;
    if (item !== prior) fan.images[i].setImage_(appImage(item));
    tile.call("setCenter:", local(f.points[i]));
  });
  fan.items = items;
  fan.text.call("setCenter:", local(f.label));
}

// Missing preferences on upgrade preserve both of the original targets.
function edgeEnabled(key) {
  const value = pref(key);
  return value !== false && value !== 0 && value !== "0" && value !== "false";
}
function anyEdgeEnabled() {
  return !!(ui && ui.sides && (ui.sides.left || ui.sides.right));
}

// Keep the two pan targets mounted while the card and menu fade out.
// Only the targets draw anything at rest. The rest of the window passes through.
function layoutEdges() {
  ui.fans.forEach((fan, i) => {
    let edge = ui.edges[i];
    if (!edge) {
      edge = make("UIView").call("initWithFrame:", fan.f.zone);
      ui.window.call("insertSubview:belowSubview:", edge, ui.backdrop);
      ui.edges.push(edge);
      gesture(edge, pan, i ? "right" : "left");
      const hold = gesture(edge, "UILongPressGestureRecognizer", i ? "editRight" : "editLeft");
      hold.call("setMinimumPressDuration:", 0.5);
      hold.call("setAllowableMovement:", 9);
    } else pointFrame(edge, fan.f.zone);
    // Keep the screen-facing edge straight and round the two inner corners.
    const layer = edge.layer();
    layer.call("setMaskedCorners:", i === 0 ? 10 : 5);
    layer.call("setCornerRadius:", Math.min(13, fan.f.zone[2] / 2, fan.f.zone[3] / 2));
    // The visual pull may extend beyond a narrow edge. Its hit box stays put.
    edge.setClipsToBounds_(false);
    const enabled = i ? ui.sides.right : ui.sides.left;
    edge.setUserInteractionEnabled_(enabled);
    edge.setHidden_(!enabled);
    edge.setBackgroundColor_(ui.idleColor);
    fan.edge = edge;
    if (i === 1) {
      const rect = Corner.indicator(fan.f);
      if (!ui.indicator) {
        ui.indicator = add(edge, rect);
        ui.indicator.setUserInteractionEnabled_(false);
        rounded(ui.indicator, 1.5);
      } else pointFrame(ui.indicator, rect);
      ui.indicator.setBackgroundColor_(ui.indicatorColor);
      ui.indicator.setHidden_(!enabled);
    }
  });
}

function arrangeMenus(recent) {
  const items = ui.fixed.concat(recent);
  const layouts = [true, false].map(left =>
    Corner.fan(W, H, left, ui.fixed.length, ui.compact, ui.settings, recent.length));
  if (!ui.fans) ui.fans = layouts.map(makeFan);
  ui.fans.forEach((fan, i) => placeFan(fan, layouts[i], items));
  ui.recent = recent;
}

let menuRevision = 0;
function updateRecentApps() {
  if (!ui || !ui.recentsDirty || !on || isLocked || landscape || open || drag || editor || closing || ui.loadingRecents) return;
  ui.loadingRecents = true;
  try {
    const revision = menuRevision;
    const recent = recentApps(ui.fixed, ui.recent);
    if (revision !== menuRevision || drag || editor || !on || isLocked || landscape) return;
    ui.recentsDirty = false;
    if (recent.length === ui.recent.length && recent.every((a,i) => a === ui.recent[i])) return;
    arrangeMenus(recent);
  } finally { ui.loadingRecents = false; }
}
function queueRecents() {
  if (!anyEdgeEnabled() || !ui.fans) return;
  ui.recentsDirty = true;
  const revision = ++menuRevision;
  after(0.28, () => { if (revision === menuRevision) updateRecentApps(); });
}

function installFans() {
  menuRevision++;
  const appSetting = manualApps();
  if (!ui.fixed || ui.appSetting !== appSetting) ui.fixed = favoriteApps(appSetting);
  ui.appSetting = appSetting;
  ui.compact = !!pref("compact");
  ui.sides = { left: edgeEnabled("leftEnabled"), right: edgeEnabled("rightEnabled") };
  ui.settings = {
    bottom: pref("zoneBottom"), width: pref("zoneWidth"), height: pref("zoneHeight"),
    distance: pref("iconDistance")
  };
  arrangeMenus(anyEdgeEnabled() ? recentApps(ui.fixed, ui.recent || []) : []);
  ui.recentsDirty = false;
  ui.indicatorOpacity = Corner.opacity(pref("indicatorOpacity"));
  ui.indicatorColor = shade(ui.indicatorOpacity);
  ui.showZones = !!pref("showZones");
  ui.idleColor = ui.showZones ? color("systemBlueColor").call("colorWithAlphaComponent:", 0.42)
                             : color("systemGrayColor").call("colorWithAlphaComponent:", 0.02);
  ui.activeColor = ui.showZones ? color("systemGreenColor").call("colorWithAlphaComponent:", 0.76) : null;
  layoutEdges();
}

function layoutResizeTargets() {
  const factor = box.scale / liveBox.scale;
  const width = 32 * factor, height = Corner.resizeHeight(liveBox) * factor;
  ui.resizeTargets.forEach((target, i) => {
    pointFrame(target, [i ? box.width - width : 0, box.height - height, width, height]);
  });
}

// Render the mark ourselves. A system pill can initialize successfully
// without drawing anything when placed outside its usual container.
function makeGrip(parent, frame) {
  const grip = add(parent, frame);
  grip.setUserInteractionEnabled_(false);
  grip.setBackgroundColor_(color("whiteColor"));
  grip.setClipsToBounds_(false);
  const layer = grip.layer();
  layer.call("setCornerRadius:", frame[3] / 2);
  layer.call("setShadowOpacity:", 0.48);
  layer.call("setShadowRadius:", 2);
  layer.call("setShadowOffset:", [0, 1]);
  return grip;
}

// A separate transparent target starts at the card's lower edge. Keep the
// visual bar 5 points thick even when resizing, without covering app content.
function layoutGrip() {
  const { hit, bar } = Corner.grip(liveBox);
  const local = [bar[0]-hit[0], bar[1]-hit[1], bar[2], bar[3]];
  if (!ui.pillTarget) {
    const target = ui.pillTarget = add(ui.window, hit);
    alpha(target, 0);
    target.setBackgroundColor_(color("clearColor"));
    target.setAccessibilityLabel_("小窗控制，上滑关闭，下滑全屏");
    gesture(target, pan, "pill");
    ui.grip = makeGrip(target, local);
  } else {
    transform(ui.pillTarget, 1);
    pointFrame(ui.pillTarget, hit);
    pointFrame(ui.grip, local);
  }
  // Restore the visible line separately from the transparent pan target.
  ui.grip.setHidden_(false);
  alpha(ui.grip, 1);
  ui.pillTarget.setHidden_(false);
  ui.window.call("bringSubviewToFront:", ui.pillTarget);
  ui.gripOrigin = bar;
}

function followGrip(factor = 1, drop = 0) {
  const base = ui.gripOrigin;
  const { bar } = Corner.grip(liveBox);
  const y = bar[1] - base[1] + drop + liveBox.height * (factor-1) / 2;
  ui.pillTarget.call("setTransform:", [bar[2] * factor / base[2], 0, 0, 1, 0, y]);
}

function makeCard() {
  box = liveBox = Corner.card(W, H);
  const { x, y, width, height, body } = box;
  const card = ui.card = add(ui.window, [x, y, width, height]);
  card.setBackgroundColor_(color("systemBackgroundColor"));
  rounded(card, 23);
  alpha(card, 0);
  const content = ui.content = add(card, [0, 0, width, body]);
  content.setClipsToBounds_(true);
  ui.spinner = make("UIActivityIndicatorView").call("initWithActivityIndicatorStyle:", 101);
  content.addSubview_(ui.spinner);
  ui.spinner.call("setCenter:", [width / 2, body / 2]);
  ui.symbol = add(content, [width / 2 - 20, body / 2 - 60, 40, 40], "UIImageView");
  ui.symbol.setImage_(cls("UIImage").call("systemImageNamed:", "rectangle.on.rectangle.slash"));
  ui.symbol.setTintColor_(color("secondaryLabelColor"));
  ui.symbol.setContentMode_(1);
  ui.symbol.setHidden_(true);
  ui.message = label(content, [16, body / 2 - 12, width - 32, 64], 15, "");
  ui.message.setNumberOfLines_(0);
  ui.message.setHidden_(true);

  // The two invisible targets sit above the remote app, inside the card.
  ui.resizeTargets = ["resizeLeft", "resizeRight"].map(name => {
    const target = add(card, [0, 0, 32, 32]);
    target.setBackgroundColor_(color("clearColor"));
    target.setUserInteractionEnabled_(true);
    gesture(target, pan, name);
    return target;
  });
  layoutResizeTargets();
}

// Stay on the phone's own display, even when an external screen is active.
function phoneScene() {
  const manager = cls("UIApplication").sharedApplication().windowSceneManager();
  const phone = manager.embeddedDisplayWindowScene();
  if (has(manager, "activeDisplayWindowScene")) {
    const active = manager.activeDisplayWindowScene();
    if (has(active, "screen") && has(active, "activationState") && active.activationState() !== -1) {
      const display = active.screen();
      if (display && display.isEqual_(cls("UIScreen").mainScreen())) return active;
    }
  }
  return phone && phone.activationState() !== -1 ? phone : null;
}

function restoreWindow() {
  if (open || closing || drag) return true;
  const win = ui.window, current = win.windowScene(), scene = phoneScene();
  if (!scene) return false;
  if (!current || !current.isEqual_(scene)) win.setWindowScene_(scene);
  ui.scene = scene;
  pointFrame(win, [0, 0, W, H]);
  win.call("setWindowLevel:", 1999);
  layoutEdges();
  return true;
}

function build() {
  if (ui || !on) return;
  const scene = phoneScene();
  if (!scene) return after(1, build);
  const screen = scene.screen().bounds();
  W = Math.min(screen[2], screen[3]);
  H = Math.max(screen[2], screen[3]);
  const win = make("SBFTouchPassThroughWindow").call("initWithWindowScene:role:debugName:", scene, null, "CornerFloat");
  if (!win || !cls(TARGET)) return log("CornerFloat: window not available");
  ui = { window: win, scene, target: make(TARGET), fans: null };
  win.setHidden_(true);
  whenGone(win, "setHidden:", 1);
  pointFrame(win, [0, 0, W, H]);
  win.setBackgroundColor_(color("clearColor"));
  win.call("setWindowLevel:", 1999);
  ui.haptic = make("UIImpactFeedbackGenerator").call("initWithStyle:", 0);
  ui.edges = [];
  ui.backdrop = add(win, [0, 0, W, H]);
  ui.backdrop.setBackgroundColor_(shade(0.31));
  alpha(ui.backdrop, 0);
  gesture(ui.backdrop, tap, "outside");
  makeCard();
  layoutGrip();
  frontApp = initialFrontApp();
  loadSelection();
  installFans();
  syncVisibility();
  log("CornerFloat 0.8.0 ready", W, H);
}
