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

  function fan(width, height, left, count = apps.length, compact = false, settings = {}, outerCount = 0) {
    const sign = left ? 1 : -1;
    const zw = compact ? clamp(Math.round(width * 0.20), 64, 88)
                       : setting(settings.width, 88, 16, Math.min(120, Math.floor(width / 2) - 40));
    const zh = compact ? 30 : setting(settings.height, 64, 20, 160);
    const corner = Math.min(62, Math.round(width * 0.14));
    const minimum = Math.max(0, Math.ceil(cornerClearance(corner, zw / 2) - zh / 2));
    const bottom = compact ? 6 : Math.max(minimum, setting(settings.bottom, 12, 0, Math.min(800, height - zh - 56)));
    const top = height - bottom - zh;
    const zone = [left ? 0 : width - zw, top, zw, zh];
    let radius = clamp(Math.min(width * 0.43, height * 0.29), 138, 180);
    let ratio = 0.241;

    // The fan turns toward the middle as the handle rises. Keep the active
    // icon and its shadow clear of both the status area and the Home indicator.
    const rad = Math.PI / 180;
    const reach = radius * Math.sin(14 * rad);
    let inset = Math.min(Math.floor(zw / 4), Math.floor(reach - 0.08 * (radius + zh) - 1));
    const gapRatio = count > 5 ? 1.55 : 1.5;
    const minGap = 47;
    let span = 76, edgeAngle = 8;
    if (count > 5) {
      // Widen the arc and shift its centre away from the nearest screen end.
      // The first icon stays within 74 degrees of a horizontal pull.
      span = 75 + 5 * (count - 5) + Math.max(0, (380 - width) / 5);
      const innerStep = span / (count - 1);
      edgeAngle = 74 - span;
      // Leave a full icon diagonal between centres. Fit a possible outer
      // ring even when there are no recent apps, so favourites never shift.
      ratio = 2 * Math.sin(innerStep * rad / 2) / Math.SQRT2;
      const room = Math.min(width - zw + inset, height / 2 - 56) - 2;
      radius = Math.floor(Math.min(radius * (1 + (count - 5) / 15),
        room / (1 + (gapRatio + 0.6) * ratio), (room - minGap) / (1 + 0.6 * ratio)));
    }
    const distance = setting(settings.distance, 100, 60, 130);
    // The distance slider moves targets, keeping the original icon size and
    // chord (centre-to-centre spacing) for this screen and number of apps.
    const baseRadius = radius, size = Math.floor(baseRadius * ratio);
    const margin = size * 0.6 + 1, anchor = top + zh / 2;
    const gap = Math.max(minGap, Math.round(size * gapRatio));
    if (distance < 100) {
      // One to five favourites share the same arc, including its midpoint.
      // A full row can only wrap so far before the end icons hit the edge.
      const steps = Math.max(4, count - 1);
      if (count <= 5) {
        // At the top and bottom the original arc can be clipped to 68°.
        // Start from its actual span so moving below 100% is continuous.
        const room = Math.min(height - 34 - anchor, anchor - 56);
        const low = Math.asin(clamp((margin - room) / baseRadius, -1, 1)) / rad;
        span = Math.min(span, 76 - Math.min(8, low));
      }
      const halfChord = baseRadius * Math.sin(span * rad / (2 * steps));
      const minimum = Math.max(108, halfChord / Math.sin(70 * rad / steps));
      const closest = Math.min(baseRadius, Math.max(baseRadius * 0.6, minimum));
      radius = baseRadius - (baseRadius - closest) * (100 - distance) / 40;
      span = 2 * steps * Math.asin(halfChord / radius) / rad;
      edgeAngle = (count > 5 ? 74 : 76) - span;
    } else if (distance > 100) {
      // Keep normal icon sizes and reserve the outer ring even with no recents.
      // Leave 10 pt for shadow inside the 360 pt menu plate.
      const room = Math.min(width - zw + inset, height / 2 - 56, 350);
      radius = Math.max(radius, Math.min(radius * distance / 100, room - margin - gap));
    }
    const offset = margin - radius * Math.sin(edgeAngle * rad);
    const y = clamp(anchor, 56 + offset, height - 34 - offset);
    const vertical = anchor >= height / 2 ? 1 : -1;
    let slope = 0.08;
    if (distance < 100) {
      // A shorter arc still has to accept a diagonal pull from the
      // innermost corner of the trigger to its steepest icon.
      const rise = radius + Math.abs(anchor - y) + zh / 2;
      const reach = radius * Math.sin(14 * rad) - 1;
      slope = clamp((reach - inset) / rise, 0.055, slope);
      inset = Math.min(inset, reach - slope * rise);
    }
    const x = left ? zw - inset : width - zw + inset;
    const room = vertical > 0 ? height - 34 - y : y - 56;
    // Keep favourites in the same places regardless of which recent apps
    // are available. Each ring has its own limit near the top and bottom.
    const outerRadius = outerCount ? Math.min(radius + gap, width - (zw - inset) - margin) : radius;
    const points = [];
    let reverse = 0.30;
    function ring(r, n, arc, centre = 0) {
      const limit = Math.asin(clamp((margin - room) / r, -1, 1)) / rad;
      // Divide the available arc evenly, including both endpoints.
      const start = Math.max(limit, centre - arc / 2);
      const end = Math.min(76, start + arc);
      const low = n === 1 ? (start + end) / 2 : start;
      const step = n === 1 ? 0 : (end - start) / (n - 1);
      for (let i = 0; i < n; i++) {
        const angle = (low + (n - 1 - i) * step) * rad;
        points.push([x + sign * r * Math.cos(angle), y - vertical * r * Math.sin(angle)]);
      }
      // Accept a drag from the far corner of a tall hot area back to the
      // lowest icon on either arc, even if the arcs have different counts.
      const last = points[points.length - 1];
      const rise = (last[1] - anchor) * vertical + zh / 2;
      reverse = Math.max(reverse, rise / (Math.abs(last[0] - x) - inset) + 0.02);
      return { low, step, start, end };
    }
    const inner = ring(radius, count, span), { low, step } = inner;
    let outer = null;
    if (outerCount) {
      // Keep a straight pull within reach of recent apps when the centre
      // was raised or lowered to make space for a longer favourites arc.
      const centre = count > 5 || distance < 100
        ? Math.asin(clamp((y - anchor) * vertical / outerRadius, -1, 1)) / rad : 0;
      const halfChord = Math.min(count > 5 ? 33 : 44, (baseRadius + gap) * Math.sin(9.5 * rad));
      const pitch = distance < 100 ? 2 * Math.asin(halfChord / outerRadius) / rad
        : Math.min(19, 2 * Math.asin((count > 5 ? 33 : 44) / outerRadius) / rad);
      outer = ring(outerRadius, outerCount, pitch * (outerCount - 1), centre);
    }
    const tilt = (low + (count - 1) * step / 2) * rad;
    const label = [x + sign * radius * (count < 5 ? 0.36 : 0.39),
      clamp(y - vertical * radius * 0.44 * Math.sin(tilt), 74, height - 54)];
    let labelWidth = 92;
    if (distance < 100) {
      // Keep the name inside the inner arc, clear of the enlarged selection.
      const clearance = offset => Math.sqrt(Math.max(0, radius ** 2 - (offset + margin) ** 2)) - margin;
      labelWidth = Math.min(92, Math.floor(zw - inset + clearance(14) - 2));
      const half = labelWidth / 2;
      const roomX = clearance(Math.abs(label[1] - y) + 14) - half;
      const along = Math.max(half + 2 - (zw - inset), Math.min(roomX, Math.abs(label[0] - x)));
      label[0] = x + sign * along;
      const roomY = Math.max(0, clearance(along + half) - 14);
      label[1] = clamp(label[1], y - roomY, y + roomY);
    }
    // A very low start can run just below the last icon's safe-area margin.
    const hitRadius = Math.max(46, anchor - (height - 34 - margin) + 1);
    // Project the inner ring onto a level drag from the trigger. A low
    // start can be below the entire arc after it has opened up.
    const crossing = distance < 100 && count < 5
      ? Math.sqrt(Math.max((radius * 0.47) ** 2, radius ** 2 - (anchor - y) ** 2)) : null;
    return { sign, vertical, x, y, radius, outerRadius, count, points, size, zone, label, labelWidth,
      low, step, reverse, corner, bottom, hitRadius, crossing, slope, inner, outer };
  }

  // Position within the right trigger. The mark never receives touches.
  function indicator(f) {
    const [, , w, h] = f.zone;
    // Follow the full height with two points of padding at either end.
    // Trim the bottom near the glass curve to keep the mark on screen.
    const clearance = cornerClearance(f.corner, Math.min(22, w - 5));
    const pad = clamp(Math.ceil(clearance) - f.bottom, 2, h / 2);
    const gap = clamp(Math.ceil(cornerClearance(f.corner, f.bottom + pad)), 11, w - 5);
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
    if (u >= 2 && u >= f.slope * Math.abs(v) && v >= -Math.max(8, u * f.reverse)) return 1;
    return Math.max(u, Math.abs(v)) > 30 ? -1 : 0;
  }

  // Direct taps in the preview and the scripted demo have no drag history.
  function hit(f, x, y, previous = -1) {
    if (inside(f, x, y)) return -1;
    const u = (x - f.x) * f.sign, v = (f.y - y) * f.vertical, d = Math.hypot(u, v);
    if (u < 0 || d < f.radius - 43 || d > f.outerRadius + 51) return -1;
    // A horizontal pull can cross a large angular gap between two favourites.
    // Only assist near the middle of the trigger and right on the inner arc.
    const straight = f.count < 5 && Math.abs(f.crossing == null ? d - f.radius : u - f.crossing) <= 18 &&
      Math.abs(y - f.zone[1] - f.zone[3] / 2) <= 12;
    let result = -1, best = 1e6;
    const count = straight ? f.count : f.points.length;
    for (let i = 0; i < count; i++) {
      const p = f.points[i], distance = Math.hypot(p[0] - x, p[1] - y);
      const score = distance - (i === previous ? 5 : 0);
      if (score < best && (straight || distance < f.hitRadius)) { result = i; best = score; }
    }
    return result;
  }

  // Each drag owns its short sample history. No timers or extra native views.
  function beginSelection(f, x, y, time) {
    return { f, x, y, active: -1, samples: [{ x, y, time }], peak: 0 };
  }

  // Only speed along the pull can extend a short flick. A sideways correction
  // or reversal must not carry the finger on into a different application.
  function flickStrength(s, x, y, time, travel, velocity) {
    const history = s.samples;
    const oldest = history[0];
    const dt = time - oldest.time;
    const along = (vx, vy) => {
      const forward = (vx * (x - s.x) + vy * (y - s.y)) / travel;
      return forward >= 0.8 * Math.hypot(vx, vy) ? forward : 0;
    };
    let speed = 0;
    if (dt >= 8 && dt <= 120) {
      speed = along(1000 * (x - oldest.x) / dt, 1000 * (y - oldest.y) / dt);
    }
    if (velocity) speed = Math.max(speed, along(velocity[0], velocity[1]));
    if (s.peak - travel > 12) return 0;
    return clamp((speed - 450) / 600, 0, 1);
  }

  // Boundaries bisect the angles between neighbours, including large gaps
  // in sparse rings. Keep a small margin on the current side of a boundary.
  function sector(f, outer, u, v, previous, straight) {
    const arc = outer ? f.outer : f.inner;
    const offset = outer ? f.count : 0, n = outer ? f.points.length - offset : f.count;
    const radius = outer ? f.outerRadius : f.radius;
    const angle = Math.atan2(v, u) * 180 / Math.PI;
    const pad = Math.max(12, Math.atan2(f.hitRadius, radius) * 180 / Math.PI);
    if (!straight && (angle < arc.start - pad || angle > arc.end + pad)) return -1;
    if (n === 1) return offset;
    const slot = (arc.end - angle) / arc.step;
    const last = previous - offset;
    if (last >= 0 && last < n && Math.abs(slot - last) <= 0.5 + 5 / (radius * arc.step * Math.PI / 180)) {
      return previous;
    }
    return offset + clamp(Math.round(slot), 0, n - 1);
  }

  function choose(s, x, y, time, velocity, travel) {
    const f = s.f, dx = x - s.x, dy = y - s.y;
    // A level pull along the Home indicator can start beyond the radius
    // of the inner ring. Compare it with the nearest drawable row.
    const level = Math.abs(y - f.zone[1] - f.zone[3] / 2) <= 12;
    const margin = f.size * 0.6 + 1;
    const row = level && Math.abs(dy) <= 15 ? clamp(y, 56 + margin, f.zone[1] + f.zone[3] + f.bottom - 34 - margin) : y;
    const u = (x - f.x) * f.sign, v = (f.y - row) * f.vertical;
    const d = Math.hypot(u, v);
    if (d > f.outerRadius + 51) return -1;
    // Only real travel can enter recents. Coming back in has a separate
    // threshold so a resting thumb cannot bounce between the two rings.
    const split = s.active >= f.count ? 0.48 : 0.68;
    const outer = f.outer && d >= f.radius + (f.outerRadius - f.radius) * split;
    const straight = level && f.count < 5 &&
      Math.abs(f.crossing == null ? d - f.radius : u - f.crossing) <= 18;

    // Very low touches can start outside the inner circle and cross it
    // twice. A point on an actual icon takes precedence over extrapolation.
    const direct = sector(f, !!outer, u, v, s.active, !outer && straight);
    const target = f.points[direct];
    if (target && Math.hypot(x - target[0], y - target[1]) <= f.size * 0.2) return direct;

    // When the arc has moved up to fit the bottom edge, measuring direction
    // from its centre can miss a favourite by several slots. Project the
    // actual stroke onto the inner ring, even within the normal snap range.
    const fast = flickStrength(s, x, y, time, travel, velocity);
    const nx = row === y ? dx / travel : f.sign, ny = row === y ? dy / travel : 0;
    const along = nx * (x - f.x) + ny * (row - f.y);
    const radicand = f.radius ** 2 - d ** 2 + along ** 2;
    if (fast && radicand >= 0 && (d < f.radius || along < 0)) {
      const remaining = Math.sqrt(radicand) - along;
      const allowance = Math.min(140, (travel + remaining) * 0.45);
      if (remaining > 43 + fast * (Math.max(43, allowance) - 43)) return -1;
      const shift = remaining * Math.min(1, fast * 2);
      return sector(f, false, u + nx * f.sign * shift,
        v - ny * f.vertical * shift, s.active, level && f.count < 5);
    }
    if (u < 0 || d < f.radius - 43) return -1;
    return direct;
  }

  function select(s, x, y, time, ending = false, velocity = null) {
    const f = s.f, travel = Math.hypot(x - s.x, y - s.y);
    const history = s.samples;
    const cancel = inside(f, x, y) || (x - s.x) * f.sign < 2 ||
      travel < clamp(f.radius * 0.22, 32, 48);
    while (history.length > 1 && time - history[0].time > 80) history.shift();
    let index = cancel ? -1 : choose(s, x, y, time, velocity, travel);
    // Only lock a small wobble near the last deliberate highlight. Extra
    // pointer moves during lift-off do not restart the 80 ms grace period.
    const last = s.confirmed;
    if (!cancel && last && index !== last.index && time - last.time <= 80 &&
        Math.hypot(x - last.x, y - last.y) <= (ending ? 14 : 12) &&
        (!f.points[index] || Math.hypot(f.points[index][0] - x, f.points[index][1] - y) > f.size * 0.42)) {
      index = last.index;
    } else {
      s.confirmed = index < 0 ? null : { x, y, time, index };
    }
    s.peak = Math.max(s.peak, travel);
    if (history.length >= 16) history.shift();
    history.push({ x, y, time });
    s.active = index;
    return index;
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
    // The opposite edge moves by the same amount around the screen centre.
    return card(w, h, undefined, undefined, start.scale + 2 * delta);
  }

  // Shrink the touch area vertically with small apps so that controls just
  // above their bottom safe area stay within reach.
  const resizeHeight = frame => Math.min(30, 42 * frame.scale);

  // The corner is drawn on the card, but the pan starts in a separate
  // screen-space target so the portion outside the rounded corner is usable.
  function resizeHandle(frame) {
    const right = frame.x + frame.width, bottom = frame.y + frame.height;
    const inside = resizeHeight(frame), outside = Math.min(28, frame.x - 2);
    const scale = frame.scale / 0.68, corner = 23 * scale;
    return {
      hit: [right - 32, bottom - inside, 32 + outside, inside + 28],
      arc: [right - corner, bottom - corner, corner + 7 * scale],
      stroke: 4 * scale, start: 18, end: 72, corner
    };
  }

  // Both frames are in screen coordinates. All touchable space is below
  // the card, leaving its two corners and the app content unobstructed.
  function grip(frame) {
    const center = frame.x + frame.width / 2, bottom = frame.y + frame.height;
    const width = Math.round(clamp(frame.width * 0.34, 74, 112));
    const touch = Math.min(frame.width, width + 56);
    const height = Math.min(42, Math.max(30, frame.y - 18));
    return { hit: [center-touch/2, bottom, touch, height],
      bar: [center-width/2, bottom+12, width, 5] };
  }

  function pillAction(dx, dy, velocityY = 0, frame = null) {
    const distance = Math.abs(dy);
    if (distance < 14 || distance < Math.abs(dx) * 1.2) return "cancel";
    // At maximum size there may be fewer than 44 points below the bar.
    const threshold = dy > 0 && frame ? clamp(Math.floor(frame.y - 36), 16, 44) : 44;
    if (distance < threshold && !(Math.sign(dy) * velocityY >= 550)) return "cancel";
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

  return { apps, maxFavorites: 10, fan, indicator, pull, opacity, inside, intent, hit, beginSelection, select, card, resize, resizeHeight, resizeHandle,
    grip, pillAction, pillFeedback };
})();
