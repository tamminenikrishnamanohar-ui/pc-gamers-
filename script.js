
// JingleRush - Christmas Gift Dash
// Original music and sound effects are generated with Web Audio.

// ---------- Game settings ----------

const GAME_TIME = 60;
const START_LIVES = 3;
const WISH_TIME = 7;
const PLAYER_SPEED = 330;
const STORE_KEY = "jinglerush_scores";

const W = 480;
const H = 640;

const GIFTS = {
  normal: { points: 10, box: "#D94C4C", ribbon: "#FFD66B" },
  golden: { points: 30, box: "#FFD66B", ribbon: "#D94C4C" },
  magic: { points: 50, box: "#72C69B", ribbon: "#F5F5F0" }
};

const $ = id => document.getElementById(id);

const canvas = $("game");
const ctx = canvas.getContext("2d");

const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Game state ----------

let state = "menu";

let player;
let items = [];
let popups = [];

let score = 0;
let lives = START_LIVES;
let timeLeft = GAME_TIME;

let spawnTimer = 0;
let safeTime = 0;
let shake = 0;
let countdown = 0;

let playerName = "Player";
let bestScore = 0;
let beaten = false;

let wish = "normal";
let wishTimer = WISH_TIME;

let target = null;
const keys = {};

let last = 0;
let animationId = null;

// ---------- Sound and original music ----------

let soundOn = true;
let audio = null;
let musicTimer = null;
let musicStep = 0;
let musicNextTime = 0;

const melody = [
  659, 659, 659, 0,
  659, 659, 659, 0,
  659, 784, 523, 587,
  659, 0, 0, 0,

  698, 698, 698, 698,
  698, 659, 659, 659,
  659, 587, 587, 659,
  587, 0, 784, 0
];

const musicBeat = 0.28;

// Get or create the audio engine.
function getAudio() {
  if (!audio) {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return null;

    audio = new AudioContextClass();
  }

  if (audio.state === "suspended") {
    audio.resume().catch(() => {});
  }

  return audio;
}

// Play an individual musical note.
function playTone(freq, start, duration, volume = 0.06, type = "triangle") {
  if (!soundOn || !freq) return;

  const ac = getAudio();
  if (!ac) return;

  try {
    const oscillator = ac.createOscillator();
    const gain = ac.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      start + duration
    );

    oscillator.connect(gain);
    gain.connect(ac.destination);

    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  } catch (error) {
    // Audio should never interrupt gameplay.
  }
}

// Sound effects.
function beep(freq, length = 0.12, type = "triangle") {
  const ac = getAudio();
  if (!ac || !soundOn) return;

  playTone(freq, ac.currentTime, length, 0.08, type);
}

// Schedule background Christmas music.
function scheduleMusic() {
  if (!soundOn || state !== "playing") return;

  const ac = getAudio();
  if (!ac) return;

  while (musicNextTime < ac.currentTime + 0.35) {
    const note = melody[musicStep % melody.length];

    if (note) {
      // Increased background music volume.
      playTone(note, musicNextTime, musicBeat * 0.8, 0.09);
    }

    musicNextTime += musicBeat;
    musicStep++;
  }
}

// Start background music.
function startMusic() {
  stopMusic();

  if (!soundOn || state !== "playing") return;

  const ac = getAudio();
  if (!ac) return;

  musicNextTime = ac.currentTime + 0.05;

  scheduleMusic();

  musicTimer = window.setInterval(scheduleMusic, 100);
}

// Stop background music.
function stopMusic() {
  if (musicTimer !== null) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
}

// Different melody when the game ends.
function playEndJingle() {
  if (!soundOn) return;

  const ac = getAudio();
  if (!ac) return;

  const now = ac.currentTime + 0.05;

  [523, 659, 784, 1047].forEach((note, i) => {
    playTone(note, now + i * 0.16, 0.35, 0.07);
  });
}

// ---------- Snow ----------

const snow = Array.from({ length: 70 }, () => ({
  x: Math.random() * W,
  y: Math.random() * H,
  r: Math.random() * 2 + 0.8
}));

// ---------- Leaderboard ----------

function loadScores() {
  try {
    const data = JSON.parse(localStorage.getItem(STORE_KEY));

    if (!Array.isArray(data)) return [];

    return data.filter(entry =>
      entry &&
      typeof entry.name === "string" &&
      entry.name.trim().length > 0 &&
      Number.isFinite(entry.score) &&
      entry.score >= 0
    );
  } catch (error) {
    return [];
  }
}

