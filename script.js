const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreElement = document.getElementById("score");
const speedElement = document.getElementById("speed");
const finalScoreElement = document.getElementById("finalScore");
const startOverlay = document.getElementById("startOverlay");
const gameOverOverlay = document.getElementById("gameOverOverlay");
const startButton = document.getElementById("startButton");
const restartButton = document.getElementById("restartButton");

// Main tuning values live here so the game is easy to adjust later.
const config = {
  steeringSpeed: 360,
  baseSpeed: 250,
  minSpeed: 170,
  maxSpeed: 460,
  speedStep: 150,
  obstacleMinSpeed: 120,
  obstacleSpeedScale: 0.55,
  spawnEveryMs: 1150,
  minSpawnEveryMs: 620,
  spawnSpeedup: 15,
  scoreRate: 12,
  lanePadding: 18,
  playerWidth: 48,
  playerHeight: 88,
  obstacleWidth: 46,
  obstacleHeight: 84,
  curveAmplitude: 85,
  curveFrequency: 0.0042,
  curvePushStrength: 2.3,
  jumpDuration: 0.7,
  jumpHeight: 52,
  hazardChance: 0.34
};

const state = {
  running: false,
  gameOver: false,
  animationId: null,
  lastTimestamp: 0,
  score: 0,
  roadOffset: 0,
  spawnTimer: 0,
  speed: config.baseSpeed,
  roadCenterAtPlayer: 0,
  keys: {
    left: false,
    right: false,
    up: false,
    down: false
  },
  player: {
    x: 0,
    y: 0,
    width: config.playerWidth,
    height: config.playerHeight,
    jumpTimer: 0,
    jumping: false
  },
  obstacles: []
};

function resizeCanvas() {
  const width = Math.min(window.innerWidth * 0.92, 900);
  const height = Math.min(window.innerHeight * 0.72, 720);

  canvas.width = Math.max(320, Math.floor(width));
  canvas.height = Math.max(460, Math.floor(height));
  state.player.y = canvas.height - state.player.height - 24;
  state.roadCenterAtPlayer = getRoadCenter(state.player.y);

  if (!state.running) {
    state.player.x = state.roadCenterAtPlayer - state.player.width / 2;
    draw();
  }
}

function startGame() {
  if (state.running) {
    return;
  }

  restartGameState();
  state.running = true;
  state.gameOver = false;
  state.lastTimestamp = 0;

  startOverlay.classList.remove("visible");
  gameOverOverlay.classList.remove("visible");

  state.animationId = requestAnimationFrame(gameLoop);
}

// Reset all the moving pieces so every new run starts cleanly.
function restartGameState() {
  state.score = 0;
  state.roadOffset = 0;
  state.spawnTimer = 0;
  state.speed = config.baseSpeed;
  state.obstacles = [];
  state.keys.left = false;
  state.keys.right = false;
  state.keys.up = false;
  state.keys.down = false;
  state.player.jumpTimer = 0;
  state.player.jumping = false;
  state.player.y = canvas.height - state.player.height - 24;
  state.roadCenterAtPlayer = getRoadCenter(state.player.y);
  state.player.x = state.roadCenterAtPlayer - state.player.width / 2;
  scoreElement.textContent = "0";
  speedElement.textContent = Math.round(state.speed).toString();
  finalScoreElement.textContent = "0";
}

function restartGame() {
  if (state.animationId) {
    cancelAnimationFrame(state.animationId);
  }

  state.running = false;
  state.gameOver = false;
  state.animationId = null;
  startGame();
}

function endGame() {
  state.running = false;
  state.gameOver = true;

  if (state.animationId) {
    cancelAnimationFrame(state.animationId);
    state.animationId = null;
  }

  finalScoreElement.textContent = Math.floor(state.score).toString();
  gameOverOverlay.classList.add("visible");
}

// Create one obstacle in a random lane near the top of the road.
function spawnObstacle() {
  const type = Math.random() < config.hazardChance ? randomHazardType() : "car";
  const laneShift = [-1, 0, 1][Math.floor(Math.random() * 3)];
  const obstacle = {
    type,
    laneShift,
    x: 0,
    y: -config.obstacleHeight - 20,
    width: config.obstacleWidth,
    height: config.obstacleHeight,
    sway: 0,
    swaySpeed: 0,
    color: randomCarColor()
  };

  if (type === "hay") {
    obstacle.width = 40;
    obstacle.height = 40;
  }

  if (type === "frogger") {
    obstacle.width = 36;
    obstacle.height = 30;
    obstacle.sway = Math.random() * Math.PI * 2;
    obstacle.swaySpeed = 3 + Math.random() * 2;
  }

  setObstacleX(obstacle);
  state.obstacles.push(obstacle);
}

