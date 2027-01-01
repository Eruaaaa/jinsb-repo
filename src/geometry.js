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

  function fan(width, height, left, count = apps.length, compact = false) {
    const sign = left ? 1 : -1;
    // Give the thumb room above the rounded corner. Stay away from the
    // bottom centre, which belongs to the system Home gesture.
    const zw = clamp(Math.round(width * 0.20), 64, 88);
    const zh = compact ? 30 : clamp(Math.round(height * 0.067), 40, 64);
    const side = 8, bottom = compact ? 6 : 12;
    const zone = [left ? side : width - side - zw, height - bottom - zh, zw, zh];
    // Move the fan inward too. Even from the inner edge of the hot area
    // the two outer icons must still lie along inward, upward rays.
    const origin = side + Math.round(zw * 0.75);
    const x = left ? origin : width - origin, y = height - bottom - Math.round(zh * 0.75);
    const radius = clamp(Math.min(width * 0.43, height * 0.29), 138, 180);
    const size = Math.min(44, Math.floor(radius * 0.241));
    const points = [];
    const step = count === 1 ? 0 : Math.min(24, 62 / (count - 1));
    for (let i = 0; i < count; i++) {
      const theta = (45 + ((count - 1) / 2 - i) * step) * Math.PI / 180;
      points.push([x + sign * radius * Math.cos(theta), y - radius * Math.sin(theta)]);
    }
    return { sign, x, y, radius, points, size, zone };
  }

  function inside(f, x, y) {
    const [a, b, w, h] = f.zone;
    return x >= a && x <= a + w && y >= b && y <= b + h;
  }

  // Require both an inward and an upward component. A near-vertical Home swipe
  // or a horizontal Back swipe should never open a window.
  function intent(f, dx, dy) {
    const u = dx * f.sign, v = -dy;
    if (u < -9 || v < -9) return -1;
    if (u * u + v * v < 12 * 12) return 0;
    if (u >= 2 && v >= 2 && Math.min(u, v) >= 0.08 * Math.max(u, v)) return 1;
    return Math.max(u, v) > 36 ? -1 : 0;
  }

  // A one-ring menu. Keep a small band of hysteresis between adjacent targets.
  function hit(f, x, y, previous = -1) {
    const u = (x - f.x) * f.sign, v = f.y - y, d = Math.hypot(u, v);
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
    const bar = 26, scale = Math.min(0.68, 350 / w, (h - 132) / h);
    const width = scale * w, body = scale * h, height = bar + body;
    const cx = x == null ? (w - width) / 2 : x;
    const cy = y == null ? (h - body) / 2 : y;
    const gripWidth = Math.round(clamp(width * 0.36, 82, 116));
    const hitWidth = Math.min(158, width - 20);
    return { x: clamp(cx, 8, w - width - 8), y: clamp(cy, 52, h - height - 36),
      width, height, bar, body, scale, gripWidth, hitWidth, hitHeight: 44 };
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