// Keep one highest score per player.
// Store all player records, but display only the top ten.
function saveScore(entry) {
  const list = loadScores();

  const cleanName = entry.name.trim().slice(0, 12);
  const normalizedName = cleanName.toLowerCase();

  const existing = list.find(
    player => player.name.trim().toLowerCase() === normalizedName
  );

  if (existing) {
    if (entry.score > existing.score) {
      existing.score = entry.score;
      existing.name = cleanName;
    }
  } else {
    list.push({
      name: cleanName,
      score: entry.score
    });
  }

  list.sort((a, b) => b.score - a.score);

  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(list));
  } catch (error) {
    // The game can still finish if storage is unavailable.
  }

  const top = list.slice(0, 10);

  const rank = top.findIndex(
    player => player.name.trim().toLowerCase() === normalizedName
  );

  return { top, rank };
}

function showBoards(list, highlight = -1) {
  document.querySelectorAll(".board").forEach(board => {
    board.replaceChildren();

    if (list.length === 0) {
      board.textContent = "No scores yet. Be the first player!";
      return;
    }

    list.slice(0, 10).forEach((entry, index) => {
      const li = document.createElement("li");
      const points = document.createElement("span");

      li.textContent = entry.name;
      points.textContent = entry.score;

      li.appendChild(points);

      if (index === highlight) {
        li.className = "you";
      }

      board.appendChild(li);
    });
  });
}

// ---------- Screen management ----------

function show(id) {
  ["menu", "paused", "over", "boardScreen"].forEach(screen => {
    $(screen).hidden = screen !== id;
  });
}

// ---------- Start and restart ----------

function startGame() {
  playerName = $("name").value.trim().slice(0, 12) || "Player";
  $("name").value = playerName;

  player = {
    x: W / 2,
    y: H - 90,
    dir: 1
  };

  items = [];
  popups = [];

  score = 0;
  lives = START_LIVES;
  timeLeft = GAME_TIME;

  spawnTimer = 0.4;
  safeTime = 0;
  shake = 0;
  countdown = 3;

  beaten = false;
  target = null;

  const saved = loadScores();

  const personalRecord = saved.find(
    entry => entry.name.trim().toLowerCase() === playerName.toLowerCase()
  );

  bestScore = personalRecord ? personalRecord.score : 0;

  newWish();

  Object.keys(keys).forEach(key => keys[key] = false);

  state = "playing";

  show(null);
  $("hud").hidden = false;

  updateHud();

  document.activeElement.blur();

  beep(660);
  startMusic();
}

// ---------- Pause and end ----------

function togglePause() {
  if (state === "playing") {
    state = "paused";
    stopMusic();

    Object.keys(keys).forEach(key => keys[key] = false);

    target = null;
    show("paused");

  } else if (state === "paused") {
    state = "playing";
    show(null);

    document.activeElement.blur();
    startMusic();
  }
}

function endGame() {
  if (state !== "playing") return;

  state = "over";
  stopMusic();

  const previousBest = bestScore;

  const { top, rank } = saveScore({
    name: playerName,
    score
  });

  $("overTitle").textContent =
    lives > 0 ? "Time's up!" : "Out of lives";

  $("finalScore").textContent = score;

  if (score === 0) {
    $("message").textContent =
      "No presents this time. Give it another go!";

  } else if (score > previousBest) {
    $("message").textContent =
      "New personal best! Amazing work!";

  } else if (score === previousBest) {
    $("message").textContent =
      "You matched your personal best!";

  } else {
    $("message").textContent =
      `Only ${previousBest - score} points behind your personal best of ${previousBest}. Try again!`;
  }

  showBoards(top, rank);

  $("hud").hidden = true;

  show("over");
  $("over").scrollTop = 0;

  playEndJingle();
}

function updateHud() {
  $("score").textContent = score;
  $("time").textContent = Math.ceil(timeLeft);
  $("lives").textContent =
    "♥".repeat(lives) + "♡".repeat(START_LIVES - lives);
  $("best").textContent = Math.max(bestScore, score);
}

// ---------- Gift and obstacle spawning ----------

function spawnItem(level) {
  const random = Math.random();

  let type;

  if (random < 0.22 + level * 0.18) {
    type = "ice";
  } else if (random < 0.52) {
    type = wish;
  } else if (random < 0.82) {
    type = "normal";
  } else if (random < 0.96) {
    type = "golden";
  } else {
    type = "magic";
  }

  items.push({
    type,
    x: 30 + Math.random() * (W - 60),
    y: -30,
    speed: 160 + level * 190 + Math.random() * 50,
    done: false
  });
}

// ---------- Game updates ----------