function updateGame(deltaTime) {
  const difficultyBoost = state.score * 0.012;
  const currentRoadSpeed = state.speed + difficultyBoost * 4;
  const currentObstacleSpeed = config.obstacleMinSpeed + currentRoadSpeed * config.obstacleSpeedScale + difficultyBoost * 3;
  const currentSpawnEvery = Math.max(
    config.minSpawnEveryMs,
    config.spawnEveryMs - difficultyBoost * config.spawnSpeedup * 10
  );

  updateSpeed(deltaTime);
  updateJump(deltaTime);
  movePlayer(deltaTime, config.steeringSpeed);

  state.roadOffset += currentRoadSpeed * deltaTime;
  state.spawnTimer += deltaTime * 1000;
  state.score += config.scoreRate * deltaTime;
  scoreElement.textContent = Math.floor(state.score).toString();
  speedElement.textContent = Math.round(state.speed).toString();

  if (state.spawnTimer >= currentSpawnEvery) {
    state.spawnTimer = 0;
    spawnObstacle();
  }

  state.obstacles.forEach((obstacle) => {
    obstacle.y += currentObstacleSpeed * deltaTime;

    if (obstacle.type === "frogger") {
      obstacle.sway += obstacle.swaySpeed * deltaTime;
    }

    setObstacleX(obstacle);
  });

  state.obstacles = state.obstacles.filter((obstacle) => obstacle.y < canvas.height + obstacle.height + 20);

  if (checkCollision()) {
    endGame();
  }
}

function updateSpeed(deltaTime) {
  if (state.keys.up) {
    state.speed += config.speedStep * deltaTime;
  }

  if (state.keys.down) {
    state.speed -= config.speedStep * deltaTime;
  }

  state.speed = Math.max(config.minSpeed, Math.min(config.maxSpeed, state.speed));
}

function updateJump(deltaTime) {
  if (!state.player.jumping) {
    return;
  }

  state.player.jumpTimer -= deltaTime;

  if (state.player.jumpTimer <= 0) {
    state.player.jumpTimer = 0;
    state.player.jumping = false;
  }
}

function triggerJump() {
  if (!state.running || state.player.jumping) {
    return;
  }

  state.player.jumping = true;
  state.player.jumpTimer = config.jumpDuration;
}

function movePlayer(deltaTime, speed) {
  const currentCenter = getRoadCenter(state.player.y);
  const roadShift = currentCenter - state.roadCenterAtPlayer;
  state.roadCenterAtPlayer = currentCenter;
  state.player.x += roadShift * config.curvePushStrength;

  if (state.keys.left) {
    state.player.x -= speed * deltaTime;
  }

  if (state.keys.right) {
    state.player.x += speed * deltaTime;
  }

  const road = getRoadBoundsAtY(state.player.y + state.player.height * 0.5);
  const minX = road.left + config.lanePadding;
  const maxX = road.right - state.player.width - config.lanePadding;
  state.player.x = Math.max(minX, Math.min(maxX, state.player.x));
}

function checkCollision() {
  if (state.player.jumping) {
    return false;
  }

  const playerBox = getPlayerCollisionBox();
  return state.obstacles.some((obstacle) => rectanglesOverlap(playerBox, getObstacleCollisionBox(obstacle)));
}

function rectanglesOverlap(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawBackground();
  drawRoad();
  drawObstacles();
  drawPlayerCar();
}

// Draw the road, traffic, and player every animation frame.
function drawBackground() {
  ctx.fillStyle = "#86efac";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#22c55e";
  ctx.fillRect(0, 0, canvas.width * 0.16, canvas.height);
  ctx.fillRect(canvas.width * 0.84, 0, canvas.width * 0.16, canvas.height);
}

