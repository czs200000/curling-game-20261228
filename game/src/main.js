// Aurora Sheet — game state, turn flow, input and the render loop.
// Ember Foxes (you) against the Glacier Owls (AI skip), eight ends,
// eight stones a side, hammer to the team that did not score.

import { SHEET, MATCH, TEAMS, PHYSICS, otherTeam, weightLabel } from "./config.js";
import { makeStone, stepPhysics, anyMoving, predictPath, isGuard, stoneSpeed } from "./physics.js";
import { scoreEnd, lyingStone, nextHammer, freeGuardViolation, snapshotStones, describeShot } from "./scoring.js";
import { planAiShot, solveDelivery, aiShouldSweep } from "./ai.js";
import { RinkAudio } from "./audio.js";
import { drawScene, LAYOUT } from "./render.js";

const canvas = document.getElementById("rink");
const ctx = canvas.getContext("2d");
document.body.classList.add("playing");

const audio = new RinkAudio();
const params = new URLSearchParams(location.search);
const SHOT_MODE = params.get("shot");

const DIFFICULTIES = { club: 1.0, pro: 0.45 };

const state = {
  phase: "title", // title | aim | aiThink | sliding | endScore | matchEnd
  time: 0,
  stones: [],
  end: 1,
  endsTotal: MATCH.ends,
  stonesPerTeam: MATCH.stonesPerTeam,
  hammer: MATCH.playerTeam,
  scores: { ember: [], glacier: [] },
  totals: { ember: 0, glacier: 0 },
  thrown: { ember: 0, glacier: 0 },
  turnTeam: MATCH.playerTeam,
  delivered: null,
  beforeShot: [],
  shotEvents: [],
  aiPlan: null,
  aiTimer: 0,
  difficultyName: "club",
  aimTarget: { x: SHEET.teeX, y: SHEET.centerY },
  aimSpeed: 392,
  aimSpin: -1,
  aimPath: [],
  sweeping: false,
  sweepHeld: false,
  sweepEnergy: 100,
  sweepTrail: [],
  trailTimer: 0,
  particles: [],
  message: "Welcome to the Midnight Curling Club",
  subMessage: "Eight ends under the aurora. Good curling!",
  lyingText: "",
  bannerTitle: "",
  bannerSub: "",
  countingIds: [],
  fast: false,
  muted: false,
  frozen: false,
};

function firstTeamOfEnd() {
  return otherTeam(state.hammer);
}

function teamToThrow() {
  const total = state.thrown.ember + state.thrown.glacier;
  return total % 2 === 0 ? firstTeamOfEnd() : state.hammer;
}

function updateLyingText() {
  const lying = lyingStone(state.stones);
  if (!lying) {
    state.lyingText = "House is empty — first stone in is shot stone";
  } else {
    const team = TEAMS[lying.stone.team];
    state.lyingText = `Lying shot: ${team.name}  ·  Hammer: ${TEAMS[state.hammer].name} throws last`;
  }
}

function refreshAimPath() {
  const travel = Math.hypot(state.aimTarget.x - SHEET.hackX, state.aimTarget.y - SHEET.centerY);
  const arrivalSq = state.aimSpeed * state.aimSpeed - 2 * PHYSICS.friction * travel;
  const arrival = arrivalSq > 0 ? Math.sqrt(arrivalSq) : 0;
  const solved = solveDelivery(
    SHEET.hackX, SHEET.centerY, state.aimTarget.x, state.aimTarget.y, state.aimSpin, arrival,
  );
  state.aimAngle = solved.angle;
  state.aimPath = predictPath(SHEET.hackX, SHEET.centerY, solved.angle, state.aimSpeed, state.aimSpin);
}

function beginTurn() {
  state.delivered = null;
  state.sweeping = false;
  state.sweepEnergy = 100;
  state.countingIds = [];
  if (state.thrown.ember >= state.stonesPerTeam && state.thrown.glacier >= state.stonesPerTeam) {
    finishEnd();
    return;
  }
  state.turnTeam = teamToThrow();
  const stonesLeft = state.stonesPerTeam - state.thrown[state.turnTeam];
  const isLast = stonesLeft === 1 && state.turnTeam === state.hammer;
  if (state.turnTeam === MATCH.playerTeam) {
    state.phase = "aim";
    state.aimTarget = { x: SHEET.teeX, y: SHEET.centerY };
    state.aimSpeed = 392;
    refreshAimPath();
    state.message = isLast
      ? "HAMMER STONE — the end is yours to take"
      : `Your stone, Ember skip (${stonesLeft} left)`;
    state.subMessage = "Mouse aims the broom · wheel/W/S weight · Q/E curl · click or SPACE to deliver";
  } else {
    state.phase = "aiThink";
    state.aiTimer = 1.15;
    state.aiPlan = planAiShot(state.stones, {
      team: MATCH.aiTeam,
      stonesThrown: state.thrown.ember + state.thrown.glacier,
      hasHammer: state.hammer === MATCH.aiTeam,
      stonesLeft,
      difficulty: DIFFICULTIES[state.difficultyName],
    });
    state.message = isLast
      ? "Glacier hammer stone — hold your breath"
      : "Glacier skip is reading the ice…";
    state.subMessage = `The Owls call for a ${state.aiPlan.intent}.`;
  }
  updateLyingText();
}

