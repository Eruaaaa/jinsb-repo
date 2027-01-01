// SPDX-License-Identifier: GPL-3.0-only
// On-device editor. The two edge recognizers leave a stationary half-second
// hold to this panel and continue to treat a moving finger as a normal pan.
let editor = null;

function pickerButton(parent, key, rect, title) {
  const button = label(parent, rect, 16, title, "systemBlueColor");
  button.setUserInteractionEnabled_(true);
  gesture(button, tap, key);
  return button;
}

function pickerCell(panel, key, x, y, width, height, selected) {
  const view = add(panel, [x, y, width, height]);
  rounded(view, 12);
  const size = Math.floor(Math.min(selected ? 34 : 44, height - 23, width - 10));
  const image = add(view, [(width-size)/2, (height-size-17)/2, size, size], "UIImageView");
  rounded(image, size * 0.235);
  image.setUserInteractionEnabled_(false);
  const name = label(view, [2, (height+size-17)/2 + 1, width-4, 16], selected ? 11 : 12, "");
  name.setUserInteractionEnabled_(false);
  gesture(view, tap, key);
  return { view, image, name };
}

function buildPicker() {
  const width = Math.min(W-28, 390), height = Math.min(648, H-106);
  const panel = add(ui.window, [(W-width)/2, (H-height)/2, width, height]);
  panel.setHidden_(true);
  rounded(panel, 25);
  panel.setBackgroundColor_(color("secondarySystemBackgroundColor"));
  pickerButton(panel, "cancel", [4,0,68,44], "取消");
  label(panel, [75,0,width-150,44], 18, "快捷应用");
  const save = pickerButton(panel, "save", [width-72,0,68,44], "完成");
  const hint = label(panel, [16,52,width-87,28], 13, "", "secondaryLabelColor");
  hint.setTextAlignment_(0);
  pickerButton(panel, "clear", [width-70,44,65,41], "清空");
  const slots = [], cells = [];
  const sw = (width-20)/5, sh = clamp(Math.floor((height-358)/2),50,62);
  for (let i=0; i<Corner.maxFavorites; i++) {
    const slot = pickerCell(panel,"slot"+i,12+sw*(i%5),85+sh*Math.floor(i/5),sw-4,sh-4,true);
    gesture(slot.view, pan, "reorder"+i);
    slots.push(slot);
  }
  // Page swipes start on the installed apps only. Crossing the selected
  // rows with a horizontal drag must never turn the page.
  const gridY = 85+sh*Math.ceil(Corner.maxFavorites/5)+8;
  const divider = add(panel,[16,gridY-7,width-32,0.5]);
  divider.setBackgroundColor_(color("separatorColor"));
  const grid = add(panel,[0,gridY,width,height-gridY-50]);
  const cw = (width-20)/4, ch = (height-gridY-50)/4;
  for (let i=0; i<16; i++) {
    cells.push(pickerCell(grid,"pick"+i,12+cw*(i%4),ch*Math.floor(i/4),cw-4,ch-3,false));
  }
  const prev = pickerButton(panel, "prev", [8,height-49,86,44], "上一页");
  const next = pickerButton(panel, "next", [width-94,height-49,86,44], "下一页");
  const page = label(panel, [96,height-49,width-192,44], 14, "", "secondaryLabelColor");
  gesture(grid, "UISwipeGestureRecognizer", "pageLeft").call("setDirection:", 2);
  gesture(grid, "UISwipeGestureRecognizer", "pageRight").call("setDirection:", 1);
  const accent = color("systemBlueColor").call("colorWithAlphaComponent:", 0.16);
  return { panel, slots, sw, sh, cells, save, hint, prev, next, page, accent,
    normal: color("clearColor"), slot: color("tertiarySystemBackgroundColor") };
}

function displayCell(cell, item, background) {
  if (cell.item !== item) {
    cell.item = item;
    cell.view.setHidden_(!item);
    if (item) {
      cell.image.setImage_(appImage(item));
      cell.name.setText_(item.title);
    }
  }
  if (cell.background !== background) {
    cell.background = background;
    cell.view.setBackgroundColor_(background);
  }
}

// Keep a fixed icon size. The selected rows divide the available width
// independently and share the same vertical space as the selection changes.
function layoutSlots(p,count) {
  if (p.layout && p.layout.frames.length === count) return;
  const first = count <= 5 ? count : Math.ceil(count/2);
  const frames = [];
  p.layout = null;
  for (let i=0; i<count; i++) {
    const second = i>=first;
    const column = second ? i-first : i, columns = second ? count-first : first;
    const row = count<=5 ? 0.5 : (second ? 1 : 0);
    const x = 12+p.sw*(5*(column+0.5)/columns-0.5);
    const rect = [x,85+p.sh*row,p.sw-4,p.sh-4];
    pointFrame(p.slots[i].view,rect);
    frames.push(rect);
  }
  p.layout = { first, frames };
}

function paintPicker(d, message) {
  const p = ui.picker;
  const selected = new Set(d.draft.map(item => item.bundle));
  const count = d.draft.length;
  layoutSlots(p,count);
  p.hint.setText_(message || (count ? count + "/" + Corner.maxFavorites + " · 拖动排序，轻点移除" :
    "轻点选择 1 到 " + Corner.maxFavorites + " 个应用"));
  alpha(p.save, count ? 1 : 0.35);
  for (let i=0; i<p.slots.length && d===editor; i++) {
    displayCell(p.slots[i], d.draft[i] || null, p.slot);
  }
  for (let i=0; i<p.cells.length && d===editor; i++) {
    const app = d.apps[d.page*16+i] || null;
    displayCell(p.cells[i], app, app && selected.has(app.bundle) ? p.accent : p.normal);
  }
  p.page.setText_((d.page+1) + " / " + d.pages);
  alpha(p.prev, d.page ? 1 : 0.3);
  alpha(p.next, d.page+1 < d.pages ? 1 : 0.3);
}