function drawRoad() {
  const sampleStep = 24;
  const roadWidth = getRoadWidth();
  const leftPoints = [];
  const rightPoints = [];

  for (let y = 0; y <= canvas.height + sampleStep; y += sampleStep) {
    const center = getRoadCenter(y);
    leftPoints.push({ x: center - roadWidth / 2, y });
    rightPoints.push({ x: center + roadWidth / 2, y });
  }

  ctx.beginPath();
  leftPoints.forEach((point, index) => {
    if (index === 0) {
      ctx.moveTo(point.x, point.y);
    } else {
      ctx.lineTo(point.x, point.y);
    }
  });

  for (let index = rightPoints.length - 1; index >= 0; index -= 1) {
    ctx.lineTo(rightPoints[index].x, rightPoints[index].y);
  }

  ctx.closePath();
  ctx.fillStyle = "#4b5563";
  ctx.fill();

  ctx.lineWidth = 8;
  ctx.strokeStyle = "#facc15";
  drawRoadEdge(leftPoints);
  drawRoadEdge(rightPoints);

  const laneOffsets = [-roadWidth / 6, roadWidth / 6];
  laneOffsets.forEach((offset) => {
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 6;

    for (let y = -70; y < canvas.height + 70; y += 78) {
      const dashY = (y + state.roadOffset) % (canvas.height + 78) - 78;
      const center = getRoadCenter(dashY + 24);
      ctx.beginPath();
      ctx.moveTo(center + offset, dashY);
      ctx.lineTo(center + offset, dashY + 46);
      ctx.stroke();
    }
  });
}

