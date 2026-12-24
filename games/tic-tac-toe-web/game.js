/* Neon Tic-Tac-Toe — Manmauji browser edition. Original code, art, and music. */
(function () {
  "use strict";

  var SLUG = "tic-tac-toe-web";
  var MUSIC = {
    root: 220, tempo: 100, wave: "triangle",
    chords: [[0, 4], [9, 3], [5, 4], [7, 4]],
    pattern: [0, -1, 2, -1, 1, 3, -1, 2, 0, -1, 2, 4, -1, 3, 2, -1]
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
      if (p >= 0) tone(hz(root + tones[p] + 12), t, BEAT * 1.8, MUSIC.wave, 0.06, musicBus);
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
      move: function (t) { tone(hz(12), t, 0.16, "triangle", 0.28, sfxBus, hz(19)); hiss(t, 0.06, 0.12, sfxBus, 1800); },
      capture: function (t) { hiss(t, 0.22, 0.3, sfxBus, 700); tone(hz(7), t, 0.28, "square", 0.08, sfxBus, hz(-5)); tone(hz(19), t + 0.05, 0.18, "triangle", 0.15, sfxBus); },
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

  /* ===== Tic-Tac-Toe ===== */

  var LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  var COLORS = { X: "#4de3ff", O: "#ff5fa2" };
  var modeEl = $("mode"), scoreEl = $("score");
  var board = [], turn = "X", result = null, lastMove = -1, placed = [], winTween = null;
  var hover = -1, cursor = 4;
  var score = { X: 0, O: 0, draw: 0 };
  var geo = { x: 0, y: 0, size: 0, cell: 0 };

  function layout() {
    geo.size = Math.min(W, H) * 0.84;
    geo.cell = geo.size / 3;
    geo.x = (W - geo.size) / 2;
    geo.y = (H - geo.size) / 2;
  }
  function center(i) { return { x: geo.x + (i % 3 + 0.5) * geo.cell, y: geo.y + (Math.floor(i / 3) + 0.5) * geo.cell }; }
  function cellName(i) { return "row " + (Math.floor(i / 3) + 1) + ", column " + (i % 3 + 1); }
  function vsComputer() { return modeEl.value !== "pvp"; }
  function computerTurn() { return vsComputer() && turn === "O" && !result; }

  function evaluate(b) {
    for (var i = 0; i < LINES.length; i++) {
      var l = LINES[i];
      if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return { mark: b[l[0]], line: l };
    }
    for (var j = 0; j < 9; j++) if (!b[j]) return null;
    return { mark: "draw", line: null };
  }
  function emptyCells(b) { var out = []; for (var i = 0; i < 9; i++) if (!b[i]) out.push(i); return out; }

  function restart() {
    clearTimers();
    particles.length = 0;
    board = [null, null, null, null, null, null, null, null, null];
    turn = "X"; result = null; lastMove = -1; placed = []; winTween = null;
    updateScore();
    announce(vsComputer() ? "New game. You are X — your move." : "New game. X moves first.");
  }
  function updateScore() {
    scoreEl.textContent = (vsComputer() ? "You (X) " : "X ") + score.X + "  ·  " + (vsComputer() ? "Computer (O) " : "O ") + score.O + "  ·  Draws " + score.draw;
  }

  function play(i) {
    var mover = turn;
    board[i] = mover; placed[i] = tween(380); lastMove = i;
    Sound.play("move");
    var r = evaluate(board);
    if (r) { finish(r); return; }
    turn = mover === "X" ? "O" : "X";
    if (vsComputer()) {
      if (mover === "O") announce("Computer placed O at " + cellName(i) + ". Your move.");
      else announce("Computer is thinking…");
    } else {
      announce(mover + " placed at " + cellName(i) + ". " + turn + " to move.");
    }
    if (computerTurn()) later(function () { play(chooseMove()); }, REDUCED ? 250 : 650);
  }

  function finish(r) {
    result = r; winTween = tween(700);
    if (r.mark === "draw") {
      score.draw++;
      Sound.play("draw");
      announce("Draw — every square is filled. Press New game to play again.");
    } else {
      score[r.mark]++;
      var humanLost = vsComputer() && r.mark === "O";
      Sound.play(humanLost ? "lose" : "win");
      if (vsComputer()) announce(humanLost ? "The computer lines up three. It wins this round." : "You win with three in a row!");
      else announce(r.mark + " wins with three in a row!");
      if (!humanLost) {
        later(function () {
          var a = center(r.line[0]), b = center(r.line[2]);
          burst((a.x + b.x) / 2, (a.y + b.y) / 2, [COLORS[r.mark], "#ffffff", "#ffd166"], 90, 1.2);
          celebrate([COLORS[r.mark], "#ffd166", "#ffffff", "#b388ff"]);
        }, 350);
      }
    }
    updateScore();
  }

  function findLineMove(b, mark) {
    var cells = emptyCells(b);
    for (var k = 0; k < cells.length; k++) {
      var i = cells[k];
      b[i] = mark;
      var r = evaluate(b);
      b[i] = null;
      if (r && r.mark === mark) return i;
    }
    return -1;
  }
  function negamax(b, mark, depth) {
    var r = evaluate(b);
    if (r) return r.mark === "draw" ? 0 : depth - 10;
    var best = -Infinity, other = mark === "X" ? "O" : "X", cells = emptyCells(b);
    for (var k = 0; k < cells.length; k++) {
      b[cells[k]] = mark;
      var v = -negamax(b, other, depth + 1);
      b[cells[k]] = null;
      if (v > best) best = v;
    }
    return best;
  }
  function chooseMove() {
    var b = board.slice(), cells = emptyCells(b), m;
    if (modeEl.value === "ai-easy") {
      m = findLineMove(b, "O");
      if (m >= 0 && Math.random() < 0.85) return m;
      m = findLineMove(b, "X");
      if (m >= 0 && Math.random() < 0.6) return m;
      if (!b[4] && Math.random() < 0.5) return 4;
      return cells[Math.floor(Math.random() * cells.length)];
    }
    var best = -Infinity, picks = [];
    cells.forEach(function (i) {
      b[i] = "O";
      var v = -negamax(b, "X", 1);
      b[i] = null;
      if (v > best) { best = v; picks = [i]; } else if (v === best) picks.push(i);
    });
    return picks[Math.floor(Math.random() * picks.length)];
  }

  function cellAt(x, y) {
    var c = Math.floor((x - geo.x) / geo.cell), r = Math.floor((y - geo.y) / geo.cell);
    return c >= 0 && c < 3 && r >= 0 && r < 3 ? r * 3 + c : -1;
  }
  function onHover(x, y) { hover = cellAt(x, y); }
  function tryPlay(i) {
    if (i < 0) return;
    if (result) { Sound.play("invalid"); announce("This round is over. Press New game to play again."); return; }
    if (computerTurn()) { Sound.play("invalid"); announce("Hold on — the computer is still moving."); return; }
    if (board[i]) { Sound.play("invalid"); announce("That square is taken. Choose an empty square."); return; }
    play(i);
  }
  function onPress(x, y) {
    var i = cellAt(x, y);
    if (i >= 0) cursor = i;
    tryPlay(i);
  }
  function onKey(key) {
    var r = Math.floor(cursor / 3), c = cursor % 3;
    if (key === "ArrowUp") r = (r + 2) % 3;
    else if (key === "ArrowDown") r = (r + 1) % 3;
    else if (key === "ArrowLeft") c = (c + 2) % 3;
    else if (key === "ArrowRight") c = (c + 1) % 3;
    else if (key === "Enter" || key === " ") { tryPlay(cursor); return true; }
    else if (key.length === 1 && key >= "1" && key <= "9") { cursor = Number(key) - 1; tryPlay(cursor); return true; }
    else return false;
    cursor = r * 3 + c;
    Sound.play("select");
    return true;
  }

  function pathMark(mark, cx, cy, r, p) {
    g.beginPath();
    if (mark === "X") {
      var p1 = clamp(p * 2, 0, 1), p2 = clamp(p * 2 - 1, 0, 1);
      g.moveTo(cx - r, cy - r); g.lineTo(cx - r + 2 * r * p1, cy - r + 2 * r * p1);
      if (p2 > 0) { g.moveTo(cx + r, cy - r); g.lineTo(cx + r - 2 * r * p2, cy - r + 2 * r * p2); }
    } else {
      g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(p, 0.001));
    }
  }
  function drawMark(mark, i, p, alpha) {
    var ctr = center(i), r = geo.cell * 0.27;
    var grad = g.createLinearGradient(ctr.x - r, ctr.y - r, ctr.x + r, ctr.y + r);
    if (mark === "X") { grad.addColorStop(0, "#c4f7ff"); grad.addColorStop(1, "#1fa8ff"); }
    else { grad.addColorStop(0, "#ffd0e4"); grad.addColorStop(1, "#ff3d8b"); }
    g.save();
    g.globalAlpha = alpha;
    g.lineCap = "round";
    glow(COLORS[mark], 22);
    g.strokeStyle = grad;
    g.lineWidth = geo.cell * 0.1;
    pathMark(mark, ctr.x, ctr.y, r, p);
    g.stroke();
    g.shadowBlur = 0;
    g.globalAlpha = alpha * 0.55;
    g.strokeStyle = "#ffffff";
    g.lineWidth = geo.cell * 0.025;
    pathMark(mark, ctr.x, ctr.y, r, p);
    g.stroke();
    g.restore();
  }

  function render(t) {
    var x0 = geo.x, y0 = geo.y, s = geo.size, c = geo.cell, pad = c * 0.14;
    var pulse = REDUCED ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.6);

    g.save();
    dropShadow("rgba(0, 0, 0, 0.6)", 40, 18);
    roundRect(x0 - pad, y0 - pad, s + pad * 2, s + pad * 2, pad * 1.4);
    var slab = g.createLinearGradient(x0, y0, x0 + s, y0 + s);
    slab.addColorStop(0, "#24336a"); slab.addColorStop(1, "#0b1330");
    g.fillStyle = slab; g.fill();
    g.restore();

    g.save();
    roundRect(x0 - pad, y0 - pad, s + pad * 2, s + pad * 2, pad * 1.4);
    g.clip();
    texture(x0 - pad, y0 - pad, s + pad * 2, s + pad * 2, 1);
    var sheen = g.createRadialGradient(x0 + s * 0.25, y0 - pad, 0, x0 + s * 0.25, y0 - pad, s * 1.1);
    sheen.addColorStop(0, "rgba(160, 190, 255, 0.24)"); sheen.addColorStop(1, "rgba(160, 190, 255, 0)");
    g.fillStyle = sheen;
    g.fillRect(x0 - pad, y0 - pad, s + pad * 2, s + pad * 2);
    g.restore();

    g.save();
    roundRect(x0 - pad, y0 - pad, s + pad * 2, s + pad * 2, pad * 1.4);
    g.strokeStyle = "rgba(255, 255, 255, 0.14)"; g.lineWidth = 1.5; g.stroke();
    g.restore();

    var humanCanPlay = !result && !computerTurn();
    for (var i = 0; i < 9; i++) {
      var cx = x0 + (i % 3) * c, cy = y0 + Math.floor(i / 3) * c, ctr = center(i);
      if (i === lastMove) {
        g.save();
        roundRect(cx + c * 0.08, cy + c * 0.08, c * 0.84, c * 0.84, c * 0.14);
        g.fillStyle = "rgba(255, 255, 255, 0.07)"; g.fill();
        g.restore();
      }
      if (!board[i] && humanCanPlay) {
        if (i === hover || (cursorVisible() && i === cursor)) {
          g.save();
          roundRect(cx + c * 0.08, cy + c * 0.08, c * 0.84, c * 0.84, c * 0.14);
          g.fillStyle = turn === "X" ? "rgba(77, 227, 255, 0.10)" : "rgba(255, 95, 162, 0.10)";
          g.fill();
          g.restore();
          drawMark(turn, i, 1, 0.3);
        } else {
          g.save();
          g.fillStyle = "rgba(200, 215, 255, " + (0.16 + 0.12 * pulse) + ")";
          g.beginPath(); g.arc(ctr.x, ctr.y, c * 0.035, 0, Math.PI * 2); g.fill();
          g.restore();
        }
      }
    }

    g.save();
    glow("rgba(120, 170, 255, 0.85)", 10 + 8 * pulse);
    g.strokeStyle = "rgba(180, 205, 255, 0.8)";
    g.lineWidth = c * 0.04;
    g.lineCap = "round";
    for (var k = 1; k < 3; k++) {
      g.beginPath(); g.moveTo(x0 + k * c, y0 + c * 0.1); g.lineTo(x0 + k * c, y0 + s - c * 0.1); g.stroke();
      g.beginPath(); g.moveTo(x0 + c * 0.1, y0 + k * c); g.lineTo(x0 + s - c * 0.1, y0 + k * c); g.stroke();
    }
    g.restore();

    for (var m = 0; m < 9; m++) {
      if (board[m]) {
        var dim = result && result.line && result.line.indexOf(m) < 0 ? 0.45 : 1;
        drawMark(board[m], m, easeOut(progress(placed[m])), dim);
      }
    }

    if (result && result.line) {
      var a = center(result.line[0]), b = center(result.line[2]), wp = easeInOut(progress(winTween));
      var ex = a.x + (b.x - a.x) * wp, ey = a.y + (b.y - a.y) * wp;
      g.save();
      g.lineCap = "round";
      glow(COLORS[result.mark], 30);
      g.strokeStyle = COLORS[result.mark];
      g.lineWidth = c * 0.1;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(ex, ey); g.stroke();
      g.shadowBlur = 0;
      g.strokeStyle = "#ffffff";
      g.lineWidth = c * 0.035;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(ex, ey); g.stroke();
      g.restore();
    }

    if (cursorVisible()) {
      var kx = x0 + (cursor % 3) * c, ky = y0 + Math.floor(cursor / 3) * c;
      g.save();
      g.setLineDash([c * 0.08, c * 0.05]);
      g.strokeStyle = "#ffd166";
      g.lineWidth = 3;
      roundRect(kx + c * 0.05, ky + c * 0.05, c * 0.9, c * 0.9, c * 0.14);
      g.stroke();
      g.restore();
    }
  }

  /* ===== Start and end effects ===== */

  var stageIntro = null, stageEnd = null, stageWasOver = false, stageAccent = "#ffd166";
  function stageIsOver() { return !!(result); }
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
  modeEl.addEventListener("change", function () { score = { X: 0, O: 0, draw: 0 }; restart(); });

  resize();
  restart();
  requestAnimationFrame(frame);
})();
