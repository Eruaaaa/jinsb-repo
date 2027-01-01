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

  function fan(width, height, left, count = apps.length, compact = false, settings = {}) {
    const sign = left ? 1 : -1;
    const side = 8;
    const zw = compact ? clamp(Math.round(width * 0.20), 64, 88)
                       : setting(settings.width, 88, 16, Math.min(120, Math.floor(width / 2) - 40));
    const zh = compact ? 30 : setting(settings.height, 64, 20, 160);
    const bottom = compact ? 6 : setting(settings.bottom, 12, 0, Math.min(800, height - zh - 56));
    const top = height - bottom - zh;
    const zone = [left ? side : width - side - zw, top, zw, zh];
    const radius = clamp(Math.min(width * 0.43, height * 0.29), 138, 180);
    const size = Math.min(44, Math.floor(radius * 0.241));

    // The fan turns toward the middle as the handle rises. Keep the active
    // icon and its shadow clear of both the status area and the Home indicator.
    const rad = Math.PI / 180;
    const reach = radius * Math.sin(14 * rad);
    const inset = Math.min(Math.floor(zw / 4), Math.floor(reach - 0.08 * (radius + zh) - 1));
    const x = left ? side + zw - inset : width - side - zw + inset;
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
    return { sign, vertical, x, y, radius, points, size, zone, label, low, step, reverse };
  }

  // Position within the right trigger. The mark never receives touches.
  function indicator(f) {
    const [, , w, h] = f.zone, length = Math.min(24, h - 6);
    return [w - 6, (h - length) / 2, 3, length];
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

  function card(w, h, x, y) {
    const scale = Math.min(0.68, 350 / w, (h - 132) / h);
    const width = scale * w, body = scale * h, height = body;
    const cx = x == null ? (w - width) / 2 : x;
    const cy = y == null ? (h - body) / 2 : y;
    const gripWidth = Math.round(clamp(width * 0.36, 82, 116));
    const hitWidth = gripWidth + 64;
    return { x: clamp(cx, 8, w - width - 8), y: clamp(cy, 52, h - height - 36),
      width, height, body, scale, gripWidth, gripHeight: 5, gripInset: 8, hitWidth, hitHeight: 44, hitOutside: 14 };
  }

  function pillAction(dx, dy, velocityY = 0) {
    const distance = Math.abs(dy);
    if (distance < 14 || distance < Math.abs(dx) * 1.2) return "cancel";
    if (distance < 44 && !(Math.sign(dy) * velocityY >= 550)) return "cancel";
    return dy < 0 ? "close" : "full";
  }

  function pillFeedback(dy) {
    if (dy < 0) {
      const distance = -dy;
      return { scale: 1 - 0.88 * distance / (distance + 245), offsetY: 0 };
    }
    const amount = Math.min(dy, 150);
    return { scale: 1 + 0.2 * amount / (amount + 74), offsetY: amount * 0.32 };
  }

  return { apps, fan, indicator, opacity, inside, intent, hit, card, pillAction, pillFeedback };
})();