// Neighboring icons make room as the dragged icon crosses a slot. The draft
// changes only on release, so cancellation never needs to undo a partial sort.
function shiftedSlot(index, from, to) {
  if (from < index && index <= to) return index-1;
  if (to <= index && index < from) return index+1;
  return index;
}

function endReorder(d, apply) {
  const r = d.reorder;
  if (!r) return;
  const changed = apply && r.from !== r.to;
  if (changed) {
    const [item] = d.draft.splice(r.from,1);
    d.draft.splice(r.to,0,item);
  }
  const p = ui.picker;
  for (let i=Math.min(r.from,r.to); i<=Math.max(r.from,r.to); i++) {
    transform(p.slots[i].view,1);
    if (changed && d===editor) displayCell(p.slots[i],d.draft[i],p.slot);
  }
  d.reorder = null;
  if (editor === d) p.dragging = false;
}

function reorderPicker(key, recognizer, state) {
  const d = editor, p = ui.picker;
  if (!d || d.busy || !p) return;
  if (state === 1 && !d.reorder) {
    const from = Number(key.slice("reorder".length));
    if (!d.draft[from] || d.draft.length < 2) return;
    d.reorder = { key, from, to:from };
    p.dragging = true;
    p.panel.call("bringSubviewToFront:",p.slots[from].view);
  }
  const r = d.reorder;
  if (!r || r.key !== key || d !== editor) return;
  if (state > 3) return endReorder(d,false);
  const [dx,dy] = recognizer.call("translationInView:",p.panel);
  if (d !== editor || r !== d.reorder) return;
  const { first, frames } = p.layout;
  const [x,y] = frames[r.from];
  const across = ((x-12+dx)/p.sw+0.5)/5, down = (y-85+dy)/p.sh+0.5;
  const second = first<frames.length && down>=1;
  const columns = second ? frames.length-first : first;
  const inside = across>=0 && across<1 && down>=0 && down<2;
  const to = inside ? (second ? first : 0) + Math.floor(columns*across) : r.from;
  if (state !== 3) {
    transform(p.slots[r.from].view,1.1,dx,dy);
    if (d !== editor || r !== d.reorder) return;
  }
  if (to !== r.to) {
    const previous = r.to;
    r.to = to;
    for (let i=0; i<d.draft.length && d===editor && r===d.reorder; i++) {
      const next = shiftedSlot(i,r.from,to);
      if (next === shiftedSlot(i,r.from,previous)) continue;
      transform(p.slots[i].view,1,frames[next][0]-frames[i][0],frames[next][1]-frames[i][1]);
    }
  }
  if (state === 3 && d===editor && r===d.reorder) endReorder(d,true);
}

function closePicker() {
  if (!editor) return;
  editor = null;
  if (ui.picker) ui.picker.panel.setHidden_(true);
  alpha(ui.backdrop, 0);
}

function openPicker() {
  if (editor || drag || open || closing || landscape || isLocked || !on) return;
  const d = editor = { draft: ui.fixed.slice(), page: 0, busy: true };
  ui.haptic.impactOccurred();
  if (editor !== d) return;
  alpha(ui.backdrop, 1);
  // Finish the gesture callback first. Reuse the grid on subsequent opens.
  after(0.01, () => {
    if (d !== editor) return;
    try {
      if (!ui.picker) ui.picker = buildPicker();
      if (d !== editor) return;
      // A lock or Home callback can interrupt a transform in flight. Reset
      // interrupted drags here, after the last native view update has landed.
      if (ui.picker.dragging) {
        for (const slot of ui.picker.slots) transform(slot.view,1);
        ui.picker.dragging = false;
      }
      d.apps = installedApps();
      d.pages = Math.max(1, Math.ceil(d.apps.length/16));
      if (d !== editor) return;
      paintPicker(d, d.apps.length ? null : "未能读取应用，请取消后重试");
      if (d !== editor) return;
      ui.picker.panel.setHidden_(false);
      if (d !== editor) { ui.picker.panel.setHidden_(true); return; }
      d.busy = false;
    } catch (error) {
      log("CornerFloat editor error", String(error));
      if (d === editor) closePicker();
    }
  });
}

function pickerAction(key) {
  const d = editor;
  if (key === "outside" || key === "cancel") return closePicker();
  if (!d || d.busy || d.reorder) return;
  d.busy = true;
  try {
    if (key === "save") {
      if (!d.draft.length) return paintPicker(d, "请至少选择一个应用");
      const ids = d.draft.map(item => item.bundle);
      storeSelection({ manual: manualApps(), ids });
      closePicker();
      ui.appSetting = null;
      installFans();
      return;
    }
    const left = key === "prev" || key === "pageRight";
    if (left || key === "next" || key === "pageLeft") {
      d.page = clamp(d.page + (left ? -1 : 1), 0, d.pages-1);
    } else if (key === "clear") {
      d.draft = [];
    } else if (key.startsWith("slot")) {
      d.draft.splice(Number(key.slice(4)), 1);
    } else if (key.startsWith("pick")) {
      const app = d.apps[16*d.page + Number(key.slice(4))];
      if (!app) return;
      const index = d.draft.findIndex(a => a.bundle === app.bundle);
      if (index >= 0) d.draft.splice(index, 1);
      else if (d.draft.length < Corner.maxFavorites) d.draft.push(app);
      else return paintPicker(d, "已选满 " + Corner.maxFavorites + " 个，请先移除一个");
    } else return;
    if (d === editor) paintPicker(d);
  } finally { d.busy = false; }
}