function update(dt) {
  safeTime = Math.max(0, safeTime - dt);
  shake = Math.max(0, shake - dt);

  movePlayer(dt);
  updatePopups(dt);

  // Countdown before the actual 60-second game.
  if (countdown > 0) {
    countdown = Math.max(0, countdown - dt);
    return;
  }

  timeLeft = Math.max(0, timeLeft - dt);

  const level = 1 - timeLeft / GAME_TIME;

  wishTimer -= dt;

  if (wishTimer <= 0) {
    newWish();
  }

  spawnTimer -= dt;

  if (spawnTimer <= 0) {
    spawnItem(level);
    spawnTimer = Math.max(0.3, 0.65 - level * 0.33);
  }

  items.forEach(item => {
    item.y += item.speed * dt;

    if (!item.done && isTouching(item)) {
      collect(item);
    }
  });

  items = items.filter(item =>
    !item.done && item.y < H + 40
  );

  updateHud();

  if (lives <= 0 || timeLeft <= 0) {
    endGame();
  }
}

// ---------- Player movement ----------

function movePlayer(dt) {
  let dx =
    (keys.arrowright || keys.d ? 1 : 0) -
    (keys.arrowleft || keys.a ? 1 : 0);

  let dy =
    (keys.arrowdown || keys.s ? 1 : 0) -
    (keys.arrowup || keys.w ? 1 : 0);

  const step = PLAYER_SPEED * dt;

  if (dx || dy) {
    target = null;

    if (dx && dy) {
      dx *= Math.SQRT1_2;
      dy *= Math.SQRT1_2;
    }

    player.x += dx * step;
    player.y += dy * step;

  } else if (target) {
    dx = target.x - player.x;
    dy = target.y - player.y;

    const distance = Math.hypot(dx, dy);
    const movement = Math.min(distance, step * 1.4);

    if (distance > 1) {
      player.x += dx / distance * movement;
      player.y += dy / distance * movement;
    } else {
      target = null;
    }
  }

  if (Math.abs(dx) > 0.5) {
    player.dir = Math.sign(dx);
  }

  player.x = Math.max(58, Math.min(W - 58, player.x));
  player.y = Math.max(120, Math.min(H - 40, player.y));
}

function isTouching(item) {
  return (
    Math.abs(item.x - player.x) < 52 &&
    Math.abs(item.y - player.y) < 34
  );
}

// ---------- Collecting presents ----------

function collect(item) {
  if (item.type === "ice") {
    if (safeTime > 0) {
      item.done = true;
      return;
    }

    lives--;
    safeTime = 1.2;
    shake = 0.3;

    addPopup("Ouch! -1 life", "#ff9a9a");

    beep(120, 0.3, "sawtooth");

  } else {
    const wished = item.type === wish;

    const points =
      GIFTS[item.type].points * (wished ? 2 : 1);

    score += points;

    addPopup(
      (wished ? "Wish! +" : "+") + points,
      GIFTS[item.type].box
    );

    beep(400 + points * 10);

    checkBest();
  }

  item.done = true;
}

function newWish() {
  const choices = Object.keys(GIFTS).filter(
    type => type !== wish
  );

  wish = choices[Math.floor(Math.random() * choices.length)];
  wishTimer = WISH_TIME;
}

function checkBest() {
  if (beaten || score <= bestScore) return;

  beaten = true;

  addPopup("New personal best!", "#FFD66B", -70);
  beep(880, 0.4);
}

// ---------- Floating messages ----------

function addPopup(text, color, offset = -40) {
  popups.push({
    text,
    color,
    x: player.x,
    y: player.y + offset,
    life: 0.8
  });
}

function updatePopups(dt) {
  popups.forEach(popup => {
    popup.y -= 50 * dt;
    popup.life -= dt;
  });

  popups = popups.filter(popup => popup.life > 0);
}

// ---------- Drawing helpers ----------

