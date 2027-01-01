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

function makeFan(f, items) {
  const R = f.radius + 44, d = 2 * R, size = f.size;
  const plate = add(ui.window, [f.x - R, f.y - R, d, d]);
  plate.setUserInteractionEnabled_(false);
  plate.setBackgroundColor_(color("clearColor"));
  alpha(plate, 0);
  transform(plate, 0.55);
  const icons = items.map(item => {
    const tile = add(plate, [0, 0, size, size]);
    const layer = tile.layer();
    layer.call("setShadowOpacity:", 0.28);
    layer.call("setShadowRadius:", 6);
    layer.call("setShadowOffset:", [0, 3]);
    const image = add(tile, [0, 0, size, size], "UIImageView");
    image.setImage_(item.image || cls("UIImage").call("systemImageNamed:", "app"));
    rounded(image, size * 0.235);
    return tile;
  });
  const text = label(plate, [0, 0, 92, 28], 14, "", "whiteColor");
  text.setBackgroundColor_(shade(0.64));
  rounded(text, 14);
  text.setHidden_(true);
  return { f, plate, icons, text, items, active: -1 };
}

// As the trigger moves the fan can rotate, so update individual centres too.
function placeFan(fan, f) {
  const R = f.radius + 44;
  const local = ([x, y]) => [R + x - f.x, R + y - f.y];
  fan.f = f;
  fan.plate.call("setCenter:", [f.x, f.y]);
  fan.icons.forEach((tile, i) => tile.call("setCenter:", local(f.points[i])));
  fan.text.call("setCenter:", local(f.label));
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
    } else pointFrame(edge, fan.f.zone);
    rounded(edge, Math.min(13, fan.f.zone[2] / 2, fan.f.zone[3] / 2));
    edge.setUserInteractionEnabled_(true);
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
    }
  });
}

function installFans() {
  const appSetting = String(pref("apps") || "");
  const reuse = ui.fans && ui.appSetting === appSetting;
  const items = reuse ? ui.fans[0].items : applicationList();
  const compact = !!pref("compact");
  const settings = { bottom: pref("zoneBottom"), width: pref("zoneWidth"), height: pref("zoneHeight") };
  const layouts = [true, false].map(left => Corner.fan(W, H, left, items.length, compact, settings));
  if (!reuse) {
    if (ui.fans) for (const fan of ui.fans) fan.plate.removeFromSuperview();
    ui.fans = layouts.map(f => makeFan(f, items));
    ui.appSetting = appSetting;
  }
  ui.fans.forEach((fan, i) => placeFan(fan, layouts[i]));
  ui.indicatorColor = shade(Corner.opacity(pref("indicatorOpacity")));
  ui.showZones = !!pref("showZones");
  ui.idleColor = ui.showZones ? color("systemBlueColor").call("colorWithAlphaComponent:", 0.42)
                             : color("systemGrayColor").call("colorWithAlphaComponent:", 0.02);
  ui.activeColor = ui.showZones ? color("systemGreenColor").call("colorWithAlphaComponent:", 0.76) : null;
  layoutEdges();
}

// MaterialKit observes the luminance below the pill in the compositor.
// No screen capture or JavaScript sampling is needed during a gesture.
function makeGrip(card, frame) {
  let grip = null;
  try {
    const kind = cls("MTLumaDodgePillView");
    if (kind) {
      const object = kind.alloc();
      if (has(object, "initWithFrame:settings:")) {
        const config = cls("MTLumaDodgePillSettings");
        const settings = has(config, "sharedInstance") && config.sharedInstance();
        if (settings) grip = object.call("initWithFrame:settings:", frame, settings);
      } else if (has(object, "initWithFrame:")) {
        grip = object.call("initWithFrame:", frame);
      }
    }
  } catch (e) {
    log("CornerFloat adaptive pill unavailable", String(e));
  }
  if (grip) card.addSubview_(grip);
  else {
    grip = add(card, frame);
    grip.setBackgroundColor_(color("labelColor"));
    rounded(grip, frame[3] / 2);
  }
  grip.setUserInteractionEnabled_(false);
  return grip;
}

function makeCard() {
  box = Corner.card(W, H);
  const { x, y, width, height, body, hitHeight, hitWidth, hitOutside, gripWidth, gripHeight, gripInset } = box;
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

  ui.grip = makeGrip(card, [(width - gripWidth) / 2, height - gripInset - gripHeight, gripWidth, gripHeight]);
  // The 44 pt pan target straddles the bottom edge. Keep it still while the
  // card scales. Only its top 30 pt overlap the third-party app.
  const handle = ui.pillTarget = add(ui.window, [x + (width - hitWidth) / 2,
    y + height + hitOutside - hitHeight, hitWidth, hitHeight]);
  handle.setHidden_(true);
  handle.setBackgroundColor_(color("clearColor"));
  handle.setIsAccessibilityElement_(true);
  handle.setAccessibilityLabel_("小窗控制，上滑关闭，下滑全屏");
  gesture(handle, pan, "pill");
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
  installFans();
  syncVisibility();
  log("CornerFloat 0.4.0 ready", W, H);
}
