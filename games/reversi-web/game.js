/* Reversi — Manmauji browser edition. Original code, art, and music. */
(function () {
  "use strict";

  var SLUG = "reversi-web";
  var MUSIC = {
    root: 174.61, tempo: 84, wave: "sine",
    chords: [[0, 3], [5, 3], [10, 4], [3, 4]],
    pattern: [0, -1, 1, 2, -1, 3, -1, 2, 4, -1, 2, -1, 1, -1, 0, -1]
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
  function tween(ms, delay) { return { start: now() + (delay || 0), dur: REDUCED ? 0 : ms }; }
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
      if (p >= 0) tone(hz(root + tones[p] + 12), t, BEAT * 2.4, MUSIC.wave, 0.08, musicBus);
      if (pos % 4 === 2) hiss(t, 0.04, 0.035, musicBus, 6000);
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
      move: function (t) { hiss(t, 0.07, 0.3, sfxBus, 2200); tone(hz(0), t, 0.12, "triangle", 0.22, sfxBus); },
      capture: function (t) { for (var i = 0; i < 3; i++) { hiss(t + i * 0.05, 0.05, 0.18, sfxBus, 3200 + i * 600); tone(hz(12 + i * 4), t + i * 0.05, 0.12, "sine", 0.1, sfxBus); } },
      pass: function (t) { tone(hz(7), t, 0.25, "sine", 0.16, sfxBus, hz(0)); },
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

  /* ===== Reversi ===== */

  var N = 8, DARK = 1, LIGHT = 2;
  var NAMES = { 1: "Obsidian", 2: "Pearl" };
  var DIRECTIONS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  var WEIGHTS = [
    120, -20, 20, 5, 5, 20, -20, 120,
    -20, -40, -5, -5, -5, -5, -40, -20,
    20, -5, 15, 3, 3, 15, -5, 20,
    5, -5, 3, 3, 3, 3, -5, 5,
    5, -5, 3, 3, 3, 3, -5, 5,
    20, -5, 15, 3, 3, 15, -5, 20,
    -20, -40, -5, -5, -5, -5, -40, -20,
    120, -20, 20, 5, 5, 20, -20, 120
  ];
  var COLS_LABEL = "ABCDEFGH";

  var modeEl = $("mode"), scoreEl = $("score");
  var board = [], turn = DARK, over = false, lastMove = -1, busy = false;
  var anims = {}, placedTween = {}, moves = [];
  var hover = -1, cursor = 19;
  var geo = { x: 0, y: 0, size: 0, cell: 0, frame: 0 };

  function layout() {
    geo.frame = Math.min(W, H) * 0.05;
    geo.size = Math.min(W, H) - geo.frame * 2 - Math.min(W, H) * 0.04;
    geo.cell = geo.size / N;
    geo.x = (W - geo.size) / 2;
    geo.y = (H - geo.size) / 2;
  }
  function center(i) { return { x: geo.x + (i % N + 0.5) * geo.cell, y: geo.y + (Math.floor(i / N) + 0.5) * geo.cell }; }
  function cellName(i) { return COLS_LABEL[i % N] + (Math.floor(i / N) + 1); }
  function vsComputer() { return modeEl.value === "ai"; }
  function computerTurn() { return vsComputer() && turn === LIGHT && !over; }

  function flipsFor(b, idx, p) {
    if (b[idx]) return [];
    var o = 3 - p, r0 = Math.floor(idx / N), c0 = idx % N, out = [];
    for (var d = 0; d < 8; d++) {
      var dr = DIRECTIONS[d][0], dc = DIRECTIONS[d][1], r = r0 + dr, c = c0 + dc, line = [];
      while (r >= 0 && r < N && c >= 0 && c < N && b[r * N + c] === o) { line.push(r * N + c); r += dr; c += dc; }
      if (line.length && r >= 0 && r < N && c >= 0 && c < N && b[r * N + c] === p) out = out.concat(line);
    }
    return out;
  }
  function legalMoves(b, p) {
    var list = [];
    for (var i = 0; i < N * N; i++) {
      if (b[i]) continue;
      var f = flipsFor(b, i, p);
      if (f.length) list.push({ idx: i, flips: f });
    }
    return list;
  }
  function count(b, p) { var n = 0; for (var i = 0; i < b.length; i++) if (b[i] === p) n++; return n; }

  function evaluate(b, p) {
    var o = 3 - p, s = 0;
    for (var i = 0; i < b.length; i++) { if (b[i] === p) s += WEIGHTS[i]; else if (b[i] === o) s -= WEIGHTS[i]; }
    return s + 6 * (legalMoves(b, p).length - legalMoves(b, o).length);
  }
  function search(b, depth, alpha, beta, p) {
    var list = legalMoves(b, p);
    if (!list.length) {
      if (!legalMoves(b, 3 - p).length) {
        var diff = count(b, p) - count(b, 3 - p);
        return diff > 0 ? 100000 + diff : diff < 0 ? -100000 + diff : 0;
      }
      return depth === 0 ? evaluate(b, p) : -search(b, depth - 1, -beta, -alpha, 3 - p);
    }
    if (depth === 0) return evaluate(b, p);
    var best = -Infinity;
    for (var k = 0; k < list.length; k++) {
      var nb = b.slice(), m = list[k];
      nb[m.idx] = p;
      for (var f = 0; f < m.flips.length; f++) nb[m.flips[f]] = p;
      var v = -search(nb, depth - 1, -beta, -alpha, 3 - p);
      if (v > best) best = v;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }
  function chooseMove() {
    var list = legalMoves(board, LIGHT), best = -Infinity, pick = list[0];
    list.sort(function (a, b) { return WEIGHTS[b.idx] - WEIGHTS[a.idx]; });
    for (var k = 0; k < list.length; k++) {
      var nb = board.slice(), m = list[k];
      nb[m.idx] = LIGHT;
      for (var f = 0; f < m.flips.length; f++) nb[m.flips[f]] = LIGHT;
      var v = -search(nb, 3, -Infinity, -best, DARK) + Math.random() * 0.5;
      if (v > best) { best = v; pick = m; }
    }
    return pick;
  }

  function restart() {
    clearTimers();
    particles.length = 0;
    board = [];
    for (var i = 0; i < N * N; i++) board.push(0);
    board[27] = LIGHT; board[36] = LIGHT; board[28] = DARK; board[35] = DARK;
    turn = DARK; over = false; lastMove = -1; busy = false; anims = {}; placedTween = {};
    moves = legalMoves(board, turn);
    updateScore();
    announce(vsComputer() ? "New game. You play Obsidian — place a disc on a glowing dot." : "New game. Obsidian moves first.");
  }
  function updateScore() {
    scoreEl.textContent = NAMES[DARK] + " " + count(board, DARK) + "  ·  " + NAMES[LIGHT] + " " + count(board, LIGHT);
  }

  function play(m) {
    var p = turn, origin = center(m.idx);
    board[m.idx] = p;
    placedTween[m.idx] = tween(260);
    lastMove = m.idx;
    busy = true;
    moves = [];
    Sound.play("move");
    var longest = 0;
    m.flips.forEach(function (f) {
      var c = center(f), dist = Math.hypot(c.x - origin.x, c.y - origin.y) / geo.cell;
      var delay = 120 + dist * 70;
      anims[f] = { tw: tween(340, REDUCED ? 0 : delay), from: 3 - p, to: p };
      board[f] = p;
      longest = Math.max(longest, delay);
    });
    later(function () { Sound.play("capture"); }, REDUCED ? 0 : 140);
    var msg = NAMES[p] + " played " + cellName(m.idx) + " and flipped " + m.flips.length + (m.flips.length === 1 ? " disc." : " discs.");
    later(function () { afterMove(msg); }, REDUCED ? 30 : longest + 380);
  }
  function afterMove(msg) {
    busy = false;
    updateScore();
    var next = 3 - turn;
    var nextMoves = legalMoves(board, next);
    if (nextMoves.length) {
      turn = next; moves = nextMoves;
    } else {
      var sameMoves = legalMoves(board, turn);
      if (!sameMoves.length) { finish(msg); return; }
      moves = sameMoves;
      Sound.play("pass");
      msg += " " + NAMES[next] + " has no legal move and passes.";
    }
    if (vsComputer()) announce(msg + (turn === DARK ? " Your move." : " Computer is thinking…"));
    else announce(msg + " " + NAMES[turn] + " to move.");
    if (computerTurn()) later(function () { play(chooseMove()); }, REDUCED ? 250 : 550);
  }
  function finish(msg) {
    over = true; moves = [];
    var d = count(board, DARK), l = count(board, LIGHT);
    var result;
    if (d === l) { Sound.play("draw"); result = "Draw at " + d + " each."; }
    else {
      var winner = d > l ? DARK : LIGHT, lost = vsComputer() && winner === LIGHT;
      Sound.play(lost ? "lose" : "win");
      if (vsComputer()) result = lost ? "The computer wins " + l + " to " + d + "." : "You win " + d + " to " + l + "!";
      else result = NAMES[winner] + " wins " + Math.max(d, l) + " to " + Math.min(d, l) + "!";
      if (!lost) celebrate(winner === DARK ? ["#9a8cff", "#ffffff", "#5fd39a", "#ffd166"] : ["#ffffff", "#ffe8c2", "#5fd39a", "#ffd166"]);
    }
    announce(msg + " No moves remain. " + result + " Press New game to play again.");
    updateScore();
  }

  function cellAt(x, y) {
    var c = Math.floor((x - geo.x) / geo.cell), r = Math.floor((y - geo.y) / geo.cell);
    return c >= 0 && c < N && r >= 0 && r < N ? r * N + c : -1;
  }
  function moveAt(i) { for (var k = 0; k < moves.length; k++) if (moves[k].idx === i) return moves[k]; return null; }
  function onHover(x, y) { hover = cellAt(x, y); }
  function tryPlay(i) {
    if (i < 0) return;
    if (over) { Sound.play("invalid"); announce("The game is over. Press New game to play again."); return; }
    if (busy || computerTurn()) { Sound.play("invalid"); announce("Please wait — discs are still turning."); return; }
    var m = moveAt(i);
    if (!m) {
      Sound.play("invalid");
      announce(board[i] ? cellName(i) + " is occupied." : cellName(i) + " would not outflank any disc. Choose a glowing dot.");
      return;
    }
    play(m);
  }
  function onPress(x, y) { var i = cellAt(x, y); if (i >= 0) cursor = i; tryPlay(i); }
  function onKey(key) {
    var r = Math.floor(cursor / N), c = cursor % N;
    if (key === "ArrowUp") r = (r + N - 1) % N;
    else if (key === "ArrowDown") r = (r + 1) % N;
    else if (key === "ArrowLeft") c = (c + N - 1) % N;
    else if (key === "ArrowRight") c = (c + 1) % N;
    else if (key === "Enter" || key === " ") { tryPlay(cursor); return true; }
    else return false;
    cursor = r * N + c;
    Sound.play("select");
    return true;
  }

  function drawDisc(x, y, rad, p, scaleX, lift) {
    g.save();
    g.translate(x, y - lift);
    g.scale(Math.max(0.04, scaleX), 1);
    dropShadow("rgba(0, 0, 0, 0.55)", 6 + lift * 1.5, 3 + lift);
    g.fillStyle = p === DARK ? "#050507" : "#8c877c";
    g.beginPath(); g.arc(0, rad * 0.08, rad, 0, Math.PI * 2); g.fill();
    g.shadowColor = "transparent";
    var grad = g.createRadialGradient(-rad * 0.35, -rad * 0.4, rad * 0.05, 0, 0, rad);
    if (p === DARK) { grad.addColorStop(0, "#6d6b7d"); grad.addColorStop(0.4, "#23222b"); grad.addColorStop(1, "#08080b"); }
    else { grad.addColorStop(0, "#ffffff"); grad.addColorStop(0.5, "#f1ede3"); grad.addColorStop(1, "#b9b3a6"); }
    g.fillStyle = grad;
    g.beginPath(); g.arc(0, 0, rad, 0, Math.PI * 2); g.fill();
    g.strokeStyle = p === DARK ? "rgba(255, 255, 255, 0.1)" : "rgba(0, 0, 0, 0.12)";
    g.lineWidth = rad * 0.06;
    g.beginPath(); g.arc(0, 0, rad * 0.72, 0, Math.PI * 2); g.stroke();
    var spec = g.createRadialGradient(-rad * 0.35, -rad * 0.45, 0, -rad * 0.35, -rad * 0.45, rad * 0.6);
    spec.addColorStop(0, p === DARK ? "rgba(200, 200, 255, 0.35)" : "rgba(255, 255, 255, 0.85)");
    spec.addColorStop(1, "rgba(255, 255, 255, 0)");
    g.fillStyle = spec;
    g.beginPath(); g.arc(0, 0, rad, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  function render(t) {
    var x0 = geo.x, y0 = geo.y, s = geo.size, c = geo.cell, f = geo.frame;
    var pulse = REDUCED ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.4);

    g.save();
    dropShadow("rgba(0, 0, 0, 0.65)", 40, 18);
    roundRect(x0 - f, y0 - f, s + f * 2, s + f * 2, f * 0.8);
    var wood = g.createLinearGradient(x0 - f, y0 - f, x0 + s + f, y0 + s + f);
    wood.addColorStop(0, "#7a4a22"); wood.addColorStop(0.5, "#5b3417"); wood.addColorStop(1, "#3c210d");
    g.fillStyle = wood; g.fill();
    g.restore();
    g.save();
    roundRect(x0 - f, y0 - f, s + f * 2, s + f * 2, f * 0.8);
    g.clip();
    g.strokeStyle = "rgba(255, 220, 170, 0.07)";
    g.lineWidth = 1;
    for (var wl = 0; wl < 26; wl++) {
      var yy = y0 - f + (wl / 26) * (s + f * 2);
      g.beginPath();
      g.moveTo(x0 - f, yy);
      g.bezierCurveTo(x0 + s * 0.3, yy + 6 * Math.sin(wl), x0 + s * 0.7, yy - 6 * Math.cos(wl * 1.3), x0 + s + f, yy + 3);
      g.stroke();
    }
    texture(x0 - f, y0 - f, s + f * 2, s + f * 2, 1);
    g.restore();

    g.save();
    var felt = g.createRadialGradient(x0 + s * 0.4, y0 + s * 0.3, s * 0.05, x0 + s / 2, y0 + s / 2, s * 0.8);
    felt.addColorStop(0, "#1f8a5a"); felt.addColorStop(0.6, "#126341"); felt.addColorStop(1, "#0a3f29");
    g.fillStyle = felt;
    g.fillRect(x0, y0, s, s);
    texture(x0, y0, s, s, 1);
    g.strokeStyle = "rgba(0, 0, 0, 0.45)";
    g.lineWidth = Math.max(1, c * 0.025);
    for (var k = 0; k <= N; k++) {
      g.beginPath(); g.moveTo(x0 + k * c, y0); g.lineTo(x0 + k * c, y0 + s); g.stroke();
      g.beginPath(); g.moveTo(x0, y0 + k * c); g.lineTo(x0 + s, y0 + k * c); g.stroke();
    }
    g.fillStyle = "rgba(0, 0, 0, 0.55)";
    [[2, 2], [2, 6], [6, 2], [6, 6]].forEach(function (pt) {
      g.beginPath(); g.arc(x0 + pt[1] * c, y0 + pt[0] * c, c * 0.06, 0, Math.PI * 2); g.fill();
    });
    g.strokeStyle = "rgba(255, 230, 180, 0.35)";
    g.lineWidth = 2;
    g.strokeRect(x0, y0, s, s);
    g.restore();

    var humanCanPlay = !over && !busy && !computerTurn();
    var target = hover >= 0 ? hover : (cursorVisible() ? cursor : -1);

    if (lastMove >= 0) {
      var lx = x0 + (lastMove % N) * c, ly = y0 + Math.floor(lastMove / N) * c;
      g.save();
      g.fillStyle = "rgba(255, 214, 102, 0.18)";
      g.fillRect(lx + 1, ly + 1, c - 2, c - 2);
      g.restore();
    }

    if (humanCanPlay) {
      var preview = moveAt(target);
      moves.forEach(function (m) {
        var mc = center(m.idx);
        g.save();
        glow("rgba(255, 240, 180, 0.8)", 10);
        g.fillStyle = "rgba(255, 240, 190, " + (0.35 + 0.25 * pulse) + ")";
        g.beginPath(); g.arc(mc.x, mc.y, c * 0.1, 0, Math.PI * 2); g.fill();
        g.restore();
      });
      if (preview) {
        var pc = center(preview.idx);
        g.save(); g.globalAlpha = 0.45; drawDisc(pc.x, pc.y, c * 0.4, turn, 1, 0); g.restore();
        preview.flips.forEach(function (fi) {
          var fc = center(fi);
          g.save();
          g.strokeStyle = "rgba(255, 214, 102, 0.9)"; g.lineWidth = 2.5;
          g.beginPath(); g.arc(fc.x, fc.y, c * 0.44, 0, Math.PI * 2); g.stroke();
          g.restore();
        });
      } else if (target >= 0 && !board[target]) {
        var xc = center(target);
        g.save();
        g.strokeStyle = "rgba(255, 120, 120, 0.6)"; g.lineWidth = 2;
        g.beginPath(); g.arc(xc.x, xc.y, c * 0.3, 0, Math.PI * 2); g.stroke();
        g.restore();
      }
    }

    for (var i = 0; i < N * N; i++) {
      if (!board[i]) continue;
      var ctr = center(i), rad = c * 0.4, a = anims[i], colour = board[i], sx = 1, lift = 0;
      if (a) {
        var ap = progress(a.tw);
        if (ap < 1) {
          var e = easeInOut(ap);
          sx = Math.abs(Math.cos(e * Math.PI));
          colour = e < 0.5 ? a.from : a.to;
          lift = Math.sin(e * Math.PI) * c * 0.12;
        }
      }
      var pt = placedTween[i];
      if (pt) {
        var pp = progress(pt);
        if (pp < 1) { lift = (1 - easeOut(pp)) * c * 0.35; }
      }
      drawDisc(ctr.x, ctr.y, rad, colour, sx, lift);
    }

    if (lastMove >= 0 && board[lastMove]) {
      var lm = center(lastMove);
      g.save();
      g.fillStyle = "#ff5a5f";
      g.beginPath(); g.arc(lm.x, lm.y, c * 0.07, 0, Math.PI * 2); g.fill();
      g.restore();
    }

    if (cursorVisible()) {
      var kx = x0 + (cursor % N) * c, ky = y0 + Math.floor(cursor / N) * c;
      g.save();
      g.setLineDash([c * 0.12, c * 0.08]);
      g.strokeStyle = "#ffd166"; g.lineWidth = 3;
      g.strokeRect(kx + 3, ky + 3, c - 6, c - 6);
      g.restore();
    }

    g.save();
    g.fillStyle = "rgba(255, 230, 190, 0.75)";
    g.font = "600 " + Math.max(9, f * 0.42) + "px system-ui, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    for (var lbl = 0; lbl < N; lbl++) {
      g.fillText(COLS_LABEL[lbl], x0 + (lbl + 0.5) * c, y0 - f * 0.5);
      g.fillText(String(lbl + 1), x0 - f * 0.5, y0 + (lbl + 0.5) * c);
    }
    g.restore();
  }

  /* ===== Start and end effects ===== */

  var stageIntro = null, stageEnd = null, stageWasOver = false, stageAccent = "#ffd166";
  function stageIsOver() { return !!(over); }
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
  modeEl.addEventListener("change", restart);

  resize();
  restart();
  requestAnimationFrame(frame);
})();
