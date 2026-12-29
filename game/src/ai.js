// The Glacier Owls' skip: reads the house, picks a shot the way a club
// curler would — guard a lead, take out trouble, draw with the hammer —
// then delivers it with human-sized error.

import { SHEET, PHYSICS, otherTeam } from "./config.js";

// The AI sweepers judge the weight the way a skip does: project where
// the stone will stop, and only sweep when it is coming up short of
// the house on a shot that wants to stay in play.
export function aiShouldSweep(plan, stone) {
  if (!plan || !plan.willSweep || stone.dead) return false;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 45 || speed > 320) return false;
  const stopDistance = (speed * speed) / (2 * PHYSICS.friction);
  const projectedX = stone.x + stopDistance * (stone.vx / speed);
  return projectedX < SHEET.teeX - 30;
}
import { predictPath, isInHouse, distanceToButton } from "./physics.js";
import { lyingStone } from "./scoring.js";

// Solve release angle/speed so the curling stone finishes near a target
// point, by nudging the angle against the real physics prediction.
export function solveDelivery(fromX, fromY, targetX, targetY, spin, arrivalSpeed) {
  const travel = Math.hypot(targetX - fromX, targetY - fromY);
  const speed = Math.sqrt(2 * PHYSICS.friction * travel + arrivalSpeed * arrivalSpeed);
  let angle = Math.atan2(targetY - fromY, targetX - fromX);
  for (let i = 0; i < 5; i++) {
    const path = predictPath(fromX, fromY, angle, speed, spin);
    const end = path[path.length - 1];
    const missY = targetY - end.y;
    if (Math.abs(missY) < 1.5) break;
    angle += (missY / Math.max(240, travel)) * 0.92;
  }
  return { angle, speed };
}

function bestOpponentStone(stones, team) {
  let best = null;
  for (const stone of stones) {
    if (stone.dead || stone.team === team || !isInHouse(stone)) continue;
    const dist = distanceToButton(stone);
    if (!best || dist < best.dist) best = { stone, dist };
  }
  return best;
}

function guardBlocking(stones, team, target) {
  // A guard near the line to the target makes a takeout risky.
  return stones.some(
    (s) =>
      !s.dead &&
      s.team !== team &&
      s.x > SHEET.hogX &&
      s.x < target.x - 40 &&
      Math.abs(s.y - target.y) < 44,
  );
}

// Decide the AI's next delivery. `context` carries the end state the
// skip is allowed to see; `rng` is injectable for the screenshot scenes.
export function planAiShot(stones, context, rng = Math.random) {
  const { team, stonesThrown, hasHammer, stonesLeft, difficulty } = context;
  const fromX = SHEET.hackX;
  const fromY = SHEET.centerY;
  const lying = lyingStone(stones);
  const foeBest = bestOpponentStone(stones, team);
  const lastStone = stonesLeft === 1;
  const spin = rng() < 0.5 ? -1 : 1;

  let intent = "draw";
  let targetX = SHEET.teeX + (rng() - 0.5) * 30;
  let targetY = SHEET.centerY + (rng() - 0.5) * 44;
  let arrival = 0;

  if (foeBest && stonesThrown > 4 && !guardBlocking(stones, team, foeBest.stone)) {
    // Trouble in the house and a clear line: remove it.
    intent = lastStone && hasHammer ? "hit for the end" : "takeout";
    targetX = foeBest.stone.x;
    targetY = foeBest.stone.y;
    arrival = 250 + rng() * 70;
  } else if (lying && lying.stone.team === team && stonesThrown >= 4 && !lastStone) {
    // Protecting shot stone with a centre guard.
    intent = "guard";
    targetX = SHEET.teeX - 215 - rng() * 40;
    targetY = lying.stone.y + (rng() - 0.5) * 26;
  } else if (foeBest && stonesThrown <= 4) {
    // Free guard zone: no takeouts yet, so draw around or behind.
    intent = "draw around";
    targetX = foeBest.stone.x + 46;
    targetY = foeBest.stone.y + (rng() < 0.5 ? -62 : 62);
  } else if (!lying && stonesThrown < 4 && rng() < 0.45) {
    // Opening stones sometimes stake out a corner guard.
    intent = "corner guard";
    targetX = SHEET.teeX - 250 - rng() * 30;
    targetY = SHEET.centerY + (rng() < 0.5 ? -118 : 118);
  } else if (lastStone && !hasHammer && foeBest) {
    // Stealing chance: freeze onto the shot stone.
    intent = "freeze";
    targetX = foeBest.stone.x - 38;
    targetY = foeBest.stone.y;
    arrival = 40;
  }

  const solved = solveDelivery(fromX, fromY, targetX, targetY, spin, arrival);
  // Club curlers miss by a broom's width; pros by a handle's.
  const angleError = (rng() + rng() - 1) * 0.011 * difficulty;
  const speedError = 1 + (rng() + rng() - 1) * 0.028 * difficulty;
  return {
    intent,
    angle: solved.angle + angleError,
    speed: solved.speed * speedError,
    spin,
    // The AI sweeps when the stone looks light, like anyone would.
    willSweep: intent !== "takeout" && rng() < 0.75,
    team,
    foe: otherTeam(team),
  };
}
