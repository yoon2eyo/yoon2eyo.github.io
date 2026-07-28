"use strict";

const board = document.querySelector("#game-board");
const context = board.getContext("2d");
const scoreElement = document.querySelector("#score");
const bestScoreElement = document.querySelector("#best-score");
const statusElement = document.querySelector("#game-status");
const startButton = document.querySelector("#start-button");
const pauseButton = document.querySelector("#pause-button");
const restartButton = document.querySelector("#restart-button");
const menuToggle = document.querySelector(".menu-toggle");
const navigation = document.querySelector("#main-nav");
const gridSize = 18;
const cellSize = board.width / gridSize;
const stepDelay = 190;
const directions = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const keyDirections = { ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down", ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right" };

let snake;
let food;
let direction;
let queuedDirection;
let score;
let bestScore = 0;
let timerId = null;
let isRunning = false;
let isPaused = false;

function resetGame() {
  snake = [{ x: 8, y: 9 }, { x: 7, y: 9 }, { x: 6, y: 9 }];
  direction = directions.right;
  queuedDirection = direction;
  score = 0;
  food = createFood();
  isRunning = false;
  isPaused = false;
  clearTimer();
  updateScore();
  draw();
  setStatus("시작 버튼을 눌러 게임을 시작하세요.");
  updateButtons();
}

function createFood() {
  const available = [];
  for (let y = 0; y < gridSize; y += 1) for (let x = 0; x < gridSize; x += 1) if (!snake.some((part) => part.x === x && part.y === y)) available.push({ x, y });
  return available[Math.floor(Math.random() * available.length)];
}

function clearTimer() { if (timerId !== null) { window.clearInterval(timerId); timerId = null; } }

function startGame() {
  if (isRunning && isPaused) { togglePause(); return; }
  if (isRunning) return;
  resetGame();
  isRunning = true;
  timerId = window.setInterval(tick, stepDelay);
  setStatus("게임 진행 중입니다. 방향키 또는 WASD로 이동하세요.");
  updateButtons();
}

function restartGame() { resetGame(); startGame(); }

function togglePause() {
  if (!isRunning) return;
  isPaused = !isPaused;
  if (isPaused) { clearTimer(); setStatus("일시정지했습니다."); } else { timerId = window.setInterval(tick, stepDelay); setStatus("게임 진행 중입니다."); }
  updateButtons();
}

function setDirection(name) {
  const next = directions[name];
  if (!next || (next.x === -direction.x && next.y === -direction.y)) return;
  queuedDirection = next;
}

function tick() {
  direction = queuedDirection;
  const head = { x: snake[0].x + direction.x, y: snake[0].y + direction.y };
  const hitsWall = head.x < 0 || head.x >= gridSize || head.y < 0 || head.y >= gridSize;
  const eatsFood = head.x === food.x && head.y === food.y;
  const bodyToCheck = eatsFood ? snake : snake.slice(0, -1);
  const hitsSelf = bodyToCheck.some((part) => part.x === head.x && part.y === head.y);
  if (hitsWall || hitsSelf) { finishGame(); return; }
  snake.unshift(head);
  if (eatsFood) { score += 10; food = createFood(); updateScore(); } else snake.pop();
  draw();
}

function finishGame() {
  clearTimer();
  isRunning = false;
  isPaused = false;
  bestScore = Math.max(bestScore, score);
  updateScore();
  setStatus(`게임 오버! 점수 ${score}점입니다. 재시작해 보세요.`);
  updateButtons();
}

function updateScore() { scoreElement.textContent = String(score); bestScoreElement.textContent = String(bestScore); }

function updateButtons() { startButton.disabled = isRunning && !isPaused; startButton.textContent = isPaused ? "계속하기" : "시작"; pauseButton.disabled = !isRunning; pauseButton.textContent = isPaused ? "계속하기" : "일시정지"; }

function setStatus(message) { statusElement.textContent = message; }

function draw() {
  context.fillStyle = "#fbf9f2";
  context.fillRect(0, 0, board.width, board.height);
  context.strokeStyle = "#eee8dc";
  for (let i = 1; i < gridSize; i += 1) { context.beginPath(); context.moveTo(i * cellSize, 0); context.lineTo(i * cellSize, board.height); context.stroke(); context.beginPath(); context.moveTo(0, i * cellSize); context.lineTo(board.width, i * cellSize); context.stroke(); }
  context.fillStyle = "#f04e62";
  context.beginPath(); context.arc(food.x * cellSize + cellSize / 2, food.y * cellSize + cellSize / 2, cellSize * .34, 0, Math.PI * 2); context.fill();
  snake.forEach((part, index) => { context.fillStyle = index === 0 ? "#7b1fa2" : "#24a17a"; context.beginPath(); context.roundRect(part.x * cellSize + 2, part.y * cellSize + 2, cellSize - 4, cellSize - 4, 5); context.fill(); });
}

document.addEventListener("keydown", (event) => { const name = keyDirections[event.key]; if (name) { event.preventDefault(); setDirection(name); } if (event.key === " " && isRunning) { event.preventDefault(); togglePause(); } });
document.querySelectorAll("[data-direction]").forEach((button) => button.addEventListener("click", () => setDirection(button.dataset.direction)));
startButton.addEventListener("click", startGame);
pauseButton.addEventListener("click", togglePause);
restartButton.addEventListener("click", restartGame);
menuToggle.addEventListener("click", () => { const expanded = menuToggle.getAttribute("aria-expanded") === "true"; menuToggle.setAttribute("aria-expanded", String(!expanded)); navigation.classList.toggle("is-open", !expanded); });
navigation.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => { menuToggle.setAttribute("aria-expanded", "false"); navigation.classList.remove("is-open"); }));
document.querySelector("#year").textContent = String(new Date().getFullYear());
resetGame();
