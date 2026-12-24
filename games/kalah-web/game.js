/* Kalah — Manmauji browser edition. Original code, art, and music. */
(function () {
  "use strict";

  var SLUG = "kalah-web";
  var MUSIC = {
    root: 146.83, tempo: 90, wave: "triangle",
    chords: [[0, 3], [7, 3], [5, 3], [3, 4]],
    pattern: [0, -1, 2, 3, -1, 2, 1, -1, 0, 2, -1, 4, 3, -1, 2, -1]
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
        tone(hz(root - 12), t, BEAT * 7, "sine", 0.22, musicBus);
        tone(hz(root), t, BEAT * 15, "sine", 0.045, musicBus);
        tone(hz(root + third), t, BEAT * 15, "sine", 0.04, musicBus);
        tone(hz(root + 7), t, BEAT * 15, "sine", 0.04, musicBus);
      } else if (pos === 8 || pos === 11) {
        tone(hz(root - 5), t, BEAT * 3, "sine", 0.14, musicBus);
      }
      var p = MUSIC.pattern[(pos + (bar % 2 ? 4 : 0)) % 16];
      if (p >= 0) tone(hz(root + tones[p] + 12), t, BEAT * 1.4, MUSIC.wave, 0.07, musicBus);
      if (pos % 4 === 0 || pos === 6) hiss(t, 0.06, 0.06, musicBus, 900);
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
      move: function (t) { tone(hz(24 + Math.floor(Math.random() * 5)), t, 0.08, "sine", 0.16, sfxBus); hiss(t, 0.03, 0.12, sfxBus, 4500); },
      capture: function (t) { for (var i = 0; i < 6; i++) { hiss(t + i * 0.035, 0.04, 0.16, sfxBus, 3000 + i * 400); tone(hz(19 + i * 2), t + i * 0.035, 0.1, "sine", 0.08, sfxBus); } },
      extra: function (t) { [12, 16, 19, 24].forEach(function (iv, i) { tone(hz(iv), t + i * 0.06, 0.25, "triangle", 0.14, sfxBus); }); },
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

  /* ===== Kalah ===== */

  var PITS = [[0, 1, 2, 3, 4, 5], [7, 8, 9, 10, 11, 12]], STORE = [6, 13];
  var GEMS = [
    ["#9ff6ff", "#1aa6c9", "#0a3f57"], ["#ffc2ec", "#e0479e", "#5e0f3e"],
    ["#d6ffad", "#5fc93c", "#1f5210"], ["#ffe8a8", "#f0a820", "#5e3b04"],
    ["#d9ccff", "#7c5cff", "#271677"]
  ];
  var TINT = ["rgba(60, 200, 220, 0.16)", "rgba(240, 168, 32, 0.16)"];

  var modeEl = $("mode"), scoreEl = $("score");
  var board = [], piles = [], flying = [], turn = 0, over = false, busy = false, lastPit = -1;
  var hover = -1, cursor = 0;
  var geo = { x: 0, y: 0, w: 0, h: 0, r: 0, vertical: false, storeA: 0, storeB: 0 };

  function layout() {
    geo.vertical = H > W;
    var m = Math.min(W, H) * 0.05;
    geo.x = m; geo.y = m; geo.w = W - m * 2; geo.h = H - m * 2;
    if (geo.vertical) {
      geo.r = Math.min(geo.w * 0.16, geo.h * 0.055);
      geo.storeA = geo.w * 0.36; geo.storeB = geo.r * 1.1;
    } else {
      geo.r = Math.min(geo.h * 0.16, geo.w * 0.055);
      geo.storeA = geo.r * 1.1; geo.storeB = geo.h * 0.36;
    }
  }
  function along(i) {
    if (i === 13) return 0.075;
    if (i === 6) return 0.925;
    return i < 6 ? 0.2 + i * 0.12 : 0.2 + (12 - i) * 0.12;
  }
  function pos(i) {
    var u = along(i), isStore = i === 6 || i === 13, across = isStore ? 0.5 : (i < 6 ? 0.72 : 0.28);
    if (geo.vertical) return { x: geo.x + geo.w * across, y: geo.y + geo.h * u };
    return { x: geo.x + geo.w * u, y: geo.y + geo.h * across };
  }
  function radii(i) {
    if (i === 6 || i === 13) return { rx: geo.storeA, ry: geo.storeB };
    return { rx: geo.r, ry: geo.r };
  }
  function sideOf(i) { return i < 6 ? 0 : (i >= 7 && i <= 12 ? 1 : -1); }
  function pitLabel(i) { return i < 6 ? i + 1 : i - 6; }
  function vsComputer() { return modeEl.value === "ai"; }
  function computerTurn() { return vsComputer() && turn === 1 && !over; }
  function who(p) { return vsComputer() ? (p === 0 ? "You" : "The computer") : "Player " + (p + 1); }
  function stepMs() { return REDUCED ? 0 : 160; }
  function flyMs() { return REDUCED ? 0 : 280; }

  function newStone() {
    var a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random());
    return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, color: GEMS[Math.floor(Math.random() * GEMS.length)], rot: Math.random() * Math.PI };
  }
  function reseat(stone) {
    var a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random());
    stone.dx = Math.cos(a) * d; stone.dy = Math.sin(a) * d;
    return stone;
  }
  function syncPiles() {
    for (var i = 0; i < 14; i++) {
      while (piles[i].length < board[i]) piles[i].push(newStone());
      while (piles[i].length > board[i]) piles[i].pop();
    }
  }
  function sideEmpty(b, p) { return PITS[p].every(function (i) { return b[i] === 0; }); }

  function simulate(b, p, pit) {
    b = b.slice();
    var n = b[pit], i = pit;
    b[pit] = 0;
    while (n > 0) { i = (i + 1) % 14; if (i === STORE[1 - p]) continue; b[i]++; n--; }
    if (sideOf(i) === p && b[i] === 1 && b[12 - i] > 0) {
      b[STORE[p]] += b[12 - i] + 1; b[i] = 0; b[12 - i] = 0;
    }
    var ended = sideEmpty(b, 0) || sideEmpty(b, 1);
    if (ended) {
      for (var s = 0; s < 2; s++) PITS[s].forEach(function (k) { b[STORE[s]] += b[k]; b[k] = 0; });
    }
    return { b: b, again: i === STORE[p] && !ended, ended: ended, last: i };
  }
  function minimax(b, depth, alpha, beta, p) {
    if (depth === 0) return b[13] - b[6];
    var maximizing = p === 1, best = maximizing ? -Infinity : Infinity, any = false;
    for (var k = 0; k < 6; k++) {
      var pit = PITS[p][k];
      if (!b[pit]) continue;
      any = true;
      var r = simulate(b, p, pit);
      var v = r.ended ? (r.b[13] - r.b[6]) * 100 : minimax(r.b, depth - 1, alpha, beta, r.again ? p : 1 - p);
      if (maximizing) { if (v > best) best = v; if (best > alpha) alpha = best; }
      else { if (v < best) best = v; if (best < beta) beta = best; }
      if (alpha >= beta) break;
    }
    return any ? best : b[13] - b[6];
  }
  function chooseMove() {
    var best = -Infinity, pick = -1;
    PITS[1].forEach(function (pit) {
      if (!board[pit]) return;
      var r = simulate(board, 1, pit);
      var v = r.ended ? (r.b[13] - r.b[6]) * 100 : minimax(r.b, 6, -Infinity, Infinity, r.again ? 1 : 0);
      if (r.again) v += 0.5;
      v += Math.random() * 0.2;
      if (v > best) { best = v; pick = pit; }
    });
    return pick;
  }

  function restart() {
    clearTimers();
    particles.length = 0;
    board = []; piles = []; flying = [];
    for (var i = 0; i < 14; i++) { board.push(i === 6 || i === 13 ? 0 : 4); piles.push([]); }
    syncPiles();
    turn = 0; over = false; busy = false; lastPit = -1; cursor = 0;
    updateScore();
    announce(vsComputer() ? "New game. You are Player 1 — choose one of your glowing pits." : "New game. Player 1 moves first.");
  }
  function updateScore() {
    scoreEl.textContent = (vsComputer() ? "Your store " : "Player 1 store ") + board[6] + "  ·  " +
      (vsComputer() ? "Computer store " : "Player 2 store ") + board[13];
  }
  function landingOf(pit) {
    var n = board[pit], i = pit;
    while (n > 0) { i = (i + 1) % 14; if (i === STORE[1 - turn]) continue; n--; }
    return i;
  }

  function fly(stone, from, to, silent) {
    var f = { stone: stone, from: from, to: to, tw: tween(flyMs()) };
    flying.push(f);
    later(function () {
      var k = flying.indexOf(f);
      if (k >= 0) flying.splice(k, 1);
      piles[to].push(reseat(stone));
      if (!silent) Sound.play("move");
    }, flyMs());
  }
  function moveAll(from, to) {
    var list = piles[from];
    piles[from] = [];
    list.forEach(function (s) { fly(s, from, to, true); });
  }

  function sow(pit) {
    var p = turn, n = board[pit], i = pit, seq = [];
    var hand = piles[pit];
    piles[pit] = [];
    board[pit] = 0;
    lastPit = pit; busy = true;
    while (n > 0) { i = (i + 1) % 14; if (i === STORE[1 - p]) continue; board[i]++; seq.push(i); n--; }
    var capture = null;
    if (sideOf(i) === p && board[i] === 1 && board[12 - i] > 0) {
      capture = { pit: i, opp: 12 - i, total: board[12 - i] + 1 };
      board[STORE[p]] += capture.total; board[i] = 0; board[12 - i] = 0;
    }
    var extra = i === STORE[p];
    var ended = sideEmpty(board, 0) || sideEmpty(board, 1);
    if (ended) {
      for (var s = 0; s < 2; s++) PITS[s].forEach(function (k) { board[STORE[s]] += board[k]; board[k] = 0; });
    }
    Sound.play("select");
    seq.forEach(function (target, k) {
      later(function () { fly(hand.pop() || newStone(), pit, target, false); }, k * stepMs());
    });
    var t = Math.max(0, seq.length - 1) * stepMs() + flyMs() + 80;
    if (capture) {
      later(function () {
        moveAll(capture.pit, STORE[p]);
        moveAll(capture.opp, STORE[p]);
        Sound.play("capture");
        var sp = pos(STORE[p]);
        burst(sp.x, sp.y, ["#ffd166", "#9ff6ff", "#ffffff"], 30, 0.6);
      }, t);
      t += flyMs() + 220;
    }
    if (ended) {
      later(function () {
        for (var s2 = 0; s2 < 2; s2++) PITS[s2].forEach(function (k) { moveAll(k, STORE[s2]); });
        Sound.play("capture");
      }, t);
      t += flyMs() + 260;
    }
    later(function () { endMove(p, pit, seq.length, capture, extra, ended); }, t);
  }

  function endMove(p, pit, count, capture, extra, ended) {
    busy = false;
    flying = [];
    syncPiles();
    updateScore();
    var msg = who(p) + " sowed " + count + (count === 1 ? " gem" : " gems") + " from pit " + pitLabel(pit) + ".";
    if (capture) msg += " Captured " + capture.total + " gems!";
    if (ended) { finish(msg); return; }
    if (extra) {
      Sound.play("extra");
      msg += " The last gem landed in the store, so " + (vsComputer() ? (p === 0 ? "you go again." : "the computer goes again.") : "Player " + (p + 1) + " goes again.");
    } else {
      turn = 1 - p;
      msg += vsComputer() ? (turn === 0 ? " Your move." : " Computer is thinking…") : " Player " + (turn + 1) + " to move.";
    }
    announce(msg);
    placeCursor();
    if (computerTurn()) later(function () { var m = chooseMove(); if (m >= 0) sow(m); }, REDUCED ? 300 : 750);
  }
  function finish(msg) {
    over = true;
    var a = board[6], b = board[13];
    var result;
    if (a === b) { Sound.play("draw"); result = "Both stores hold " + a + " — it's a draw."; }
    else {
      var winner = a > b ? 0 : 1, lost = vsComputer() && winner === 1;
      Sound.play(lost ? "lose" : "win");
      if (vsComputer()) result = lost ? "The computer wins " + b + " to " + a + "." : "You win " + a + " to " + b + "!";
      else result = "Player " + (winner + 1) + " wins " + Math.max(a, b) + " to " + Math.min(a, b) + "!";
      if (!lost) {
        var sp = pos(STORE[winner]);
        burst(sp.x, sp.y, ["#ffd166", "#9ff6ff", "#ffc2ec", "#ffffff"], 80, 1.1);
        celebrate(["#ffd166", "#9ff6ff", "#ffc2ec", "#d6ffad"]);
      }
    }
    announce(msg + " One side is empty, so the remaining gems go to their owners' stores. " + result + " Press New game to play again.");
  }

  function placeCursor() {
    if (sideOf(cursor) === turn && board[cursor]) return;
    for (var k = 0; k < 6; k++) { var i = PITS[turn][k]; if (board[i]) { cursor = i; return; } }
    cursor = PITS[turn][0];
  }
  function pitAt(x, y) {
    for (var i = 0; i < 14; i++) {
      var c = pos(i), rr = radii(i);
      var dx = (x - c.x) / (rr.rx * 1.15), dy = (y - c.y) / (rr.ry * 1.15);
      if (dx * dx + dy * dy <= 1) return i;
    }
    return -1;
  }
  function onHover(x, y) { hover = pitAt(x, y); }
  function trySow(i) {
    if (i < 0) return;
    if (over) { Sound.play("invalid"); announce("The game is over. Press New game to play again."); return; }
    if (busy || computerTurn()) { Sound.play("invalid"); announce("Please wait for the gems to settle."); return; }
    if (i === 6 || i === 13) { Sound.play("invalid"); announce("Stores can't be sown. Pick one of your pits."); return; }
    if (sideOf(i) !== turn) { Sound.play("invalid"); announce("That pit belongs to your opponent. Choose a pit on your own side."); return; }
    if (!board[i]) { Sound.play("invalid"); announce("Pit " + pitLabel(i) + " is empty. Choose a pit with gems."); return; }
    cursor = i;
    sow(i);
  }
  function onPress(x, y) { trySow(pitAt(x, y)); }
  function onKey(key) {
    var row = PITS[turn], k = row.indexOf(cursor);
    if (k < 0) k = 0;
    // Arrows move along the board on screen; P2's pit indices run the opposite way.
    if (key === "ArrowLeft" || key === "ArrowUp") {
      k = turn === 0 ? (k + 5) % 6 : (k + 1) % 6;
    } else if (key === "ArrowRight" || key === "ArrowDown") {
      k = turn === 0 ? (k + 1) % 6 : (k + 5) % 6;
    } else if (key === "Enter" || key === " ") { trySow(cursor); return true; }
    else if (key.length === 1 && key >= "1" && key <= "6") { trySow(row[Number(key) - 1]); return true; }
    else return false;
    cursor = row[k];
    Sound.play("select");
    return true;
  }

  function ellipse(x, y, rx, ry) { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2); }
  function drawPit(i, tint) {
    var c = pos(i), rr = radii(i);
    g.save();
    var rim = g.createLinearGradient(c.x - rr.rx, c.y - rr.ry, c.x + rr.rx, c.y + rr.ry);
    rim.addColorStop(0, "rgba(0, 0, 0, 0.55)"); rim.addColorStop(1, "rgba(255, 220, 170, 0.35)");
    g.fillStyle = rim;
    ellipse(c.x, c.y, rr.rx * 1.07, rr.ry * 1.07); g.fill();
    var bowl = g.createRadialGradient(c.x - rr.rx * 0.2, c.y - rr.ry * 0.25, Math.min(rr.rx, rr.ry) * 0.1, c.x, c.y, Math.max(rr.rx, rr.ry));
    bowl.addColorStop(0, "#5c3517"); bowl.addColorStop(0.7, "#3a200b"); bowl.addColorStop(1, "#1d0e03");
    g.fillStyle = bowl;
    ellipse(c.x, c.y, rr.rx, rr.ry); g.fill();
    if (tint) { g.fillStyle = tint; g.fill(); }
    var inner = g.createLinearGradient(c.x, c.y - rr.ry, c.x, c.y + rr.ry);
    inner.addColorStop(0, "rgba(0, 0, 0, 0.5)"); inner.addColorStop(0.45, "rgba(0, 0, 0, 0)");
    g.fillStyle = inner; g.fill();
    g.restore();
  }
  function stoneXY(i, st) {
    var c = pos(i), rr = radii(i);
    var sx = i === 6 || i === 13 ? 0.68 : 0.58;
    return { x: c.x + st.dx * rr.rx * sx, y: c.y + st.dy * rr.ry * sx };
  }
  function drawStone(x, y, rad, st) {
    var col = st.color;
    g.save();
    dropShadow("rgba(0, 0, 0, 0.5)", 4, 2);
    var grad = g.createRadialGradient(x - rad * 0.35, y - rad * 0.35, rad * 0.1, x, y, rad);
    grad.addColorStop(0, col[0]); grad.addColorStop(0.55, col[1]); grad.addColorStop(1, col[2]);
    g.fillStyle = grad;
    g.beginPath(); g.ellipse(x, y, rad, rad * 0.86, st.rot, 0, Math.PI * 2); g.fill();
    g.shadowColor = "transparent";
    g.fillStyle = "rgba(255, 255, 255, 0.75)";
    g.beginPath(); g.ellipse(x - rad * 0.3, y - rad * 0.35, rad * 0.28, rad * 0.15, -0.6, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  function badge(x, y, n, size) {
    g.save();
    g.fillStyle = "rgba(20, 10, 3, 0.82)";
    g.beginPath(); g.arc(x, y, size, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(255, 220, 170, 0.6)"; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = "#fff3df";
    g.font = "700 " + Math.round(size * 1.05) + "px system-ui, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(String(n), x, y + size * 0.06);
    g.restore();
  }

  function render(t) {
    var pulse = REDUCED ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.6);
    var rad = geo.r * 0.2;

    g.save();
    dropShadow("rgba(0, 0, 0, 0.65)", 40, 18);
    roundRect(geo.x, geo.y, geo.w, geo.h, Math.min(geo.w, geo.h) * 0.22);
    var wood = g.createLinearGradient(geo.x, geo.y, geo.x + geo.w, geo.y + geo.h);
    wood.addColorStop(0, "#a8682f"); wood.addColorStop(0.5, "#7d4a1e"); wood.addColorStop(1, "#4f2c0f");
    g.fillStyle = wood; g.fill();
    g.restore();
    g.save();
    roundRect(geo.x, geo.y, geo.w, geo.h, Math.min(geo.w, geo.h) * 0.22);
    g.clip();
    g.strokeStyle = "rgba(255, 220, 160, 0.08)"; g.lineWidth = 1.2;
    var lines = 30;
    for (var l = 0; l < lines; l++) {
      g.beginPath();
      if (geo.vertical) {
        var lx = geo.x + (l / lines) * geo.w;
        g.moveTo(lx, geo.y);
        g.bezierCurveTo(lx + 8 * Math.sin(l), geo.y + geo.h * 0.3, lx - 8 * Math.cos(l * 1.7), geo.y + geo.h * 0.7, lx + 4, geo.y + geo.h);
      } else {
        var ly = geo.y + (l / lines) * geo.h;
        g.moveTo(geo.x, ly);
        g.bezierCurveTo(geo.x + geo.w * 0.3, ly + 8 * Math.sin(l), geo.x + geo.w * 0.7, ly - 8 * Math.cos(l * 1.7), geo.x + geo.w, ly + 4);
      }
      g.stroke();
    }
    texture(geo.x, geo.y, geo.w, geo.h, 1);
    var sheen = g.createLinearGradient(geo.x, geo.y, geo.x, geo.y + geo.h);
    sheen.addColorStop(0, "rgba(255, 240, 210, 0.18)"); sheen.addColorStop(0.5, "rgba(255, 240, 210, 0)");
    g.fillStyle = sheen; g.fillRect(geo.x, geo.y, geo.w, geo.h);
    g.restore();

    var humanCanPlay = !over && !busy && !computerTurn();
    var target = hover >= 0 ? hover : (cursorVisible() ? cursor : -1);
    var targetLegal = humanCanPlay && target >= 0 && sideOf(target) === turn && board[target] > 0;

    for (var i = 0; i < 14; i++) {
      var isStore = i === 6 || i === 13;
      drawPit(i, isStore ? TINT[i === 6 ? 0 : 1] : (sideOf(i) === 0 ? "rgba(60, 200, 220, 0.05)" : "rgba(240, 168, 32, 0.05)"));
    }

    if (humanCanPlay) {
      PITS[turn].forEach(function (pit) {
        if (!board[pit]) return;
        var c = pos(pit);
        g.save();
        glow("rgba(255, 214, 102, 0.9)", pit === target ? 22 : 8 + 6 * pulse);
        g.strokeStyle = pit === target ? "rgba(255, 230, 150, 0.95)" : "rgba(255, 214, 102, " + (0.35 + 0.25 * pulse) + ")";
        g.lineWidth = pit === target ? 3.5 : 2;
        ellipse(c.x, c.y, geo.r * 1.12, geo.r * 1.12); g.stroke();
        g.restore();
      });
      if (targetLegal) {
        var land = landingOf(target), lc = pos(land), lr = radii(land);
        g.save();
        g.setLineDash([6, 6]);
        g.strokeStyle = "rgba(160, 240, 255, 0.85)"; g.lineWidth = 2.5;
        ellipse(lc.x, lc.y, lr.rx * 0.9, lr.ry * 0.9); g.stroke();
        g.restore();
      }
    }

    if (lastPit >= 0) {
      var lp = pos(lastPit);
      g.save();
      g.strokeStyle = "rgba(255, 120, 120, 0.7)"; g.lineWidth = 2;
      ellipse(lp.x, lp.y, geo.r * 0.35, geo.r * 0.35); g.stroke();
      g.restore();
    }

    for (var p = 0; p < 14; p++) {
      var list = piles[p];
      for (var s = 0; s < list.length; s++) {
        var xy = stoneXY(p, list[s]);
        drawStone(xy.x, xy.y, rad, list[s]);
      }
    }

    flying.forEach(function (f) {
      var e = easeInOut(progress(f.tw));
      var a = pos(f.from), b = stoneXY(f.to, f.stone);
      var x = a.x + (b.x - a.x) * e, y = a.y + (b.y - a.y) * e - Math.sin(e * Math.PI) * geo.r * 1.1;
      drawStone(x, y, rad * (1 + 0.3 * Math.sin(e * Math.PI)), f.stone);
    });

    for (var b2 = 0; b2 < 14; b2++) {
      var bc = pos(b2), br = radii(b2), size = Math.max(8, geo.r * 0.26);
      if (b2 === 6 || b2 === 13) {
        var bx = geo.vertical ? bc.x + br.rx * 0.82 : bc.x;
        var by = geo.vertical ? bc.y : bc.y - br.ry * 0.82;
        badge(bx, by, piles[b2].length, size * 1.15);
      } else {
        badge(bc.x + geo.r * 0.78, bc.y - geo.r * 0.78, piles[b2].length, size);
      }
    }

    g.save();
    g.fillStyle = "rgba(255, 243, 223, 0.8)";
    g.font = "700 " + Math.max(10, geo.r * 0.28) + "px system-ui, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    var s1 = pos(6), s2 = pos(13), lab1 = vsComputer() ? "YOU" : "P1", lab2 = vsComputer() ? "CPU" : "P2";
    if (geo.vertical) {
      g.fillText(lab1, s1.x - geo.storeA * 0.82, s1.y);
      g.fillText(lab2, s2.x - geo.storeA * 0.82, s2.y);
    } else {
      g.fillText(lab1, s1.x, s1.y + geo.storeB * 0.82);
      g.fillText(lab2, s2.x, s2.y + geo.storeB * 0.82);
    }
    g.restore();

    if (cursorVisible() && !over) {
      var cc = pos(cursor);
      g.save();
      g.setLineDash([6, 5]);
      g.strokeStyle = "#ffd166"; g.lineWidth = 3;
      ellipse(cc.x, cc.y, geo.r * 1.28, geo.r * 1.28); g.stroke();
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
  modeEl.addEventListener("change", restart);

  resize();
  restart();
  requestAnimationFrame(frame);
})();