function drawPlayerCar() {
  const jumpLift = getJumpLift();
  const carY = state.player.y - jumpLift;

  if (state.player.jumping) {
    ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
    ctx.beginPath();
    ctx.ellipse(
      state.player.x + state.player.width / 2,
      state.player.y + state.player.height - 8,
      state.player.width * 0.42,
      10,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  drawCar(state.player.x, carY, state.player.width, state.player.height, "#ef4444", true);
}

function drawObstacles() {
  state.obstacles.forEach((obstacle) => {
    if (obstacle.type === "car") {
      drawCar(obstacle.x, obstacle.y, obstacle.width, obstacle.height, obstacle.color, false);
    } else if (obstacle.type === "hay") {
      drawHayBale(obstacle);
    } else {
      drawFrogger(obstacle);
    }
  });
}

function drawCar(x, y, width, height, color, isPlayer) {
  ctx.fillStyle = color;
  roundRect(ctx, x, y, width, height, 12, true);

  ctx.fillStyle = "#111827";
  ctx.fillRect(x + 4, y + 12, 8, 18);
  ctx.fillRect(x + width - 12, y + 12, 8, 18);
  ctx.fillRect(x + 4, y + height - 30, 8, 18);
  ctx.fillRect(x + width - 12, y + height - 30, 8, 18);

  ctx.fillStyle = isPlayer ? "#fde68a" : "#bfdbfe";
  roundRect(ctx, x + 9, y + 14, width - 18, 24, 8, true);

  ctx.fillStyle = isPlayer ? "#fef3c7" : "#dbeafe";
  roundRect(ctx, x + 9, y + 46, width - 18, 22, 8, true);

  ctx.fillStyle = isPlayer ? "#fb7185" : "#93c5fd";
  roundRect(ctx, x + 10, y + 8, width - 20, height - 16, 10, false);
}

function drawHayBale(obstacle) {
  ctx.fillStyle = "#eab308";
  roundRect(ctx, obstacle.x, obstacle.y, obstacle.width, obstacle.height, 10, true);

  ctx.strokeStyle = "#92400e";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(obstacle.x + obstacle.width * 0.28, obstacle.y + 4);
  ctx.lineTo(obstacle.x + obstacle.width * 0.28, obstacle.y + obstacle.height - 4);
  ctx.moveTo(obstacle.x + obstacle.width * 0.72, obstacle.y + 4);
  ctx.lineTo(obstacle.x + obstacle.width * 0.72, obstacle.y + obstacle.height - 4);
  ctx.moveTo(obstacle.x + 5, obstacle.y + obstacle.height * 0.5);
  ctx.lineTo(obstacle.x + obstacle.width - 5, obstacle.y + obstacle.height * 0.5);
  ctx.stroke();
}

function drawFrogger(obstacle) {
  ctx.fillStyle = "#22c55e";
  roundRect(ctx, obstacle.x, obstacle.y, obstacle.width, obstacle.height, 10, true);

  ctx.fillStyle = "#14532d";
  ctx.beginPath();
  ctx.arc(obstacle.x + 10, obstacle.y + 8, 4, 0, Math.PI * 2);
  ctx.arc(obstacle.x + obstacle.width - 10, obstacle.y + 8, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#dcfce7";
  ctx.beginPath();
  ctx.arc(obstacle.x + 10, obstacle.y + 8, 2, 0, Math.PI * 2);
  ctx.arc(obstacle.x + obstacle.width - 10, obstacle.y + 8, 2, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(context, x, y, width, height, radius, fill) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height - radius);
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  context.lineTo(x + radius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();

  if (fill) {
    context.fill();
  } else {
    context.lineWidth = 3;
    context.strokeStyle = "rgba(255,255,255,0.35)";
    context.stroke();
  }
}

function getRoadWidth() {
  return canvas.width * 0.56;
}

function getRoadCenter(y) {
  const baseCenter = canvas.width / 2;
  const waveA = Math.sin((state.roadOffset + y) * config.curveFrequency) * config.curveAmplitude;
  const waveB = Math.sin((state.roadOffset + y) * config.curveFrequency * 0.55 + 1.2) * (config.curveAmplitude * 0.35);
  return baseCenter + waveA + waveB;
}

function getRoadBoundsAtY(y) {
  const roadWidth = getRoadWidth();
  const center = getRoadCenter(y);
  const left = center - roadWidth / 2;

  return {
    left,
    right: left + roadWidth,
    width: roadWidth
  };
}

function setObstacleX(obstacle) {
  const road = getRoadBoundsAtY(obstacle.y + obstacle.height * 0.5);
  const laneWidth = road.width / 3;
  let x = road.left + laneWidth * 1.5 + obstacle.laneShift * laneWidth - obstacle.width / 2;

  if (obstacle.type === "frogger") {
    x += Math.sin(obstacle.sway) * (laneWidth * 0.22);
  }

  obstacle.x = x;
}

function getJumpLift() {
  if (!state.player.jumping) {
    return 0;
  }

  const progress = 1 - state.player.jumpTimer / config.jumpDuration;
  return Math.sin(progress * Math.PI) * config.jumpHeight;
}

function getPlayerCollisionBox() {
  return {
    x: state.player.x + 6,
    y: state.player.y + 10,
    width: state.player.width - 12,
    height: state.player.height - 16
  };
}

function getObstacleCollisionBox(obstacle) {
  return {
    x: obstacle.x + 4,
    y: obstacle.y + 4,
    width: obstacle.width - 8,
    height: obstacle.height - 8
  };
}

function drawRoadEdge(points) {
  ctx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) {
      ctx.moveTo(point.x, point.y);
    } else {
      ctx.lineTo(point.x, point.y);
    }
  });
  ctx.stroke();
}

function randomCarColor() {
  const colors = ["#3b82f6", "#f97316", "#10b981", "#a855f7", "#eab308"];
  return colors[Math.floor(Math.random() * colors.length)];
}

function randomHazardType() {
  return Math.random() < 0.55 ? "hay" : "frogger";
}

// Keep the game loop simple: update the state, draw, then request the next frame.
function gameLoop(timestamp) {
  if (!state.running) {
    draw();
    return;
  }

  if (!state.lastTimestamp) {
    state.lastTimestamp = timestamp;
  }

  const deltaTime = Math.min((timestamp - state.lastTimestamp) / 1000, 0.03);
  state.lastTimestamp = timestamp;

  updateGame(deltaTime);
  draw();

  if (state.running) {
    state.animationId = requestAnimationFrame(gameLoop);
  }
}

function setKeyState(code, isPressed) {
  if (code === "ArrowLeft" || code === "KeyA") {
    state.keys.left = isPressed;
  }

  if (code === "ArrowRight" || code === "KeyD") {
    state.keys.right = isPressed;
  }

  if (code === "ArrowUp" || code === "KeyW") {
    state.keys.up = isPressed;
  }

  if (code === "ArrowDown" || code === "KeyS") {
    state.keys.down = isPressed;
  }
}

document.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();

    if (state.running) {
      triggerJump();
    } else if (state.gameOver) {
      restartGame();
    } else {
      startGame();
    }

    return;
  }

  setKeyState(event.code, true);
});

document.addEventListener("keyup", (event) => {
  setKeyState(event.code, false);
});

startButton.addEventListener("click", startGame);
restartButton.addEventListener("click", restartGame);
window.addEventListener("resize", resizeCanvas);

resizeCanvas();
restartGameState();
draw();
