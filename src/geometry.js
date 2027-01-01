// SPDX-License-Identifier: GPL-3.0-only
// Shared point geometry for UIKit and the offline preview. All units are points.
const Corner = (() => {
  const apps = [
    ["messages", "信息", "com.apple.MobileSMS"],
    ["notes", "备忘录", "com.apple.mobilenotes"],
    ["calendar", "日历", "com.apple.mobilecal"],
    ["clock", "时钟", "com.apple.mobiletimer"],
    ["calculator", "计算器", "com.apple.calculator"]
  ].map(([id, title, bundle]) => ({ id, title, bundle }));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // Mirrors on the two sides. The controls use points measured from the
  // bottom edge of the phone to the bottom edge of the trigger.
  function setting(input, fallback, min, max) {
    if ((typeof input !== "number" && typeof input !== "string") || String(input).trim() === "") return fallback;
    const n = Number(input);
    return Number.isFinite(n) ? clamp(Math.round(n), min, max) : fallback;
  }

  // The very smallest zones can otherwise be entirely inside a rounded corner.
  function cornerClearance(radius, distance) {
    const along = Math.max(0, radius - distance);
    return radius - Math.sqrt(Math.max(0, (radius - 2) ** 2 - along ** 2));
  }

  function fan(width, height, left, count = apps.length, compact = false, settings = {}) {
    const sign = left ? 1 : -1;
    const zw = compact ? clamp(Math.round(width * 0.20), 64, 88)
                       : setting(settings.width, 88, 16, Math.min(120, Math.floor(width / 2) - 40));
    const zh = compact ? 30 : setting(settings.height, 64, 20, 160);
    const corner = Math.min(62, Math.round(width * 0.14));
    const minimum = Math.max(0, Math.ceil(cornerClearance(corner, zw / 2) - zh / 2));
    const bottom = compact ? 6 : Math.max(minimum, setting(settings.bottom, 12, 0, Math.min(800, height - zh - 56)));
    const top = height - bottom - zh;
    const zone = [left ? 0 : width - zw, top, zw, zh];
    const radius = clamp(Math.min(width * 0.43, height * 0.29), 138, 180);
    const size = Math.min(44, Math.floor(radius * 0.241));

    // The fan turns toward the middle as the handle rises. Keep the active
    // icon and its shadow clear of both the status area and the Home indicator.
    const rad = Math.PI / 180;
    const reach = radius * Math.sin(14 * rad);
    const inset = Math.min(Math.floor(zw / 4), Math.floor(reach - 0.08 * (radius + zh) - 1));
    const x = left ? zw - inset : width - zw + inset;
    const margin = size * 0.6 + 1, anchor = top + zh / 2;
    const y = clamp(anchor, 56 + margin - radius * Math.sin(8 * rad),
                            height - 34 - margin + radius * Math.sin(8 * rad));
    const vertical = anchor >= height / 2 ? 1 : -1;
    const room = vertical > 0 ? height - 34 - y : y - 56;
    const limit = Math.asin(clamp((margin - room) / radius, -1, 1)) / rad;
    const low = Math.max(limit, -9.5 * (count - 1));
    const step = count > 1 ? Math.min(19, (76 - low) / (count - 1)) : 0;
    const points = [];
    for (let i = 0; i < count; i++) {
      const angle = (low + (count - 1 - i) * step) * rad;
      points.push([x + sign * radius * Math.cos(angle), y - vertical * radius * Math.sin(angle)]);
    }
    const tilt = (low + (count - 1) * step / 2) * rad;
    const label = [x + sign * radius * 0.39, clamp(y - vertical * radius * 0.44 * Math.sin(tilt), 74, height - 54)];
    // The farthest start in a tall zone has the steepest path back to the last icon.
    const last = points[count - 1];
    const reverse = Math.max(0.30, ((last[1] - anchor) * vertical + zh / 2) / (Math.abs(last[0] - x) - inset) + 0.02);
    return { sign, vertical, x, y, radius, points, size, zone, label, low, step, reverse, corner, bottom };
  }

  // Position within the right trigger. The mark never receives touches.
  function indicator(f) {
    const [, , w, h] = f.zone;
    // Follow the full height with two points of padding at either end.
    // Trim the bottom near the glass curve to keep the mark on screen.
    const clearance = cornerClearance(f.corner, Math.min(22, w - 5));
    const pad = clamp(Math.ceil(clearance) - f.bottom, 2, h / 2);
    const gap = clamp(Math.ceil(cornerClearance(f.corner, f.bottom + pad)), 3, w - 5);
    return [w - gap - 3, 2, 3, h - 2 - pad];
  }

  // An elastic pull travels at most 12 pt. Only the mark moves.
  function pull(dx) {
    const t = 1 - (1 - clamp(-dx / 72, 0, 1)) ** 3;
    return [1 + 0.32 * t, 0, 0, 1 - 0.18 * t, t ? -12 * t : 0, 0];
  }
  const opacity = value => setting(value, 40, 0, 100) / 100;

  function inside(f, x, y) {
    const [a, b, w, h] = f.zone;
    return x >= a && x <= a + w && y >= b && y <= b + h;
  }

  // Horizontal pulls work on either edge. Allow a little vertical drift
  // toward the nearer edge, and more when the arc spans both directions.
  function intent(f, dx, dy) {
    const u = dx * f.sign, v = -dy * f.vertical;
    if (u < -9) return -1;
    if (u * u + v * v < 12 * 12) return 0;
    if (u >= 2 && u >= 0.08 * Math.abs(v) && v >= -Math.max(8, u * f.reverse)) return 1;
    return Math.max(u, Math.abs(v)) > 30 ? -1 : 0;
  }

  // A one-ring menu. Keep a small band of hysteresis between adjacent targets.
  function hit(f, x, y, previous = -1) {
    if (inside(f, x, y)) return -1;
    const u = (x - f.x) * f.sign, v = (f.y - y) * f.vertical, d = Math.hypot(u, v);
    if (u < 0 || d < f.radius - 43 || d > f.radius + 51) return -1;
    let result = -1, best = 1e6;
    for (let i = 0; i < f.points.length; i++) {
      const p = f.points[i], distance = Math.hypot(p[0] - x, p[1] - y);
      const score = distance - (i === previous ? 5 : 0);
      if (score < best && distance < 46) { result = i; best = score; }
    }
    return result;
  }

  function card(w, h, x, y, requested) {
    const initial = Math.min(0.68, 350 / w, (h - 132) / h);
    const scale = clamp(Number.isFinite(requested) ? requested : initial,
      Math.max(0.42, 160 / w), Math.min(0.88, 1 - 104 / h));
    const width = scale * w, body = scale * h, height = body;
    const cx = x == null ? (w - width) / 2 : x;
    const cy = y == null ? (h - body) / 2 : y;
    return { x: clamp(cx, 8, w - width - 8), y: clamp(cy, 52, h - height - 36),
      width, height, body, scale };
  }

  // Translation is measured in screen points from the start of the pan.
  // Blend the two axis estimates so sideways and vertical pulls both work.
  function resize(w, h, start, left, dx, dy) {
    const travel = Math.abs(dx) + Math.abs(dy);
    if (!Number.isFinite(travel) || !travel) return start;
    const horizontal = (left ? -dx : dx) / w, vertical = dy / h;
    const delta = (horizontal * Math.abs(dx) + vertical * Math.abs(dy)) / travel;
    const anchorX = left ? start.x + start.width : start.x;
    const max = Math.min(((left ? anchorX : w - anchorX) - 8) / w, (h - start.y - 36) / h);
    const size = card(w, h, undefined, undefined, Math.min(max, start.scale + delta));
    size.x = left ? anchorX - size.width : anchorX;
    size.y = start.y;
    return size;
  }

  // Shrink the touch area vertically with small apps so that controls just
  // above their bottom safe area stay within reach.
  const resizeHeight = frame => Math.min(30, 42 * frame.scale);

  return { apps, fan, indicator, pull, opacity, inside, intent, hit, card, resize, resizeHeight };
})();