function deliver(teamId, angle, speed, spin, intent) {
  state.beforeShot = snapshotStones(state.stones, isGuard);
  state.shotEvents = [];
  const stone = makeStone(teamId, SHEET.hackX, SHEET.centerY);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.moving = true;
  state.stones.push(stone);
  state.delivered = stone;
  state.thrown[teamId]++;
  state.phase = "sliding";
  state.sweepTrail = [];
  const weight = weightLabel(speed);
  state.message = `${TEAMS[teamId].name} delivers — ${intent || weight.label.toLowerCase()} weight`;
  state.subMessage =
    teamId === MATCH.playerTeam
      ? "HOLD mouse or SPACE to sweep it farther and straighter"
      : "Watch the line… the Owls' sweepers are ready";
  audio.release();
  spawnSpray(stone.x, stone.y, 10, "rgba(255,255,255,0.9)");
}

function resolveShot() {
  const stone = state.delivered;
  audio.stopSlide();
  state.sweeping = false;

  // Hog line rule: a delivery that stops short without touching
  // anything never legally enters play.
  if (stone && !stone.dead && !stone.touched && stone.x < SHEET.hogX) {
    stone.dead = true;
    state.message = "Hogged! Short of the hog line, stone removed.";
    state.subMessage = "It must cross the red line — or touch another stone — to count.";
    setTimeout(beginTurn, state.frozen ? 0 : 650);
    updateLyingText();
    return;
  }

  // Free guard zone: restore the guard and remove the offender.
  const thrownTotal = state.thrown.ember + state.thrown.glacier;
  const violation = freeGuardViolation(state.beforeShot, state.stones, stone.team, thrownTotal);
  if (violation) {
    for (const snap of state.beforeShot) {
      const restored = state.stones.find((s) => s.id === snap.id);
      if (restored) {
        restored.x = snap.x;
        restored.y = snap.y;
        restored.vx = 0;
        restored.vy = 0;
        restored.dead = false;
        restored.fade = 1;
        restored.moving = false;
      }
    }
    stone.dead = true;
    state.message = "Free guard zone! Guards are safe for the first four stones.";
    state.subMessage = "Guard restored, delivered stone removed. Draw around it instead.";
    setTimeout(beginTurn, 900);
    updateLyingText();
    return;
  }

  state.message = describeShot(state.beforeShot, state.stones, stone, state.shotEvents);
  const lying = lyingStone(state.stones);
  state.subMessage = lying
    ? `${TEAMS[lying.stone.team].name} lies shot with ${state.stonesPerTeam - state.thrown.ember} Ember and ${state.stonesPerTeam - state.thrown.glacier} Glacier stones to come.`
    : "Still nothing counting in the house.";
  updateLyingText();
  setTimeout(beginTurn, 800);
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.scores.ember[state.end - 1] = result.team === "ember" ? result.points : 0;
  state.scores.glacier[state.end - 1] = result.team === "glacier" ? result.points : 0;
  state.totals.ember = state.scores.ember.reduce((a, b) => a + (b || 0), 0);
  state.totals.glacier = state.scores.glacier.reduce((a, b) => a + (b || 0), 0);
  state.countingIds = result.counting.map((entry) => entry.stone.id);
  const oldHammer = state.hammer;
  state.hammer = nextHammer(state.hammer, result.team);
  audio.scoreChime(result.points);

  if (state.end >= state.endsTotal) {
    state.phase = "matchEnd";
    if (state.totals.ember === state.totals.glacier) {
      state.bannerTitle = "ALL SQUARE UNDER THE AURORA";
      state.bannerSub = `Ember ${state.totals.ember} — ${state.totals.glacier} Glacier. An extra end would settle it; tonight, honours shared.`;
    } else {
      const winner = state.totals.ember > state.totals.glacier ? "ember" : "glacier";
      state.bannerTitle = `${TEAMS[winner].club.toUpperCase()} WIN ${state.totals[winner]}–${state.totals[otherTeam(winner)]}`;
      state.bannerSub =
        winner === MATCH.playerTeam
          ? "The Ember Foxes take the Midnight Cup. The aurora approves."
          : "The Glacier Owls hoot into the night. Run it back, skip.";
    }
    state.message = "Match complete";
    state.subMessage = "Final score on the board above.";
    return;
  }

  state.phase = "endScore";
  if (!result.team) {
    state.bannerTitle = `END ${state.end} BLANKED`;
    state.bannerSub = `${TEAMS[oldHammer].name} keeps the hammer — a blank end is a plan, not an accident.`;
  } else {
    state.bannerTitle = `${TEAMS[result.team].name} SCORES ${result.points}`;
    state.bannerSub =
      result.points >= 3
        ? `A big end! Hammer passes to ${TEAMS[state.hammer].name} for end ${state.end + 1}.`
        : `Hammer passes to ${TEAMS[state.hammer].name} for end ${state.end + 1}.`;
  }
  state.message = `End ${state.end} complete`;
  state.subMessage = "Counting stones are ringed in gold.";
  updateLyingText();
}

