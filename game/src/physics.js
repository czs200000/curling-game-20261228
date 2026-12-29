// Stone physics: ice friction, rotational curl, sweeping and collisions.
// A stone is { x, y, vx, vy, team, spin, angle, moving, dead, fade }.

import { SHEET, STONE_RADIUS, PHYSICS } from "./config.js";

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 0, // -1 curls one way, +1 the other, set at release
    angle: Math.random() * Math.PI * 2,
    moving: false,
    dead: false, // out of play, fading away
    fade: 1,
    touched: false, // has this delivery made contact?
  };
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y - SHEET.centerY);
}

export function isInHouse(stone) {
  return distanceToButton(stone) <= SHEET.houseRings[0] + STONE_RADIUS * 0.35;
}

export function isGuard(stone) {
  // Between the far hog line and the tee, outside the house.
  return (
    !stone.dead &&
    stone.x > SHEET.hogX &&
    stone.x < SHEET.teeX &&
    !isInHouse(stone)
  );
}

function applyIce(stone, dt, sweeping) {
  const speed = stoneSpeed(stone);
  if (speed <= 0) return;
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;

  // Curl: rotation drags the stone sideways, gently at speed and with
  // real bite as it slows — the late bend every skip plans around.
  const bite = Math.max(0, 1 - speed / PHYSICS.curlRampSpeed);
  let curl = PHYSICS.curlAccel * (0.25 + 0.95 * bite) * stone.spin;
  if (sweeping) curl *= 1 - PHYSICS.sweepCurlCut;
  stone.vx += -uy * curl * dt;
  stone.vy += ux * curl * dt;

  // Friction opposes travel. Sweeping warms a film of water under the
  // running band, so the stone runs farther and straighter.
  let drag = PHYSICS.friction;
  if (sweeping) drag *= 1 - PHYSICS.sweepFrictionCut;
  const next = Math.max(0, speed - drag * dt);
  if (next <= PHYSICS.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
  } else {
    const scale = next / speed;
    stone.vx *= scale;
    stone.vy *= scale;
  }
  stone.angle += stone.spin * dt * (0.6 + speed / 260);
}

function collidePair(a, b, events) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minDist = STONE_RADIUS * 2;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist || distSq === 0) return;
  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;

  // Separate the overlap so stones never sit inside each other.
  const push = (minDist - dist) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;

  // Equal granite masses: exchange the normal component of velocity,
  // keeping a whisper of loss so a takeout still feels heavy.
  const relNormal = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (relNormal >= 0) return;
  const impulse = (-(1 + PHYSICS.restitution) * relNormal) / 2;
  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;
  a.moving = stoneSpeed(a) > PHYSICS.stopSpeed;
  b.moving = stoneSpeed(b) > PHYSICS.stopSpeed;
  a.touched = true;
  b.touched = true;
  events.push({ type: "clack", x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, power: Math.min(1, -relNormal / 320) });
}

function checkBoundaries(stone, events) {
  if (stone.dead) return;
  const outSide = stone.y < SHEET.top + 6 || stone.y > SHEET.bottom - 6;
  const outBack = stone.x - STONE_RADIUS > SHEET.backX + 26;
  const outFront = stone.x < SHEET.left - 30;
  if (outSide || outBack || outFront) {
    stone.dead = true;
    stone.moving = false;
    events.push({ type: "out", stone });
  }
}

// Advance every stone. `sweeping` applies to the delivered stone only.
// Returns collision / out-of-play events for sound and commentary.
export function stepPhysics(stones, delivered, dt, sweeping) {
  const events = [];
  const subSteps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / subSteps;
  for (let s = 0; s < subSteps; s++) {
    for (const stone of stones) {
      if (stone.dead || !stone.moving) continue;
      applyIce(stone, h, sweeping && stone === delivered);
      stone.x += stone.vx * h;
      stone.y += stone.vy * h;
    }
    for (let i = 0; i < stones.length; i++) {
      for (let j = i + 1; j < stones.length; j++) {
        const a = stones[i];
        const b = stones[j];
        if (a.dead || b.dead) continue;
        if (!a.moving && !b.moving) continue;
        collidePair(a, b, events);
      }
    }
    for (const stone of stones) checkBoundaries(stone, events);
  }
  for (const stone of stones) {
    if (stone.dead && stone.fade > 0) stone.fade = Math.max(0, stone.fade - dt * 1.6);
  }
  return events;
}

export function anyMoving(stones) {
  return stones.some((s) => s.moving && !s.dead);
}

// Simulate a delivery with no other stones: the dotted line the skip
// sees while aiming. Curl is real physics here, not a drawn guess.
export function predictPath(x, y, angle, speed, spin) {
  const ghost = makeStone("ember", x, y);
  ghost.vx = Math.cos(angle) * speed;
  ghost.vy = Math.sin(angle) * speed;
  ghost.spin = spin;
  ghost.moving = true;
  const points = [{ x, y }];
  for (let i = 0; i < 900 && ghost.moving; i++) {
    applyIce(ghost, 1 / 60, false);
    ghost.x += ghost.vx / 60;
    ghost.y += ghost.vy / 60;
    if (i % 4 === 0) points.push({ x: ghost.x, y: ghost.y });
    if (ghost.x > SHEET.right + 40 || ghost.y < SHEET.top - 40 || ghost.y > SHEET.bottom + 40) break;
  }
  points.push({ x: ghost.x, y: ghost.y });
  return points;
}
