// All drawing for Aurora Sheet: the midnight rink, the top-down sheet,
// stones, sweepers, scoreboard and overlays. Pure canvas, no images.

import { STAGE, SHEET, STONE_RADIUS, TEAMS, weightLabel } from "./config.js";

export const LAYOUT = {
  startButton: { x: 490, y: 512, w: 300, h: 56 },
  clubButton: { x: 410, y: 448, w: 150, h: 40 },
  proButton: { x: 575, y: 448, w: 150, h: 40 },
  endsButton: { x: 740, y: 448, w: 130, h: 40 },
  fastButton: { x: 1052, y: 648, w: 96, h: 40 },
  muteButton: { x: 1158, y: 648, w: 96, h: 40 },
  nextButton: { x: 520, y: 470, w: 240, h: 50 },
};

// Fixed starfield and ice pebble so every frame (and screenshot) of the
// rink looks like the same place.
function seededDots(count, seed, x0, x1, y0, y1) {
  let s = seed;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const dots = [];
  for (let i = 0; i < count; i++) {
    dots.push({ x: x0 + rand() * (x1 - x0), y: y0 + rand() * (y1 - y0), r: 0.6 + rand() * 1.7, a: 0.25 + rand() * 0.75 });
  }
  return dots;
}

const STARS = seededDots(150, 1234567, 0, STAGE.width, 0, 150);
const PEBBLE = seededDots(900, 7654321, SHEET.left, SHEET.right, SHEET.top, SHEET.bottom);
const SCRATCHES = seededDots(70, 2468135, SHEET.left + 40, SHEET.right - 40, SHEET.top + 16, SHEET.bottom - 16);

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawNightSky(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, STAGE.height);
  grad.addColorStop(0, "#081233");
  grad.addColorStop(0.45, "#0b1c47");
  grad.addColorStop(1, "#06102c");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);

  for (const star of STARS) {
    ctx.globalAlpha = star.a * (0.65 + 0.35 * Math.sin(time * 1.7 + star.x));
    ctx.fillStyle = "#dfe9ff";
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Aurora ribbons drifting over the club roofline.
  const ribbons = [
    { color: "rgba(64, 255, 170, 0.20)", base: 26, amp: 20, phase: 0 },
    { color: "rgba(46, 196, 255, 0.16)", base: 52, amp: 26, phase: 2.1 },
    { color: "rgba(168, 110, 255, 0.13)", base: 78, amp: 18, phase: 4.4 },
  ];
  for (const ribbon of ribbons) {
    ctx.fillStyle = ribbon.color;
    ctx.beginPath();
    ctx.moveTo(-40, ribbon.base + 46);
    for (let x = -40; x <= STAGE.width + 40; x += 80) {
      const y = ribbon.base + Math.sin(x / 260 + ribbon.phase + time * 0.35) * ribbon.amp;
      ctx.lineTo(x, y);
    }
    for (let x = STAGE.width + 40; x >= -40; x -= 80) {
      const y = ribbon.base + 58 + Math.sin(x / 300 + ribbon.phase + 1 + time * 0.35) * ribbon.amp;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Pine silhouettes along the bottom edge.
  ctx.fillStyle = "#04101f";
  for (let x = -10; x < STAGE.width + 30; x += 34) {
    const h = 30 + ((x * 37) % 29);
    ctx.beginPath();
    ctx.moveTo(x, STAGE.height);
    ctx.lineTo(x + 13, STAGE.height - h);
    ctx.lineTo(x + 26, STAGE.height);
    ctx.closePath();
    ctx.fill();
  }
}

function drawScoreboard(ctx, view) {
  // Top bar panel.
  ctx.fillStyle = "rgba(7, 16, 44, 0.88)";
  roundRect(ctx, 18, 14, STAGE.width - 36, 116, 16);
  ctx.fill();
  ctx.strokeStyle = "rgba(140, 180, 255, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 27px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillText("AURORA SHEET", 38, 52);
  ctx.font = "600 14px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillStyle = "#a9c2ff";
  ctx.fillText("Midnight Curling Club", 38, 76);
  ctx.fillStyle = "#7ee8c7";
  ctx.font = "700 13px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillText("EMBER FOXES  vs  GLACIER OWLS", 38, 104);

  // Per-end score grid, the way a club scoreboard keeps it.
  const gridX = 356;
  const cellW = 34;
  const cellH = 27;
  const gridY = 34;
  ctx.textAlign = "center";
  ctx.font = "700 12px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillStyle = "#8fb0e8";
  for (let e = 0; e < view.endsTotal; e++) {
    ctx.fillText(String(e + 1), gridX + 92 + e * cellW + cellW / 2, gridY - 6);
  }
  ctx.fillText("TOTAL", gridX + 92 + view.endsTotal * cellW + 30, gridY - 6);

  const rows = ["ember", "glacier"];
  rows.forEach((teamId, row) => {
    const y = gridY + row * (cellH + 7);
    const team = TEAMS[teamId];
    ctx.textAlign = "left";
    ctx.fillStyle = team.handle;
    ctx.beginPath();
    ctx.arc(gridX + 10, y + cellH / 2, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 16px 'Trebuchet MS', Verdana, sans-serif";
    ctx.fillText(team.name, gridX + 26, y + cellH / 2 + 6);
    ctx.textAlign = "center";
    for (let e = 0; e < view.endsTotal; e++) {
      const x = gridX + 92 + e * cellW;
      const isCurrent = e === view.end - 1 && view.phase !== "title";
      ctx.fillStyle = isCurrent ? "rgba(255, 209, 102, 0.28)" : "rgba(255,255,255,0.07)";
      roundRect(ctx, x + 2, y, cellW - 4, cellH, 5);
      ctx.fill();
      const value = view.scores[teamId][e];
      ctx.fillStyle = value === undefined ? "#5d74a8" : "#ffffff";
      ctx.font = "800 16px 'Trebuchet MS', Verdana, sans-serif";
      ctx.fillText(value === undefined ? "·" : String(value), x + cellW / 2, y + cellH / 2 + 6);
    }
    const totalX = gridX + 92 + view.endsTotal * cellW + 4;
    ctx.fillStyle = team.handle;
    roundRect(ctx, totalX, y, 52, cellH, 6);
    ctx.fill();
    ctx.fillStyle = "#081233";
    ctx.font = "900 19px 'Trebuchet MS', Verdana, sans-serif";
    ctx.fillText(String(view.totals[teamId]), totalX + 26, y + cellH / 2 + 7);
  });

  // End, hammer and stones remaining — always on screen.
  const infoX = 1072;
  ctx.textAlign = "left";
  ctx.fillStyle = "#8fb0e8";
  ctx.font = "700 12px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillText("END", infoX, 40);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 30px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillText(`${view.end} / ${view.endsTotal}`, infoX, 72);

  const hammerTeam = TEAMS[view.hammer];
  ctx.fillStyle = hammerTeam.handle;
  roundRect(ctx, infoX - 8, 84, 184, 34, 8);
  ctx.fill();
  drawHammerIcon(ctx, infoX + 10, 101, "#081233");
  ctx.fillStyle = "#081233";
  ctx.font = "900 14.5px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillText(`HAMMER: ${hammerTeam.name}`, infoX + 26, 106);
}

function drawHammerIcon(ctx, x, y, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.fillStyle = color;
  ctx.fillRect(-2.5, -2, 5, 17); // handle
  roundRect(ctx, -10, -11, 20, 10, 3); // head
  ctx.fill();
  ctx.restore();
}

function drawSheet(ctx) {
  const { left, right, top, bottom, centerY, teeX } = SHEET;
  // Wooden side boards with the club banners.
  ctx.fillStyle = "#2a1c3f";
  roundRect(ctx, left - 16, top - 16, right - left + 32, bottom - top + 32, 22);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 209, 102, 0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();

  const ice = ctx.createLinearGradient(0, top, 0, bottom);
  ice.addColorStop(0, "#eaf6ff");
  ice.addColorStop(0.5, "#d7ecfb");
  ice.addColorStop(1, "#c4e2f6");
  ctx.fillStyle = ice;
  roundRect(ctx, left, top, right - left, bottom - top, 14);
  ctx.fill();

  // Pebbled ice texture and skate scratches.
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (const dot of PEBBLE) {
    ctx.globalAlpha = dot.a * 0.5;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "rgba(140, 190, 230, 0.35)";
  ctx.lineWidth = 1;
  for (const s of SCRATCHES) {
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x + 26 + s.r * 18, s.y + (s.a - 0.5) * 7);
    ctx.stroke();
  }

  // House rings: aurora teal, white, ember coral, gold button.
  const ringColors = ["#14707e", "#f4fbff", "#e4572e", "#f2b705"];
  SHEET.houseRings.forEach((radius, i) => {
    ctx.fillStyle = ringColors[i];
    ctx.beginPath();
    ctx.arc(teeX, centerY, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(10, 40, 80, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });

  // Painted lines.
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(30, 90, 160, 0.55)";
  line(ctx, left + 8, centerY, right - 8, centerY); // centre line
  line(ctx, teeX, top + 8, teeX, bottom - 8); // tee line
  ctx.strokeStyle = "rgba(228, 87, 46, 0.8)";
  ctx.lineWidth = 5;
  line(ctx, SHEET.hogX, top + 6, SHEET.hogX, bottom - 6); // hog line
  ctx.strokeStyle = "rgba(30, 90, 160, 0.7)";
  ctx.lineWidth = 4;
  line(ctx, SHEET.backX, top + 6, SHEET.backX, bottom - 6); // back line

  ctx.fillStyle = "rgba(20, 70, 130, 0.75)";
  ctx.font = "800 12px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("HOG LINE", SHEET.hogX, top + 24);
  ctx.fillText("BACK LINE", SHEET.backX, top + 24);
  ctx.fillText("THE HOUSE", teeX, top + 24);

  // Hacks at the delivery end.
  for (const dy of [-26, 26]) {
    ctx.fillStyle = "#33415e";
    roundRect(ctx, SHEET.hackX - 16, centerY + dy - 7, 32, 14, 4);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(20, 70, 130, 0.75)";
  ctx.fillText("HACK", SHEET.hackX, centerY + 58);

  // Club emblem painted under the ice at centre sheet.
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = "#14707e";
  ctx.lineWidth = 7;
  for (const r of [86, 58, 30]) {
    ctx.beginPath();
    ctx.arc(300, centerY, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "#0e4a63";
  ctx.font = "900 21px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("AURORA", 300, centerY - 4);
  ctx.fillText("SHEET", 300, centerY + 20);
  ctx.restore();

  // Banners on the boards, inside the wooden strips.
  ctx.font = "900 13.5px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "left";
  ctx.fillStyle = TEAMS.ember.handle;
  ctx.fillText("◆ EMBER FOXES", left + 4, top - 3);
  ctx.textAlign = "right";
  ctx.fillStyle = TEAMS.glacier.handle;
  ctx.fillText("GLACIER OWLS ◆", right - 4, bottom + 14);
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawSweepTrail(ctx, view) {
  if (view.sweepTrail.length < 2) return;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let i = 1; i < view.sweepTrail.length; i++) {
    const a = view.sweepTrail[i - 1];
    const b = view.sweepTrail[i];
    const alpha = Math.min(a.a, b.a);
    if (alpha <= 0.01) continue;
    // The polished brush trail: a bright swept band with broom strokes.
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.5})`;
    ctx.lineWidth = 34;
    line(ctx, a.x, a.y, b.x, b.y);
    ctx.strokeStyle = `rgba(126, 232, 199, ${alpha * 0.55})`;
    ctx.lineWidth = 3;
    const wobble = Math.sin(i * 1.9) * 11;
    line(ctx, a.x, a.y + wobble, b.x, b.y - wobble);
    line(ctx, a.x, a.y - wobble, b.x, b.y + wobble);
  }
}

export function drawStone(ctx, stone, highlight) {
  const team = TEAMS[stone.team];
  ctx.save();
  ctx.globalAlpha = stone.fade;
  // Soft shadow and team glow.
  ctx.fillStyle = "rgba(10, 40, 90, 0.28)";
  ctx.beginPath();
  ctx.ellipse(stone.x + 3, stone.y + 6, STONE_RADIUS, STONE_RADIUS * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  if (highlight) {
    ctx.strokeStyle = "rgba(255, 209, 102, 0.95)";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, STONE_RADIUS + 6 + Math.sin(performance.now() / 180) * 1.6, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Granite body.
  const body = ctx.createRadialGradient(stone.x - 6, stone.y - 7, 3, stone.x, stone.y, STONE_RADIUS);
  body.addColorStop(0, "#f2f5f9");
  body.addColorStop(0.55, "#aeb9c6");
  body.addColorStop(1, "#6d7a8c");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(30, 45, 70, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Coloured handle, rotating with the stone's curl.
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.angle);
  ctx.fillStyle = team.handleDark;
  ctx.beginPath();
  ctx.arc(0, 0, STONE_RADIUS * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.handle;
  roundRect(ctx, -STONE_RADIUS * 0.72, -4.5, STONE_RADIUS * 1.44, 9, 4.5);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBroom(ctx, x, y, angle, teamId, phase) {
  const team = TEAMS[teamId];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + Math.sin(phase) * 0.35);
  ctx.strokeStyle = "#8a5a2b";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  line(ctx, -34, -20, 6, 0);
  // Brush head with bristle strokes.
  ctx.fillStyle = team.handle;
  roundRect(ctx, 2, -17, 13, 34, 5);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.8)";
  ctx.lineWidth = 1.6;
  for (let i = -3; i <= 3; i++) line(ctx, 15, i * 4.4, 24, i * 5.2);
  ctx.restore();
}

function drawSweepers(ctx, view) {
  const stone = view.delivered;
  if (!stone || stone.dead || view.phase !== "sliding") return;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 12) return;
  const angle = Math.atan2(stone.vy, stone.vx);
  const ahead = STONE_RADIUS + 26;
  const bx = stone.x + Math.cos(angle) * ahead;
  const by = stone.y + Math.sin(angle) * ahead;
  const phase = view.time * (view.sweeping ? 26 : 7);
  const spread = view.sweeping ? 17 : 26;
  // Sweeper bodies skating alongside, brooms working the ice ahead.
  for (const side of [-1, 1]) {
    const bodyX = stone.x + Math.cos(angle) * 6 - Math.sin(angle) * side * (spread + 16);
    const bodyY = stone.y + Math.sin(angle) * 6 + Math.cos(angle) * side * (spread + 16);
    ctx.fillStyle = TEAMS[stone.team].handle;
    ctx.beginPath();
    ctx.ellipse(bodyX, bodyY, 17, 11, angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f3c79b";
    ctx.beginPath();
    ctx.arc(bodyX + Math.cos(angle) * 13, bodyY + Math.sin(angle) * 13, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = TEAMS[stone.team].handleDark;
    ctx.beginPath();
    ctx.arc(bodyX + Math.cos(angle) * 13, bodyY + Math.sin(angle) * 13, 7, Math.PI, Math.PI * 2);
    ctx.fill();
  }
  drawBroom(ctx, bx, by - spread, angle, stone.team, phase);
  drawBroom(ctx, bx, by + spread, angle, stone.team, phase + Math.PI);
  if (view.sweeping) {
    ctx.fillStyle = "#ff7a2f";
    roundRect(ctx, bx - 66, by - 76, 132, 26, 13);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 15px 'Trebuchet MS', Verdana, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SWEEP! SWEEP!", bx, by - 58);
  }
}

function drawCurler(ctx, view) {
  if (view.phase !== "aim" && view.phase !== "aiThink") return;
  const team = TEAMS[view.turnTeam];
  const x = SHEET.hackX - 34;
  const y = SHEET.centerY + 6;
  ctx.save();
  ctx.translate(x, y);
  // Sliding delivery pose, seen from above: jacket, head, trailing leg.
  ctx.fillStyle = "rgba(10,40,90,0.25)";
  ctx.beginPath();
  ctx.ellipse(4, 8, 30, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#22304f";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  line(ctx, -8, 6, -38, 22); // trailing leg
  line(ctx, 6, -4, 30, -16); // broom arm
  ctx.fillStyle = team.handle;
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 15, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f3c79b";
  ctx.beginPath();
  ctx.arc(20, -6, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.handleDark;
  ctx.beginPath();
  ctx.arc(20, -8, 9, Math.PI * 0.9, Math.PI * 2.05);
  ctx.fill();
  ctx.restore();
  drawBroom(ctx, x + 52, y - 26, 0.2, view.turnTeam, view.time * 2);
}

function drawAimGuide(ctx, view) {
  if (view.phase !== "aim" || !view.aimPath || view.aimPath.length < 2) return;
  const path = view.aimPath;
  ctx.fillStyle = "rgba(255, 122, 47, 0.9)";
  path.forEach((point, i) => {
    if (i % 2 === 1) return;
    ctx.globalAlpha = 0.35 + 0.6 * (i / path.length);
    ctx.beginPath();
    ctx.arc(point.x, point.y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
  // Broom target where the skip wants the stone to finish.
  const end = view.aimTarget || path[path.length - 1];
  ctx.strokeStyle = "#ff7a2f";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(end.x, end.y, STONE_RADIUS + 3, 0, Math.PI * 2);
  ctx.stroke();
  line(ctx, end.x - 10, end.y, end.x + 10, end.y);
  line(ctx, end.x, end.y - 10, end.x, end.y + 10);
  ctx.fillStyle = "#c24e12";
  ctx.font = "900 13px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("BROOM", end.x, end.y - STONE_RADIUS - 12);
}

function drawParticles(ctx, view) {
  for (const p of view.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawButton(ctx, rect, label, active) {
  ctx.fillStyle = active ? "#ffd166" : "rgba(16, 34, 80, 0.92)";
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
  ctx.fill();
  ctx.strokeStyle = active ? "#fff3d6" : "rgba(140,180,255,0.55)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = active ? "#5c3a00" : "#eaf2ff";
  ctx.font = "900 16px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 6);
}

function drawBottomBar(ctx, view) {
  ctx.fillStyle = "rgba(7, 16, 44, 0.88)";
  roundRect(ctx, 18, 592, STAGE.width - 36, 112, 16);
  ctx.fill();
  ctx.strokeStyle = "rgba(140, 180, 255, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Stones remaining as little granite pips.
  for (const teamId of ["ember", "glacier"]) {
    const team = TEAMS[teamId];
    const rowY = teamId === "ember" ? 622 : 656;
    ctx.textAlign = "left";
    ctx.fillStyle = team.text;
    ctx.font = "800 13px 'Trebuchet MS', Verdana, sans-serif";
    ctx.fillText(team.name, 38, rowY + 4);
    for (let i = 0; i < view.stonesPerTeam; i++) {
      const x = 118 + i * 25;
      const remaining = i < view.stonesPerTeam - view.thrown[teamId];
      ctx.fillStyle = remaining ? team.handle : "rgba(255,255,255,0.14)";
      ctx.beginPath();
      ctx.arc(x, rowY, 9, 0, Math.PI * 2);
      ctx.fill();
      if (remaining) {
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.beginPath();
        ctx.arc(x - 2.5, rowY - 2.5, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Commentary / instruction strip.
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 21px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillText(view.message, 640, 630);
  ctx.fillStyle = "#a9c2ff";
  ctx.font = "600 14.5px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillText(view.subMessage, 640, 656);
  if (view.lyingText) {
    ctx.fillStyle = "#7ee8c7";
    ctx.font = "800 14px 'Trebuchet MS', Verdana, sans-serif";
    ctx.fillText(view.lyingText, 640, 682);
  }

  drawButton(ctx, LAYOUT.fastButton, view.fast ? "FAST ×2.5" : "SPEED ×1", view.fast);
  drawButton(ctx, LAYOUT.muteButton, view.muted ? "SOUND OFF" : "SOUND ON", false);

  if (view.phase === "aim") drawWeightMeter(ctx, view);
}

function drawWeightMeter(ctx, view) {
  // A skip's call card on the ice, clear of the commentary strip.
  const panelX = 72;
  const panelY = 468;
  const w = 318;
  const x = panelX + 16;
  const y = panelY + 44;
  const h = 16;
  ctx.fillStyle = "rgba(7, 16, 44, 0.86)";
  roundRect(ctx, panelX, panelY, w + 32, 78, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 209, 102, 0.5)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  const frac = Math.min(1, Math.max(0, (view.aimSpeed - 240) / (620 - 240)));
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, "#25c7e8");
  grad.addColorStop(0.55, "#7ee8c7");
  grad.addColorStop(0.8, "#ffd166");
  grad.addColorStop(1, "#ff7a2f");
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, Math.max(14, w * frac), h, 8);
  ctx.fill();
  const weight = weightLabel(view.aimSpeed);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 16px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`WEIGHT: ${weight.label}`, x, panelY + 26);
  ctx.fillStyle = "#ffd166";
  ctx.font = "900 14px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(view.aimSpin < 0 ? "CURL ⟲ IN-TURN" : "CURL ⟳ OUT-TURN", panelX + w + 16, panelY + 26);
  ctx.fillStyle = "#a9c2ff";
  ctx.font = "600 12.5px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(weight.hint, x, panelY + 72);
}

function drawTitleOverlay(ctx, view) {
  ctx.fillStyle = "rgba(4, 10, 34, 0.62)";
  ctx.fillRect(0, 132, STAGE.width, 452);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 64px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillText("AURORA SHEET", 640, 238);
  ctx.fillStyle = "#7ee8c7";
  ctx.font = "800 21px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillText("Curling under the northern lights — Ember Foxes vs Glacier Owls", 640, 272);
  ctx.fillStyle = "#dbe8ff";
  ctx.font = "600 16.5px 'Trebuchet MS', Verdana, sans-serif";
  const lines = [
    "Mouse aims the broom · wheel or W/S sets weight · Q/E chooses curl · click or SPACE delivers",
    "Hold mouse or SPACE while your stone slides to SWEEP it farther and straighter",
    "Closest stone to the button scores the end · the hammer throws last · guards are safe for 4 stones",
  ];
  lines.forEach((text, i) => ctx.fillText(text, 640, 312 + i * 27));

  drawButton(ctx, LAYOUT.clubButton, "CLUB SKIP", view.difficultyName === "club");
  drawButton(ctx, LAYOUT.proButton, "PRO SKIP", view.difficultyName === "pro");
  drawButton(ctx, LAYOUT.endsButton, `${view.endsTotal} ENDS`, false);
  const start = LAYOUT.startButton;
  ctx.fillStyle = "#ff7a2f";
  roundRect(ctx, start.x, start.y, start.w, start.h, 14);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 24px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillText("▶  SLIDE OUT — PLAY", start.x + start.w / 2, start.y + start.h / 2 + 8);
}

function drawEndBanner(ctx, view) {
  if (view.phase !== "endScore" && view.phase !== "matchEnd") return;
  ctx.fillStyle = "rgba(4, 10, 34, 0.55)";
  ctx.fillRect(0, 150, STAGE.width, 300);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd166";
  ctx.font = "900 52px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillText(view.bannerTitle, 640, 268);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 21px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillText(view.bannerSub, 640, 308);
  drawButton(
    ctx,
    LAYOUT.nextButton,
    view.phase === "matchEnd" ? "PLAY AGAIN" : `END ${view.end + 1} — SLIDE OUT`,
    true,
  );
}

export function drawScene(ctx, view) {
  drawNightSky(ctx, view.time);
  drawScoreboard(ctx, view);
  drawSheet(ctx);
  drawSweepTrail(ctx, view);
  drawAimGuide(ctx, view);
  const countingIds = new Set(view.countingIds || []);
  for (const stone of view.stones) {
    if (stone.fade <= 0) continue;
    drawStone(ctx, stone, countingIds.has(stone.id));
  }
  drawCurler(ctx, view);
  if (view.phase === "aim" || view.phase === "aiThink") {
    // The stone waiting in the hack, handle set for the called turn.
    drawStone(ctx, {
      team: view.turnTeam,
      x: SHEET.hackX + 6,
      y: SHEET.centerY,
      angle: view.aimSpin < 0 ? 2.4 : 0.7,
      fade: 1,
    }, false);
  }
  drawSweepers(ctx, view);
  drawParticles(ctx, view);
  drawBottomBar(ctx, view);
  if (view.phase === "title") drawTitleOverlay(ctx, view);
  drawEndBanner(ctx, view);
}