function startEnd() {
  state.stones = [];
  state.thrown = { ember: 0, glacier: 0 };
  state.sweepTrail = [];
  state.particles = [];
  state.countingIds = [];
  beginTurn();
}

function startMatch() {
  state.end = 1;
  state.scores = { ember: [], glacier: [] };
  state.totals = { ember: 0, glacier: 0 };
  state.hammer = MATCH.playerTeam;
  audio.ensure();
  startEnd();
}

function nextEnd() {
  if (state.phase === "matchEnd") {
    state.phase = "title";
    setupTitleScene();
    return;
  }
  state.end++;
  startEnd();
}

function spawnSpray(x, y, count, color) {
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x,
      y,
      vx: (Math.random() - 0.7) * 130,
      vy: (Math.random() - 0.5) * 130,
      r: 1.4 + Math.random() * 2.6,
      life: 0.55 + Math.random() * 0.5,
      color,
    });
  }
}

function update(dt) {
  state.time += dt;
  // Particles and trail always breathe, even in frozen shot scenes.
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.life -= dt * 1.4;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const point of state.sweepTrail) point.a -= dt * 0.16;
  state.sweepTrail = state.sweepTrail.filter((point) => point.a > 0);
  if (state.frozen) return;

  if (state.phase === "aiThink") {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0 && state.aiPlan) {
      const plan = state.aiPlan;
      deliver(MATCH.aiTeam, plan.angle, plan.speed, plan.spin, plan.intent);
    }
    return;
  }

  if (state.phase !== "sliding" || !state.delivered) return;
  const stone = state.delivered;
  const speed = stoneSpeed(stone);

  // Sweeping: the player holds, the AI judges the weight.
  if (stone.team === MATCH.playerTeam) {
    state.sweeping = state.sweepHeld && state.sweepEnergy > 0 && speed > 30;
    if (state.sweeping) state.sweepEnergy = Math.max(0, state.sweepEnergy - dt * 26);
  } else {
    state.sweeping = aiShouldSweep(state.aiPlan, stone);
  }

  const events = stepPhysics(state.stones, stone, dt, state.sweeping);
  for (const event of events) {
    if (event.type === "clack" && event.power > 0.04) {
      audio.clack(event.power);
      spawnSpray(event.x, event.y, 7, "rgba(255,255,255,0.95)");
      state.shotEvents.push(event);
    }
    if (event.type === "out") state.shotEvents.push(event);
  }
  audio.setSlideLevel(speed, state.sweeping);

  if (state.sweeping) {
    state.trailTimer -= dt;
    if (state.trailTimer <= 0) {
      state.trailTimer = 0.028;
      const angle = Math.atan2(stone.vy, stone.vx);
      state.sweepTrail.push({
        x: stone.x + Math.cos(angle) * 42,
        y: stone.y + Math.sin(angle) * 42,
        a: 1,
      });
      if (state.sweepTrail.length > 220) state.sweepTrail.shift();
      spawnSpray(stone.x + Math.cos(angle) * 46, stone.y + Math.sin(angle) * 46, 2, "rgba(190,240,255,0.95)");
      if (Math.random() < 0.3) audio.sweepSwish();
    }
    state.subMessage = `Sweeping! Energy ${Math.round(state.sweepEnergy)}% — stone runs farther and straighter`;
  }

  state.stones = state.stones.filter((s) => !(s.dead && s.fade <= 0) || s === stone);
  if (!anyMoving(state.stones)) resolveShot();
}

