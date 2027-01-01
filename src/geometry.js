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

    // Keep a diagonal path to the two outermost icons even when starting
    // from the far corners of a wide or tall trigger.
    const reach = radius * Math.sin(14 * Math.PI / 180);
    const inset = (span, cross) => Math.min(Math.floor(span / 4), Math.floor(reach - 0.08 * (radius + cross) - 1));
    const origin = side + zw - inset(zw, zh);
    const x = left ? origin : width - origin;
    const dy = inset(zh, zw);
    // Flip only when a highlighted icon would enter the status area.
    const vertical = top + dy >= 56 + radius + size * 0.6 ? 1 : -1;
    const lowest = height - 34 - size * 0.6 + reach;
    const y = vertical > 0 ? Math.min(top + dy, Math.floor(lowest)) : top + zh - dy;
    const points = [];
    const step = count === 1 ? 0 : Math.min(24, 62 / (count - 1));
    for (let i = 0; i < count; i++) {
      const theta = (45 + ((count - 1) / 2 - i) * step) * Math.PI / 180;
      points.push([x + sign * radius * Math.cos(theta), y - vertical * radius * Math.sin(theta)]);
    }
    return { sign, vertical, x, y, radius, points, size, zone };
  }

  function inside(f, x, y) {
    const [a, b, w, h] = f.zone;
    return x >= a && x <= a + w && y >= b && y <= b + h;
  }

  // Require motion both inward and toward the fan. A near-vertical Home swipe
  // or a horizontal Back swipe should never open a window.
  function intent(f, dx, dy) {
    const u = dx * f.sign, v = -dy * f.vertical;
    if (u < -9 || v < -9) return -1;
    if (u * u + v * v < 12 * 12) return 0;
    if (u >= 2 && v >= 2 && Math.min(u, v) >= 0.08 * Math.max(u, v)) return 1;
    return Math.max(u, v) > 36 ? -1 : 0;
  }

  // A one-ring menu. Keep a small band of hysteresis between adjacent targets.
  function hit(f, x, y, previous = -1) {
    if (inside(f, x, y)) return -1;
    const u = (x - f.x) * f.sign, v = (f.y - y) * f.vertical, d = Math.hypot(u, v);
    if (u < 0 || v < 0 || d < f.radius - 43 || d > f.radius + 51) return -1;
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
    const hitWidth = gripWidth + 28;
    return { x: clamp(cx, 8, w - width - 8), y: clamp(cy, 52, h - height - 36),
      width, height, body, scale, gripWidth, gripHeight: 5, gripInset: 8, hitWidth, hitHeight: 22 };
  }

  function pillAction(dx, dy, velocityY = 0) {
    const distance = Math.abs(dy);
    if (distance < 14 || distance < Math.abs(dx) * 1.2) return "cancel";
    if (distance < 44 && !(Math.sign(dy) * velocityY >= 550)) return "cancel";
    return dy < 0 ? "close" : "full";
  }

  function pillFeedback(dy) {
    const amount = Math.min(Math.abs(dy), 150);
    const k = amount / (amount + 74);
    return dy < 0 ? { scale: 1 - k * 0.18, offsetY: -amount * 0.6 }
                  : { scale: 1 + k * 0.2, offsetY: amount * 0.32 };
  }

  return { apps, fan, inside, intent, hit, card, pillAction, pillFeedback };
})();
