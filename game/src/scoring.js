// End scoring, hammer rotation and shot classification — the rules
// that make the last stone of an end worth more than the first.

import { SHEET, otherTeam } from "./config.js";
import { distanceToButton, isInHouse } from "./physics.js";

// Only one team scores in an end: one point for every stone in the
// house closer to the button than the opponent's best stone.
export function scoreEnd(stones) {
  const counting = stones
    .filter((s) => !s.dead && isInHouse(s))
    .map((s) => ({ stone: s, dist: distanceToButton(s) }))
    .sort((a, b) => a.dist - b.dist);
  if (counting.length === 0) return { team: null, points: 0, counting: [] };
  const winner = counting[0].stone.team;
  let points = 0;
  for (const entry of counting) {
    if (entry.stone.team !== winner) break;
    points++;
  }
  return { team: winner, points, counting: counting.slice(0, points) };
}

// Who is sitting shot stone right now, for the live "lying" readout.
export function lyingStone(stones) {
  let best = null;
  for (const stone of stones) {
    if (stone.dead || !isInHouse(stone)) continue;
    const dist = distanceToButton(stone);
    if (!best || dist < best.dist) best = { stone, dist };
  }
  return best;
}

// The hammer (last stone) passes to the team that did not score; a
// blank end keeps it where it is, which is why blanks are a tactic.
export function nextHammer(currentHammer, scoredTeam) {
  if (!scoredTeam) return currentHammer;
  return otherTeam(scoredTeam);
}

// Free guard zone: during the first four stones of an end, an opponent
// guard may not be removed from play. Returns the offending guard, if
// the delivered stone just broke the rule.
export function freeGuardViolation(before, stones, deliveredTeam, stonesThrown) {
  if (stonesThrown > 4) return null;
  for (const snap of before) {
    if (snap.team === deliveredTeam || !snap.wasGuard) continue;
    const now = stones.find((s) => s.id === snap.id);
    if (!now || now.dead || now.x > SHEET.teeX || now.y < SHEET.top || now.y > SHEET.bottom) {
      return snap;
    }
  }
  return null;
}

export function snapshotStones(stones, isGuardFn) {
  return stones
    .filter((s) => !s.dead)
    .map((s) => ({ id: s.id, team: s.team, x: s.x, y: s.y, wasGuard: isGuardFn(s) }));
}

// A one-line verdict on the shot just played, for the commentary strip.
export function describeShot(before, after, delivered, events) {
  const removed = before.filter((snap) => {
    const now = after.find((s) => s.id === snap.id);
    return snap.team !== delivered.team && (!now || now.dead);
  }).length;
  const hitSomething = events.some((e) => e.type === "clack");
  if (delivered.dead && removed >= 2) return "Double takeout — and the shooter rolls out too!";
  if (removed >= 2) return "Double takeout! The house breathes again.";
  if (removed === 1 && !delivered.dead) return "Clean takeout, shooter stays for shot.";
  if (removed === 1) return "Takeout made, shooter follows it out.";
  if (delivered.dead) return "Too much weight — that one sails through.";
  const dist = distanceToButton(delivered);
  if (dist < 26) return "Right on the button. Beautiful weight.";
  if (isInHouse(delivered) && hitSomething) return "Hit and roll into the rings.";
  if (isInHouse(delivered)) return "Drawn into the house, counting for now.";
  if (delivered.x > SHEET.hogX && delivered.x < SHEET.teeX) return "A guard posted in front of the house.";
  return "Short of the house — the sweepers gave it everything.";
}