// ---- Input -----------------------------------------------------------

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

function hit(rect, point) {
  return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}

canvas.addEventListener("mousemove", (event) => {
  if (state.phase !== "aim") return;
  const point = canvasPoint(event);
  state.aimTarget = {
    x: Math.min(SHEET.right - 10, Math.max(SHEET.hogX + 30, point.x)),
    y: Math.min(SHEET.bottom - 14, Math.max(SHEET.top + 14, point.y)),
  };
  refreshAimPath();
});

canvas.addEventListener("mousedown", (event) => {
  audio.ensure();
  const point = canvasPoint(event);
  if (hit(LAYOUT.fastButton, point)) {
    state.fast = !state.fast;
    return;
  }
  if (hit(LAYOUT.muteButton, point)) {
    state.muted = audio.toggleMute();
    return;
  }
  if (state.phase === "title") {
    if (hit(LAYOUT.clubButton, point)) state.difficultyName = "club";
    else if (hit(LAYOUT.proButton, point)) state.difficultyName = "pro";
    else if (hit(LAYOUT.endsButton, point)) state.endsTotal = state.endsTotal === 8 ? 4 : 8;
    else if (hit(LAYOUT.startButton, point)) startMatch();
    return;
  }
  if (state.phase === "endScore" || state.phase === "matchEnd") {
    if (hit(LAYOUT.nextButton, point)) nextEnd();
    return;
  }
  if (state.phase === "aim") {
    deliver(MATCH.playerTeam, state.aimAngle, state.aimSpeed, state.aimSpin);
    state.sweepHeld = true; // keep holding to sweep the delivery
    return;
  }
  if (state.phase === "sliding") state.sweepHeld = true;
});

window.addEventListener("mouseup", () => {
  state.sweepHeld = false;
});

canvas.addEventListener("wheel", (event) => {
  if (state.phase !== "aim") return;
  event.preventDefault();
  state.aimSpeed = Math.min(620, Math.max(240, state.aimSpeed - Math.sign(event.deltaY) * 9));
  refreshAimPath();
}, { passive: false });

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key === "m") state.muted = audio.toggleMute();
  if (key === "f") state.fast = !state.fast;
  if (state.phase === "title" && (key === "enter" || key === " ")) {
    event.preventDefault();
    startMatch();
    return;
  }
  if ((state.phase === "endScore" || state.phase === "matchEnd") && (key === "enter" || key === " ")) {
    event.preventDefault();
    nextEnd();
    return;
  }
  if (state.phase === "sliding" && key === " ") {
    event.preventDefault();
    state.sweepHeld = true;
    return;
  }
  if (state.phase !== "aim") return;
  if (key === " ") {
    event.preventDefault();
    audio.ensure();
    deliver(MATCH.playerTeam, state.aimAngle, state.aimSpeed, state.aimSpin);
    state.sweepHeld = true;
  } else if (key === "q" || key === "e") {
    state.aimSpin = key === "q" ? -1 : 1;
    refreshAimPath();
  } else if (key === "w" || key === "arrowup") {
    state.aimSpeed = Math.min(620, state.aimSpeed + 9);
    refreshAimPath();
  } else if (key === "s" || key === "arrowdown") {
    state.aimSpeed = Math.max(240, state.aimSpeed - 9);
    refreshAimPath();
  } else if (key === "a" || key === "arrowleft") {
    state.aimTarget.y = Math.max(SHEET.top + 14, state.aimTarget.y - 8);
    refreshAimPath();
  } else if (key === "d" || key === "arrowright") {
    state.aimTarget.y = Math.min(SHEET.bottom - 14, state.aimTarget.y + 8);
    refreshAimPath();
  }
});

window.addEventListener("keyup", (event) => {
  if (event.key === " ") state.sweepHeld = false;
});

// ---- Scenes for the title screen and screenshots ---------------------

function placeStone(team, x, y, angle) {
  const stone = makeStone(team, x, y);
  stone.angle = angle || 0.6;
  state.stones.push(stone);
  return stone;
}

