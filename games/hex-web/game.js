/* Hex — Manmauji browser edition. Original code, art, and music. */
(function () {
  "use strict";

  var SLUG = "hex-web";
  var MUSIC = {
    root: 155.56, tempo: 88, wave: "triangle",
    chords: [[0, 3], [5, 3], [-4, 4], [-2, 4]],
    pattern: [0, -1, 3, -1, 2, -1, 4, 3, -1, 2, -1, 1, 0, -1, 5, -1]
  };

  /* ===== Shared core: helpers, settings, audio, canvas, particles ===== */

  function $(id) { return document.getElementById(id); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function now() { return performance.now(); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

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
  function tween(ms, delay) { return { start: now() + (REDUCED ? 0 : delay || 0), dur: REDUCED ? 0 : ms }; }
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
        tone(hz(root - 12), t, BEAT * 8, "sine", 0.2, musicBus);
        tone(hz(root), t, BEAT * 15, "sine", 0.045, musicBus);
        tone(hz(root + third), t, BEAT * 15, "sine", 0.04, musicBus);
        tone(hz(root + 7), t, BEAT * 15, "sine", 0.04, musicBus);
      } else if (pos === 10) {
        tone(hz(root - 5), t, BEAT * 5, "sine", 0.12, musicBus);
      }
      var p = MUSIC.pattern[(pos + (bar % 2 ? 4 : 0)) % 16];
      if (p >= 0) tone(hz(root + tones[p] + 12), t, BEAT * 1.8, MUSIC.wave, 0.06, musicBus);
      if (pos % 4 === 0) hiss(t, 0.07, 0.05, musicBus, 300);
      if (pos % 4 === 2) hiss(t, 0.03, 0.03, musicBus, 7500);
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
      select: function (t) { tone(hz(24), t, 0.05, "sine", 0.08, sfxBus); },
      move: function (t) { tone(hz(24 + Math.floor(Math.random() * 3) * 2), t, 0.4, "sine", 0.14, sfxBus); tone(hz(43), t, 0.25, "sine", 0.04, sfxBus); hiss(t, 0.04, 0.12, sfxBus, 3200); },
      invalid: function (t) { tone(140, t, 0.12, "sawtooth", 0.09, sfxBus); tone(105, t + 0.1, 0.18, "sawtooth", 0.09, sfxBus); },
      win: function (t) { [0, 4, 7, 12, 16, 19, 24].forEach(function (iv, i) { tone(hz(iv + 12), t + i * 0.08, 0.6, "triangle", 0.18, sfxBus); }); },
      lose: function (t) { [7, 3, 0, -5].forEach(function (iv, i) { tone(hz(iv + 12), t + i * 0.18, 0.5, "sine", 0.2, sfxBus); }); }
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
      d[i + 3] = Math.random() * 18;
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

  /* ===== Hex ===== */

  /* Cells hold 0 (empty), 1 (Ruby, joins top and bottom) or 2 (Sapphire, joins left and right). */
  var GEM = {
    1: { hi: "#ffd0d6", mid: "#ff3352", lo: "#5c0716", glow: "rgba(255, 64, 96, 0.9)", edge: "#ff4560", name: "Ruby" },
    2: { hi: "#d3e6ff", mid: "#3d8bff", lo: "#081f5c", glow: "rgba(70, 140, 255, 0.9)", edge: "#4a90ff", name: "Sapphire" }
  };
  var NB = [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]];
  var BRIDGES = [[-2, 1, -1, 0, -1, 1], [-1, 2, -1, 1, 0, 1], [1, 1, 0, 1, 1, 0], [2, -1, 1, -1, 1, 0], [1, -2, 0, -1, 1, -1], [-1, -1, -1, 0, 0, -1]];
  var SQ3 = Math.sqrt(3), INF = 1e9;

  var modeEl = $("mode"), sizeEl = $("size"), scoreEl = $("score");
  var N = 9, board = [], placed = {}, turn = 1, over = false, busy = false, moves = 0;
  var winPath = null, hover = -1, cursor = 0, lastCell = -1, wins = { 1: 0, 2: 0 };
  var geo = { ox: 0, oy: 0, R: 0, w: 0 };

  function vsComputer() { return modeEl.value === "ai"; }
  function computerTurn() { return vsComputer() && turn === 2 && !over; }
  function who(p) { return vsComputer() ? (p === 1 ? "You" : "The computer") : GEM[p].name; }
  function cellName(i) { return String.fromCharCode(97 + i % N) + (Math.floor(i / N) + 1); }

  function layout() {
    var m = Math.min(W, H) * 0.07;
    var R = Math.min((W - m * 2) / ((1.5 * (N - 1) + 1) * SQ3), (H - m * 2) / (1.5 * (N - 1) + 2));
    geo.R = R; geo.w = SQ3 * R;
    var bw = (1.5 * (N - 1) + 1) * geo.w, bh = 1.5 * R * (N - 1) + 2 * R;
    geo.ox = (W - bw) / 2; geo.oy = (H - bh) / 2;
  }
  function center(i) {
    var r = Math.floor(i / N), c = i % N;
    return { x: geo.ox + (c + r * 0.5) * geo.w + geo.w / 2, y: geo.oy + r * 1.5 * geo.R + geo.R };
  }
  function vertex(p, k, scale) {
    var a = (-90 + 60 * k) * Math.PI / 180, R = geo.R * (scale || 1);
    return { x: p.x + Math.cos(a) * R, y: p.y + Math.sin(a) * R };
  }
  function hexPath(p, scale) {
    g.beginPath();
    for (var k = 0; k < 6; k++) { var v = vertex(p, k, scale); if (k) g.lineTo(v.x, v.y); else g.moveTo(v.x, v.y); }
    g.closePath();
  }
  function neighbours(i) {
    var r = Math.floor(i / N), c = i % N, out = [];
    for (var k = 0; k < 6; k++) {
      var nr = r + NB[k][0], nc = c + NB[k][1];
      if (nr >= 0 && nr < N && nc >= 0 && nc < N) out.push(nr * N + nc);
    }
    return out;
  }
  function onStart(i, p) { return p === 1 ? i < N : i % N === 0; }
  function onEnd(i, p) { return p === 1 ? i >= N * (N - 1) : i % N === N - 1; }

  /* 0-1 BFS: own stones cost 0, empty cells cost 1, enemy stones are walls. */
  function distances(b, p, fromEnd) {
    var d = new Array(N * N).fill(INF), dq = [];
    function cost(i) { return b[i] === p ? 0 : (b[i] === 0 ? 1 : INF); }
    for (var i = 0; i < N * N; i++) {
      if (fromEnd ? onEnd(i, p) : onStart(i, p)) {
        var c = cost(i);
        if (c < INF) { d[i] = c; if (c === 0) dq.unshift(i); else dq.push(i); }
      }
    }
    while (dq.length) {
      var x = dq.shift(), nb = neighbours(x);
      for (var k = 0; k < nb.length; k++) {
        var y = nb[k], cy = cost(y);
        if (cy === INF) continue;
        var nd = d[x] + cy;
        if (nd < d[y]) { d[y] = nd; if (cy === 0) dq.unshift(y); else dq.push(y); }
      }
    }
    return d;
  }
  function goalDist(b, p) {
    var d = distances(b, p, false), best = INF;
    for (var i = 0; i < N * N; i++) if (onEnd(i, p) && d[i] < best) best = d[i];
    return best;
  }
  function winningPath(b, p) {
    var prev = {}, queue = [], seen = {};
    for (var i = 0; i < N * N; i++) if (b[i] === p && onStart(i, p)) { queue.push(i); seen[i] = true; prev[i] = -1; }
    while (queue.length) {
      var x = queue.shift();
      if (onEnd(x, p)) {
        var path = [];
        for (var y = x; y !== -1; y = prev[y]) path.push(y);
        return path.reverse();
      }
      neighbours(x).forEach(function (n) {
        if (!seen[n] && b[n] === p) { seen[n] = true; prev[n] = x; queue.push(n); }
      });
    }
    return null;
  }

  function chooseMove() {
    var b = board.slice(), me = 2, opp = 1, empties = [];
    for (var i = 0; i < N * N; i++) if (!b[i]) empties.push(i);
    for (var a = 0; a < empties.length; a++) {
      b[empties[a]] = me;
      var won = goalDist(b, me) === 0;
      b[empties[a]] = 0;
      if (won) return empties[a];
    }
    for (var o = 0; o < empties.length; o++) {
      b[empties[o]] = opp;
      var threat = goalDist(b, opp) === 0;
      b[empties[o]] = 0;
      if (threat) return empties[o];
    }
    var dsMe = distances(b, me, false), deMe = distances(b, me, true), dsOp = distances(b, opp, false), deOp = distances(b, opp, true);
    var Dme = goalDist(b, me), Dop = goalDist(b, opp), mid = (N - 1) / 2;
    var best = -1, bestV = -Infinity;
    empties.forEach(function (x) {
      b[x] = me;
      var myD = goalDist(b, me), opD = goalDist(b, opp);
      b[x] = 0;
      var v = (Math.min(opD, 50) - Math.min(myD, 50)) * 10;
      if (dsOp[x] + deOp[x] - 1 === Dop) v += 3;
      if (dsMe[x] + deMe[x] - 1 === Dme) v += 2;
      var r = Math.floor(x / N), c = x % N;
      BRIDGES.forEach(function (br) {
        var tr = r + br[0], tc = c + br[1], ar = r + br[2], acol = c + br[3], b2r = r + br[4], b2c = c + br[5];
        if (tr < 0 || tr >= N || tc < 0 || tc >= N) return;
        if (b[tr * N + tc] === me && b[ar * N + acol] === 0 && b[b2r * N + b2c] === 0) v += 1.5;
      });
      v -= (Math.abs(r - mid) + Math.abs(c - mid)) * 0.15;
      v += Math.random() * 0.6;
      if (v > bestV) { bestV = v; best = x; }
    });
    return best;
  }

  function updateScore() {
    scoreEl.textContent = (vsComputer() ? "You (Ruby) " : "Ruby ") + wins[1] + " wins  ·  " +
      (vsComputer() ? "Computer (Sapphire) " : "Sapphire ") + wins[2] + " wins  ·  Move " + (moves + (over ? 0 : 1));
  }

  function restart() {
    clearTimers();
    particles.length = 0;
    N = Number(sizeEl.value) || 9;
    layout();
    board = new Array(N * N).fill(0);
    placed = {}; turn = 1; over = false; busy = false; moves = 0; winPath = null; lastCell = -1;
    cursor = Math.floor(N / 2) * N + Math.floor(N / 2);
    updateScore();
    announce(vsComputer() ? "New game. You play Ruby (top to bottom) and move first." : "New game. Ruby (top to bottom) moves first.");
  }

  function place(i) {
    var p = turn;
    board[i] = p; placed[i] = tween(360); lastCell = i; cursor = i; moves += 1;
    var c = center(i);
    later(function () { burst(c.x, c.y, [GEM[p].mid, GEM[p].hi, "#ffffff"], 14, 0.4); }, REDUCED ? 0 : 200);
    Sound.play("move");
    var path = winningPath(board, p);
    if (path) {
      over = true; busy = false; winPath = { cells: path, owner: p, tw: tween(900, 250) };
      wins[p] += 1;
      updateScore();
      var lost = vsComputer() && p === 2;
      later(function () {
        Sound.play(lost ? "lose" : "win");
        if (!lost) celebrate([GEM[p].mid, GEM[p].hi, "#ffd166", "#ffffff"]);
      }, REDUCED ? 0 : 420);
      announce(who(p) + " played " + cellName(i) + " and completed a " + path.length + "-gem chain joining " +
        (p === 1 ? "top to bottom" : "left to right") + ". " +
        (vsComputer() ? (lost ? "The computer wins." : "You win!") : GEM[p].name + " wins!") + " Press New game to play again.");
      return;
    }
    turn = 3 - p;
    updateScore();
    if (computerTurn()) {
      busy = true;
      announce(who(p) + " played " + cellName(i) + ". The computer is thinking…");
      later(function () { busy = false; var m = chooseMove(); if (m >= 0) place(m); }, REDUCED ? 200 : 480);
    } else {
      busy = false;
      announce(who(p) + " played " + cellName(i) + ". " + (vsComputer() ? "Your move." : GEM[turn].name + " to move."));
    }
  }

  function tryPlace(i) {
    if (i < 0) return;
    if (over) { Sound.play("invalid"); announce("The game is over. Press New game to play again."); return; }
    if (busy || computerTurn()) { Sound.play("invalid"); announce("Please wait — the computer is moving."); return; }
    if (board[i]) { Sound.play("invalid"); announce("Cell " + cellName(i) + " is taken. Choose an empty cell."); return; }
    place(i);
  }
  function cellAt(x, y) {
    var best = -1, bd = geo.R * 0.92;
    for (var i = 0; i < N * N; i++) {
      var c = center(i), d = Math.hypot(x - c.x, y - c.y);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function onHover(x, y) { hover = cellAt(x, y); }
  function onPress(x, y) { tryPlace(cellAt(x, y)); }
  function onKey(key) {
    var d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[key];
    if (d) {
      var r = clamp(Math.floor(cursor / N) + d[0], 0, N - 1), c = clamp(cursor % N + d[1], 0, N - 1);
      cursor = r * N + c;
      Sound.play("select");
      return true;
    }
    if (key === "Enter" || key === " ") { tryPlace(cursor); return true; }
    return false;
  }

  function edgeLine(cells, ks, color, width) {
    g.save();
    g.lineJoin = "round"; g.lineCap = "round";
    glow(color, 18);
    g.strokeStyle = color; g.lineWidth = width;
    g.beginPath();
    var first = true;
    cells.forEach(function (i) {
      var p = center(i);
      ks.forEach(function (k) {
        var v = vertex(p, k, 1.06);
        if (first) { g.moveTo(v.x, v.y); first = false; } else g.lineTo(v.x, v.y);
      });
    });
    g.stroke();
    g.restore();
  }

  function drawGem(p, owner, scale, alpha) {
    var L = GEM[owner], rad = geo.R * 0.62 * scale;
    g.save();
    g.globalAlpha = alpha;
    dropShadow("rgba(0, 0, 0, 0.6)", 8, 3);
    var body = g.createRadialGradient(p.x - rad * 0.35, p.y - rad * 0.4, rad * 0.05, p.x, p.y, rad);
    body.addColorStop(0, L.hi); body.addColorStop(0.45, L.mid); body.addColorStop(1, L.lo);
    g.fillStyle = body;
    g.beginPath(); g.arc(p.x, p.y, rad, 0, Math.PI * 2); g.fill();
    g.shadowColor = "transparent";
    g.strokeStyle = "rgba(255, 255, 255, 0.28)"; g.lineWidth = Math.max(1, rad * 0.06);
    g.beginPath();
    for (var k = 0; k < 6; k++) {
      var a = (-90 + 60 * k) * Math.PI / 180, x = p.x + Math.cos(a) * rad * 0.55, y = p.y + Math.sin(a) * rad * 0.55;
      if (k) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.closePath(); g.stroke();
    g.fillStyle = "rgba(255, 255, 255, 0.8)";
    g.beginPath(); g.ellipse(p.x - rad * 0.34, p.y - rad * 0.42, rad * 0.24, rad * 0.12, -0.6, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  function render(t) {
    var pulse = REDUCED ? 0.5 : 0.5 + 0.5 * Math.sin(t * 3);

    g.save();
    roundRect(0, 0, W, H, 20);
    var bg = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
    bg.addColorStop(0, "#1a1d2e"); bg.addColorStop(1, "#08090f");
    g.fillStyle = bg; g.fill();
    g.clip();
    texture(0, 0, W, H, 1);
    g.restore();

    var top = [], bottom = [], left = [], right = [];
    for (var e = 0; e < N; e++) { top.push(e); bottom.push((N - 1) * N + e); left.push(e * N); right.push(e * N + N - 1); }
    var ew = geo.R * 0.32;
    edgeLine(top, [5, 0, 1], GEM[1].edge, ew);
    edgeLine(bottom, [4, 3, 2], GEM[1].edge, ew);
    edgeLine(left, [5, 4], GEM[2].edge, ew);
    edgeLine(right, [1, 2], GEM[2].edge, ew);

    var canPlay = !over && !busy && !computerTurn();
    for (var i = 0; i < N * N; i++) {
      var p = center(i);
      g.save();
      hexPath(p, 0.97);
      var cg = g.createLinearGradient(p.x, p.y - geo.R, p.x, p.y + geo.R);
      cg.addColorStop(0, "#3a3f58"); cg.addColorStop(1, "#22253a");
      g.fillStyle = cg; g.fill();
      g.strokeStyle = "rgba(0, 0, 0, 0.6)"; g.lineWidth = 1.5; g.stroke();
      hexPath(p, 0.82);
      g.strokeStyle = "rgba(255, 255, 255, 0.06)"; g.lineWidth = 1; g.stroke();
      if (i === lastCell) { hexPath(p, 0.97); g.fillStyle = "rgba(255, 209, 102, 0.12)"; g.fill(); }
      g.restore();
    }

    if (canPlay && hover >= 0 && !board[hover]) drawGem(center(hover), turn, 0.92, 0.35);

    for (var j = 0; j < N * N; j++) {
      if (!board[j]) continue;
      var q = center(j), tw = placed[j], e2 = tw ? easeOut(progress(tw)) : 1;
      if (tw && e2 < 1) {
        g.save();
        g.strokeStyle = GEM[board[j]].glow; g.globalAlpha = 1 - e2; g.lineWidth = 2;
        g.beginPath(); g.arc(q.x, q.y, geo.R * (0.6 + e2 * 0.9), 0, Math.PI * 2); g.stroke();
        g.restore();
      }
      drawGem(q, board[j], 1.3 - 0.3 * e2, Math.min(1, 0.3 + e2));
    }

    if (winPath) {
      var wp = progress(winPath.tw), cells = winPath.cells, upto = Math.max(1, Math.ceil(cells.length * (REDUCED ? 1 : wp)));
      g.save();
      g.lineJoin = "round"; g.lineCap = "round";
      glow(GEM[winPath.owner].glow, 18 + pulse * 10);
      g.strokeStyle = "rgba(255, 255, 255, 0.85)"; g.lineWidth = geo.R * 0.16;
      g.beginPath();
      for (var k = 0; k < upto; k++) { var cp = center(cells[k]); if (k) g.lineTo(cp.x, cp.y); else g.moveTo(cp.x, cp.y); }
      g.stroke();
      g.restore();
      for (var k2 = 0; k2 < upto; k2++) {
        var wc = center(cells[k2]);
        g.save();
        glow(GEM[winPath.owner].glow, 12 + pulse * 12);
        g.strokeStyle = "rgba(255, 240, 200, " + (0.5 + 0.5 * pulse) + ")"; g.lineWidth = 2;
        g.beginPath(); g.arc(wc.x, wc.y, geo.R * 0.7, 0, Math.PI * 2); g.stroke();
        g.restore();
      }
    }

    if (cursorVisible() && !over) {
      g.save();
      hexPath(center(cursor), 0.9);
      g.setLineDash([5, 4]);
      g.strokeStyle = "#ffd166"; g.lineWidth = 2.5; g.stroke();
      g.restore();
    }

    if (!over) {
      var fs = Math.max(11, Math.min(W, H) * 0.035), label = vsComputer() ? (turn === 1 ? "YOUR TURN · RUBY" : "COMPUTER · SAPPHIRE") : GEM[turn].name.toUpperCase() + " TO MOVE";
      g.save();
      g.font = "700 " + fs + "px system-ui, sans-serif";
      g.textAlign = "left"; g.textBaseline = "top";
      glow(GEM[turn].glow, 10);
      g.fillStyle = GEM[turn].hi;
      g.fillText(label, fs, fs * 0.8);
      g.restore();
    }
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
  sizeEl.addEventListener("change", restart);
  modeEl.addEventListener("change", function () { wins = { 1: 0, 2: 0 }; restart(); });

  resize();
  restart();
  requestAnimationFrame(frame);
})();
