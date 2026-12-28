(() => {
  const ROUND_SECONDS = 80;
  const DICE_4 = [
    "AAEEGN","ABBJOO","ACHOPS","AFFKPS",
    "AOOTTW","CIMOTU","DEILRX","DELRVY",
    "DISTTY","EEGHNW","EEINSU","EHRTVW",
    "EIOSST","ELRTTY","HIMNQU","HLNNRZ"
  ];
  const DICE_5 = [
    "AAAFRS","AAEEEE","AAFIRS","ADENNN","AEEEEM",
    "AEEGMU","AEGMNN","AFIRSY","BJKQXZ","CCNSTW",
    "CEIILT","CEILPT","CEIPST","DDLNOR","DHHLOR",
    "DHHNOT","DHLNOR","EIIITT","EMOTTT","ENSSSU",
    "FIPRSY","GORRVW","HIPRRY","NOOTUW","OOOTTU"
  ];

  function scoreWord(len) {
    if (len < 3) return 0;
    if (len === 3) return 100;
    if (len === 4) return 400;
    if (len === 5) return 800;
    if (len === 6) return 1400;
    if (len === 7) return 1800;
    return 2200 + (len - 8) * 400;
  }

  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randomSeed() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "";
    for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  const trieRoot = Object.create(null);
  const dictSet = new Set();
  let dictReady = false;

  const gridEl = document.getElementById("grid");
  const boardStage = document.getElementById("boardStage");
  const pathSvg = document.getElementById("pathSvg");
  const wordPill = document.getElementById("wordPill");
  const wordText = document.getElementById("wordText");
  const wordPts = document.getElementById("wordPts");
  const hudWords = document.getElementById("hudWords");
  const hudScore = document.getElementById("hudScore");
  const hudTimer = document.getElementById("hudTimer");
  const recentStrip = document.getElementById("recentStrip");
  const seedLabel = document.getElementById("seedLabel");
  const bestLabel = document.getElementById("bestLabel");
  const challengeBanner = document.getElementById("challengeBanner");
  const startOverlay = document.getElementById("startOverlay");
  const resultsOverlay = document.getElementById("resultsOverlay");
  const btnStart = document.getElementById("btnStart");
  const btnPlayAgain = document.getElementById("btnPlayAgain");
  const btnChallenge = document.getElementById("btnChallenge");
  const btnSound = document.getElementById("btnSound");
  const btnRestart = document.getElementById("btnRestart");
  const btnLeaderboard = document.getElementById("btnLeaderboard");
  const btnStartLeaderboard = document.getElementById("btnStartLeaderboard");
  const btnCloseLb = document.getElementById("btnCloseLb");
  const leaderboardOverlay = document.getElementById("leaderboardOverlay");
  const lbModalList = document.getElementById("lbModalList");
  const playerNameInput = document.getElementById("playerNameInput");
  const playerChip = document.getElementById("playerChip");
  const toastEl = document.getElementById("toast");

  // Device-saved player credentials
  function getOrCreatePlayerId() {
    let id = localStorage.getItem("wh_player_id");
    if (!id) {
      id = "p_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem("wh_player_id", id);
    }
    return id;
  }
  const playerId = getOrCreatePlayerId();
  let playerName = (localStorage.getItem("wh_player_name") || "").trim();

  function sanitizeName(raw) {
    return raw.replace(/\s+/g, " ").trim().slice(0, 16);
  }

  function setPlayerName(raw) {
    const clean = sanitizeName(raw);
    playerName = clean;
    if (clean) {
      localStorage.setItem("wh_player_name", clean);
    }
    playerNameInput.value = clean;
    playerChip.textContent = clean ? `👤 ${clean}` : "👤 Set Name";
  }
  setPlayerName(playerName);

  playerNameInput.addEventListener("input", () => {
    const clean = sanitizeName(playerNameInput.value);
    playerName = clean;
    if (clean) localStorage.setItem("wh_player_name", clean);
    playerChip.textContent = clean ? `👤 ${clean}` : "👤 Set Name";
  });

  playerChip.addEventListener("click", () => {
    if (playing) return;
    startOverlay.classList.remove("hidden");
    resultsOverlay.classList.add("hidden");
    setTimeout(() => playerNameInput.focus(), 50);
  });

  // Cross-device global leaderboard (Netlify Blobs API + localStorage offline fallback)
  const LB_API = "/api/leaderboard";
  const remoteBoards = { 4: null, 5: null };
  const lbSubEl = document.getElementById("lbSub");

  function lbKey(size) {
    return `wh_leaderboard_${size}`;
  }

  function loadLocalLeaderboard(size) {
    try {
      const parsed = JSON.parse(localStorage.getItem(lbKey(size)) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveLocalLeaderboard(size, entries) {
    localStorage.setItem(lbKey(size), JSON.stringify(entries.slice(0, 30)));
  }

  function loadLeaderboard(size) {
    return remoteBoards[size] || loadLocalLeaderboard(size);
  }

  async function fetchGlobalLeaderboard(size) {
    try {
      const res = await fetch(`${LB_API}?size=${size}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.entries)) {
        remoteBoards[size] = data.entries;
        saveLocalLeaderboard(size, data.entries);
        if (lbSubEl) lbSubEl.textContent = "Global live leaderboard · synced across devices";
        return data.entries;
      }
    } catch {
      if (lbSubEl) lbSubEl.textContent = "Offline mode · showing scores saved on this device";
    }
    return loadLocalLeaderboard(size);
  }

  function recordLocalEntry(size, entry) {
    if (!entry || entry.score <= 0) return [];
    const list = loadLocalLeaderboard(size);
    list.push(entry);
    list.sort((a, b) => b.score - a.score || b.words - a.words || a.ts - b.ts);
    const trimmed = list.slice(0, 30);
    saveLocalLeaderboard(size, trimmed);
    return trimmed;
  }

  async function submitScoreGlobal(size, entry) {
    recordLocalEntry(size, entry);
    try {
      const res = await fetch(LB_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...entry, size })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.entries)) {
        remoteBoards[size] = data.entries;
        saveLocalLeaderboard(size, data.entries);
        if (data.entry && data.entry.ts) lastEntryTs = data.entry.ts;
        if (currentTab === "board" && !resultsOverlay.classList.contains("hidden")) {
          renderLeaderboardInto(document.getElementById("wordList"), boardSize, lastEntryTs);
        }
        return data.entries;
      }
    } catch {}
    return null;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
    }[c]));
  }

  function renderLeaderboardInto(containerEl, size, highlightTs = 0) {
    const list = loadLeaderboard(size);
    containerEl.innerHTML = "";
    if (!list.length) {
      containerEl.innerHTML = `<div class="word-empty">No scores yet — play a round to claim #1!</div>`;
      return;
    }
    const medals = ["🥇", "🥈", "🥉"];
    list.forEach((item, idx) => {
      const row = document.createElement("div");
      const isCurrent = highlightTs && item.ts === highlightTs;
      row.className = "lb-row" + (isCurrent ? " is-me" : "");
      const rank = idx < 3 ? medals[idx] : `#${idx + 1}`;
      const bestTxt = item.bestWord ? ` · ${escapeHtml(item.bestWord.toUpperCase())}` : "";
      row.innerHTML =
        `<div class="lb-rank">${rank}</div>` +
        `<div class="lb-info">` +
          `<div class="lb-name">${escapeHtml(item.name || "Player")}</div>` +
          `<div class="lb-meta">${item.words} words${bestTxt} · #${escapeHtml(item.seed || "")}</div>` +
        `</div>` +
        `<div class="lb-score">${Number(item.score).toLocaleString()}</div>`;
      containerEl.appendChild(row);
    });
  }

  let lbModalSize = 4;
  function openLeaderboardModal(size = boardSize) {
    lbModalSize = size;
    document.querySelectorAll("[data-lb-size]").forEach((b) =>
      b.classList.toggle("active", parseInt(b.dataset.lbSize, 10) === lbModalSize)
    );
    renderLeaderboardInto(lbModalList, lbModalSize, lastEntryTs);
    leaderboardOverlay.classList.remove("hidden");
    fetchGlobalLeaderboard(lbModalSize).then(() => {
      if (!leaderboardOverlay.classList.contains("hidden")) {
        renderLeaderboardInto(lbModalList, lbModalSize, lastEntryTs);
      }
    });
  }

  document.querySelectorAll("[data-lb-size]").forEach((btn) => {
    btn.addEventListener("click", () => {
      lbModalSize = parseInt(btn.dataset.lbSize, 10);
      document.querySelectorAll("[data-lb-size]").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
      renderLeaderboardInto(lbModalList, lbModalSize, lastEntryTs);
      fetchGlobalLeaderboard(lbModalSize).then(() => {
        if (!leaderboardOverlay.classList.contains("hidden")) {
          renderLeaderboardInto(lbModalList, lbModalSize, lastEntryTs);
        }
      });
    });
  });

  btnLeaderboard.addEventListener("click", () => {
    if (!playing) openLeaderboardModal(boardSize);
  });
  btnStartLeaderboard.addEventListener("click", () => openLeaderboardModal(boardSize));
  btnCloseLb.addEventListener("click", () => leaderboardOverlay.classList.add("hidden"));

  const params = new URLSearchParams(location.search);
  let boardSize = params.get("m") === "5" ? 5 : 4;
  let pendingSeed = params.get("s")
    ? params.get("s").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8)
    : null;
  const challengeScore = params.get("c") ? parseInt(params.get("c"), 10) : 0;
  const challengePlayer = sanitizeName(params.get("p") || "");

  if (challengeScore > 0 && pendingSeed) {
    const who = challengePlayer ? `${challengePlayer}'s ` : "";
    challengeBanner.classList.remove("hidden");
    challengeBanner.textContent = `Challenge · Beat ${who}${challengeScore.toLocaleString()} pts!`;
    document.getElementById("startSub").textContent =
      `Shared Board #${pendingSeed} · Beat ${who}${challengeScore.toLocaleString()} pts!`;
  }

  async function loadDictionary() {
    try {
      const res = await fetch("words.txt?v=9");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const w = lines[i];
        if (w.length < 3) continue;
        dictSet.add(w);
        let node = trieRoot;
        for (let j = 0; j < w.length; j++) {
          const ch = w[j];
          let next = node[ch];
          if (!next) {
            next = Object.create(null);
            node[ch] = next;
          }
          node = next;
        }
        node.$ = 1;
      }
      dictReady = true;
      btnStart.disabled = false;
      btnStart.textContent = challengeScore ? `BEAT ${challengeScore.toLocaleString()}!` : "PLAY";
    } catch (err) {
      btnStart.textContent = "Reload to retry";
    }
  }

  let audioCtx = null;
  let soundOn = localStorage.getItem("wh_sound") !== "off";
  function ensureAudio() {
    if (!soundOn) return null;
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

  const SCALE = [330, 370, 415, 494, 554, 659, 740, 831, 988];
  function playStep(idx) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = SCALE[Math.min(idx, SCALE.length - 1)];
    gain.gain.setValueAtTime(0.11, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.065);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.07);
  }

  function playValid(len) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const base = len >= 6 ? 659 : 523;
    [base, base * 1.25, base * 1.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      const t = ctx.currentTime + i * 0.045;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    });
    if (navigator.vibrate) navigator.vibrate([12, 20, 16]);
  }

  function playTick() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.055);
  }

  function buildBoardFromSeed(seed, size) {
    const rand = mulberry32(hashSeed(seed + "_" + size));
    const dice = (size === 5 ? DICE_5 : DICE_4).slice();
    for (let i = dice.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [dice[i], dice[j]] = [dice[j], dice[i]];
    }
    return dice.map((die) => die[Math.floor(rand() * die.length)]);
  }

  function solveBoard(letters, size) {
    const foundPaths = new Map();
    const visited = new Uint8Array(size * size);
    const path = [];

    function dfs(idx, node, str) {
      const cell = letters[idx].toLowerCase();
      let cur = node;
      for (let i = 0; i < cell.length; i++) {
        cur = cur[cell[i]];
        if (!cur) return;
      }
      const nextStr = str + cell;
      visited[idx] = 1;
      path.push(idx);

      if (cur.$ && nextStr.length >= 3 && !foundPaths.has(nextStr)) {
        foundPaths.set(nextStr, path.slice());
      }

      if (nextStr.length < 10) {
        const r = Math.floor(idx / size);
        const c = idx % size;
        for (let dr = -1; dr <= 1; dr++) {
          const nr = r + dr;
          if (nr < 0 || nr >= size) continue;
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nc = c + dc;
            if (nc < 0 || nc >= size) continue;
            const nIdx = nr * size + nc;
            if (!visited[nIdx]) dfs(nIdx, cur, nextStr);
          }
        }
      }

      path.pop();
      visited[idx] = 0;
    }

    for (let i = 0; i < letters.length; i++) {
      dfs(i, trieRoot, "");
    }
    return foundPaths;
  }

  function generateRichBoard(size, fixedSeed) {
    if (fixedSeed) {
      const ltrs = buildBoardFromSeed(fixedSeed, size);
      return { seed: fixedSeed, letters: ltrs, allWords: solveBoard(ltrs, size) };
    }
    const minWords = size === 5 ? 180 : 110;
    let best = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      const seed = randomSeed();
      const ltrs = buildBoardFromSeed(seed, size);
      const solved = solveBoard(ltrs, size);
      if (!best || solved.size > best.allWords.size) {
        best = { seed, letters: ltrs, allWords: solved };
      }
      if (solved.size >= minWords) return best;
    }
    return best;
  }

  document.querySelectorAll(".mode-btn").forEach((btn) => {
    const s = parseInt(btn.dataset.size, 10);
    btn.classList.toggle("active", s === boardSize);
    btn.addEventListener("click", () => {
      boardSize = s;
      pendingSeed = null;
      document.querySelectorAll(".mode-btn").forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  let letters = [];
  let allWords = new Map();
  let currentSeed = "";
  let foundWords = new Set();
  let score = 0;
  let timeLeft = ROUND_SECONDS;
  let timerId = null;
  let playing = false;
  let tileEls = [];
  let tileCenters = [];
  let stageRectCache = null;
  let gridRectLocal = null;
  let tileRadius = 28;
  let activePath = [];
  let pointerId = null;
  let fingerPos = null;
  let lastFingerPos = null;
  let rafDrawPending = false;
  let pillHideTimer = null;

  // Persistent SVG polyline so 120Hz pointer moves never re-parse SVG DOM
  const SVG_NS = "http://www.w3.org/2000/svg";
  const pathLine = document.createElementNS(SVG_NS, "polyline");
  pathLine.setAttribute("class", "path-line");
  pathSvg.appendChild(pathLine);

  function updateBestLabel() {
    const best = parseInt(localStorage.getItem("wh_best_" + boardSize) || "0", 10);
    bestLabel.textContent = `Best: ${best.toLocaleString()}`;
  }

  function updateSoundBtn() {
    btnSound.textContent = soundOn ? "🔊" : "🔇";
  }
  updateSoundBtn();
  updateBestLabel();

  btnSound.addEventListener("click", () => {
    soundOn = !soundOn;
    localStorage.setItem("wh_sound", soundOn ? "on" : "off");
    updateSoundBtn();
  });

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.remove("show"), 2000);
  }

  function renderBoard() {
    gridEl.innerHTML = "";
    gridEl.className = `grid size-${boardSize}`;
    tileEls = [];
    letters.forEach((ch, idx) => {
      const div = document.createElement("div");
      div.className = "tile";
      div.textContent = ch;
      div.dataset.idx = String(idx);
      gridEl.appendChild(div);
      tileEls.push(div);
    });
    requestAnimationFrame(measureTiles);
  }

  function measureTiles() {
    stageRectCache = boardStage.getBoundingClientRect();
    const gRect = gridEl.getBoundingClientRect();
    gridRectLocal = {
      left: gRect.left - stageRectCache.left,
      top: gRect.top - stageRectCache.top,
      width: gRect.width,
      height: gRect.height
    };
    tileCenters = tileEls.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        x: r.left - stageRectCache.left + r.width / 2,
        y: r.top - stageRectCache.top + r.height / 2,
        w: r.width
      };
    });
    if (tileCenters.length) {
      tileRadius = tileCenters[0].w * 0.52;
    }
  }
  window.addEventListener("resize", measureTiles);

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  }

  function startGame(useSeed = null) {
    if (!dictReady) return;
    ensureAudio();
    const gen = generateRichBoard(boardSize, useSeed);
    currentSeed = gen.seed;
    letters = gen.letters;
    allWords = gen.allWords;
    foundWords = new Set();
    score = 0;
    timeLeft = ROUND_SECONDS;
    activePath = [];
    pointerId = null;
    playing = true;

    hudWords.textContent = "0";
    hudScore.textContent = "0";
    hudTimer.textContent = formatTime(timeLeft);
    hudTimer.classList.remove("urgent");
    recentStrip.innerHTML = "";
    seedLabel.textContent = `Board #${currentSeed}`;
    updateBestLabel();
    clearSelectionVisuals();
    wordPill.className = "word-pill";

    startOverlay.classList.add("hidden");
    resultsOverlay.classList.add("hidden");
    renderBoard();

    clearInterval(timerId);
    timerId = setInterval(() => {
      timeLeft--;
      hudTimer.textContent = formatTime(Math.max(0, timeLeft));
      if (timeLeft <= 10 && timeLeft > 0) {
        hudTimer.classList.add("urgent");
        playTick();
      }
      if (timeLeft <= 0) {
        clearInterval(timerId);
        finishGame();
      }
    }, 1000);
  }

  function getCurrentWord() {
    return activePath.map((i) => letters[i]).join("").toLowerCase();
  }

  function getWordState(word) {
    if (word.length < 3) return "typing";
    if (foundWords.has(word)) return "duplicate";
    if (dictSet.has(word)) return "valid";
    return "typing";
  }

  function drawPathLine(state) {
    if (activePath.length === 0) {
      pathLine.setAttribute("points", "");
      return;
    }
    const pts = activePath.map(
      (i) => `${tileCenters[i].x.toFixed(1)},${tileCenters[i].y.toFixed(1)}`
    );
    if (fingerPos) {
      pts.push(`${fingerPos.x.toFixed(1)},${fingerPos.y.toFixed(1)}`);
    }
    pathLine.setAttribute("points", pts.join(" "));
    pathLine.setAttribute(
      "class",
      state === "valid"
        ? "path-line valid"
        : state === "duplicate"
        ? "path-line duplicate"
        : "path-line"
    );
  }

  function scheduleLineDraw() {
    if (rafDrawPending) return;
    rafDrawPending = true;
    requestAnimationFrame(() => {
      rafDrawPending = false;
      if (activePath.length > 0) {
        drawPathLine(getWordState(getCurrentWord()));
      }
    });
  }

  function updateSelectionVisuals() {
    const word = getCurrentWord();
    const state = getWordState(word);

    tileEls.forEach((el) => el.classList.remove("selected", "valid", "duplicate"));
    activePath.forEach((idx) => {
      tileEls[idx].classList.add("selected");
      if (state === "valid") tileEls[idx].classList.add("valid");
      else if (state === "duplicate") tileEls[idx].classList.add("duplicate");
    });

    drawPathLine(state);

    clearTimeout(pillHideTimer);
    if (word.length > 0) {
      wordText.textContent = word.toUpperCase();
      if (state === "valid") {
        wordPts.textContent = `+${scoreWord(word.length)}`;
        wordPts.classList.remove("hidden");
      } else {
        wordPts.classList.add("hidden");
      }
      wordPill.className = `word-pill show ${state}`;
    }
  }

  function clearSelectionVisuals() {
    tileEls.forEach((el) => el.classList.remove("selected", "valid", "duplicate"));
    pathLine.setAttribute("points", "");
  }

  function isAdjacent(a, b) {
    const ra = Math.floor(a / boardSize);
    const ca = a % boardSize;
    const rb = Math.floor(b / boardSize);
    const cb = b % boardSize;
    return Math.abs(ra - rb) <= 1 && Math.abs(ca - cb) <= 1 && a !== b;
  }

  function toStageCoords(clientX, clientY) {
    if (!stageRectCache) measureTiles();
    return {
      x: clientX - stageRectCache.left,
      y: clientY - stageRectCache.top
    };
  }

  function nearestTileIndex(x, y) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < tileCenters.length; i++) {
      const d = Math.hypot(x - tileCenters[i].x, y - tileCenters[i].y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  // Ultra-forgiving Word Hunt swipe hit-test:
  // - Diagonal neighbors trigger right as you cross the 4-way corner (62% cell pitch magnet)
  // - Orthogonal neighbors trigger right as you enter the tile (44% cell pitch), leaving a wide diagonal lane
  // - Direction-aware: if moving clearly diagonally past the current tile, immediately snaps diagonal!
  function processSwipePoint(x, y) {
    if (!gridRectLocal || gridRectLocal.width <= 0 || activePath.length === 0) return false;
    const last = activePath[activePath.length - 1];
    const lastR = Math.floor(last / boardSize);
    const lastC = last % boardSize;
    const lastPt = tileCenters[last];
    const cellPitch = gridRectLocal.width / boardSize;
    const diagRadius = cellPitch * 0.62;
    const orthoRadius = cellPitch * 0.44;
    const backRadius = cellPitch * 0.32;

    // 1. Backtrack into previous tile
    if (activePath.length >= 2) {
      const prev = activePath[activePath.length - 2];
      if (Math.hypot(x - tileCenters[prev].x, y - tileCenters[prev].y) <= backRadius) {
        activePath.pop();
        playStep(activePath.length - 1);
        return true;
      }
    }

    // 2. Direction-aware diagonal fast-snap when finger leaves current tile along a diagonal
    const vx = x - lastPt.x;
    const vy = y - lastPt.y;
    const dFromLast = Math.hypot(vx, vy);
    if (dFromLast >= cellPitch * 0.56) {
      const ax = Math.abs(vx);
      const ay = Math.abs(vy);
      if (ax > 0 && ay > 0 && Math.max(ax, ay) / Math.min(ax, ay) <= 2.1) {
        const dr = vy > 0 ? 1 : -1;
        const dc = vx > 0 ? 1 : -1;
        const nr = lastR + dr;
        const nc = lastC + dc;
        if (nr >= 0 && nr < boardSize && nc >= 0 && nc < boardSize) {
          const dIdx = nr * boardSize + nc;
          if (!activePath.includes(dIdx)) {
            activePath.push(dIdx);
            playStep(activePath.length - 1);
            return true;
          }
        }
      }
    }

    // 3. Check all 8 neighbors — diagonals get a wide 62% magnet, orthogonals 44%
    let bestIdx = -1;
    let bestNormDist = 1.0;

    for (let dr = -1; dr <= 1; dr++) {
      const nr = lastR + dr;
      if (nr < 0 || nr >= boardSize) continue;
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nc = lastC + dc;
        if (nc < 0 || nc >= boardSize) continue;
        const nIdx = nr * boardSize + nc;
        if (activePath.includes(nIdx)) continue;

        const isDiag = dr !== 0 && dc !== 0;
        const limit = isDiag ? diagRadius : orthoRadius;
        const d = Math.hypot(x - tileCenters[nIdx].x, y - tileCenters[nIdx].y);
        if (d <= limit) {
          const norm = d / limit;
          if (norm < bestNormDist) {
            bestNormDist = norm;
            bestIdx = nIdx;
          }
        }
      }
    }

    if (bestIdx !== -1) {
      activePath.push(bestIdx);
      playStep(activePath.length - 1);
      return true;
    }
    return false;
  }

  function onPointerDown(e) {
    if (!playing || pointerId !== null) return;
    if (!stageRectCache || !tileCenters.length) measureTiles();
    const pt = toStageCoords(e.clientX, e.clientY);
    // Anywhere on the board immediately snaps to the closest tile — zero dead clicks!
    const idx = nearestTileIndex(pt.x, pt.y);
    pointerId = e.pointerId;
    try {
      boardStage.setPointerCapture(pointerId);
    } catch {}
    fingerPos = pt;
    lastFingerPos = pt;
    activePath = [idx];
    playStep(0);
    updateSelectionVisuals();
  }

  function onPointerMove(e) {
    if (!playing || e.pointerId !== pointerId) return;
    const samples = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    let pathChanged = false;

    for (let s = 0; s < samples.length; s++) {
      const pt = toStageCoords(samples[s].clientX, samples[s].clientY);
      if (lastFingerPos) {
        const dist = Math.hypot(pt.x - lastFingerPos.x, pt.y - lastFingerPos.y);
        const steps = Math.max(1, Math.ceil(dist / 8));
        for (let k = 1; k <= steps; k++) {
          const t = k / steps;
          const ix = lastFingerPos.x + (pt.x - lastFingerPos.x) * t;
          const iy = lastFingerPos.y + (pt.y - lastFingerPos.y) * t;
          if (processSwipePoint(ix, iy)) pathChanged = true;
        }
      } else {
        if (processSwipePoint(pt.x, pt.y)) pathChanged = true;
      }
      lastFingerPos = pt;
      fingerPos = pt;
    }

    if (pathChanged) {
      updateSelectionVisuals();
    } else {
      scheduleLineDraw();
    }
  }

  // Prevent browser gesture hijack on mobile touchscreens
  boardStage.addEventListener("touchstart", (e) => { if (playing) e.preventDefault(); }, { passive: false });
  boardStage.addEventListener("touchmove", (e) => { if (playing) e.preventDefault(); }, { passive: false });

  function onPointerUp(e) {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    fingerPos = null;
    lastFingerPos = null;
    if (!playing) return;

    const word = getCurrentWord();
    const state = getWordState(word);
    if (state === "valid") {
      const pts = scoreWord(word.length);
      foundWords.add(word);
      score += pts;
      hudWords.textContent = String(foundWords.size);
      hudScore.textContent = score.toLocaleString();
      playValid(word.length);

      const chip = document.createElement("div");
      chip.className = "found-chip";
      chip.innerHTML = `${word.toUpperCase()}<span>+${pts}</span>`;
      recentStrip.prepend(chip);
    }

    activePath = [];
    clearSelectionVisuals();
    pillHideTimer = setTimeout(() => {
      wordPill.className = "word-pill";
    }, state === "valid" ? 420 : 180);
  }

  boardStage.addEventListener("pointerdown", onPointerDown);
  boardStage.addEventListener("pointermove", onPointerMove);
  boardStage.addEventListener("pointerup", onPointerUp);
  boardStage.addEventListener("pointercancel", onPointerUp);

  let currentTab = "found";
  let lastEntryTs = 0;
  function renderMiniBoard(highlightPath = []) {
    const mini = document.getElementById("miniBoard");
    mini.className = `mini-board size-${boardSize}`;
    mini.innerHTML = "";
    const hlSet = new Set(highlightPath);
    letters.forEach((ch, idx) => {
      const d = document.createElement("div");
      d.className = "mini-cell" + (hlSet.has(idx) ? " hl" : "");
      d.textContent = ch;
      mini.appendChild(d);
    });
  }

  function renderWordList() {
    const listEl = document.getElementById("wordList");
    if (currentTab === "board") {
      renderLeaderboardInto(listEl, boardSize, lastEntryTs);
      fetchGlobalLeaderboard(boardSize).then(() => {
        if (currentTab === "board" && !resultsOverlay.classList.contains("hidden")) {
          renderLeaderboardInto(listEl, boardSize, lastEntryTs);
        }
      });
      return;
    }
    listEl.innerHTML = "";
    const foundSorted = Array.from(foundWords).sort(
      (a, b) => b.length - a.length || a.localeCompare(b)
    );
    const missedSorted = Array.from(allWords.keys())
      .filter((w) => !foundWords.has(w))
      .sort((a, b) => b.length - a.length || a.localeCompare(b));

    const items = currentTab === "found" ? foundSorted : missedSorted.slice(0, 150);
    if (items.length === 0) {
      listEl.innerHTML = `<div class="word-empty">None</div>`;
      return;
    }
    items.forEach((w) => {
      const row = document.createElement("div");
      row.className = "word-row" + (currentTab === "found" ? " is-found" : "");
      row.innerHTML = `<span>${w.toUpperCase()}</span><span class="w-pts">+${scoreWord(w.length)}</span>`;
      row.addEventListener("click", () => {
        renderMiniBoard(allWords.get(w) || []);
        document.getElementById("miniHint").textContent = `${w.toUpperCase()} (+${scoreWord(w.length)})`;
      });
      listEl.appendChild(row);
    });
  }

  function finishGame() {
    playing = false;
    activePath = [];
    pointerId = null;
    clearSelectionVisuals();
    wordPill.className = "word-pill";

    const key = "wh_best_" + boardSize;
    const prevBest = parseInt(localStorage.getItem(key) || "0", 10);
    const isNewBest = score > prevBest;
    if (isNewBest) localStorage.setItem(key, String(score));
    updateBestLabel();

    document.getElementById("resScore").textContent = score.toLocaleString();
    document.getElementById("resWords").textContent = String(foundWords.size);
    document.getElementById("resPossible").textContent = String(allWords.size);

    const bestWord = Array.from(foundWords).sort((a, b) => b.length - a.length)[0];
    document.getElementById("resBestWord").textContent = bestWord ? bestWord.toUpperCase() : "—";

    const activeName = playerName || "Player";
    lastEntryTs = Date.now();
    if (score > 0) {
      submitScoreGlobal(boardSize, {
        id: playerId,
        name: activeName,
        score,
        words: foundWords.size,
        bestWord: bestWord || "",
        seed: currentSeed,
        ts: lastEntryTs
      });
    }

    let banner = isNewBest && score > 0 ? `New Personal Best, ${activeName}!` : `${activeName} · Board #${currentSeed}`;
    if (challengeScore > 0) {
      const who = challengePlayer ? `${challengePlayer}'s ` : "";
      banner =
        score > challengeScore
          ? `You beat ${who}${challengeScore.toLocaleString()}!`
          : `Target was ${who}${challengeScore.toLocaleString()} — try again!`;
    }
    document.getElementById("resBanner").textContent = banner;

    const missedCount = Math.max(0, allWords.size - foundWords.size);
    document.getElementById("tabFound").textContent = `Found (${foundWords.size})`;
    document.getElementById("tabMissed").textContent = `Missed (${missedCount})`;

    currentTab = "found";
    document.querySelectorAll(".tab-btn").forEach((b) =>
      b.classList.toggle("active", b.dataset.tab === "found")
    );
    renderMiniBoard([]);
    document.getElementById("miniHint").textContent = "Tap any word below to see its path";
    renderWordList();
    resultsOverlay.classList.remove("hidden");
  }

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      currentTab = btn.dataset.tab;
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderWordList();
    });
  });

  btnStart.addEventListener("click", () => {
    const entered = sanitizeName(playerNameInput.value);
    if (!entered) {
      showToast("Enter your name first!");
      playerNameInput.focus();
      return;
    }
    setPlayerName(entered);
    startGame(pendingSeed);
  });
  playerNameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !btnStart.disabled) btnStart.click();
  });
  btnPlayAgain.addEventListener("click", () => {
    pendingSeed = null;
    challengeBanner.classList.add("hidden");
    startGame(null);
  });
  btnRestart.addEventListener("click", () => {
    if (!dictReady) return;
    pendingSeed = null;
    challengeBanner.classList.add("hidden");
    startGame(null);
  });

  btnChallenge.addEventListener("click", async () => {
    const pParam = playerName ? `&p=${encodeURIComponent(playerName)}` : "";
    const url = `${location.origin}${location.pathname}?s=${currentSeed}&m=${boardSize}&c=${score}${pParam}`;
    const who = playerName ? `${playerName}'s ` : "my ";
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Word Hunt Challenge",
          text: `Beat ${who}${score.toLocaleString()} on Word Hunt!`,
          url
        });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast("Challenge link copied!");
    } catch {
      showToast(url);
    }
  });

  loadDictionary();
})();