function setupTitleScene() {
  state.stones = [];
  state.end = 1;
  state.scores = { ember: [], glacier: [] };
  state.totals = { ember: 0, glacier: 0 };
  state.hammer = MATCH.playerTeam;
  state.thrown = { ember: 0, glacier: 0 };
  placeStone("ember", SHEET.teeX - 18, SHEET.centerY - 12, 0.4);
  placeStone("glacier", SHEET.teeX + 52, SHEET.centerY + 38, 2.2);
  placeStone("ember", SHEET.teeX - 210, SHEET.centerY + 6, 1.1);
  placeStone("glacier", SHEET.teeX - 96, SHEET.centerY - 74, 5.0);
  state.message = "Welcome to the Midnight Curling Club";
  state.subMessage = "Choose your skip, then slide out. You throw Ember orange.";
  updateLyingText();
}

// A frozen mid-end moment, built from the game's own state, used for
// the entry screenshots (?shot=cover|aim|score|title).
function setupShotScene(kind) {
  state.frozen = true;
  state.end = 4;
  state.scores = { ember: [2, 0, 1], glacier: [0, 1, 0] };
  state.totals = { ember: 3, glacier: 1 };
  state.hammer = "glacier";
  state.thrown = { ember: 5, glacier: 4 };
  state.stones = [];
  // Stones already in play: guards, house stones from both teams.
  placeStone("glacier", 806, 318, 2.4); // centre guard
  placeStone("ember", 852, 438, 0.9); // corner guard
  const shotStone = placeStone("ember", 994, 338, 0.3); // shot stone near button
  placeStone("glacier", 1058, 392, 4.1);
  const secondCount = placeStone("ember", 1032, 318, 1.7);
  placeStone("glacier", 936, 428, 5.3);
  const thirdCount = placeStone("ember", 975, 385, 2.9);
  placeStone("glacier", 1130, 448, 0.8);

  if (kind === "aim") {
    state.phase = "aim";
    state.turnTeam = "ember";
    state.aimTarget = { x: 1046, y: 384 };
    state.aimSpeed = 438;
    state.aimSpin = -1;
    refreshAimPath();
    state.message = "Hit and roll called — weight is on";
    state.subMessage = "Mouse aims the broom · wheel/W/S weight · Q/E curl · click or SPACE to deliver";
  } else if (kind === "score") {
    state.phase = "endScore";
    state.thrown = { ember: 8, glacier: 8 };
    state.scores = { ember: [2, 0, 1, 3], glacier: [0, 1, 0, 0] };
    state.totals = { ember: 6, glacier: 1 };
    state.hammer = "glacier";
    state.bannerTitle = "EMBER SCORES 3";
    state.bannerSub = "A big end! Hammer passes to GLACIER for end 5.";
    state.countingIds = [shotStone.id, secondCount.id, thirdCount.id];
    state.message = "End 4 complete";
    state.subMessage = "Counting stones are ringed in gold.";
  } else if (kind === "title") {
    state.phase = "title";
    state.end = 1;
    state.scores = { ember: [], glacier: [] };
    state.totals = { ember: 0, glacier: 0 };
    state.hammer = "ember";
    state.thrown = { ember: 0, glacier: 0 };
    state.message = "Welcome to the Midnight Curling Club";
    state.subMessage = "Choose your skip, then slide out. You throw Ember orange.";
  } else {
    // Cover: an Ember draw mid-slide, sweepers working, brush trail
    // polished into the ice behind them.
    state.phase = "sliding";
    state.turnTeam = "ember";
    const stone = placeStone("ember", 668, 386, 1.2);
    stone.vx = 268;
    stone.vy = -26;
    stone.spin = -1;
    stone.moving = true;
    state.delivered = stone;
    state.sweeping = true;
    state.sweepTrail = [];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      state.sweepTrail.push({
        x: 452 + t * 258,
        y: 402 - t * 14 + Math.sin(t * 5.2) * 5,
        a: 0.25 + t * 0.75,
      });
    }
    for (let i = 0; i < 26; i++) {
      state.particles.push({
        x: 700 + Math.random() * 60,
        y: 352 + Math.random() * 64,
        vx: 0, vy: 0,
        r: 1.4 + Math.random() * 2.8,
        life: 0.9,
        color: "rgba(210,245,255,0.95)",
      });
    }
    state.message = "EMBER delivers — draw weight, sweepers on it!";
    state.subMessage = "HOLD mouse or SPACE to sweep it farther and straighter";
  }
  updateLyingText();
}

if (SHOT_MODE) setupShotScene(SHOT_MODE);
else setupTitleScene();

let lastTimestamp = performance.now();
function frame(now) {
  const rawDt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  update(rawDt * (state.fast ? 2.5 : 1));
  drawScene(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
