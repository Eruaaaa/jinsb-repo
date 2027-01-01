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

  function fan(width, height, left, count = apps.length) {
    const sign = left ? 1 : -1;
    const x = left ? 27 : width - 27, y = height - 28;
    const radius = clamp(Math.min(width * 0.47, height * 0.29), 138, 188);
    const size = Math.min(44, Math.floor(radius * 0.264));
    const zone = [left ? 0 : width - 50, height - 47, 50, 42];
    const points = [];
    const step = count === 1 ? 0 : Math.min(24, 66 / (count - 1));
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
    if (u * u + v * v < 17 * 17) return 0;
    if (u > 2 && v > 2 && Math.min(u, v) >= 0.09 * Math.max(u, v)) return 1;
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
    const bar = 40, scale = Math.min(0.68, 350 / w, (h - 154) / h);
    const width = scale * w, body = scale * h, height = bar + body;
    const cx = x == null ? (w - width) / 2 : x;
    const cy = y == null ? (h - body) / 2 - bar : y;
    return { x: clamp(cx, 8, w - width - 8), y: clamp(cy, 52, h - height - 36),
      width, height, bar, body, scale };
  }
  return { apps, fan, inside, intent, hit, card };
})();
