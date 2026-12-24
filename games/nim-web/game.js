/* Nim — Manmauji browser edition. Original code, art, and music. */
(function () {
  "use strict";

  var SLUG = "nim-web";
  var MUSIC = {
    root: 196.0, tempo: 84, wave: "sine",
    chords: [[0, 4], [9, 3], [5, 4], [7, 4]],
    pattern: [4, -1, 2, -1, 3, 1, -1, 2, 5, -1, 3, -1, 2, -1, 1, -1]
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
        tone(hz(root - 12), t, BEAT * 7, "sine", 0.2, musicBus);
        tone(hz(root), t, BEAT * 15, "sine", 0.045, musicBus);
        tone(hz(root + third), t, BEAT * 15, "sine", 0.04, musicBus);
        tone(hz(root + 7), t, BEAT * 15, "sine", 0.04, musicBus);
      } else if (pos === 8) {
        tone(hz(root - 5), t, BEAT * 6, "sine", 0.12, musicBus);
      }
      var p = MUSIC.pattern[(pos + (bar % 2 ? 4 : 0)) % 16];
      if (p >= 0) tone(hz(root + tones[p] + 12), t, BEAT * 2.2, MUSIC.wave, 0.075, musicBus);
      if (pos % 4 === 2) hiss(t, 0.05, 0.04, musicBus, 7000);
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
      select: function (t) { tone(hz(24), t, 0.08, "sine", 0.12, sfxBus); },
      move: function (t) { tone(hz(28 + Math.floor(Math.random() * 6)), t, 0.35, "sine", 0.12, sfxBus); tone(hz(40), t, 0.2, "sine", 0.04, sfxBus); },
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

  /* ===== Nim ===== */

  var START = [1, 3, 5, 7];
  var PALETTE = [
    ["#f3ecff", "#a58bff", "#3b1f9e", "rgba(165, 139, 255, 0.9)"],
    ["#e8fdff", "#5ee3f5", "#0b5d74", "rgba(94, 227, 245, 0.9)"],
    ["#ffeefa", "#ff7ccf", "#7c1257", "rgba(255, 124, 207, 0.9)"],
    ["#fff8e1", "#ffd166", "#7a5206", "rgba(255, 209, 102, 0.9)"]
  ];

  var modeEl = $("mode"), scoreEl = $("score");
  var rows = [], phases = [], fading = [], stars = [];
  var turn = 0, starter = 0, over = false, busy = false, wins = [0, 0];
  var hover = null, selRow = 0, selTake = 1;
  var geo = { top: 0, rowH: 0, sp: 0, size: 0 };

  for (var r0 = 0; r0 < START.length; r0++) {
    phases.push([]);
    for (var j0 = 0; j0 < START[r0]; j0++) phases[r0].push(Math.random() * Math.PI * 2);
  }
  for (var s0 = 0; s0 < 90; s0++) stars.push({ x: Math.random(), y: Math.random(), r: 0.4 + Math.random() * 1.3, p: Math.random() * 6 });

  function vsComputer() { return modeEl.value !== "pvp"; }
  function computerTurn() { return vsComputer() && turn === 1 && !over; }
  function name(p) { return vsComputer() ? (p === 0 ? "You" : "The computer") : "Player " + (p + 1); }
  function total() { return rows.reduce(function (a, b) { return a + b; }, 0); }

  function layout() {
    var portrait = H > W;
    var top = H * (portrait ? 0.16 : 0.14), bottom = H * 0.05;
    geo.top = top;
    geo.rowH = (H - top - bottom) / START.length;
    geo.sp = Math.min((W * 0.86) / 7, geo.rowH * 1.05);
    geo.size = Math.min(geo.sp * 0.34, geo.rowH * 0.3);
  }
  function gemPos(r, j) {
    return { x: W / 2 + (j - (START[r] - 1) / 2) * geo.sp, y: geo.top + (r + 0.5) * geo.rowH };
  }

  function updateScore() {
    scoreEl.textContent = vsComputer()
      ? "Wins — You " + wins[0] + "  ·  Computer " + wins[1]
      : "Wins — Player 1 " + wins[0] + "  ·  Player 2 " + wins[1];
  }
  function firstRow() { for (var r = 0; r < rows.length; r++) if (rows[r]) return r; return 0; }

  function restart() {
    clearTimers();
    particles.length = 0;
    fading = [];
    rows = START.slice();
    turn = starter;
    starter = 1 - starter;
    over = false; busy = false; hover = null;
    selRow = firstRow(); selTake = 1;
    updateScore();
    if (computerTurn()) {
      announce("New game. The computer moves first this time.");
      busy = true;
      later(computerMove, REDUCED ? 400 : 900);
    } else {
      announce(vsComputer() ? "New game. You move first — take crystals from any one row." : "New game. Player " + (turn + 1) + " moves first.");
    }
  }

  function take(r, n) {
    var p = turn, from = rows[r] - n;
    for (var k = 0; k < n; k++) {
      var j = from + k, pos = gemPos(r, j);
      fading.push({ r: r, j: j, x: pos.x, y: pos.y, tw: tween(520, k * 70) });
      (function (x, y, delay) {
        later(function () { burst(x, y, [PALETTE[r][1], PALETTE[r][0], "#ffffff"], 14, 0.45); Sound.play("move"); }, delay);
      })(pos.x, pos.y, REDUCED ? 0 : k * 70);
    }
    rows[r] -= n;
    var msg = name(p) + " took " + n + (n === 1 ? " crystal" : " crystals") + " from row " + (r + 1) + ".";
    if (total() === 0) { finish(p, msg); return; }
    turn = 1 - p;
    if (!rows[selRow]) selRow = firstRow();
    selTake = clamp(selTake, 1, rows[selRow]);
    if (computerTurn()) {
      busy = true;
      announce(msg + " The computer is thinking…");
      later(computerMove, REDUCED ? 400 : 850);
    } else {
      busy = false;
      announce(msg + (vsComputer() ? " Your move." : " Player " + (turn + 1) + " to move."));
    }
  }

  function finish(p, msg) {
    over = true; busy = false;
    wins[p] += 1;
    updateScore();
    var lost = vsComputer() && p === 1;
    var delay = REDUCED ? 0 : 450;
    later(function () {
      Sound.play(lost ? "lose" : "win");
      if (!lost) celebrate(["#a58bff", "#5ee3f5", "#ff7ccf", "#ffd166", "#ffffff"]);
    }, delay);
    var result = vsComputer()
      ? (lost ? "The computer took the last crystal and wins." : "You took the last crystal — you win!")
      : "Player " + (p + 1) + " took the last crystal and wins!";
    announce(msg + " " + result + " Press New game to play again.");
  }

  function randomMove() {
    var options = [];
    rows.forEach(function (c, r) { if (c) options.push(r); });
    var r = options[Math.floor(Math.random() * options.length)];
    return { r: r, n: 1 + Math.floor(Math.random() * Math.min(rows[r], 2)) };
  }
  function bestMove() {
    var x = rows.reduce(function (a, b) { return a ^ b; }, 0);
    if (x === 0) return randomMove();
    for (var r = 0; r < rows.length; r++) {
      var target = rows[r] ^ x;
      if (target < rows[r]) return { r: r, n: rows[r] - target };
    }
    return randomMove();
  }
  function computerMove() {
    if (!computerTurn()) return;
    var m = modeEl.value === "ai-easy" && Math.random() < 0.45 ? randomMove() : bestMove();
    take(m.r, m.n);
  }

  function gemAt(x, y) {
    for (var r = 0; r < rows.length; r++) {
      for (var j = 0; j < rows[r]; j++) {
        var p = gemPos(r, j);
        if (Math.abs(x - p.x) <= geo.sp * 0.48 && Math.abs(y - p.y) <= geo.rowH * 0.45) return { r: r, j: j };
      }
    }
    return null;
  }
  function onHover(x, y) { hover = gemAt(x, y); }
  function canAct() { return !over && !busy && !computerTurn(); }
  function refuse(text) { Sound.play("invalid"); announce(text); }
  function onPress(x, y) {
    var hit = gemAt(x, y);
    if (!hit) return;
    if (over) { refuse("The game is over. Press New game to play again."); return; }
    if (!canAct()) { refuse("Please wait — it's the computer's turn."); return; }
    selRow = hit.r; selTake = rows[hit.r] - hit.j;
    take(hit.r, rows[hit.r] - hit.j);
  }
  function onKey(key) {
    if (key === "ArrowUp" || key === "ArrowDown") {
      var dir = key === "ArrowUp" ? -1 : 1, r = selRow;
      for (var k = 0; k < rows.length; k++) {
        r = (r + dir + rows.length) % rows.length;
        if (rows[r]) break;
      }
      selRow = r; selTake = clamp(selTake, 1, Math.max(1, rows[r]));
      Sound.play("select");
      return true;
    }
    if (key >= "1" && key <= "4" && key.length === 1) {
      var row = Number(key) - 1;
      if (!rows[row]) { refuse("Row " + key + " is empty. Choose a row that still has crystals."); return true; }
      selRow = row; selTake = clamp(selTake, 1, rows[row]);
      Sound.play("select");
      return true;
    }
    if (key === "ArrowLeft" || key === "ArrowRight") {
      if (!rows[selRow]) selRow = firstRow();
      selTake = clamp(selTake + (key === "ArrowLeft" ? 1 : -1), 1, Math.max(1, rows[selRow]));
      Sound.play("select");
      announce("Take " + selTake + (selTake === 1 ? " crystal" : " crystals") + " from row " + (selRow + 1) + "?");
      return true;
    }
    if (key === "Enter" || key === " ") {
      if (over) { refuse("The game is over. Press New game to play again."); return true; }
      if (!canAct()) { refuse("Please wait — it's the computer's turn."); return true; }
      if (!rows[selRow]) selRow = firstRow();
      take(selRow, clamp(selTake, 1, rows[selRow]));
      return true;
    }
    return false;
  }

  function crystal(x, y, s, pal, lit, alpha, t, phase) {
    var h = s * 1.55, w = s * 0.78;
    g.save();
    g.globalAlpha = alpha;
    g.translate(x, y);
    glow(pal[3], lit ? 30 : 12);
    var body = g.createLinearGradient(-w, -h, w, h);
    body.addColorStop(0, pal[0]); body.addColorStop(0.45, pal[1]); body.addColorStop(1, pal[2]);
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(0, -h); g.lineTo(w, -h * 0.42); g.lineTo(w, h * 0.42);
    g.lineTo(0, h); g.lineTo(-w, h * 0.42); g.lineTo(-w, -h * 0.42);
    g.closePath(); g.fill();
    g.shadowColor = "transparent";
    g.fillStyle = "rgba(255, 255, 255, 0.35)";
    g.beginPath(); g.moveTo(0, -h); g.lineTo(-w, -h * 0.42); g.lineTo(-w * 0.2, -h * 0.1); g.closePath(); g.fill();
    g.fillStyle = "rgba(0, 0, 0, 0.22)";
    g.beginPath(); g.moveTo(0, h); g.lineTo(w, h * 0.42); g.lineTo(w * 0.2, h * 0.1); g.closePath(); g.fill();
    g.strokeStyle = "rgba(255, 255, 255, 0.55)"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, -h); g.lineTo(-w * 0.2, -h * 0.1); g.lineTo(0, h); g.stroke();
    var tw = REDUCED ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.2 + phase * 3);
    g.globalCompositeOperation = "lighter";
    g.fillStyle = "rgba(255, 255, 255, " + (0.35 + 0.5 * tw) + ")";
    var gx = -w * 0.42, gy = -h * 0.5, gs = s * 0.16 * (0.6 + tw * 0.6);
    g.beginPath();
    g.moveTo(gx, gy - gs * 2); g.lineTo(gx + gs * 0.4, gy); g.lineTo(gx, gy + gs * 2); g.lineTo(gx - gs * 0.4, gy); g.closePath();
    g.moveTo(gx - gs * 2, gy); g.lineTo(gx, gy + gs * 0.4); g.lineTo(gx + gs * 2, gy); g.lineTo(gx, gy - gs * 0.4); g.closePath();
    g.fill();
    g.restore();
  }

  function render(t) {
    var bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#160c3a"); bg.addColorStop(1, "#04121c");
    g.save();
    roundRect(0, 0, W, H, 20);
    g.fillStyle = bg; g.fill();
    g.clip();
    for (var s = 0; s < stars.length; s++) {
      var st = stars[s], a = REDUCED ? 0.6 : 0.35 + 0.35 * Math.sin(t * 1.3 + st.p);
      g.fillStyle = "rgba(220, 230, 255, " + a + ")";
      g.beginPath(); g.arc(st.x * W, st.y * H, st.r, 0, Math.PI * 2); g.fill();
    }
    var neb = g.createRadialGradient(W * 0.5, H * 0.55, 0, W * 0.5, H * 0.55, Math.max(W, H) * 0.6);
    neb.addColorStop(0, "rgba(143, 123, 255, 0.16)"); neb.addColorStop(1, "rgba(143, 123, 255, 0)");
    g.fillStyle = neb; g.fillRect(0, 0, W, H);
    texture(0, 0, W, H, 1);
    g.restore();

    var label = over ? "GAME OVER" : (vsComputer() ? (turn === 0 ? "YOUR TURN" : "COMPUTER'S TURN") : "PLAYER " + (turn + 1) + "'S TURN");
    var fs = Math.max(12, Math.min(W, H) * 0.04);
    g.save();
    g.font = "700 " + fs + "px system-ui, sans-serif";
    var tw0 = g.measureText(label).width + fs * 1.6;
    roundRect(W / 2 - tw0 / 2, geo.top * 0.28, tw0, fs * 1.8, fs * 0.9);
    g.fillStyle = "rgba(255, 255, 255, 0.08)"; g.fill();
    g.strokeStyle = turn === 0 ? "rgba(165, 139, 255, 0.7)" : "rgba(94, 227, 245, 0.7)"; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = "#f1eeff"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(label, W / 2, geo.top * 0.28 + fs * 0.92);
    g.restore();

    var selecting = null;
    if (canAct()) {
      if (hover) selecting = { r: hover.r, from: hover.j };
      else if (cursorVisible() && rows[selRow]) selecting = { r: selRow, from: rows[selRow] - clamp(selTake, 1, rows[selRow]) };
    }

    for (var r = 0; r < START.length; r++) {
      var left = gemPos(r, 0), right = gemPos(r, START[r] - 1);
      var sx = left.x - geo.sp * 0.5, sw = right.x - left.x + geo.sp, sy = left.y - geo.rowH * 0.42, sh = geo.rowH * 0.84;
      g.save();
      roundRect(sx, sy, sw, sh, sh * 0.3);
      g.fillStyle = "rgba(255, 255, 255, 0.045)"; g.fill();
      var active = cursorVisible() && r === selRow && canAct();
      g.strokeStyle = active ? "#7cf3ff" : "rgba(255, 255, 255, 0.12)";
      g.lineWidth = active ? 2.5 : 1;
      if (active) g.setLineDash([7, 6]);
      g.stroke();
      g.restore();

      g.save();
      g.fillStyle = "rgba(241, 238, 255, 0.55)";
      g.font = "600 " + Math.max(11, geo.size * 0.7) + "px system-ui, sans-serif";
      g.textAlign = "right"; g.textBaseline = "middle";
      g.fillText(String(r + 1), sx - geo.sp * 0.18, left.y);
      g.textAlign = "left";
      g.fillText("× " + rows[r], sx + sw + geo.sp * 0.18, left.y);
      g.restore();

      for (var j = 0; j < rows[r]; j++) {
        var p = gemPos(r, j), ph = phases[r][j];
        var lit = selecting && selecting.r === r && j >= selecting.from;
        var bob = REDUCED ? 0 : Math.sin(t * 1.6 + ph) * geo.size * 0.08;
        crystal(p.x, p.y + bob - (lit ? geo.size * 0.18 : 0), geo.size * (lit ? 1.1 : 1), PALETTE[r], lit, 1, t, ph);
      }
    }

    if (selecting) {
      var n = rows[selecting.r] - selecting.from, lp = gemPos(selecting.r, rows[selecting.r] - 1);
      g.save();
      g.font = "700 " + Math.max(11, geo.size * 0.62) + "px system-ui, sans-serif";
      g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "bottom";
      glow("rgba(0, 0, 0, 0.9)", 6);
      var cx = (gemPos(selecting.r, selecting.from).x + lp.x) / 2;
      g.fillText("Take " + n, cx, lp.y - geo.size * 1.85);
      g.restore();
    }

    for (var f = fading.length - 1; f >= 0; f--) {
      var fd = fading[f], pr = progress(fd.tw);
      if (pr >= 1) { fading.splice(f, 1); continue; }
      if (now() < fd.tw.start) {
        crystal(fd.x, fd.y, geo.size, PALETTE[fd.r], true, 1, t, phases[fd.r][fd.j]);
        continue;
      }
      var e = easeOut(pr);
      crystal(fd.x, fd.y - e * geo.rowH * 0.9, geo.size * (1 + e * 0.5), PALETTE[fd.r], true, 1 - e, t, phases[fd.r][fd.j]);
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
  modeEl.addEventListener("change", function () { wins = [0, 0]; starter = 0; restart(); });

  resize();
  restart();
  requestAnimationFrame(frame);
})();
