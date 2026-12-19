/* Labirynt Sokobana — Główna logika gry, timer, brama ze zdjęciami i ranking online Top 10 */
(function () {
  "use strict";

  var PROGRESS_KEY = "sokoban_maze_progress";
  var MOVE_DURATION_MS = 105;
  var BUMP_DURATION_MS = 140;
  var LIBERATION_DURATION_MS = 1650;

  var levels = window.SOKOBAN_LEVELS || [];
  var gatePhotos = window.SOKOBAN_GATE_PHOTOS || [];
  var audio = window.SokobanAudio;
  var lb = window.SokobanLeaderboard;

  var progress = loadProgress();
  var currentIndex = 0;
  var lastPhotoId = null;
  var state = null;
  var anim = null;
  var renderer = null;
  var lastTime = performance.now();
  var winTimerId = null;
  var currentWinSubmitted = false;
  var lbRequestSeq = 0;

  // Touch swipe tracking
  var touchStart = null;

  // Cached DOM references
  var el = {};

  function cacheDom() {
    el.canvas = document.getElementById("game-canvas");
    el.statusPill = document.getElementById("status-pill");
    el.gateWindow = document.getElementById("gate-window");
    el.gatePhotoImg = document.getElementById("gate-photo-img");
    el.gateCaption = document.getElementById("gate-caption");
    el.levelBadge = document.getElementById("level-badge");
    el.levelName = document.getElementById("level-name");
    el.difficultyBadge = document.getElementById("difficulty-badge");
    el.levelClue = document.getElementById("level-clue");
    el.statTime = document.getElementById("stat-time");
    el.statMoves = document.getElementById("stat-moves");
    el.statPushes = document.getElementById("stat-pushes");
    el.statPar = document.getElementById("stat-par");
    el.statBestTime = document.getElementById("stat-best-time");
    el.statBest = document.getElementById("stat-best");
    el.btnUndo = document.getElementById("btn-undo");
    el.btnRestart = document.getElementById("btn-restart");
    el.btnPrev = document.getElementById("btn-prev");
    el.btnNext = document.getElementById("btn-next");
    el.btnLevels = document.getElementById("btn-levels");
    el.btnLeaderboard = document.getElementById("btn-leaderboard");
    el.btnMute = document.getElementById("btn-mute");

    el.levelsModal = document.getElementById("levels-modal");
    el.levelsGrid = document.getElementById("levels-grid");
    el.btnCloseLevels = document.getElementById("btn-close-levels");

    el.winModal = document.getElementById("win-modal");
    el.winPhotoImg = document.getElementById("win-photo-img");
    el.winTitle = document.getElementById("win-title");
    el.winSubtitle = document.getElementById("win-subtitle");
    el.winStars = document.getElementById("win-stars");
    el.winTime = document.getElementById("win-time");
    el.winMoves = document.getElementById("win-moves");
    el.winPushes = document.getElementById("win-pushes");
    el.winPar = document.getElementById("win-par");
    el.winBest = document.getElementById("win-best");
    el.winScoreForm = document.getElementById("win-score-form");
    el.winPlayerName = document.getElementById("win-player-name");
    el.btnWinSubmit = document.getElementById("btn-win-submit");
    el.winSubmitStatus = document.getElementById("win-submit-status");
    el.btnWinRetry = document.getElementById("btn-win-retry");
    el.btnWinLevels = document.getElementById("btn-win-levels");
    el.btnWinLeaderboard = document.getElementById("btn-win-leaderboard");
    el.btnWinNext = document.getElementById("btn-win-next");

    el.lbModal = document.getElementById("leaderboard-modal");
    el.lbLevelSelect = document.getElementById("lb-level-select");
    el.btnCloseLb = document.getElementById("btn-close-leaderboard");
    el.lbModeBadge = document.getElementById("lb-mode-badge");
    el.btnLbRefresh = document.getElementById("btn-lb-refresh");
    el.btnLbConfigToggle = document.getElementById("btn-lb-config-toggle");
    el.lbConfigPanel = document.getElementById("lb-config-panel");
    el.sbUrlInput = document.getElementById("sb-url-input");
    el.sbKeyInput = document.getElementById("sb-key-input");
    el.btnSbSave = document.getElementById("btn-sb-save");
    el.btnSbClear = document.getElementById("btn-sb-clear");
    el.sbConfigStatus = document.getElementById("sb-config-status");
    el.lbTbody = document.getElementById("lb-tbody");
    el.lbEmpty = document.getElementById("lb-empty");

    el.dpadButtons = document.querySelectorAll("[data-dir]");
  }

  function loadProgress() {
    try {
      var raw = window.localStorage.getItem(PROGRESS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (e) {
      // Ignore storage errors
    }
    return {};
  }

  function saveProgress() {
    try {
      window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch (e) {
      // Ignore storage errors
    }
  }

  function pickRandomPhoto() {
    if (!gatePhotos.length) return null;
    if (gatePhotos.length === 1) {
      lastPhotoId = gatePhotos[0].id;
      return gatePhotos[0];
    }
    var candidates = [];
    for (var i = 0; i < gatePhotos.length; i++) {
      if (gatePhotos[i].id !== lastPhotoId) {
        candidates.push(gatePhotos[i]);
      }
    }
    var pool = candidates.length ? candidates : gatePhotos;
    var chosen = pool[Math.floor(Math.random() * pool.length)];
    lastPhotoId = chosen.id;
    return chosen;
  }

  function parseLevel(levelDef) {
    var grid = levelDef.grid;
    var rows = grid.length;
    var cols = grid[0].length;
    var walls = [];
    var plates = new Set();
    var boxes = [];
    var player = { r: 0, c: 0, dir: "right" };
    var exit = { r: 0, c: 0 };
    var boxId = 1;

    for (var r = 0; r < rows; r++) {
      var wallRow = [];
      for (var c = 0; c < cols; c++) {
        var ch = grid[r][c];
        wallRow.push(ch === "#");
        if (ch === "@" || ch === "+") {
          player = { r: r, c: c, dir: "right" };
          if (ch === "+") plates.add(r + "," + c);
        } else if (ch === "B" || ch === "*") {
          boxes.push({ id: boxId++, r: r, c: c });
          if (ch === "*") plates.add(r + "," + c);
        } else if (ch === "O") {
          plates.add(r + "," + c);
        } else if (ch === "E") {
          exit = { r: r, c: c };
        }
      }
      walls.push(wallRow);
    }

    var levelState = {
      def: levelDef,
      rows: rows,
      cols: cols,
      walls: walls,
      plates: plates,
      boxes: boxes,
      player: player,
      exit: exit,
      moves: 0,
      pushes: 0,
      elapsedMs: 0,
      timerStarted: false,
      undoStack: [],
      won: false,
      wasUnlocked: false,
      gatePhoto: pickRandomPhoto(),
      liberated: false,
      liberation: null,
      countActivePlates: function () {
        var count = 0;
        for (var i = 0; i < this.boxes.length; i++) {
          if (this.plates.has(this.boxes[i].r + "," + this.boxes[i].c)) {
            count++;
          }
        }
        return count;
      },
      isUnlocked: function () {
        if (this.plates.size === 0) return true;
        return this.countActivePlates() === this.plates.size;
      }
    };

    levelState.wasUnlocked = levelState.isUnlocked();
    return levelState;
  }

  function findBoxIndexAt(r, c) {
    for (var i = 0; i < state.boxes.length; i++) {
      if (state.boxes[i].r === r && state.boxes[i].c === c) return i;
    }
    return -1;
  }

  function dirName(dr, dc) {
    if (dr === -1) return "up";
    if (dr === 1) return "down";
    if (dc === -1) return "left";
    return "right";
  }

  function computeStars(moves, optimalMoves) {
    if (moves <= Math.ceil(optimalMoves * 1.1)) return 3;
    if (moves <= Math.ceil(optimalMoves * 1.45)) return 2;
    return 1;
  }

  function difficultyClass(diff) {
    if (diff.indexOf("Bardzo trudny") === 0) return "diff-very-hard";
    if (diff.indexOf("Ekspert") === 0) return "diff-expert";
    if (diff.indexOf("Trudny") === 0) return "diff-hard";
    return "diff-medium";
  }

  function formatStars(count) {
    var out = "";
    for (var i = 0; i < 3; i++) {
      out += i < count ? "★" : "☆";
    }
    return out;
  }

  function formatDateShort(iso) {
    if (!iso) return "—";
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return "—";
      var day = d.getDate() < 10 ? "0" + d.getDate() : String(d.getDate());
      var mon = d.getMonth() + 1 < 10 ? "0" + (d.getMonth() + 1) : String(d.getMonth() + 1);
      return day + "." + mon + "." + d.getFullYear();
    } catch (e) {
      return "—";
    }
  }

  function isModalOpen() {
    return (
      !el.levelsModal.classList.contains("hidden") ||
      !el.winModal.classList.contains("hidden") ||
      !el.lbModal.classList.contains("hidden")
    );
  }

  function openLevelsModal() {
    renderLevelsGrid();
    el.levelsModal.classList.remove("hidden");
  }

  function closeLevelsModal() {
    el.levelsModal.classList.add("hidden");
  }

  function closeWinModal() {
    el.winModal.classList.add("hidden");
  }

  function openLeaderboardModal(levelId) {
    var targetId = levelId != null ? Number(levelId) : state ? state.def.id : 1;
    populateLeaderboardSelect(targetId);
    syncConfigInputs();
    el.lbModal.classList.remove("hidden");
    fetchAndRenderLeaderboard(targetId);
  }

  function closeLeaderboardModal() {
    el.lbModal.classList.add("hidden");
  }

  function triggerLiberation() {
    state.liberated = true;
    if (state.gatePhoto) {
      state.liberation = {
        photo: state.gatePhoto,
        fromR: state.exit.r,
        fromC: state.exit.c,
        start: performance.now(),
        duration: LIBERATION_DURATION_MS
      };
    }
    renderer.spawnParticles(state.exit.r, state.exit.c, "#34d399", 24, 2.0);
    renderer.spawnParticles(state.exit.r, state.exit.c, "#fde68a", 18, 1.8);
    renderer.spawnParticles(state.exit.r, state.exit.c, "#fb7185", 10, 1.3);
  }

  function applyGatePhotoHud() {
    var photo = state.gatePhoto;
    if (!photo) {
      el.gatePhotoImg.removeAttribute("src");
      return;
    }
    var posX = Math.round((typeof photo.focalX === "number" ? photo.focalX : 0.5) * 100);
    var posY = Math.round((typeof photo.focalY === "number" ? photo.focalY : 0.4) * 100);
    if (el.gatePhotoImg.getAttribute("src") !== photo.src) {
      el.gatePhotoImg.setAttribute("src", photo.src);
    }
    el.gatePhotoImg.style.objectPosition = posX + "% " + posY + "%";

    var unlocked = state.isUnlocked();
    if (state.plates.size === 0) {
      if (state.liberated || state.won) {
        el.gateWindow.classList.add("is-released");
        el.gateCaption.textContent = "Uwolniono!";
        el.gateCaption.className = "gate-caption is-free";
      } else {
        el.gateWindow.classList.remove("is-released");
        el.gateCaption.textContent = "Czeka przy wyjściu";
        el.gateCaption.className = "gate-caption is-waiting";
      }
    } else if (unlocked) {
      el.gateWindow.classList.add("is-released");
      el.gateCaption.textContent = "Uwolniono!";
      el.gateCaption.className = "gate-caption is-free";
    } else {
      el.gateWindow.classList.remove("is-released");
      el.gateCaption.textContent = "Za kratami bramy";
      el.gateCaption.className = "gate-caption is-locked";
    }
  }

  function loadLevel(index) {
    if (index < 0 || index >= levels.length) return;
    if (winTimerId !== null) {
      clearTimeout(winTimerId);
      winTimerId = null;
    }
    currentIndex = index;
    state = parseLevel(levels[currentIndex]);
    anim = null;
    currentWinSubmitted = false;
    closeWinModal();
    if (renderer) {
      renderer.clearParticles();
      renderer.resize(state.rows, state.cols);
    }
    updateHud();
  }

  function restartLevel() {
    loadLevel(currentIndex);
  }

  function tryMove(dr, dc) {
    if (!state || state.won || isModalOpen()) return;
    audio.init();

    var dir = dirName(dr, dc);
    var nr = state.player.r + dr;
    var nc = state.player.c + dc;

    if (nr < 0 || nr >= state.rows || nc < 0 || nc >= state.cols || state.walls[nr][nc]) {
      state.player.dir = dir;
      triggerBump(dr, dc);
      return;
    }

    var unlocked = state.isUnlocked();
    if (nr === state.exit.r && nc === state.exit.c && !unlocked) {
      state.player.dir = dir;
      triggerBump(dr, dc);
      return;
    }

    var boxIdx = findBoxIndexAt(nr, nc);
    if (boxIdx !== -1) {
      var bnr = nr + dr;
      var bnc = nc + dc;
      if (
        bnr < 0 ||
        bnr >= state.rows ||
        bnc < 0 ||
        bnc >= state.cols ||
        state.walls[bnr][bnc] ||
        findBoxIndexAt(bnr, bnc) !== -1 ||
        (bnr === state.exit.r && bnc === state.exit.c)
      ) {
        state.player.dir = dir;
        triggerBump(dr, dc);
        return;
      }

      if (!state.timerStarted) {
        state.timerStarted = true;
      }

      saveSnapshot();

      var box = state.boxes[boxIdx];
      var fromR = state.player.r;
      var fromC = state.player.c;
      var boxFromR = box.r;
      var boxFromC = box.c;
      var wasBoxOnPlate = state.plates.has(box.r + "," + box.c);

      box.r = bnr;
      box.c = bnc;
      state.player.r = nr;
      state.player.c = nc;
      state.player.dir = dir;
      state.moves += 1;
      state.pushes += 1;

      var isBoxOnPlate = state.plates.has(bnr + "," + bnc);
      var nowUnlocked = state.isUnlocked();

      anim = {
        type: "move",
        start: performance.now(),
        duration: MOVE_DURATION_MS,
        fromR: fromR,
        fromC: fromC,
        pushedBoxId: box.id,
        boxFromR: boxFromR,
        boxFromC: boxFromC
      };

      if (isBoxOnPlate && !wasBoxOnPlate) {
        renderer.spawnParticles(bnr, bnc, "#6ee7b7", 14, 1.4);
        audio.playPlateOn();
      } else {
        renderer.spawnParticles(bnr, bnc, "#d6b07c", 7, 0.9);
        audio.playPush();
      }

      if (nowUnlocked && !state.wasUnlocked) {
        triggerLiberation();
        audio.playGateUnlock();
      } else if (!nowUnlocked && state.wasUnlocked) {
        state.liberated = false;
        state.liberation = null;
        renderer.spawnParticles(state.exit.r, state.exit.c, "#fb7185", 10, 1.1);
        audio.playGateLock();
      }
      state.wasUnlocked = nowUnlocked;

      updateHud();
      return;
    }

    if (!state.timerStarted) {
      state.timerStarted = true;
    }

    saveSnapshot();
    var pFromR = state.player.r;
    var pFromC = state.player.c;
    state.player.r = nr;
    state.player.c = nc;
    state.player.dir = dir;
    state.moves += 1;

    anim = {
      type: "move",
      start: performance.now(),
      duration: MOVE_DURATION_MS,
      fromR: pFromR,
      fromC: pFromC,
      pushedBoxId: null,
      boxFromR: 0,
      boxFromC: 0
    };

    audio.playStep();
    updateHud();

    if (nr === state.exit.r && nc === state.exit.c && state.isUnlocked()) {
      handleWin();
    }
  }

  function triggerBump(dr, dc) {
    anim = {
      type: "bump",
      start: performance.now(),
      duration: BUMP_DURATION_MS,
      dr: dr,
      dc: dc
    };
    audio.playBump();
  }

  function saveSnapshot() {
    var boxCopy = [];
    for (var i = 0; i < state.boxes.length; i++) {
      boxCopy.push({ id: state.boxes[i].id, r: state.boxes[i].r, c: state.boxes[i].c });
    }
    state.undoStack.push({
      playerR: state.player.r,
      playerC: state.player.c,
      playerDir: state.player.dir,
      boxes: boxCopy,
      moves: state.moves,
      pushes: state.pushes,
      wasUnlocked: state.wasUnlocked
    });
  }

  function undoMove() {
    if (!state || state.won || isModalOpen() || state.undoStack.length === 0) return;
    audio.init();
    var snap = state.undoStack.pop();
    state.player.r = snap.playerR;
    state.player.c = snap.playerC;
    state.player.dir = snap.playerDir;
    state.boxes = snap.boxes;
    state.moves = snap.moves;
    state.pushes = snap.pushes;
    state.wasUnlocked = state.isUnlocked();
    if (!state.wasUnlocked) {
      state.liberated = false;
      state.liberation = null;
    }
    anim = null;
    audio.playUndo();
    updateHud();
  }

  function handleWin() {
    state.won = true;
    var finalTimeMs = Math.max(100, Math.round(state.elapsedMs));
    state.elapsedMs = finalTimeMs;

    var def = state.def;
    var stars = computeStars(state.moves, def.optimalMoves);

    var key = String(def.id);
    var prev = progress[key];
    var bestMoves = prev && typeof prev.bestMoves === "number"
      ? Math.min(prev.bestMoves, state.moves)
      : state.moves;
    var bestStars = prev && typeof prev.bestStars === "number"
      ? Math.max(prev.bestStars, stars)
      : stars;
    var bestTimeMs = prev && typeof prev.bestTimeMs === "number"
      ? Math.min(prev.bestTimeMs, finalTimeMs)
      : finalTimeMs;

    progress[key] = {
      bestMoves: bestMoves,
      bestStars: bestStars,
      bestTimeMs: bestTimeMs,
      solved: true
    };
    saveProgress();

    // On Level 1 (0 plates), liberate the photo right when stepping into the exit
    var showDelay = 280;
    if (state.plates.size === 0 && !state.liberated) {
      triggerLiberation();
      showDelay = 750;
    } else {
      renderer.spawnParticles(state.exit.r, state.exit.c, "#6ee7b7", 30, 2.2);
      renderer.spawnParticles(state.exit.r, state.exit.c, "#fde68a", 20, 1.9);
    }

    audio.playWin();
    updateHud();

    winTimerId = window.setTimeout(function () {
      winTimerId = null;
      showWinModal(stars, bestMoves, finalTimeMs);
    }, showDelay);
  }

  function showWinModal(stars, bestMoves, finalTimeMs) {
    var def = state.def;
    var isLast = currentIndex === levels.length - 1;

    if (state.gatePhoto) {
      el.winPhotoImg.setAttribute("src", state.gatePhoto.src);
      var px = Math.round((typeof state.gatePhoto.focalX === "number" ? state.gatePhoto.focalX : 0.5) * 100);
      var py = Math.round((typeof state.gatePhoto.focalY === "number" ? state.gatePhoto.focalY : 0.4) * 100);
      el.winPhotoImg.style.objectPosition = px + "% " + py + "%";
      el.winPhotoImg.parentElement.classList.remove("hidden");
    } else {
      el.winPhotoImg.parentElement.classList.add("hidden");
    }

    el.winTitle.textContent = isLast
      ? "Gratulacje! Wszystkie 20 poziomów ukończone!"
      : "Brama otwarta — uwolniono!";
    el.winSubtitle.textContent = isLast
      ? "Uciekłeś ze wszystkich komnat Labiryntu Sokobana."
      : "Poziom " + def.id + " „" + def.name + "” rozwiązany.";
    el.winStars.textContent = formatStars(stars);
    el.winStars.setAttribute("aria-label", "Ocena: " + stars + " na 3 gwiazdki");
    el.winTime.textContent = lb.formatTime(finalTimeMs, true);
    el.winMoves.textContent = String(state.moves);
    el.winPushes.textContent = String(state.pushes);
    el.winPar.textContent = String(def.optimalMoves);
    el.winBest.textContent = String(bestMoves);

    el.winPlayerName.value = lb.getSavedPlayerName();
    el.btnWinSubmit.disabled = false;
    el.btnWinSubmit.textContent = lb.isOnlineConfigured()
      ? "Wyślij do Top 10"
      : "Zapisz w Top 10";
    el.winSubmitStatus.textContent = lb.isOnlineConfigured()
      ? "Połączono z rankingiem online Supabase."
      : "Tryb lokalny (skonfiguruj Supabase w oknie Top 10, aby publikować online).";
    el.winSubmitStatus.className = "form-status";

    el.btnWinNext.textContent = isLast ? "Zagraj od nowa" : "Następny poziom";
    el.winModal.classList.remove("hidden");
  }

  function updateTimerDisplay() {
    if (!state) return;
    el.statTime.textContent = lb.formatTime(state.elapsedMs, false);
  }

  function updateHud() {
    var def = state.def;
    var totalPlates = state.plates.size;
    var activePlates = state.countActivePlates();
    var unlocked = state.isUnlocked();

    el.levelBadge.textContent = "Poziom " + def.id + " / " + levels.length;
    el.levelName.textContent = def.name;
    el.difficultyBadge.textContent = def.difficulty;
    el.difficultyBadge.className = "difficulty-badge " + difficultyClass(def.difficulty);
    el.levelClue.textContent = def.clue;

    updateTimerDisplay();
    el.statMoves.textContent = String(state.moves);
    el.statPushes.textContent = String(state.pushes);
    el.statPar.textContent = String(def.optimalMoves);

    var rec = progress[String(def.id)];
    el.statBestTime.textContent = rec && typeof rec.bestTimeMs === "number"
      ? lb.formatTime(rec.bestTimeMs, true)
      : "—";
    el.statBest.textContent = rec && typeof rec.bestMoves === "number"
      ? String(rec.bestMoves)
      : "—";

    el.btnUndo.disabled = state.undoStack.length === 0 || state.won;
    el.btnPrev.disabled = currentIndex === 0;
    el.btnNext.disabled = currentIndex === levels.length - 1;

    if (totalPlates === 0) {
      el.statusPill.textContent = "Brama otwarta — utoruj drogę i uwolnij postać!";
      el.statusPill.className = "status-pill status-unlocked";
    } else if (unlocked) {
      el.statusPill.textContent = "Brama otwarta! (" + activePlates + "/" + totalPlates + ") — uwolniono! Wejdź do wyjścia";
      el.statusPill.className = "status-pill status-unlocked";
    } else {
      el.statusPill.textContent = "Brama zamknięta — przełączniki: " + activePlates + " / " + totalPlates;
      el.statusPill.className = "status-pill status-locked";
    }

    applyGatePhotoHud();
    updateMuteButton();
  }

  function updateMuteButton() {
    var muted = audio.isMuted();
    el.btnMute.textContent = muted ? "🔇 Dźwięk: wył." : "🔊 Dźwięk: wł.";
    el.btnMute.setAttribute("aria-pressed", muted ? "true" : "false");
  }

  function renderLevelsGrid() {
    el.levelsGrid.innerHTML = "";
    for (var i = 0; i < levels.length; i++) {
      var lvl = levels[i];
      var rec = progress[String(lvl.id)];
      var card = document.createElement("button");
      card.type = "button";
      card.className = "level-card" + (i === currentIndex ? " is-current" : "") + (rec && rec.solved ? " is-solved" : "");

      var top = document.createElement("div");
      top.className = "level-card-top";

      var num = document.createElement("span");
      num.className = "level-card-num";
      num.textContent = "#" + lvl.id;

      var badge = document.createElement("span");
      badge.className = "difficulty-badge " + difficultyClass(lvl.difficulty);
      badge.textContent = lvl.difficulty;

      top.appendChild(num);
      top.appendChild(badge);

      var title = document.createElement("div");
      title.className = "level-card-name";
      title.textContent = lvl.name;

      var meta = document.createElement("div");
      meta.className = "level-card-meta";

      var stars = document.createElement("span");
      stars.className = "level-card-stars";
      stars.textContent = rec && rec.bestStars ? formatStars(rec.bestStars) : "☆☆☆";

      var bestTimeLine = document.createElement("span");
      bestTimeLine.textContent = rec && typeof rec.bestTimeMs === "number"
        ? "Najl. czas: " + lb.formatTime(rec.bestTimeMs, true)
        : "Brak czasu";

      var best = document.createElement("span");
      best.textContent = rec && typeof rec.bestMoves === "number"
        ? "Rekord: " + rec.bestMoves + " ruchów (Cel " + lvl.optimalMoves + ")"
        : "Cel: " + lvl.optimalMoves + " ruchów";

      meta.appendChild(stars);
      meta.appendChild(bestTimeLine);
      meta.appendChild(best);

      card.appendChild(top);
      card.appendChild(title);
      card.appendChild(meta);

      (function (idx) {
        card.addEventListener("click", function () {
          closeLevelsModal();
          loadLevel(idx);
        });
      })(i);

      el.levelsGrid.appendChild(card);
    }
  }

  function populateLeaderboardSelect(selectedId) {
    if (el.lbLevelSelect.options.length !== levels.length) {
      el.lbLevelSelect.innerHTML = "";
      for (var i = 0; i < levels.length; i++) {
        var opt = document.createElement("option");
        opt.value = String(levels[i].id);
        opt.textContent = "#" + levels[i].id + " — " + levels[i].name + " (" + levels[i].difficulty + ")";
        el.lbLevelSelect.appendChild(opt);
      }
    }
    el.lbLevelSelect.value = String(selectedId);
  }

  function syncConfigInputs() {
    var cfg = lb.getConfig();
    el.sbUrlInput.value = cfg.url || "";
    el.sbKeyInput.value = cfg.anonKey || "";
  }

  function fetchAndRenderLeaderboard(levelId) {
    var reqId = ++lbRequestSeq;
    el.lbTbody.innerHTML = "";
    el.lbEmpty.textContent = "Ładowanie wyników...";
    el.lbEmpty.classList.remove("hidden");
    el.lbModeBadge.textContent = lb.isOnlineConfigured() ? "Łączenie z Supabase..." : "Tryb lokalny";
    el.lbModeBadge.className = "mode-badge " + (lb.isOnlineConfigured() ? "mode-online" : "mode-local");

    lb.getTopScores(levelId).then(function (result) {
      if (reqId !== lbRequestSeq) return;

      if (result.mode === "online") {
        el.lbModeBadge.textContent = "Online (Supabase)";
        el.lbModeBadge.className = "mode-badge mode-online";
      } else if (result.error) {
        el.lbModeBadge.textContent = "Offline / Błąd Supabase";
        el.lbModeBadge.className = "mode-badge mode-error";
      } else {
        el.lbModeBadge.textContent = "Tryb lokalny (brak klucza Supabase)";
        el.lbModeBadge.className = "mode-badge mode-local";
      }

      var scores = result.scores || [];
      el.lbTbody.innerHTML = "";
      if (scores.length === 0) {
        el.lbEmpty.textContent = result.error
          ? "Błąd pobierania: " + result.error + ". Brak wyników lokalnych dla tego poziomu."
          : "Brak jeszcze zapisanych wyników dla tego poziomu. Bądź pierwszy!";
        el.lbEmpty.classList.remove("hidden");
        return;
      }

      el.lbEmpty.classList.add("hidden");
      for (var i = 0; i < scores.length; i++) {
        var row = scores[i];
        var tr = document.createElement("tr");
        if (i === 0) tr.className = "rank-1";
        else if (i === 1) tr.className = "rank-2";
        else if (i === 2) tr.className = "rank-3";

        var tdRank = document.createElement("td");
        tdRank.textContent = i === 0 ? "🥇 1" : i === 1 ? "🥈 2" : i === 2 ? "🥉 3" : String(i + 1);

        var tdName = document.createElement("td");
        tdName.textContent = row.player_name || "Gracz";

        var tdTime = document.createElement("td");
        tdTime.className = "lb-time-cell";
        tdTime.textContent = lb.formatTime(row.time_ms, true);

        var tdMoves = document.createElement("td");
        tdMoves.textContent = String(row.moves || "—");

        var tdDate = document.createElement("td");
        tdDate.textContent = formatDateShort(row.created_at);

        tr.appendChild(tdRank);
        tr.appendChild(tdName);
        tr.appendChild(tdTime);
        tr.appendChild(tdMoves);
        tr.appendChild(tdDate);
        el.lbTbody.appendChild(tr);
      }
    });
  }

  function handleWinScoreSubmit(e) {
    e.preventDefault();
    if (!state || !state.won || currentWinSubmitted) return;

    var rawName = el.winPlayerName.value;
    el.btnWinSubmit.disabled = true;
    el.winSubmitStatus.textContent = "Zapisywanie wyniku...";
    el.winSubmitStatus.className = "form-status";

    lb.submitScore({
      levelId: state.def.id,
      playerName: rawName,
      timeMs: Math.round(state.elapsedMs),
      moves: state.moves,
      pushes: state.pushes
    }).then(function (res) {
      if (res.ok) {
        currentWinSubmitted = true;
        el.btnWinSubmit.textContent = "Zapisano ✓";
        el.winSubmitStatus.textContent = res.mode === "online"
          ? "Wynik opublikowany w rankingu online Supabase!"
          : "Wynik zapisany lokalnie (skonfiguruj Supabase, aby dzielić się online).";
        el.winSubmitStatus.className = "form-status is-ok";
      } else {
        el.btnWinSubmit.disabled = false;
        el.winSubmitStatus.textContent =
          "Nie udało się wysłać online (" + (res.error || "błąd") + "). Kopia zapisana lokalnie.";
        el.winSubmitStatus.className = "form-status is-err";
      }
    });
  }

  function handleSaveSupabaseConfig() {
    var url = el.sbUrlInput.value.trim();
    var key = el.sbKeyInput.value.trim();
    el.btnSbSave.disabled = true;
    el.sbConfigStatus.textContent = "Testowanie połączenia z Supabase...";
    el.sbConfigStatus.className = "form-status";

    lb.testConnection(url, key).then(function (res) {
      el.btnSbSave.disabled = false;
      if (res.ok) {
        lb.saveConfigOverride(url, key);
        el.sbConfigStatus.textContent = "Połączenie działa! Konfiguracja zapisana.";
        el.sbConfigStatus.className = "form-status is-ok";
        fetchAndRenderLeaderboard(Number(el.lbLevelSelect.value));
      } else {
        el.sbConfigStatus.textContent = "Błąd połączenia: " + res.error;
        el.sbConfigStatus.className = "form-status is-err";
      }
    });
  }

  function handleClearSupabaseConfig() {
    lb.clearConfigOverride();
    syncConfigInputs();
    el.sbConfigStatus.textContent = "Usunięto własną konfigurację z przeglądarki.";
    el.sbConfigStatus.className = "form-status";
    fetchAndRenderLeaderboard(Number(el.lbLevelSelect.value));
  }

  function isFormElementFocused() {
    var active = document.activeElement;
    if (!active) return false;
    var tag = active.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }

  function handleKeyDown(e) {
    var key = e.key;

    if (!el.lbModal.classList.contains("hidden")) {
      if (key === "Escape") {
        e.preventDefault();
        closeLeaderboardModal();
      }
      return;
    }

    if (!el.levelsModal.classList.contains("hidden")) {
      if (key === "Escape") {
        e.preventDefault();
        closeLevelsModal();
      }
      return;
    }

    if (!el.winModal.classList.contains("hidden")) {
      if (isFormElementFocused()) {
        if (key === "Escape") {
          document.activeElement.blur();
        }
        return;
      }
      if (key === "Enter" || key === " ") {
        e.preventDefault();
        var nextIdx = currentIndex === levels.length - 1 ? 0 : currentIndex + 1;
        loadLevel(nextIdx);
      } else if (key === "Escape") {
        e.preventDefault();
        closeWinModal();
      } else if (key === "r" || key === "R") {
        e.preventDefault();
        restartLevel();
      }
      return;
    }

    if (isFormElementFocused()) return;

    if (key === "ArrowUp" || key === "w" || key === "W") {
      e.preventDefault();
      tryMove(-1, 0);
    } else if (key === "ArrowDown" || key === "s" || key === "S") {
      e.preventDefault();
      tryMove(1, 0);
    } else if (key === "ArrowLeft" || key === "a" || key === "A") {
      e.preventDefault();
      tryMove(0, -1);
    } else if (key === "ArrowRight" || key === "d" || key === "D") {
      e.preventDefault();
      tryMove(0, 1);
    } else if (
      key === "z" ||
      key === "Z" ||
      key === "Backspace" ||
      ((e.ctrlKey || e.metaKey) && key.toLowerCase() === "z")
    ) {
      e.preventDefault();
      undoMove();
    } else if (key === "r" || key === "R") {
      e.preventDefault();
      restartLevel();
    } else if (key === "[") {
      e.preventDefault();
      if (currentIndex > 0) loadLevel(currentIndex - 1);
    } else if (key === "]") {
      e.preventDefault();
      if (currentIndex < levels.length - 1) loadLevel(currentIndex + 1);
    }
  }

  function handleTouchStart(e) {
    if (!e.touches || e.touches.length !== 1) return;
    touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }

  function handleTouchEnd(e) {
    if (!touchStart || !e.changedTouches || e.changedTouches.length !== 1) return;
    var dx = e.changedTouches[0].clientX - touchStart.x;
    var dy = e.changedTouches[0].clientY - touchStart.y;
    touchStart = null;
    var absX = Math.abs(dx);
    var absY = Math.abs(dy);
    if (Math.max(absX, absY) < 24) return;
    if (absX > absY) {
      tryMove(0, dx > 0 ? 1 : -1);
    } else {
      tryMove(dy > 0 ? 1 : -1, 0);
    }
  }

  function bindEvents() {
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", function () {
      if (state && renderer) {
        renderer.resize(state.rows, state.cols);
      }
    });

    el.canvas.addEventListener("touchstart", handleTouchStart, { passive: true });
    el.canvas.addEventListener("touchend", handleTouchEnd, { passive: true });

    el.btnUndo.addEventListener("click", undoMove);
    el.btnRestart.addEventListener("click", restartLevel);
    el.btnPrev.addEventListener("click", function () {
      if (currentIndex > 0) loadLevel(currentIndex - 1);
    });
    el.btnNext.addEventListener("click", function () {
      if (currentIndex < levels.length - 1) loadLevel(currentIndex + 1);
    });
    el.btnLevels.addEventListener("click", openLevelsModal);
    el.btnCloseLevels.addEventListener("click", closeLevelsModal);
    el.levelsModal.addEventListener("click", function (e) {
      if (e.target === el.levelsModal) closeLevelsModal();
    });

    el.btnLeaderboard.addEventListener("click", function () {
      openLeaderboardModal(state ? state.def.id : 1);
    });
    el.btnCloseLb.addEventListener("click", closeLeaderboardModal);
    el.lbModal.addEventListener("click", function (e) {
      if (e.target === el.lbModal) closeLeaderboardModal();
    });
    el.lbLevelSelect.addEventListener("change", function () {
      fetchAndRenderLeaderboard(Number(el.lbLevelSelect.value));
    });
    el.btnLbRefresh.addEventListener("click", function () {
      fetchAndRenderLeaderboard(Number(el.lbLevelSelect.value));
    });
    el.btnLbConfigToggle.addEventListener("click", function () {
      el.lbConfigPanel.classList.toggle("hidden");
    });
    el.btnSbSave.addEventListener("click", handleSaveSupabaseConfig);
    el.btnSbClear.addEventListener("click", handleClearSupabaseConfig);

    el.btnMute.addEventListener("click", function () {
      audio.toggleMute();
      updateMuteButton();
    });

    el.winScoreForm.addEventListener("submit", handleWinScoreSubmit);
    el.btnWinRetry.addEventListener("click", restartLevel);
    el.btnWinNext.addEventListener("click", function () {
      var nextIdx = currentIndex === levels.length - 1 ? 0 : currentIndex + 1;
      loadLevel(nextIdx);
    });
    el.btnWinLevels.addEventListener("click", function () {
      closeWinModal();
      openLevelsModal();
    });
    el.btnWinLeaderboard.addEventListener("click", function () {
      var lvlId = state ? state.def.id : 1;
      closeWinModal();
      openLeaderboardModal(lvlId);
    });
    el.winModal.addEventListener("click", function (e) {
      if (e.target === el.winModal) closeWinModal();
    });

    for (var i = 0; i < el.dpadButtons.length; i++) {
      (function (btn) {
        btn.addEventListener("click", function () {
          var dir = btn.getAttribute("data-dir");
          if (dir === "up") tryMove(-1, 0);
          else if (dir === "down") tryMove(1, 0);
          else if (dir === "left") tryMove(0, -1);
          else if (dir === "right") tryMove(0, 1);
        });
      })(el.dpadButtons[i]);
    }
  }

  function loop(now) {
    var dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (state && state.timerStarted && !state.won && !isModalOpen()) {
      state.elapsedMs += dt * 1000;
      updateTimerDisplay();
    }

    if (anim && now - anim.start >= anim.duration) {
      anim = null;
    }
    if (renderer && state) {
      renderer.render(state, anim, now / 1000, dt);
    }
    window.requestAnimationFrame(loop);
  }

  function init() {
    cacheDom();
    if (!el.canvas || !window.SokobanRenderer || levels.length === 0) return;
    renderer = window.SokobanRenderer.create(el.canvas);
    bindEvents();
    loadLevel(0);
    lastTime = performance.now();
    window.requestAnimationFrame(loop);
  }

  window.SokobanGame = {
    init: init,
    loadLevel: loadLevel,
    restartLevel: restartLevel,
    undoMove: undoMove
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
