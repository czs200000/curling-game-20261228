// Aurora Sheet — shared rink geometry, teams and tuning.
// All distances are canvas pixels on the 1280x720 stage; the sheet is
// drawn top-down, hack on the left, house on the right.

export const STAGE = { width: 1280, height: 720 };

export const SHEET = {
  left: 56,
  right: 1224,
  top: 148,
  bottom: 562,
  hackX: 148,
  hogX: 448,
  teeX: 1012,
  backX: 1188,
  centerY: 355,
  houseRings: [152, 104, 58, 19], // outer ring to button
};

export const STONE_RADIUS = 17;

export const TEAMS = {
  ember: {
    id: "ember",
    name: "EMBER",
    club: "Ember Foxes",
    handle: "#ff7a2f",
    handleDark: "#c24e12",
    glow: "rgba(255, 122, 47, 0.55)",
    text: "#ffb37e",
  },
  glacier: {
    id: "glacier",
    name: "GLACIER",
    club: "Glacier Owls",
    handle: "#25c7e8",
    handleDark: "#0e7fa3",
    glow: "rgba(37, 199, 232, 0.55)",
    text: "#9be7f7",
  },
};

export const MATCH = {
  ends: 8,
  stonesPerTeam: 8,
  playerTeam: "ember",
  aiTeam: "glacier",
};

// Delivery weights, in pixels per second at release. The labels are the
// words curlers actually call across the sheet.
export const WEIGHTS = [
  { max: 300, label: "GUARD", hint: "stops short, in front of the house" },
  { max: 392, label: "DRAW", hint: "slides into the house and stays" },
  { max: 468, label: "HIT & ROLL", hint: "clips a stone and rolls aside" },
  { max: 620, label: "TAKEOUT", hint: "removes a stone with authority" },
];

export const PHYSICS = {
  friction: 82, // px/s^2 of ice drag on a sliding stone
  curlAccel: 15.5, // peak sideways acceleration from rotation
  curlRampSpeed: 210, // curl bites harder below this speed
  restitution: 0.93, // stone-on-stone bounciness
  stopSpeed: 4, // below this a stone is at rest
  sweepFrictionCut: 0.38, // sweeping removes this share of drag
  sweepCurlCut: 0.62, // sweeping straightens the line by this share
};

export function weightLabel(speed) {
  for (const w of WEIGHTS) if (speed <= w.max) return w;
  return WEIGHTS[WEIGHTS.length - 1];
}

export function otherTeam(teamId) {
  return teamId === "ember" ? "glacier" : "ember";
}
