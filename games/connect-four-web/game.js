/* Four in a Row — Manmauji browser edition. Original code, art, and music. */
(function () {
  "use strict";

  var SLUG = "connect-four-web";
  var MUSIC = {
    root: 196, tempo: 112, wave: "square",
    chords: [[0, 3], [8, 4], [3, 4], [10, 4]],
    pattern: [0, 2, -1, 1, -1, 2, 3, -1, 0, -1, 2, -1, 4, 3, -1, 1]
  };

  /* ===== Shared core: helpers, settings, audio, canvas, particles ===== */

  function $(id) { return document.getElementById(id); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function now() { return performance.now(); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  var settings = { music: true, sound: true, volume: 0.6 };
  try {
    var saved = JSON.parse(localStorage.getItem("manmauji:" + SLUG) || "null");
    if (saved && typeof saved === "object") {
      if (typeof saved.music === "boolean") settings.music = saved.music;
      if (typeof saved.sound === "boolean") settings.sound = saved.sound;
      if (typeof saved.volume === "number") settings.volume = clamp(saved.volume, 0, 1);
    }
  } catch (err) { /* storage unavailable; keep defaults */ }
  function saveSettings() {
    try { localStorage.setItem("manmauji:" + SLUG, JSON.stringify(settings)); } catch (err) { /* ignore */ }
  }

  var motion = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var REDUCED = !!(motion && motion.matches);
  if (motion) {
    var onMotion = function () { REDUCED = motion.matches; };
    if (motion.addEventListener) motion.addEventListener("change", onMotion);
    else if (motion.addListener) motion.addListener(onMotion);
  }
  function tween(ms) { return { start: now(), dur: REDUCED ? 0 : ms }; }
  function progress(tw) { return !tw || tw.dur <= 0 ? 1 : clamp((now() - tw.start) / tw.dur, 0, 1); }

  var timers = [];
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }

  var Sound = (function () {
    var ac = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null;
    var nextTime = 0, step = 0;
    var BEAT = 60 / MUSIC.tempo / 2;
    function hz(semi) { return MUSIC.root * Math.pow(2, semi / 12); }
    function tone(f, t, dur, type, vol, bus, glideTo) {
      var o = ac.createOscillator(), env = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, dur / 3));
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(env); env.connect(bus);
      o.start(t); o.stop(t + dur + 0.05);
    }
    function hiss(t, dur, vol, bus, cutoff) {
      var src = ac.createBufferSource(), filter = ac.createBiquadFilter(), env = ac.createGain();
      src.buffer = noiseBuf;
      filter.type = "bandpass"; filter.frequency.value = cutoff; filter.Q.value = 0.8;
      env.gain.setValueAtTime(vol, t);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter); filter.connect(env); env.connect(bus);
      src.start(t, Math.random() * 0.5, dur + 0.05);
    }
    function musicStep(t, s) {
      var bar = Math.floor(s / 16), pos = s % 16;
      var chord = MUSIC.chords[bar % MUSIC.chords.length], root = chord[0], third = chord[1];
      var tones = [0, third, 7, 12, third + 12, 19];
      if (pos === 0) {
        tone(hz(root - 12), t, BEAT * 7, "sine", 0.2, musicBus);
        tone(hz(root), t, BEAT * 15, "sine", 0.045, musicBus);
        tone(hz(root + third), t, BEAT * 15, "sine", 0.04, musicBus);
        tone(hz(root + 7), t, BEAT * 15, "sine", 0.04, musicBus);
      } else if (pos === 8) {
        tone(hz(root - 5), t, BEAT * 6, "sine", 0.15, musicBus);
      }
      var p = MUSIC.pattern[(pos + (bar % 2 ? 4 : 0)) % 16];
      if (p >= 0) tone(hz(root + tones[p] + 12), t, BEAT * 1.8, MUSIC.wave, 0.035, musicBus);
      if (pos % 4 === 2) hiss(t, 0.05, 0.05, musicBus, 7000);
    }
    function schedule() {
      if (!ac) return;
      if (!settings.music) { nextTime = ac.currentTime + 0.1; return; }
      if (nextTime < ac.currentTime) nextTime = ac.currentTime + 0.05;
      while (nextTime < ac.currentTime + 0.3) { musicStep(nextTime, step); step += 1; nextTime += BEAT; }
    }
    function apply() {
      if (!ac) return;
      var t = ac.currentTime;
      master.gain.setTargetAtTime(settings.volume, t, 0.05);
      musicBus.gain.setTargetAtTime(settings.music ? 0.55 : 0, t, 0.08);
      sfxBus.gain.setTargetAtTime(settings.sound ? 1 : 0, t, 0.02);
    }
    var effects = {
      start: function (t) { [0, 7, 12, 19].forEach(function (iv, i) { tone(hz(iv + 12), t + i * 0.07, 0.4, "triangle", 0.09, sfxBus); }); hiss(t, 0.35, 0.05, sfxBus, 1800); },
      finish: function (t) { hiss(t, 0.5, 0.06, sfxBus, 5200); [12, 19, 24].forEach(function (iv, i) { tone(hz(iv + 12), t + 0.04 + i * 0.05, 1.1, "sine", 0.05, sfxBus); }); },
      select: function (t) { tone(hz(24), t, 0.09, "sine", 0.14, sfxBus); },
      move: function (t) { tone(hz(5), t, 0.18, "triangle", 0.3, sfxBus, hz(-2)); hiss(t, 0.08, 0.22, sfxBus, 1200); },
      capture: function (t) { hiss(t, 0.22, 0.3, sfxBus, 700); tone(hz(7), t, 0.28, "square", 0.08, sfxBus, hz(-5)); },
      invalid: function (t) { tone(140, t, 0.12, "sawtooth", 0.09, sfxBus); tone(105, t + 0.1, 0.18, "sawtooth", 0.09, sfxBus); },
      win: function (t) { [0, 4, 7, 12, 16, 19, 24].forEach(function (iv, i) { tone(hz(iv + 12), t + i * 0.08, 0.6, "triangle", 0.18, sfxBus); }); },
      lose: function (t) { [7, 3, 0, -5].forEach(function (iv, i) { tone(hz(iv + 12), t + i * 0.18, 0.5, "sine", 0.2, sfxBus); }); },
      draw: function (t) { tone(hz(12), t, 0.5, "sine", 0.18, sfxBus); tone(hz(19), t + 0.14, 0.6, "sine", 0.15, sfxBus); }
    };
    return {
      init: function () {
        if (!ac) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          try { ac = new AC(); } catch (err) { return; }
          master = ac.createGain(); musicBus = ac.createGain(); sfxBus = ac.createGain();
          master.gain.value = 0; musicBus.gain.value = 0; sfxBus.gain.value = 0;
          musicBus.connect(master); sfxBus.connect(master); master.connect(ac.destination);
          noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
          var data = noiseBuf.getChannelData(0);
          for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
          nextTime = ac.currentTime + 0.1;
          setInterval(schedule, 50);
          apply();
          document.addEventListener("visibilitychange", function () {
            if (document.hidden) ac.suspend(); else ac.resume();
          });
        }
        if (ac.state === "suspended" && !document.hidden) ac.resume();
      },
      apply: apply,
      play: function (name) { if (ac && settings.sound && effects[name]) effects[name](ac.currentTime + 0.01); }
    };
  })();

  var musicToggle = $("music-toggle"), soundToggle = $("sound-toggle"), volumeInput = $("volume");
  musicToggle.checked = settings.music;
  soundToggle.checked = settings.sound;
  volumeInput.value = String(Math.round(settings.volume * 100));
  musicToggle.addEventListener("change", function () { settings.music = musicToggle.checked; saveSettings(); Sound.init(); Sound.apply(); });
  soundToggle.addEventListener("change", function () { settings.sound = soundToggle.checked; saveSettings(); Sound.init(); Sound.apply(); });
  volumeInput.addEventListener("input", function () { settings.volume = clamp(Number(volumeInput.value) / 100, 0, 1); saveSettings(); Sound.init(); Sound.apply(); });
  window.addEventListener("pointerdown", function () { Sound.init(); });
  window.addEventListener("keydown", function () { Sound.init(); });

  var statusEl = $("status");
  function announce(text) { if (statusEl.textContent !== text) statusEl.textContent = text; }

  var rulesButton = $("rules-toggle"), rulesPanel = $("rules");
  rulesButton.addEventListener("click", function () {
    var show = rulesPanel.hidden;
    rulesPanel.hidden = !show;
    rulesButton.setAttribute("aria-expanded", show ? "true" : "false");
  });

  var canvas = $("board"), g = canvas.getContext("2d");
  var W = 1, H = 1, DPR = 1, grain = null, showCursor = false;
  function makeGrain() {
    var c = document.createElement("canvas"), size = Math.round(128 * DPR);
    c.width = c.height = size;
    var x = c.getContext("2d"), img = x.createImageData(size, size), d = img.data;
    for (var i = 0; i < d.length; i += 4) {
      var v = Math.random() < 0.5 ? 0 : 255;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = Math.random() * 22;
    }
    x.putImageData(img, 0, 0);
    var pattern = g.createPattern(c, "repeat");
    if (pattern && pattern.setTransform && window.DOMMatrix) pattern.setTransform(new DOMMatrix().scale(1 / DPR));
    return pattern;
  }
  function resize() {
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var w = Math.max(1, rect.width), h = Math.max(1, rect.height);
    if (w === W && h === H && dpr === DPR && grain) return;
    W = w; H = h; DPR = dpr;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    grain = makeGrain();
    layout();
  }
  window.addEventListener("resize", resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);

  function glow(color, blur) { g.shadowColor = color; g.shadowBlur = blur * DPR; g.shadowOffsetX = 0; g.shadowOffsetY = 0; }
  function dropShadow(color, blur, dy) { g.shadowColor = color; g.shadowBlur = blur * DPR; g.shadowOffsetX = 0; g.shadowOffsetY = dy * DPR; }
  function roundRect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  function texture(x, y, w, h, alpha) {
    if (!grain) return;
    g.save(); g.globalAlpha = alpha; g.fillStyle = grain; g.fillRect(x, y, w, h); g.restore();
  }

  var particles = [];
  function burst(x, y, colors, count, power) {
    if (REDUCED) return;
    power = power || 1;
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2, sp = (60 + Math.random() * 260) * power;
      particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 90 * power, age: 0,
        life: 0.8 + Math.random() * 0.9, size: 1.5 + Math.random() * 3.5, color: colors[i % colors.length] });
    }
  }
  function celebrate(colors) {
    if (REDUCED) return;
    for (var k = 0; k < 6; k++) {
      later(function () { burst(W * (0.2 + Math.random() * 0.6), H * (0.2 + Math.random() * 0.5), colors, 50, 1.2); }, k * 180);
    }
  }
  function stepParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.age += dt;
      if (p.age >= p.life) { particles.splice(i, 1); continue; }
      p.vy += 320 * dt; p.vx *= 0.985;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
  }
  function drawParticles() {
    if (!particles.length) return;
    g.save();
    g.globalCompositeOperation = "lighter";
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i], a = 1 - p.age / p.life;
      g.globalAlpha = a;
      g.fillStyle = p.color;
      g.beginPath(); g.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }

  function pointerPos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener("pointermove", function (e) { var p = pointerPos(e); onHover(p.x, p.y); });
  canvas.addEventListener("pointerleave", function () { onHover(-1, -1); });
  canvas.addEventListener("pointerdown", function (e) {
    if (e.button > 0) return;
    showCursor = false;
    Sound.init();
    var p = pointerPos(e);
    onHover(p.x, p.y);
    onPress(p.x, p.y);
  });
  canvas.addEventListener("keydown", function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (onKey(e.key)) { e.preventDefault(); showCursor = true; }
  });
  canvas.addEventListener("blur", function () { showCursor = false; });
  function cursorVisible() { return showCursor && document.activeElement === canvas; }

  var lastFrame = now();
  function frame(t) {
    var dt = Math.min(0.05, Math.max(0, (t - lastFrame) / 1000));
    lastFrame = t;
    if (Math.min(window.devicePixelRatio || 1, 3) !== DPR) resize();
    stepParticles(dt);
    g.clearRect(0, 0, W, H);
    render(t / 1000);
    drawParticles();
    drawStage();
    requestAnimationFrame(frame);
  }

  /* ===== Four in a Row ===== */

  var COLS = 7, ROWS = 6, ORDER = [3, 2, 4, 1, 5, 0, 6];
  var DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
  var NAMES = { 1: "Ruby", 2: "Gold" };
  var PALETTE = {
    1: { light: "#ffa3a3", base: "#e23345", dark: "#6e0a17", glow: "#ff5a6a" },
    2: { light: "#fff4b8", base: "#f5b80b", dark: "#7f5200", glow: "#ffd54a" }
  };
  var WINDOWS = (function () {
    var out = [];
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        for (var d = 0; d < DIRS.length; d++) {
          var er = r + DIRS[d][0] * 3, ec = c + DIRS[d][1] * 3;
          if (er < 0 || er >= ROWS || ec < 0 || ec >= COLS) continue;
          var w = [];
          for (var k = 0; k < 4; k++) w.push((r + DIRS[d][0] * k) * COLS + c + DIRS[d][1] * k);
          out.push(w);
        }
      }
    }
    return out;
  })();

  var modeEl = $("mode"), scoreEl = $("score");
  var grid = [], turn = 1, winner = 0, winCells = [], lastMove = -1, drops = {}, busy = false, winTween = null;
  var hoverCol = -1, cursorCol = 3;
  var score = { 1: 0, 2: 0, draw: 0 };
  var geo = { x: 0, y: 0, cell: 0, w: 0, h: 0 };

  function layout() {
    var cell = Math.min(W / 7.6, H / 7.6);
    geo.cell = cell;
    geo.w = cell * COLS; geo.h = cell * ROWS;
    geo.x = (W - geo.w) / 2;
    geo.y = H - geo.h - cell * 0.45;
  }
  function cellCenter(r, c) { return { x: geo.x + (c + 0.5) * geo.cell, y: geo.y + (r + 0.5) * geo.cell }; }
  function previewY() { return geo.y - geo.cell * 0.62; }
  function easeBounce(t) {
    var n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) { t -= 1.5 / d; return n * t * t + 0.75; }
    if (t < 2.5 / d) { t -= 2.25 / d; return n * t * t + 0.9375; }
    t -= 2.625 / d; return n * t * t + 0.984375;
  }

  function vsComputer() { return modeEl.value === "ai"; }
  function computerTurn() { return vsComputer() && turn === 2 && !winner; }
  function dropRow(b, c) { for (var r = ROWS - 1; r >= 0; r--) if (!b[r * COLS + c]) return r; return -1; }
  function full(b) { for (var c = 0; c < COLS; c++) if (!b[c]) return false; return true; }
  function lineAt(b, r, c, p) {
    for (var d = 0; d < DIRS.length; d++) {
      var cells = [[r, c]];
      for (var sign = -1; sign <= 1; sign += 2) {
        var rr = r + sign * DIRS[d][0], cc = c + sign * DIRS[d][1];
        while (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS && b[rr * COLS + cc] === p) {
          cells.push([rr, cc]);
          rr += sign * DIRS[d][0]; cc += sign * DIRS[d][1];
        }
      }
      if (cells.length >= 4) return cells;
    }
    return null;
  }

  function heuristic(b, p) {
    var o = 3 - p, s = 0;
    for (var r = 0; r < ROWS; r++) {
      var v = b[r * COLS + 3];
      if (v === p) s += 3; else if (v === o) s -= 3;
    }
    for (var i = 0; i < WINDOWS.length; i++) {
      var w = WINDOWS[i], mine = 0, theirs = 0;
      for (var k = 0; k < 4; k++) { var x = b[w[k]]; if (x === p) mine++; else if (x === o) theirs++; }
      if (mine && theirs) continue;
      if (mine === 3) s += 8; else if (mine === 2) s += 3;
      else if (theirs === 3) s -= 9; else if (theirs === 2) s -= 3;
    }
    return s;
  }
  function negamax(b, depth, alpha, beta, p) {
    if (full(b)) return 0;
    if (depth === 0) return heuristic(b, p);
    var best = -Infinity;
    for (var k = 0; k < COLS; k++) {
      var c = ORDER[k], r = dropRow(b, c);
      if (r < 0) continue;
      var idx = r * COLS + c, v;
      b[idx] = p;
      if (lineAt(b, r, c, p)) v = 100000 + depth;
      else v = -negamax(b, depth - 1, -beta, -alpha, 3 - p);
      b[idx] = 0;
      if (v > best) best = v;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }
  function chooseMove() {
    var b = grid.slice(), best = -Infinity, choice = -1;
    for (var k = 0; k < COLS; k++) {
      var c = ORDER[k], r = dropRow(b, c);
      if (r < 0) continue;
      b[r * COLS + c] = 2;
      var v = lineAt(b, r, c, 2) ? 1e7 : -negamax(b, 5, -Infinity, Infinity, 1);
      b[r * COLS + c] = 0;
      v += Math.random() * 0.5;
      if (v > best) { best = v; choice = c; }
    }
    return choice;
  }

  function restart() {
    clearTimers();
    particles.length = 0;
    grid = [];
    for (var i = 0; i < ROWS * COLS; i++) grid.push(0);
    turn = 1; winner = 0; winCells = []; lastMove = -1; drops = {}; busy = false; winTween = null;
    updateScore();
    announce(vsComputer() ? "New game. You play Ruby — choose a column." : "New game. Ruby moves first.");
  }
  function updateScore() {
    scoreEl.textContent = (vsComputer() ? "You (Ruby) " : "Ruby ") + score[1] + "  ·  " +
      (vsComputer() ? "Computer (Gold) " : "Gold ") + score[2] + "  ·  Draws " + score.draw;
  }

  function drop(c) {
    var r = dropRow(grid, c), p = turn, idx = r * COLS + c;
    var dur = REDUCED ? 0 : 260 + 70 * r;
    grid[idx] = p;
    drops[idx] = tween(dur);
    lastMove = idx;
    busy = true;
    later(function () { land(r, c, p); }, dur + 10);
  }
  function land(r, c, p) {
    busy = false;
    Sound.play("move");
    var line = lineAt(grid, r, c, p);
    if (line) { finish(p, line); return; }
    if (full(grid)) { finish(0, []); return; }
    turn = 3 - p;
    var where = "column " + (c + 1);
    if (vsComputer()) announce(p === 2 ? "Computer dropped Gold in " + where + ". Your move." : "Computer is thinking…");
    else announce(NAMES[p] + " dropped in " + where + ". " + NAMES[turn] + " to move.");
    if (computerTurn()) later(function () { drop(chooseMove()); }, REDUCED ? 200 : 450);
  }
  function finish(p, line) {
    winner = p || -1;
    winCells = line.map(function (cell) { return cell[0] * COLS + cell[1]; });
    winTween = tween(600);
    if (!p) {
      score.draw++;
      Sound.play("draw");
      announce("The board is full — it's a draw. Press New game to play again.");
    } else {
      score[p]++;
      var lost = vsComputer() && p === 2;
      Sound.play(lost ? "lose" : "win");
      if (vsComputer()) announce(lost ? "Gold connects four. The computer wins this time." : "Four in a row — you win!");
      else announce(NAMES[p] + " connects four and wins!");
      if (!lost) {
        line.forEach(function (cell) {
          var ctr = cellCenter(cell[0], cell[1]);
          burst(ctr.x, ctr.y, [PALETTE[p].glow, "#ffffff", PALETTE[p].light], 26, 0.8);
        });
        celebrate([PALETTE[p].glow, "#ffffff", "#7fb4ff", PALETTE[p].light]);
      }
    }
    updateScore();
  }

  function colAt(x, y) {
    var c = Math.floor((x - geo.x) / geo.cell);
    return c >= 0 && c < COLS && y >= geo.y - geo.cell * 1.2 && y <= geo.y + geo.h + geo.cell * 0.3 ? c : -1;
  }
  function onHover(x, y) { hoverCol = colAt(x, y); }
  function tryDrop(c) {
    if (c < 0) return;
    if (winner) { Sound.play("invalid"); announce("The game is over. Press New game to play again."); return; }
    if (busy || computerTurn()) { Sound.play("invalid"); announce("Wait for the current disc to finish."); return; }
    if (dropRow(grid, c) < 0) { Sound.play("invalid"); announce("Column " + (c + 1) + " is full. Choose another column."); return; }
    drop(c);
  }
  function onPress(x, y) {
    var c = colAt(x, y);
    if (c >= 0) cursorCol = c;
    tryDrop(c);
  }
  function onKey(key) {
    if (key === "ArrowLeft") { cursorCol = (cursorCol + COLS - 1) % COLS; Sound.play("select"); return true; }
    if (key === "ArrowRight") { cursorCol = (cursorCol + 1) % COLS; Sound.play("select"); return true; }
    if (key === "Enter" || key === " " || key === "ArrowDown") { tryDrop(cursorCol); return true; }
    if (key.length === 1 && key >= "1" && key <= "7") { cursorCol = Number(key) - 1; tryDrop(cursorCol); return true; }
    return false;
  }

  function drawDisc(x, y, rad, p, alpha) {
    var pal = PALETTE[p];
    g.save();
    g.globalAlpha = alpha;
    var grad = g.createRadialGradient(x - rad * 0.35, y - rad * 0.4, rad * 0.1, x, y, rad);
    grad.addColorStop(0, pal.light); grad.addColorStop(0.45, pal.base); grad.addColorStop(1, pal.dark);
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(0, 0, 0, 0.28)"; g.lineWidth = rad * 0.08;
    g.beginPath(); g.arc(x, y, rad * 0.68, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = "rgba(255, 255, 255, 0.28)"; g.lineWidth = rad * 0.05;
    g.beginPath(); g.arc(x, y - rad * 0.03, rad * 0.72, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    var spec = g.createRadialGradient(x - rad * 0.35, y - rad * 0.45, 0, x - rad * 0.35, y - rad * 0.45, rad * 0.55);
    spec.addColorStop(0, "rgba(255, 255, 255, 0.7)"); spec.addColorStop(1, "rgba(255, 255, 255, 0)");
    g.fillStyle = spec;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  function render(t) {
    var cell = geo.cell, hr = cell * 0.4, pulse = REDUCED ? 0.5 : 0.5 + 0.5 * Math.sin(t * 3);
    var bx = geo.x - cell * 0.2, by = geo.y - cell * 0.12, bw = geo.w + cell * 0.4, bh = geo.h + cell * 0.3;
    var humanCanPlay = !winner && !busy && !computerTurn();
    var activeCol = -1;
    if (humanCanPlay) activeCol = hoverCol >= 0 ? hoverCol : (cursorVisible() ? cursorCol : -1);

    g.save();
    dropShadow("rgba(0, 0, 0, 0.6)", 40, 20);
    roundRect(bx, by, bw, bh, cell * 0.3);
    g.fillStyle = "#06102e"; g.fill();
    g.restore();

    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var idx = r * COLS + c, p = grid[idx];
        if (!p) continue;
        var ctr = cellCenter(r, c), y = ctr.y;
        if (drops[idx]) y = previewY() + (ctr.y - previewY()) * easeBounce(progress(drops[idx]));
        drawDisc(ctr.x, y, hr * 0.98, p, 1);
      }
    }

    g.save();
    roundRect(bx, by, bw, bh, cell * 0.3);
    for (var hr0 = 0; hr0 < ROWS; hr0++) {
      for (var hc = 0; hc < COLS; hc++) {
        var h = cellCenter(hr0, hc);
        g.moveTo(h.x + hr, h.y);
        g.arc(h.x, h.y, hr, 0, Math.PI * 2);
      }
    }
    var front = g.createLinearGradient(bx, by, bx, by + bh);
    front.addColorStop(0, "#2d62e0"); front.addColorStop(0.5, "#1d46b4"); front.addColorStop(1, "#112b7a");
    g.fillStyle = front;
    g.fill("evenodd");
    g.clip("evenodd");
    texture(bx, by, bw, bh, 1);
    var sheen = g.createLinearGradient(bx, by, bx + bw, by + bh);
    sheen.addColorStop(0, "rgba(255, 255, 255, 0.2)"); sheen.addColorStop(0.45, "rgba(255, 255, 255, 0)");
    g.fillStyle = sheen; g.fillRect(bx, by, bw, bh);
    g.restore();

    g.save();
    g.lineWidth = cell * 0.05;
    for (var br = 0; br < ROWS; br++) {
      for (var bc = 0; bc < COLS; bc++) {
        var hp = cellCenter(br, bc);
        var bevel = g.createLinearGradient(hp.x - hr, hp.y - hr, hp.x + hr, hp.y + hr);
        bevel.addColorStop(0, "rgba(0, 0, 25, 0.6)"); bevel.addColorStop(1, "rgba(170, 205, 255, 0.5)");
        g.strokeStyle = bevel;
        g.beginPath(); g.arc(hp.x, hp.y, hr, 0, Math.PI * 2); g.stroke();
      }
    }
    roundRect(bx, by, bw, bh, cell * 0.3);
    g.strokeStyle = "rgba(255, 255, 255, 0.25)"; g.lineWidth = 2; g.stroke();
    g.restore();

    if (humanCanPlay) {
      for (var lc = 0; lc < COLS; lc++) {
        var lr = dropRow(grid, lc);
        if (lr < 0) continue;
        var lp = cellCenter(lr, lc);
        g.save();
        if (lc === activeCol) {
          drawDisc(lp.x, lp.y, hr * 0.98, turn, 0.32);
        } else {
          g.strokeStyle = "rgba(255, 255, 255, " + (0.12 + 0.12 * pulse) + ")";
          g.lineWidth = 2;
          g.setLineDash([4, 5]);
          g.beginPath(); g.arc(lp.x, lp.y, hr * 0.8, 0, Math.PI * 2); g.stroke();
        }
        g.restore();
      }
    }

    if (activeCol >= 0) {
      var full0 = dropRow(grid, activeCol) < 0;
      g.save();
      roundRect(geo.x + activeCol * cell + cell * 0.06, geo.y - cell * 0.06, cell * 0.88, geo.h + cell * 0.12, cell * 0.3);
      g.fillStyle = full0 ? "rgba(255, 80, 80, 0.14)" : "rgba(255, 255, 255, 0.09)";
      g.fill();
      g.restore();
      g.save();
      glow(PALETTE[turn].glow, 18);
      drawDisc(geo.x + (activeCol + 0.5) * cell, previewY(), hr, turn, full0 ? 0.4 : 1);
      g.restore();
    }

    if (lastMove >= 0 && progress(drops[lastMove]) >= 1 && winCells.indexOf(lastMove) < 0) {
      var lm = cellCenter(Math.floor(lastMove / COLS), lastMove % COLS);
      g.save();
      g.strokeStyle = "rgba(255, 255, 255, 0.85)"; g.lineWidth = 2.5;
      g.beginPath(); g.arc(lm.x, lm.y, hr * 0.25, 0, Math.PI * 2); g.stroke();
      g.restore();
    }

    if (winner > 0) {
      var wp = easeOut(progress(winTween));
      g.save();
      glow(PALETTE[winner].glow, 16 + 14 * pulse);
      g.strokeStyle = "#ffffff";
      g.lineWidth = cell * 0.06;
      winCells.forEach(function (idx2) {
        var wc = cellCenter(Math.floor(idx2 / COLS), idx2 % COLS);
        g.beginPath(); g.arc(wc.x, wc.y, hr * (0.6 + 0.3 * wp), 0, Math.PI * 2); g.stroke();
      });
      g.restore();
    }

    if (cursorVisible()) {
      g.save();
      g.setLineDash([cell * 0.12, cell * 0.08]);
      g.strokeStyle = "#ffd166"; g.lineWidth = 3;
      roundRect(geo.x + cursorCol * cell + cell * 0.03, previewY() - hr - cell * 0.08, cell * 0.94, geo.y + geo.h - previewY() + hr + cell * 0.12, cell * 0.3);
      g.stroke();
      g.restore();
    }
  }

  /* ===== Start and end effects ===== */

  var stageIntro = null, stageEnd = null, stageWasOver = false, stageAccent = "#ffd166";
  function stageIsOver() { return !!(winner); }
  function stageProg(at, dur) { var t = now(); return dur <= 0 ? (t >= at ? 1 : 0) : clamp((t - at) / dur, 0, 1); }
  function stageEase(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function stageTitle() { return (document.title.split(" · ")[0] || "").toUpperCase(); }
  function stageLabel() { return ($("restart").textContent || "New game").trim(); }
  function stageFit(text, weight, size, min, maxW) {
    g.font = weight + " " + size + "px system-ui, sans-serif";
    var w = g.measureText(text).width;
    if (w > maxW) size = Math.max(min, size * maxW / w);
    g.font = weight + " " + size + "px system-ui, sans-serif";
    return size;
  }
  function stageWrap(text, maxW) {
    var words = text.split(" "), lines = [], line = "";
    words.forEach(function (word) {
      var test = line ? line + " " + word : word;
      if (line && g.measureText(test).width > maxW) { lines.push(line); line = word; } else line = test;
    });
    if (line) lines.push(line);
    return lines.slice(0, 3);
  }
  function stageReadResult() {
    var parts = String(statusEl.textContent || "").replace(/([.!?])\s+/g, "$1\n").split("\n")
      .map(function (s) { return s.trim(); }).filter(Boolean);
    var hint = "", rest = [], headline = "";
    parts.forEach(function (s) { if (/^Press /.test(s)) hint = s.replace(/[.!]+$/, ""); else rest.push(s); });
    for (var i = rest.length - 1; i >= 0 && !headline; i--) {
      if (/\b(win|wins|draw|solved)\b/i.test(rest[i])) headline = /^It\s/.test(rest[i]) && i > 0 ? rest[i - 1] + " " + rest[i] : rest[i];
    }
    if (!headline) headline = rest[1] || rest[0] || "";
    var kind = /\bdraw\b/i.test(headline) ? "draw"
      : (/\bcomputer\b/i.test(headline) && /\bwins?\b/i.test(headline)) || /^It wins\b/.test(headline) ? "lose"
      : /^Solved\b/i.test(headline) ? "solved"
      : /\bwins?\b/i.test(headline) ? "win"
      : /^(Master|Perfect|Excellent|Very good|Good)\b/.test(headline) ? "good" : "over";
    var titles = { draw: "DRAW", lose: "DEFEAT", solved: "SOLVED", win: "VICTORY", good: "WELL PLAYED", over: "GAME OVER" };
    var colors = { draw: "#dfe5f2", lose: "#ff7a8a" };
    return {
      kind: kind, title: titles[kind], headline: headline, color: colors[kind] || stageAccent,
      hint: hint || "Press " + stageLabel() + " to play again", best: /\bNew (personal )?best\b/i.test(parts.join(" "))
    };
  }
  function stageBegin() {
    stageAccent = (getComputedStyle(document.documentElement).getPropertyValue("--accent") || "").trim() || "#ffd166";
    stageEnd = null; stageWasOver = false;
    stageIntro = REDUCED ? null : { at: now(), dur: 1500 };
    Sound.play("start");
  }
  function stageFinish() {
    var t = now(), quick = REDUCED;
    stageEnd = { info: stageReadResult(), inAt: t + (quick ? 0 : 650), inDur: quick ? 0 : 700,
      outAt: t + (quick ? 4500 : 4300), outDur: quick ? 0 : 700, played: false };
  }
  function stageDismiss() {
    if (!stageEnd || stageProg(stageEnd.inAt, stageEnd.inDur) <= 0) return;
    var t = now();
    if (stageEnd.outAt > t) { stageEnd.outAt = t; stageEnd.outDur = REDUCED ? 0 : 250; }
  }
  canvas.addEventListener("pointerdown", stageDismiss);
  canvas.addEventListener("keydown", stageDismiss);

  function drawStageIntro() {
    if (!stageIntro) return;
    var p = stageProg(stageIntro.at, stageIntro.dur);
    if (p >= 1) { stageIntro = null; return; }
    var m = Math.min(W, H), cx = W / 2, cy = H / 2, R = Math.sqrt(W * W + H * H) / 2;
    var open = easeOut(clamp((p - 0.3) / 0.7, 0, 1)), r = open * R * 1.05;
    g.save();
    g.fillStyle = "rgba(3, 5, 12, 0.9)";
    g.beginPath();
    g.rect(0, 0, W, H);
    if (r > 0.5) { g.moveTo(cx + r, cy); g.arc(cx, cy, r, 0, Math.PI * 2); }
    g.fill("evenodd");
    if (r > 0.5) {
      g.globalAlpha = 1 - open;
      glow(stageAccent, 26);
      g.strokeStyle = stageAccent; g.lineWidth = 2 + 5 * (1 - open);
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    }
    var ta = p < 0.12 ? p / 0.12 : 1 - clamp((p - 0.45) / 0.3, 0, 1);
    if (ta > 0) {
      var sc = 1.18 - 0.18 * easeOut(clamp(p / 0.45, 0, 1));
      g.globalAlpha = ta;
      g.translate(cx, cy); g.scale(sc, sc);
      g.textAlign = "center"; g.textBaseline = "middle";
      var fs = stageFit(stageTitle(), "800", clamp(m * 0.11, 28, 84), 16, W * 0.82);
      glow(stageAccent, 30);
      g.fillStyle = "#ffffff";
      g.fillText(stageTitle(), 0, -fs * 0.22);
      var ss = stageFit(stageLabel().toUpperCase(), "600", clamp(m * 0.032, 11, 20), 10, W * 0.8);
      glow(stageAccent, 14);
      g.fillStyle = stageAccent;
      g.fillText(stageLabel().toUpperCase(), 0, fs * 0.5 + ss * 0.4);
      g.globalAlpha = ta * 0.8; g.lineWidth = 2; g.strokeStyle = stageAccent;
      var lw = Math.min(W * 0.5, fs * 3) * easeOut(clamp(p / 0.4, 0, 1));
      g.beginPath(); g.moveTo(-lw / 2, fs * 0.3); g.lineTo(lw / 2, fs * 0.3); g.stroke();
    }
    g.restore();
  }

  function drawStageEnd() {
    if (!stageEnd) return;
    var a = stageProg(stageEnd.inAt, stageEnd.inDur), b = stageProg(stageEnd.outAt, stageEnd.outDur);
    if (a <= 0) return;
    if (b >= 1) { stageEnd = null; return; }
    var info = stageEnd.info, m = Math.min(W, H), cx = W / 2, cy = H / 2;
    if (!stageEnd.played) {
      stageEnd.played = true;
      Sound.play("finish");
      if (info.kind !== "lose") burst(cx, cy, [info.color, "#ffffff", "#ffd166"], 44, 0.7);
    }
    var e = easeOut(a), vis = e * (1 - stageEase(b));
    g.save();
    g.globalAlpha = vis * 0.6;
    g.fillStyle = "rgb(4, 6, 14)";
    g.fillRect(0, 0, W, H);
    g.globalAlpha = vis;
    var bw = Math.min(W * 0.9, 620), pad = clamp(m * 0.04, 12, 28), maxText = bw - pad * 2;
    var fs = stageFit(info.title, "800", clamp(m * 0.1, 26, 72), 16, maxText);
    var hs = stageFit(info.headline, "600", clamp(m * 0.036, 12, 22), 12, Infinity);
    var lines = stageWrap(info.headline, maxText);
    var ss = clamp(m * 0.027, 11, 16);
    var bh = pad * 2 + fs + hs * 0.6 + lines.length * hs * 1.3 + ss * 1.8 + (info.best ? ss * 1.6 : 0);
    var sc = 0.86 + 0.14 * e;
    g.translate(cx, cy + (1 - e) * 24); g.scale(sc, sc);
    var x = -bw / 2, y = -bh / 2;
    dropShadow("rgba(0, 0, 0, 0.6)", 30, 10);
    var bg = g.createLinearGradient(0, y, 0, y + bh);
    bg.addColorStop(0, "rgba(28, 32, 54, 0.95)"); bg.addColorStop(1, "rgba(10, 12, 24, 0.95)");
    roundRect(x, y, bw, bh, Math.min(24, bh / 4));
    g.fillStyle = bg; g.fill();
    glow(info.color, 18);
    g.lineWidth = 2; g.strokeStyle = info.color; g.stroke();
    g.save();
    roundRect(x, y, bw, bh, Math.min(24, bh / 4)); g.clip();
    g.shadowColor = "transparent";
    var sp = stageProg(stageEnd.inAt + stageEnd.inDur * 0.5, REDUCED ? 0 : 900);
    if (sp > 0 && sp < 1) {
      var sx = x - 120 + (bw + 240) * stageEase(sp);
      var shine = g.createLinearGradient(sx - 90, 0, sx + 90, 0);
      shine.addColorStop(0, "rgba(255, 255, 255, 0)"); shine.addColorStop(0.5, "rgba(255, 255, 255, 0.22)"); shine.addColorStop(1, "rgba(255, 255, 255, 0)");
      g.fillStyle = shine; g.fillRect(x, y, bw, bh);
    }
    g.restore();
    g.textAlign = "center"; g.textBaseline = "middle";
    var ty = y + pad + fs / 2;
    stageFit(info.title, "800", fs, fs, Infinity);
    glow(info.color, 26); g.fillStyle = info.color;
    g.fillText(info.title, 0, ty);
    ty += fs / 2 + hs * 0.6;
    g.font = "600 " + hs + "px system-ui, sans-serif";
    glow("rgba(0, 0, 0, 0.5)", 6); g.fillStyle = "#f4f6ff";
    lines.forEach(function (line) { ty += hs * 0.65; g.fillText(line, 0, ty); ty += hs * 0.65; });
    if (info.best) {
      ty += ss * 0.8;
      g.font = "700 " + ss + "px system-ui, sans-serif";
      glow("rgba(255, 209, 102, 0.8)", 12); g.fillStyle = "#ffd166";
      g.fillText("★ NEW BEST ★", 0, ty);
      ty += ss * 0.8;
    }
    ty += ss;
    stageFit(info.hint, "500", ss, 10, maxText);
    g.shadowColor = "transparent"; g.fillStyle = "rgba(220, 226, 255, 0.72)";
    g.fillText(info.hint, 0, ty);
    g.restore();
  }

  function drawStage() {
    var ended = stageIsOver();
    if (ended && !stageWasOver) stageFinish();
    else if (!ended && stageWasOver) stageEnd = null;
    stageWasOver = ended;
    drawStageIntro();
    drawStageEnd();
  }

  restart = (function (base) {
    return function () { base(); stageBegin(); };
  })(restart);

  $("restart").addEventListener("click", restart);
  modeEl.addEventListener("change", function () { score = { 1: 0, 2: 0, draw: 0 }; restart(); });

  resize();
  restart();
  requestAnimationFrame(frame);
})();
