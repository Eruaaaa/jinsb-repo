// SPDX-License-Identifier: GPL-3.0-only
// Adapted from PullOver Pro 1.1.2 by Jond_ie, original by c1d3r (Will Smillie).
// Changes (2027-01-01): centered content, bottom pill, focus cleanup,
// translated keyboard, local error states, cancellation during cold starts.
// ---- hosting ----
function setForeground(scene, value) {
  const settings = scene.settings().mutableCopy();
  settings.call("setForeground:", value);
  if (value) settings.call("setOccluded:", false);
  scene.call("updateSettings:withTransitionContext:", settings, null);
}
// While a script waits for SpringBoard's answer, jinsb runs hooks that fire in the meantime inside that wait: a finger let
// go while an app is being hosted would host it a second time. So hosting and its end happen one after the other.
const steps = [];
let busy = false, made = 0;
const launchID = Date.now().toString(36);
function inTurn(step) {
  steps.push(step);
  if (busy) return;
  busy = true;
  while (steps.length) { try { steps.shift()(); } catch (e) { log("hosting", String(e)); if (open) say("暂时无法显示此应用"); } }
  busy = false;
}
function stopHosting() {
  openId++;                                 // a wait for a scene ends here too
  inTurn(unhost);
}
function unhost() {
  endKeyboard();
  const h = hosted; hosted = null;
  unfitKeyboard();
  if (!h) return;
  if (h.view) h.view.removeFromSuperview();
  h.presenter.deactivate();
  h.presenter.invalidate();
  // Only if this tweak brought it forward, and not if it was opened for real since.
  if (h.forward && h.app !== frontApp && h.scene.isValid()) setForeground(h.scene, false);
}
// null while the app has no process yet. SpringBoard ends if it is asked to lock the keyboard to nothing.
const focusTarget = scene => cls("SBKeyboardFocusTarget").call("targetForFBScene:", scene);
// SpringBoard keeps the keyboard from an app that is not on screen by its own doing. Its overlays that need a keyboard
// lock the keyboard focus to one scene for as long as they are open, and so does this.
function lockKeyboard(scene) {
  const focus = cls("UIApplication").sharedApplication().keyboardFocusController(), target = focusTarget(scene);
  if (!target || !has(focus, "deferFromSBWindowScene:toTarget:lockReason:")) { log("no keyboard for", pinned); return null; }
  const lock = focus.call("deferFromSBWindowScene:toTarget:lockReason:", ui.scene, target, cls("SBKeyboardFocusLockReason").transientOverlayOwningKeyboard());
  if (lock) whenGone(lock, "invalidate", 0);
  return lock;
}
// iOS draws the keyboard in a window of its own over the whole screen, and the pulled-over app leaves room for it as if it
// had the whole screen too. The same scale and offset as the app's put it in its place. They are animations that never
// end, so the window itself stays unchanged and SpringBoard can take them off without jinsb.
let keys = null;                            // the layer of the keyboard window while it is scaled
function keyboardWindow() {
  const focus = cls("UIApplication").sharedApplication().keyboardFocusController();
  const input = has(focus, "inputUISceneController") && focus.inputUISceneController();
  return input ? input.hostingWindow() : null;
}
function fitKeyboard(window) {
  if (!open || !hosted) return;
  window = window || keyboardWindow();
  if (!window) return;                      // made when an app first needs it: the hook below comes back
  const firstFit = !keys;
  const layer = keys = window.layer();
  const offsets = [
    ["transform.scale", box.scale],
    ["transform.translation.x", box.x + box.width / 2 - W / 2],
    ["transform.translation.y", box.y + box.body / 2 - H / 2]
  ];
  for (const [path, value] of offsets) {
    const a = cls("CABasicAnimation").call("animationWithKeyPath:", path);
    a.call("setFromValue:", value);
    a.call("setToValue:", value);
    a.call("setDuration:", 1e9);
    a.call("setRemovedOnCompletion:", false);
    layer.call("addAnimation:forKey:", a, "cornerfloat." + path);
  }
  if (firstFit) whenGone(layer, "removeAllAnimations", 0);
  if (!hosted) { keys = layer; unfitKeyboard(); }             // closed in the meantime
}
function unfitKeyboard() {
  if (!keys || hosted) return;
  const layer = keys;
  keys = null;
  for (const path of ["transform.scale", "transform.translation.x", "transform.translation.y"]) layer.call("removeAnimationForKey:", "cornerfloat." + path);
  if (hosted) fitKeyboard();                                  // opened in the meantime
}
hook("SBInputUISceneController", "scenePresenter:didPresentScene:", (self, orig, presenter, scene) => {
  orig();
  if (!open || !hosted) return;
  // Here SpringBoard has not noted the new window as the keyboard's yet, only its presenter knows it.
  fitKeyboard(has(presenter, "hostingWindowForScene:") ? presenter.call("hostingWindowForScene:", scene) : null);
});
function endKeyboard() {
  if (!hosted || !hosted.keyboard) return;
  // Another dismiss can arrive while iOS is releasing keyboard focus.
  const focus = hosted.keyboard;
  hosted.keyboard = null;
  focus.invalidate();
}
function sceneOf(app) {
  const usual = shared("FBSceneManager").call("sceneWithIdentifier:", "sceneID:" + app + "-default");
  if (usual && usual.isValid()) return usual;
  let found = null;                         // an app with several windows names its scenes differently
  each(cls("UIApplication").sharedApplication().sceneManager().call("externalApplicationSceneHandlesForBundleIdentifiers:", [app]).allObjects(), handle => {
    const scene = found ? null : handle.sceneIfExists();
    if (scene && scene.isValid()) found = scene;
  });
  return found;
}
function host(app, scene) {
  const forward = !scene.settings().isForeground();
  if (forward) setForeground(scene, true);
  const presenter = scene.uiPresentationManager().call("createPresenterWithIdentifier:", "local.cornerfloat." + launchID + "." + ++made);    // SpringBoard ends if a name is in use
  if (!presenter) { if (forward) setForeground(scene, false); return false; }
  hosted = { app, presenter, scene, forward, view: null, keyboard: null };
  presenter.activate();
  const view = hosted.view = presenter.presentationView();
  if (!view) { unhost(); return false; }
  if (has(view, "setCurrentPresentationContext:")) {          // what modifyPresentationContext: does with its block's result
    const context = presenter.presentationContext().mutableCopy();
    context.call("setAppearanceStyle:", 2);                   // live content, not a snapshot
    context.call("setBackgroundColorWhileNotHosting:", color("clearColor"));
    context.call("setBackgroundColorWhileHosting:", color("clearColor"));
    view.call("setCurrentPresentationContext:", context);
  }
  const scale = box.scale;
  view.call("setTransform:", [scale, 0, 0, scale, 0, 0]);
  view.call("setFrame:", [0, 0, box.width, box.body]);
  view.call("setAlpha:", 0);
  ui.content.addSubview_(view);
  const h = hosted;
  after(SETTLE, () => reveal(h, SETTLE));
  if (open && !h.keyboard) takeKeyboard();
  return true;
}
// The view is black until the app has drawn its first frame. contentState 2 = ready.
const SETTLE = 0.08, GIVE_UP = 1.5;
function reveal(h, waited) {
  if (h !== hosted || !open || closing) return;
  if (waited < GIVE_UP && h.scene.contentState() !== 2) { after(0.03, () => reveal(h, waited + 0.03)); return; }
  ui.spinner.stopAnimating();
  animate(0.15, 2, () => h.view.call("setAlpha:", 1));
}
// Not before the app is open: wait for a valid scene before transferring keyboard focus.
function takeKeyboard() {
  hosted.keyboard = lockKeyboard(hosted.scene);
  fitKeyboard();
  const id = openId;
  function checkFocus() {
    if (id !== openId || !open || !hosted) return;
    if (pill) { pill.checkFocus = checkFocus; return; }
    fitKeyboard();
  }
  after(1, checkFocus);
}
function say(text) { ui.message.setText_(text); ui.message.setHidden_(false); ui.symbol.setHidden_(false); ui.spinner.stopAnimating(); }
// An app that is not running has no scene, or an old one without a process: start it and look for up to 6 seconds.
function waitForScene(app, id, attempt) {
  if (id !== openId || !open || hosted) return;
  const scene = sceneOf(app);
  if (id !== openId) return;                // closed, or let go, while it was looking
  if (scene && focusTarget(scene)) {
    if (id !== openId || !open) return;
    // The front-app notification may not have fired when first enabled.
    if (scene.settings().isForeground() && !frontApp) return say("请先切换到其他应用");
    if (host(app, scene)) return;
  }
  if (id !== openId || !open) return;
  if (attempt === 0) cls("UIApplication").sharedApplication().call("launchApplicationWithIdentifier:suspended:", app, true);
  if (attempt >= 20) { log(app, scene ? "has a scene but no process" : "has no scene"); say("应用启动超时，请先单独打开一次。"); return; }
  after(0.3, () => inTurn(() => waitForScene(app, id, attempt + 1)));
}
function beginHosting() {
  if (hosted && !steps.length) return;
  ui.message.setHidden_(true); ui.symbol.setHidden_(true);
  if (frontApp === pinned) return say("该应用已在前台");
  ui.spinner.startAnimating();
  const app = pinned, id = ++openId;
  inTurn(() => waitForScene(app, id, 0));
}
