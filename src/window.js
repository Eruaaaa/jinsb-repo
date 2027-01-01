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

function makeFan(left, items) {
  const f = Corner.fan(W, H, left, items.length);
  const R = f.radius + 44, d = 2 * R, size = f.size;
  // The circle is centered on the starting corner, so one transform expands
  // all five icons along their rays. Only the two hot areas accept a touch.
  const plate = add(ui.window, [f.x - R, f.y - R, d, d]);
  plate.setUserInteractionEnabled_(false);
  plate.setBackgroundColor_(shade(0.43));
  rounded(plate, R);
  alpha(plate, 0);
  transform(plate, 0.55);
  const icons = f.points.map(([x, y], i) => {
    const frame = [R + x - f.x - size / 2, R + y - f.y - size / 2, size, size];
    const tile = add(plate, frame);
    tile.setBackgroundColor_(color("secondarySystemBackgroundColor"));
    rounded(tile, size * 0.235);
    const image = add(tile, [0, 0, size, size], "UIImageView");
    image.setImage_(items[i].image || cls("UIImage").call("systemImageNamed:", "app"));
    return tile;
  });
  const offset = f.radius * 0.39;
  const text = label(plate, [R + f.sign * offset - 49, R - offset - 15, 98, 30], 15, "", "whiteColor");
  return { f, plate, icons, text, items, active: -1 };
}
function installFans() {
  const items = applicationList();
  if (ui.fans) for (const fan of ui.fans) fan.plate.removeFromSuperview();
  ui.fans = [makeFan(true, items), makeFan(false, items)];
}

function makeCard() {
  box = Corner.card(W, H);
  const { x, y, width, height, bar, body } = box;
  const card = ui.card = add(ui.window, [x, y, width, height]);
  card.setBackgroundColor_(color("secondarySystemBackgroundColor"));
  rounded(card, 21);
  alpha(card, 0);
  const handle = add(card, [0, 0, width - bar, bar]);
  gesture(handle, pan, "move");
  const grip = add(handle, [width / 2 - 22, bar / 2 - 2, 44, 4]);
  grip.setUserInteractionEnabled_(false);
  grip.setBackgroundColor_(color("tertiaryLabelColor"));
  rounded(grip, 2);
  const close = add(card, [width - bar - 3, 0, bar + 3, bar]);
  const cross = label(close, [6, 6, 28, 28], 20, "×", "secondaryLabelColor");
  cross.setBackgroundColor_(color("tertiarySystemFillColor"));
  rounded(cross, 14);
  close.setIsAccessibilityElement_(true);
  close.setAccessibilityLabel_("关闭小窗");
  close.setAccessibilityTraits_(1);
  gesture(close, tap, "close");

  const content = ui.content = add(card, [0, bar, width, body]);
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
}

function build() {
  if (ui || !on) return;
  const app = cls("UIApplication").sharedApplication();
  const scene = app.windowSceneManager().embeddedDisplayWindowScene();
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
  for (const left of [true, false]) {
    const edge = add(win, Corner.fan(W, H, left).zone);
    edge.setBackgroundColor_(color("clearColor"));
    gesture(edge, pan, left ? "left" : "right");
  }
  ui.backdrop = add(win, [0, 0, W, H]);
  ui.backdrop.setBackgroundColor_(shade(0.31));
  alpha(ui.backdrop, 0);
  gesture(ui.backdrop, tap, "outside");
  makeCard();
  installFans();
  syncVisibility();
  log("CornerFloat ready", W, H);
}