function circle(x, y, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function rect(x, y, width, height, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

function shape(color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();

  points.forEach(([x, y], index) => {
    if (index === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });

  ctx.closePath();
  ctx.fill();
}

// ---------- Background ----------

const sky = ctx.createLinearGradient(0, 0, 0, H);

sky.addColorStop(0, "#081a2e");
sky.addColorStop(1, "#1d5446");

function drawBackground(dt) {
  rect(0, 0, W, H, sky);

  // Crescent moon.
  circle(390, 110, 34, "#fff3c4");
  circle(404, 100, 30, "#0c2338");

  // Snowy hills.
  circle(80, 850, 290, "#9fc4bd");
  circle(430, 880, 300, "#c4ddd8");

  // Christmas trees.
  [
    [30, 590],
    [85, 615],
    [400, 600],
    [450, 575],
    [345, 628]
  ].forEach(([x, y]) => {
    rect(x - 4, y, 8, 14, "#4a2f1d");

    for (let i = 0; i < 3; i++) {
      const top = y - 75 + i * 20;
      const half = 16 + i * 7;

      shape("#0f3d2c", [
        [x, top],
        [x + half, top + 35],
        [x - half, top + 35]
      ]);
    }

    circle(x, y - 75, 3, "#FFD66B");
  });

  // Falling snow.
  snow.forEach(flake => {
    flake.y = (flake.y + flake.r * 25 * dt) % H;
    circle(flake.x, flake.y, flake.r, "rgba(255,255,255,0.75)");
  });
}

// ---------- Drawing presents and ice ----------

function drawItem(item) {
  ctx.save();
  ctx.translate(item.x, item.y);

  if (item.type === "ice") {
    shape("#bfe9ff", [
      [0, -22],
      [9, -8],
      [21, -5],
      [13, 8],
      [15, 20],
      [0, 13],
      [-16, 19],
      [-12, 5],
      [-21, -7],
      [-8, -9]
    ]);

    shape("#ffffff", [
      [0, -18],
      [5, -3],
      [-8, 3],
      [-6, -7]
    ]);

    shape("#6fb8de", [
      [0, 13],
      [13, 8],
      [5, -3],
      [-8, 3]
    ]);

  } else {
    const gift = GIFTS[item.type];

    if (item.type !== "normal") {
      ctx.globalAlpha = 0.25;
      circle(0, 0, 28, gift.box);
      ctx.globalAlpha = 1;
    }

    rect(-15, -9, 30, 25, gift.box);
    rect(-15, -2, 30, 3, "rgba(0,0,0,0.2)");
    rect(-18, -12, 36, 9, gift.box);
    rect(-4, -12, 8, 28, gift.ribbon);

    circle(-7, -15, 6, gift.ribbon);
    circle(7, -15, 6, gift.ribbon);

    if (item.type === "magic") {
      ctx.fillStyle = "#fff";
      ctx.font = "16px sans-serif";
      ctx.fillText("✦", 13, -16);
    }
  }

  ctx.restore();
}

// ---------- Reindeer ----------

function drawReindeer(x, y) {
  rect(x - 12, y - 4, 24, 13, "#a9713f");
  rect(x - 10, y + 8, 4, 12, "#7b4f2a");
  rect(x + 6, y + 8, 4, 12, "#7b4f2a");

  rect(x + 7, y - 14, 7, 13, "#a9713f");

  circle(x + 13, y - 15, 7, "#a9713f");
  circle(x + 20, y - 13, 3, "#ff4545");
  circle(x + 14, y - 17, 1.5, "#000");

  ctx.strokeStyle = "#e8d3a8";
  ctx.lineWidth = 2;

  ctx.beginPath();

  ctx.moveTo(x + 11, y - 21);
  ctx.lineTo(x + 6, y - 32);

  ctx.moveTo(x + 8, y - 26);
  ctx.lineTo(x + 2, y - 27);

  ctx.moveTo(x + 14, y - 21);
  ctx.lineTo(x + 18, y - 31);

  ctx.stroke();
}

// ---------- Santa's sleigh ----------

function drawPlayer() {
  if (safeTime > 0 && Math.floor(safeTime * 10) % 2 === 0) {
    return;
  }

  ctx.save();

  ctx.translate(player.x, player.y);
  ctx.scale(player.dir, 1);

  // Harness and reindeer.
  rect(8, 2, 22, 2, "#FFD66B");
  drawReindeer(34, 0);

  // Gift sack.
  circle(-34, -8, 13, "#8a5a32");
  rect(-39, -26, 10, 8, "#72C69B");

  // Santa's body and face.
  circle(-13, -12, 11, "#D94C4C");
  circle(-11, -25, 8, "#f2c29b");
  circle(-9, -19, 7, "#fff");
  circle(-8, -27, 1.5, "#000");

  // Santa's hat.
  shape("#D94C4C", [
    [-20, -29],
    [-3, -30],
    [-23, -44]
  ]);

  rect(-19, -32, 17, 5, "#fff");
  circle(-23, -44, 4, "#fff");

  // Sleigh.
  shape("#c62f3a", [
    [-48, -12],
    [-38, -6],
    [2, -6],
    [12, -14],
    [8, 12],
    [-40, 12]
  ]);

  rect(-42, -2, 50, 4, "#FFD66B");

  // Sleigh runners.
  ctx.strokeStyle = "#FFD66B";
  ctx.lineWidth = 4;

  ctx.beginPath();

  ctx.moveTo(-44, 21);
  ctx.lineTo(6, 21);
  ctx.quadraticCurveTo(20, 20, 16, 9);

  ctx.moveTo(-30, 12);
  ctx.lineTo(-30, 21);

  ctx.moveTo(-5, 12);
  ctx.lineTo(-5, 21);

  ctx.stroke();
  ctx.restore();
}

// ---------- Wish and countdown ----------

function drawGuides() {
  ctx.textAlign = "center";
  ctx.fillStyle = "#F5F5F0";
  ctx.font = "bold 16px Georgia";

  ctx.fillText("Wish: double points", W / 2 - 20, 92);

  drawItem({
    type: wish,
    x: W / 2 + 90,
    y: 86
  });

  if (countdown > 0) {
    ctx.fillStyle = "#FFD66B";
    ctx.font = "bold 96px Georgia";

    ctx.fillText(
      Math.ceil(countdown),
      W / 2,
      H / 2
    );
  }
}

// ---------- Main animation loop ----------

function loop(now) {
  const dt = last
    ? Math.min((now - last) / 1000, 0.05)
    : 0;

  last = now;

  if (state === "playing") {
    update(dt);
  }

  ctx.save();

  if (shake > 0 && !calm && state === "playing") {
    ctx.translate(
      Math.random() * 8 - 4,
      Math.random() * 8 - 4
    );
  }

  drawBackground(state === "paused" ? 0 : dt);

  if (
    state === "playing" ||
    state === "paused"
  ) {
    items.forEach(drawItem);

    drawPlayer();
    drawGuides();

    ctx.font = "bold 22px Georgia";
    ctx.textAlign = "center";

    popups.forEach(popup => {
      ctx.fillStyle = popup.color;
      ctx.fillText(popup.text, popup.x, popup.y);
    });
  }

  ctx.restore();

  animationId = requestAnimationFrame(loop);
}

// ---------- Keyboard controls ----------

window.addEventListener("keydown", event => {
  const key = event.key.toLowerCase();

  if (
    (key === "p" || key === "escape") &&
    !event.repeat
  ) {
    togglePause();
  }

  if (state === "playing") {
    keys[key] = true;

    if (
      key.startsWith("arrow") ||
      key === " "
    ) {
      event.preventDefault();
    }
  }
});

window.addEventListener("keyup", event => {
  keys[event.key.toLowerCase()] = false;
});

window.addEventListener("blur", () => {
  Object.keys(keys).forEach(key => {
    keys[key] = false;
  });
});

// Automatically pause if the player leaves the page.
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "playing") {
    togglePause();
  }
});

