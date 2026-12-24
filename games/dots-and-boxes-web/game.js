/* Dots and Boxes — Manmauji browser edition. Original code, art, and music. */
(function () {
  "use strict";

  var SLUG = "dots-and-boxes-web";
  var MUSIC = {
    root: 164.81, tempo: 112, wave: "square",
    chords: [[0, 3], [-4, 4], [-2, 4], [-5, 3]],
    pattern: [0, -1, 2, 0, -1, 3, -1, 2, 0, -1, 4, -1, 3, 2, -1, 1]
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
        tone(hz(root), t, BEAT * 15, "sine", 0.04, musicBus);
        tone(hz(root + third), t, BEAT * 15, "sine", 0.035, musicBus);
        tone(hz(root + 7), t, BEAT * 15, "sine", 0.035, musicBus);
      }
      if (pos % 4 === 0) tone(hz(root - 12), t, BEAT * 1.5, "triangle", 0.2, musicBus);
      if (pos % 4 === 2) tone(hz(root), t, BEAT * 0.8, "triangle", 0.1, musicBus);
      var p = MUSIC.pattern[(pos + (bar % 2 ? 4 : 0)) % 16];
      if (p >= 0) tone(hz(root + tones[p] + 12), t, BEAT * 0.9, MUSIC.wave, 0.03, musicBus);
      hiss(t, 0.03, pos % 4 === 2 ? 0.05 : 0.02, musicBus, 9000);
      if (pos === 4 || pos === 12) hiss(t, 0.12, 0.07, musicBus, 1600);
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
      musicBus.gain.setTargetAtTime(settings.music ? 0.5 : 0, t, 0.08);
      sfxBus.gain.setTargetAtTime(settings.sound ? 1 : 0, t, 0.02);
    }
    var effects = {
      start: function (t) { [0, 7, 12, 19].forEach(function (iv, i) { tone(hz(iv + 12), t + i * 0.07, 0.4, "triangle", 0.09, sfxBus); }); hiss(t, 0.35, 0.05, sfxBus, 1800); },
      finish: function (t) { hiss(t, 0.5, 0.06, sfxBus, 5200); [12, 19, 24].forEach(function (iv, i) { tone(hz(iv + 12), t + 0.04 + i * 0.05, 1.1, "sine", 0.05, sfxBus); }); },
      select: function (t) { tone(hz(24), t, 0.05, "sine", 0.1, sfxBus); },
      move: function (t) { tone(hz(12), t, 0.16, "sawtooth", 0.05, sfxBus, hz(24)); hiss(t, 0.12, 0.06, sfxBus, 5000); },
      capture: function (t) { tone(hz(24), t, 0.12, "square", 0.06, sfxBus); tone(hz(31), t + 0.07, 0.22, "square", 0.06, sfxBus); tone(hz(36), t + 0.07, 0.3, "sine", 0.1, sfxBus); },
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
      d[i + 3] = Math.random() * 16;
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

  /* ===== Dots and Boxes ===== */

  var N = 5;
  var COLORS = [
    { line: "#4fe3ff", glow: "rgba(79, 227, 255, 0.9)", fill: "rgba(79, 227, 255, 0.22)", deep: "#0a6b85" },
    { line: "#ff5fa8", glow: "rgba(255, 95, 168, 0.9)", fill: "rgba(255, 95, 168, 0.22)", deep: "#85114a" }
  ];

  var modeEl = $("mode"), scoreEl = $("score");
  /* Edges are keyed "h,r,c" (r 0..N, c 0..N-1) or "v,r,c" (r 0..N-1, c 0..N). */
  var EDGES = [];
  for (var er = 0; er <= N; er++) for (var ec = 0; ec < N; ec++) EDGES.push({ t: "h", r: er, c: ec, k: "h," + er + "," + ec });
  for (var vr = 0; vr < N; vr++) for (var vc = 0; vc <= N; vc++) EDGES.push({ t: "v", r: vr, c: vc, k: "v," + vr + "," + vc });

  var lines = {}, boxes = [], score = [0, 0], turn = 0, over = false, busy = false, lastEdge = null;
  var hover = null, cursor = EDGES[0];
  var geo = { x: 0, y: 0, cell: 0, size: 0 };

  function vsComputer() { return modeEl.value === "ai"; }
  function computerTurn() { return vsComputer() && turn === 1 && !over; }
  function name(p) { return vsComputer() ? (p === 0 ? "You" : "The computer") : "Player " + (p + 1); }

  function layout() {
    geo.size = Math.min(W, H);
    var m = geo.size * 0.1;
    geo.cell = (geo.size - m * 2) / N;
    geo.x = (W - geo.size) / 2 + m; geo.y = (H - geo.size) / 2 + m;
  }
  function dot(r, c) { return { x: geo.x + c * geo.cell, y: geo.y + r * geo.cell }; }
  function ends(e) {
    var a = dot(e.r, e.c);
    return e.t === "h" ? [a, dot(e.r, e.c + 1)] : [a, dot(e.r + 1, e.c)];
  }
  function boxesOf(e) {
    var out = [];
    if (e.t === "h") { if (e.r > 0) out.push([e.r - 1, e.c]); if (e.r < N) out.push([e.r, e.c]); }
    else { if (e.c > 0) out.push([e.r, e.c - 1]); if (e.c < N) out.push([e.r, e.c]); }
    return out;
  }
  function sidesOf(set, r, c) {
    return (set["h," + r + "," + c] ? 1 : 0) + (set["h," + (r + 1) + "," + c] ? 1 : 0) +
      (set["v," + r + "," + c] ? 1 : 0) + (set["v," + r + "," + (c + 1)] ? 1 : 0);
  }
  function edgesOfBox(r, c) {
    return ["h," + r + "," + c, "h," + (r + 1) + "," + c, "v," + r + "," + c, "v," + r + "," + (c + 1)];
  }

  function updateScore() {
    scoreEl.textContent = (vsComputer() ? "You " : "Player 1 ") + score[0] + "  ·  " + (vsComputer() ? "Computer " : "Player 2 ") + score[1] +
      "  ·  Boxes left " + (N * N - score[0] - score[1]);
  }

  function restart() {
    clearTimers();
    particles.length = 0;
    lines = {}; boxes = [];
    for (var r = 0; r < N; r++) { boxes.push([]); for (var c = 0; c < N; c++) boxes[r].push(null); }
    score = [0, 0]; turn = 0; over = false; busy = false; lastEdge = null; cursor = EDGES[0];
    updateScore();
    announce(vsComputer() ? "New game. You are cyan and move first — draw a line." : "New game. Player 1 (cyan) moves first.");
  }

  function play(e) {
    var p = turn;
    lines[e.k] = { owner: p, tw: tween(220) };
    lastEdge = e;
    var claimed = 0;
    boxesOf(e).forEach(function (b) {
      if (sidesOf(lines, b[0], b[1]) === 4 && !boxes[b[0]][b[1]]) {
        boxes[b[0]][b[1]] = { owner: p, tw: tween(380, 160) };
        score[p] += 1; claimed += 1;
        var cx = geo.x + (b[1] + 0.5) * geo.cell, cy = geo.y + (b[0] + 0.5) * geo.cell;
        later(function () { burst(cx, cy, [COLORS[p].line, "#ffffff"], 22, 0.5); }, REDUCED ? 0 : 180);
      }
    });
    Sound.play(claimed ? "capture" : "move");
    updateScore();
    var drawn = Object.keys(lines).length;
    if (drawn === EDGES.length) { finish(); return; }
    var msg;
    if (claimed) {
      msg = name(p) + (claimed === 1 ? " closed a box" : " closed two boxes") + " and " + (vsComputer() && p === 0 ? "move" : "moves") + " again.";
    } else {
      turn = 1 - p;
      msg = name(p) + " drew a line. " + (vsComputer() ? (turn === 0 ? "Your move." : "The computer is thinking…") : "Player " + (turn + 1) + " to move.");
    }
    announce(msg);
    if (computerTurn()) { busy = true; later(computerMove, REDUCED ? 250 : 520); }
    else busy = false;
  }

  function finish() {
    over = true; busy = false;
    var a = score[0], b = score[1];
    if (a === b) {
      Sound.play("draw");
      announce("All lines are drawn. It's a draw, " + a + " to " + b + ". Press New game to play again.");
      return;
    }
    var winner = a > b ? 0 : 1, lost = vsComputer() && winner === 1;
    later(function () {
      Sound.play(lost ? "lose" : "win");
      if (!lost) celebrate([COLORS[winner].line, "#ffffff", "#ffd166"]);
    }, REDUCED ? 0 : 400);
    var res = vsComputer() ? (lost ? "The computer wins " + b + " to " + a + "." : "You win " + a + " to " + b + "!")
      : "Player " + (winner + 1) + " wins " + Math.max(a, b) + " to " + Math.min(a, b) + "!";
    announce("All lines are drawn. " + res + " Press New game to play again.");
  }

  /* Number of boxes the next player could take in a row after `set` gains edge e. */
  function giveaway(set, e) {
    var s = Object.assign({}, set);
    s[e.k] = true;
    var taken = 0, progressMade = true;
    while (progressMade) {
      progressMade = false;
      for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
        if (sidesOf(s, r, c) === 3) {
          var ks = edgesOfBox(r, c);
          for (var i = 0; i < 4; i++) if (!s[ks[i]]) { s[ks[i]] = true; break; }
          taken += 1; progressMade = true;
        }
      }
    }
    return taken;
  }
  function chooseMove() {
    var free = EDGES.filter(function (e) { return !lines[e.k]; });
    var completing = free.filter(function (e) {
      return boxesOf(e).some(function (b) { return sidesOf(lines, b[0], b[1]) === 3; });
    });
    if (completing.length) return completing[Math.floor(Math.random() * completing.length)];
    var safe = free.filter(function (e) {
      return boxesOf(e).every(function (b) { return sidesOf(lines, b[0], b[1]) <= 1; });
    });
    if (safe.length) return safe[Math.floor(Math.random() * safe.length)];
    var best = null, bestCost = Infinity;
    free.forEach(function (e) {
      var cost = giveaway(lines, e) + Math.random() * 0.1;
      if (cost < bestCost) { bestCost = cost; best = e; }
    });
    return best;
  }
  function computerMove() {
    if (!computerTurn()) return;
    var e = chooseMove();
    if (e) play(e);
  }

  function segDist(px, py, a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    var t = clamp(((px - a.x) * dx + (py - a.y) * dy) / l2, 0, 1);
    return Math.hypot(px - (a.x + dx * t), py - (a.y + dy * t));
  }
  function edgeAt(x, y) {
    var best = null, bd = geo.cell * 0.32;
    EDGES.forEach(function (e) {
      var en = ends(e), d = segDist(x, y, en[0], en[1]);
      if (d < bd) { bd = d; best = e; }
    });
    return best;
  }
  function onHover(x, y) { hover = edgeAt(x, y); }
  function tryPlay(e) {
    if (!e) return;
    if (over) { Sound.play("invalid"); announce("The game is over. Press New game to play again."); return; }
    if (busy || computerTurn()) { Sound.play("invalid"); announce("Please wait — the computer is moving."); return; }
    if (lines[e.k]) { Sound.play("invalid"); announce("That line is already drawn. Choose an empty gap between two dots."); return; }
    cursor = e;
    play(e);
  }
  function onPress(x, y) { tryPlay(edgeAt(x, y)); }
  function mid(e) { return e.t === "h" ? { r: e.r, c: e.c + 0.5 } : { r: e.r + 0.5, c: e.c }; }
  function onKey(key) {
    var d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[key];
    if (d) {
      var m0 = mid(cursor), best = null, bs = Infinity;
      EDGES.forEach(function (e) {
        if (e === cursor) return;
        var m = mid(e), dr = m.r - m0.r, dc = m.c - m0.c;
        var along = dr * d[0] + dc * d[1], across = Math.abs(dr * d[1]) + Math.abs(dc * d[0]);
        if (along <= 0) return;
        var s = along + across * 2.5;
        if (s < bs) { bs = s; best = e; }
      });
      if (best) { cursor = best; Sound.play("select"); }
      return true;
    }
    if (key === "Enter" || key === " ") { tryPlay(cursor); return true; }
    return false;
  }

  function strokeEdge(e, color, glowColor, width, frac, dashed) {
    var en = ends(e), a = en[0], b = en[1];
    var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    var hx = (b.x - a.x) / 2 * frac, hy = (b.y - a.y) / 2 * frac;
    g.save();
    g.lineCap = "round";
    if (dashed) g.setLineDash([6, 7]);
    if (glowColor) glow(glowColor, 14);
    g.strokeStyle = color; g.lineWidth = width;
    g.beginPath(); g.moveTo(mx - hx, my - hy); g.lineTo(mx + hx, my + hy); g.stroke();
    if (!dashed) {
      g.shadowColor = "transparent";
      g.strokeStyle = "rgba(255, 255, 255, 0.75)"; g.lineWidth = Math.max(1, width * 0.3);
      g.beginPath(); g.moveTo(mx - hx, my - hy); g.lineTo(mx + hx, my + hy); g.stroke();
    }
    g.restore();
  }

  function glyph(p, cx, cy, s) {
    g.save();
    g.strokeStyle = "rgba(255, 255, 255, 0.85)"; g.lineWidth = Math.max(1.5, s * 0.1);
    glow(COLORS[p].glow, 10);
    g.beginPath();
    if (p === 0) g.arc(cx, cy, s * 0.5, 0, Math.PI * 2);
    else { g.moveTo(cx, cy - s * 0.6); g.lineTo(cx + s * 0.6, cy); g.lineTo(cx, cy + s * 0.6); g.lineTo(cx - s * 0.6, cy); g.closePath(); }
    g.stroke();
    g.restore();
  }

  function render(t) {
    var pulse = REDUCED ? 0.5 : 0.5 + 0.5 * Math.sin(t * 3);
    var ox = (W - geo.size) / 2, oy = (H - geo.size) / 2;

    g.save();
    roundRect(ox, oy, geo.size, geo.size, 20);
    var paper = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, geo.size * 0.75);
    paper.addColorStop(0, "#0c1d45"); paper.addColorStop(1, "#050b1f");
    g.fillStyle = paper; g.fill();
    g.clip();
    g.strokeStyle = "rgba(120, 170, 255, 0.07)"; g.lineWidth = 1;
    var fine = geo.cell / 4;
    for (var gx = ox + ((geo.x - ox) % fine); gx < ox + geo.size; gx += fine) { g.beginPath(); g.moveTo(gx, oy); g.lineTo(gx, oy + geo.size); g.stroke(); }
    for (var gy = oy + ((geo.y - oy) % fine); gy < oy + geo.size; gy += fine) { g.beginPath(); g.moveTo(ox, gy); g.lineTo(ox + geo.size, gy); g.stroke(); }
    texture(ox, oy, geo.size, geo.size, 1);
    g.restore();

    for (var r = 0; r < N; r++) {
      for (var c = 0; c < N; c++) {
        var b = boxes[r][c];
        if (!b) continue;
        var e = easeOut(progress(b.tw)), started = now() >= b.tw.start;
        if (!started) continue;
        var pad = geo.cell * 0.1, s = (geo.cell - pad * 2) * (0.6 + 0.4 * e);
        var cx = geo.x + (c + 0.5) * geo.cell, cy = geo.y + (r + 0.5) * geo.cell;
        g.save();
        g.globalAlpha = e;
        var fill = g.createLinearGradient(cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2);
        fill.addColorStop(0, COLORS[b.owner].fill); fill.addColorStop(1, "rgba(0, 0, 0, 0.1)");
        roundRect(cx - s / 2, cy - s / 2, s, s, s * 0.14);
        g.fillStyle = fill; g.fill();
        g.strokeStyle = COLORS[b.owner].line; g.globalAlpha = e * 0.35; g.lineWidth = 1; g.stroke();
        g.restore();
        g.save(); g.globalAlpha = e;
        glyph(b.owner, cx, cy, s * 0.3);
        g.restore();
      }
    }

    var preview = !over && !busy && !computerTurn() ? (hover && !lines[hover.k] ? hover : (cursorVisible() && !lines[cursor.k] ? cursor : null)) : null;
    if (preview) {
      boxesOf(preview).forEach(function (bx) {
        if (sidesOf(lines, bx[0], bx[1]) === 3) {
          g.save();
          g.fillStyle = COLORS[turn].fill; g.globalAlpha = 0.4 + 0.4 * pulse;
          g.fillRect(geo.x + bx[1] * geo.cell + 4, geo.y + bx[0] * geo.cell + 4, geo.cell - 8, geo.cell - 8);
          g.restore();
        }
      });
      strokeEdge(preview, COLORS[turn].line, null, geo.cell * 0.05, 1, true);
    }

    var lw = Math.max(3, geo.cell * 0.075);
    EDGES.forEach(function (ed) {
      var l = lines[ed.k];
      if (!l) return;
      var isLast = lastEdge && lastEdge.k === ed.k;
      strokeEdge(ed, COLORS[l.owner].line, COLORS[l.owner].glow, lw * (isLast ? 1 + 0.25 * pulse : 1), easeOut(progress(l.tw)), false);
    });

    if (cursorVisible() && !over) {
      var cm = ends(cursor);
      g.save();
      g.strokeStyle = "#ffd166"; g.lineWidth = 2; g.setLineDash([4, 4]);
      var minx = Math.min(cm[0].x, cm[1].x) - geo.cell * 0.12, miny = Math.min(cm[0].y, cm[1].y) - geo.cell * 0.12;
      roundRect(minx, miny, Math.abs(cm[1].x - cm[0].x) + geo.cell * 0.24, Math.abs(cm[1].y - cm[0].y) + geo.cell * 0.24, geo.cell * 0.12);
      g.stroke();
      g.restore();
    }

    var dr = Math.max(3, geo.cell * 0.07);
    for (var r2 = 0; r2 <= N; r2++) {
      for (var c2 = 0; c2 <= N; c2++) {
        var p = dot(r2, c2);
        g.save();
        glow("rgba(200, 230, 255, 0.9)", 8);
        var dg = g.createRadialGradient(p.x - dr * 0.3, p.y - dr * 0.3, 0, p.x, p.y, dr);
        dg.addColorStop(0, "#ffffff"); dg.addColorStop(1, "#8fb6ff");
        g.fillStyle = dg;
        g.beginPath(); g.arc(p.x, p.y, dr, 0, Math.PI * 2); g.fill();
        g.restore();
      }
    }

    if (!over) {
      var label = vsComputer() ? (turn === 0 ? "YOUR TURN" : "COMPUTER") : "PLAYER " + (turn + 1);
      var fs = Math.max(11, geo.size * 0.032);
      g.save();
      g.font = "700 " + fs + "px system-ui, sans-serif";
      g.textAlign = "center"; g.textBaseline = "middle";
      glow(COLORS[turn].glow, 10);
      g.fillStyle = COLORS[turn].line;
      g.fillText(label, W / 2, oy + (geo.y - oy) * 0.45);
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