// ---------- Mouse and touch controls ----------

function pointTo(event) {
  const box = canvas.getBoundingClientRect();

  target = {
    x: (event.clientX - box.left) * W / box.width,
    y:
      (event.clientY - box.top) * H / box.height -
      (event.pointerType === "touch" ? 60 : 0)
  };
}

canvas.addEventListener("pointerdown", event => {
  if (state !== "playing") return;

  canvas.setPointerCapture(event.pointerId);
  pointTo(event);
});

canvas.addEventListener("pointermove", event => {
  if (
    state === "playing" &&
    (event.buttons || event.pointerType === "touch")
  ) {
    pointTo(event);
  }
});

canvas.addEventListener("pointerup", () => {
  target = null;
});

canvas.addEventListener("pointercancel", () => {
  target = null;
});

// ---------- Button controls ----------

$("startForm").addEventListener("submit", event => {
  event.preventDefault();
  startGame();
});

$("again").addEventListener("click", startGame);

$("home").addEventListener("click", () => {
  stopMusic();
  state = "menu";
  $("hud").hidden = true;
  show("menu");
});

$("showBoard").addEventListener("click", () => {
  showBoards(loadScores());
  show("boardScreen");
});

$("back").addEventListener("click", () => {
  show("menu");
});

$("pause").addEventListener("click", togglePause);

$("resume").addEventListener("click", togglePause);

$("mute").addEventListener("click", () => {
  soundOn = !soundOn;

  $("mute").textContent = soundOn ? "Sound on" : "Sound off";
  $("mute").setAttribute("aria-pressed", String(!soundOn));

  if (soundOn && state === "playing") {
    startMusic();
  } else {
    stopMusic();
  }

  $("mute").blur();
});

// ---------- Initial setup ----------

showBoards(loadScores());

$("hud").hidden = true;

if (animationId === null) {
  animationId = requestAnimationFrame(loop);
}