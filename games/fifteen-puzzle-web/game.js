/* Fifteen Puzzle — Manmauji browser edition. Original code, art, and music. */
(function () {
  "use strict";

  var SLUG = "fifteen-puzzle-web";
  var MUSIC = {
    root: 220.0, tempo: 96, wave: "triangle",
    chords: [[0, 3], [5, 3], [-2, 4], [3, 4]],
    pattern: [0, 2, 4, -1, 3, -1, 2, 1, 0, -1, 2, 5, 4, -1, 3, -1]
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
      } else if (pos === 8 || pos === 14) {
        tone(hz(root - 12 + (pos === 14 ? 7 : 0)), t, BEAT * 2, "sine", 0.13, musicBus);
      }
      var p = MUSIC.pattern[(pos + (bar % 2 ? 4 : 0)) % 16];
      if (p >= 0) tone(hz(root + tones[p] + 12), t, BEAT * 1.3, MUSIC.wave, 0.065, musicBus);
      if (pos % 2 === 0) hiss(t, 0.035, pos % 4 === 0 ? 0.05 : 0.025, musicBus, 8000);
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
      select: function (t) { tone(hz(24), t, 0.08, "sine", 0.12, sfxBus); },
      move: function (t) { hiss(t, 0.05, 0.22, sfxBus, 1800); tone(hz(7 + Math.floor(Math.random() * 3)), t, 0.07, "triangle", 0.12, sfxBus); },
      shuffle: function (t) { for (var i = 0; i < 8; i++) hiss(t + i * 0.035, 0.04, 0.12, sfxBus, 1400 + i * 200); },
      invalid: function (t) { tone(140, t, 0.12, "sawtooth", 0.09, sfxBus); tone(105, t + 0.1, 0.18, "sawtooth", 0.09, sfxBus); },
      win: function (t) { [0, 4, 7, 12, 16, 19, 24].forEach(function (iv, i) { tone(hz(iv + 12), t + i * 0.08, 0.6, "triangle", 0.18, sfxBus); }); }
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
  var W = 1, H = 1, DPR = 1, grain = null;
  function makeGrain() {
    var c = document.createElement("canvas"), size = Math.round(128 * DPR);
    c.width = c.height = size;
    var x = c.getContext("2d"), img = x.createImageData(size, size), d = img.data;
    for (var i = 0; i < d.length; i += 4) {
      var v = Math.random() < 0.5 ? 0 : 255;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = Math.random() * 20;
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
    Sound.init();
    var p = pointerPos(e);
    onHover(p.x, p.y);
    onPress(p.x, p.y);
  });
  canvas.addEventListener("keydown", function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (onKey(e.key)) e.preventDefault();
  });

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

  /* ===== Fifteen Puzzle ===== */

  var modeEl = $("mode"), scoreEl = $("score");
  var N = 4, grid = [], anim = {}, blank = { r: 3, c: 3 };
  var moves = 0, startedAt = 0, finishedMs = 0, solved = false, hover = null, lastMoved = -1;
  var geo = { x: 0, y: 0, size: 0, cell: 0, gap: 0, pad: 0 };
  var art = null, artSize = 0;
  var SLIDE = 130;

  function bestKey() { return "manmauji:" + SLUG + ":best:" + N; }
  function loadBest() {
    try {
      var b = JSON.parse(localStorage.getItem(bestKey()) || "null");
      if (b && typeof b.moves === "number" && typeof b.ms === "number") return b;
    } catch (err) { /* ignore */ }
    return null;
  }
  function saveBest(b) { try { localStorage.setItem(bestKey(), JSON.stringify(b)); } catch (err) { /* ignore */ } }
  function fmt(ms) {
    var s = Math.floor(ms / 1000), m = Math.floor(s / 60);
    s = s % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function layout() {
    var size = Math.min(W, H) * 0.92;
    geo.size = size;
    geo.x = (W - size) / 2; geo.y = (H - size) / 2;
    geo.pad = size * 0.035;
    geo.cell = (size - geo.pad * 2) / N;
    geo.gap = geo.cell * 0.055;
    paintArt();
  }

  /* The picture shared across all tiles: a procedural aurora over mountains. */
  function paintArt() {
    var inner = geo.size - geo.pad * 2;
    artSize = Math.max(1, Math.round(inner * DPR));
    art = document.createElement("canvas");
    art.width = art.height = artSize;
    var a = art.getContext("2d"), S = artSize;
    var sky = a.createLinearGradient(0, 0, 0, S);
    sky.addColorStop(0, "#0a0630"); sky.addColorStop(0.5, "#123a5a"); sky.addColorStop(1, "#0b1f2a");
    a.fillStyle = sky; a.fillRect(0, 0, S, S);
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    for (var i = 0; i < 160; i++) {
      a.fillStyle = "rgba(255, 255, 255, " + (0.3 + rnd() * 0.6) + ")";
      a.beginPath(); a.arc(rnd() * S, rnd() * S * 0.6, (0.4 + rnd() * 1.2) * S / 500, 0, Math.PI * 2); a.fill();
    }
    a.globalCompositeOperation = "lighter";
    var bands = [["rgba(70, 224, 194, 0.55)", 0.28, 0.0], ["rgba(140, 110, 255, 0.45)", 0.38, 1.7], ["rgba(255, 110, 200, 0.3)", 0.2, 3.1]];
    bands.forEach(function (b) {
      for (var k = 0; k < 26; k++) {
        var u = k / 25, cx = u * S, cy = S * (b[1] + 0.12 * Math.sin(u * 5 + b[2]));
        var r = S * (0.12 + 0.05 * Math.sin(u * 9 + b[2]));
        var rad = a.createRadialGradient(cx, cy, 0, cx, cy, r);
        rad.addColorStop(0, b[0]); rad.addColorStop(1, "rgba(0, 0, 0, 0)");
        a.fillStyle = rad;
        a.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
    });
    a.globalCompositeOperation = "source-over";
    function ridge(base, amp, col, ph) {
      a.fillStyle = col;
      a.beginPath(); a.moveTo(0, S);
      for (var x = 0; x <= 40; x++) {
        var u = x / 40;
        a.lineTo(u * S, S * (base - amp * Math.abs(Math.sin(u * 6.5 + ph)) - amp * 0.4 * Math.sin(u * 17 + ph)));
      }
      a.lineTo(S, S); a.closePath(); a.fill();
    }
    ridge(0.8, 0.14, "#13294a", 0.4);
    ridge(0.9, 0.1, "#0a1828", 2.2);
    var lake = a.createLinearGradient(0, S * 0.9, 0, S);
    lake.addColorStop(0, "rgba(70, 224, 194, 0.25)"); lake.addColorStop(1, "rgba(10, 6, 48, 0.9)");
    a.fillStyle = lake; a.fillRect(0, S * 0.92, S, S * 0.08);
  }

  function cellXY(r, c) {
    return { x: geo.x + geo.pad + c * geo.cell + geo.gap / 2, y: geo.y + geo.pad + r * geo.cell + geo.gap / 2 };
  }
  function isSolved() {
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
      var want = r === N - 1 && c === N - 1 ? 0 : r * N + c + 1;
      if (grid[r][c] !== want) return false;
    }
    return true;
  }
  function swapBlank(r, c, animate, delay) {
    var n = grid[r][c];
    grid[blank.r][blank.c] = n;
    grid[r][c] = 0;
    if (animate) anim[n] = { fr: r, fc: c, tw: tween(SLIDE, delay || 0) };
    blank = { r: r, c: c };
  }

  function restart() {
    clearTimers();
    particles.length = 0;
    N = Number(modeEl.value) || 4;
    layout();
    grid = [];
    for (var r = 0; r < N; r++) {
      grid.push([]);
      for (var c = 0; c < N; c++) grid[r].push(r === N - 1 && c === N - 1 ? 0 : r * N + c + 1);
    }
    blank = { r: N - 1, c: N - 1 };
    anim = {};
    var steps = N * N * 25, prev = null;
    do {
      for (var i = 0; i < steps; i++) {
        var opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(function (d) {
          var nr = blank.r + d[0], nc = blank.c + d[1];
          return nr >= 0 && nr < N && nc >= 0 && nc < N && !(prev && nr === prev.r && nc === prev.c);
        });
        var d = opts[Math.floor(Math.random() * opts.length)];
        prev = { r: blank.r, c: blank.c };
        swapBlank(blank.r + d[0], blank.c + d[1], false);
      }
    } while (isSolved());
    moves = 0; startedAt = 0; finishedMs = 0; solved = false; lastMoved = -1;
    Sound.play("shuffle");
    updateScore(true);
    announce("New " + N + " × " + N + " shuffle. Put the tiles back in order with the gap at the bottom right.");
  }

  var lastScoreText = "";
  function updateScore() {
    var ms = solved ? finishedMs : (startedAt ? now() - startedAt : 0);
    var best = loadBest();
    var text = "Moves " + moves + "  ·  Time " + fmt(ms) + "  ·  Best " + (best ? best.moves + " moves / " + fmt(best.ms) : "—");
    if (text !== lastScoreText) { scoreEl.textContent = text; lastScoreText = text; }
  }

  function slideFrom(r, c) {
    if (solved) { Sound.play("invalid"); announce("Solved! Press New shuffle to play again."); return; }
    if (r === blank.r && c === blank.c) return;
    if (r !== blank.r && c !== blank.c) {
      Sound.play("invalid");
      announce("Tile " + grid[r][c] + " is not in line with the gap. Choose a tile in the gap's row or column.");
      return;
    }
    if (!startedAt) startedAt = now();
    var dr = Math.sign(r - blank.r), dc = Math.sign(c - blank.c), k = 0, count = 0;
    while (blank.r !== r || blank.c !== c) {
      lastMoved = grid[blank.r + dr][blank.c + dc];
      swapBlank(blank.r + dr, blank.c + dc, true, k * 25);
      k += 1; count += 1;
    }
    moves += count;
    Sound.play("move");
    updateScore();
    if (isSolved()) {
      solved = true;
      finishedMs = now() - startedAt;
      var best = loadBest(), record = !best || moves < best.moves || (moves === best.moves && finishedMs < best.ms);
      if (record) saveBest({ moves: moves, ms: finishedMs });
      updateScore();
      later(function () {
        Sound.play("win");
        celebrate(["#46e0c2", "#8c6eff", "#ff6ec8", "#ffd166", "#ffffff"]);
      }, REDUCED ? 0 : SLIDE + 80);
      announce("Solved in " + moves + " moves and " + fmt(finishedMs) + "!" + (record ? " New best for this size." : "") + " Press New shuffle to play again.");
    } else {
      announce("Moved " + (count === 1 ? "tile " + lastMoved : count + " tiles") + ". " + moves + (moves === 1 ? " move" : " moves") + " so far.");
    }
  }

  function cellAt(x, y) {
    var c = Math.floor((x - geo.x - geo.pad) / geo.cell), r = Math.floor((y - geo.y - geo.pad) / geo.cell);
    if (r < 0 || c < 0 || r >= N || c >= N) return null;
    return { r: r, c: c };
  }
  function onHover(x, y) { hover = cellAt(x, y); }
  function onPress(x, y) { var cell = cellAt(x, y); if (cell) slideFrom(cell.r, cell.c); }
  function onKey(key) {
    var map = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, 1], ArrowRight: [0, -1] };
    var d = map[key];
    if (!d) return false;
    var r = blank.r + d[0], c = blank.c + d[1];
    if (r < 0 || c < 0 || r >= N || c >= N) {
      Sound.play("invalid");
      announce("No tile can slide that way.");
      return true;
    }
    slideFrom(r, c);
    return true;
  }

  function inLine(r, c) {
    return !solved && hover && (hover.r === blank.r || hover.c === blank.c) &&
      ((r === blank.r && r === hover.r && c !== blank.c && Math.sign(c - blank.c) === Math.sign(hover.c - blank.c) && Math.abs(c - blank.c) <= Math.abs(hover.c - blank.c)) ||
       (c === blank.c && c === hover.c && r !== blank.r && Math.sign(r - blank.r) === Math.sign(hover.r - blank.r) && Math.abs(r - blank.r) <= Math.abs(hover.r - blank.r)));
  }

  function drawTile(n, x, y, s, lit, home) {
    var sr = Math.floor((n - 1) / N), sc = (n - 1) % N;
    var srcX = (sc * geo.cell + geo.gap / 2) * DPR, srcY = (sr * geo.cell + geo.gap / 2) * DPR, srcS = s * DPR;
    var rad = s * 0.12;
    g.save();
    dropShadow("rgba(0, 0, 0, 0.55)", lit ? 18 : 10, lit ? 6 : 4);
    roundRect(x, y, s, s, rad);
    g.fillStyle = "#0b1f2a"; g.fill();
    g.restore();
    g.save();
    roundRect(x, y, s, s, rad);
    g.clip();
    if (art) g.drawImage(art, srcX, srcY, srcS, srcS, x, y, s, s);
    var shade = g.createLinearGradient(x, y, x, y + s);
    shade.addColorStop(0, "rgba(255, 255, 255, " + (lit ? 0.32 : 0.2) + ")");
    shade.addColorStop(0.35, "rgba(255, 255, 255, 0)");
    shade.addColorStop(1, "rgba(0, 0, 0, 0.35)");
    g.fillStyle = shade; g.fillRect(x, y, s, s);
    g.restore();
    g.save();
    roundRect(x + 0.75, y + 0.75, s - 1.5, s - 1.5, rad);
    g.strokeStyle = home ? "rgba(255, 209, 102, 0.85)" : "rgba(255, 255, 255, 0.28)";
    g.lineWidth = home ? 2 : 1.25;
    g.stroke();
    var fs = s * (N >= 5 ? 0.36 : 0.4);
    g.font = "800 " + fs + "px system-ui, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    glow("rgba(0, 0, 0, 0.85)", 8);
    g.fillStyle = "#ffffff";
    g.fillText(String(n), x + s / 2, y + s / 2 + fs * 0.04);
    g.restore();
  }

  function render(t) {
    if (!solved && startedAt) updateScore();

    g.save();
    dropShadow("rgba(0, 0, 0, 0.6)", 36, 14);
    roundRect(geo.x, geo.y, geo.size, geo.size, geo.size * 0.05);
    var frameGrad = g.createLinearGradient(geo.x, geo.y, geo.x + geo.size, geo.y + geo.size);
    frameGrad.addColorStop(0, "#2b3f52"); frameGrad.addColorStop(0.5, "#16232f"); frameGrad.addColorStop(1, "#0b131b");
    g.fillStyle = frameGrad; g.fill();
    g.restore();
    g.save();
    roundRect(geo.x, geo.y, geo.size, geo.size, geo.size * 0.05);
    g.strokeStyle = "rgba(160, 220, 255, 0.25)"; g.lineWidth = 1.5; g.stroke();
    texture(geo.x, geo.y, geo.size, geo.size, 1);
    var inner = geo.size - geo.pad * 2;
    roundRect(geo.x + geo.pad, geo.y + geo.pad, inner, inner, geo.size * 0.03);
    g.fillStyle = "rgba(0, 0, 0, 0.45)"; g.fill();
    g.restore();

    var s = geo.cell - geo.gap;
    var bc = cellXY(blank.r, blank.c);
    if (!solved) {
      g.save();
      roundRect(bc.x, bc.y, s, s, s * 0.12);
      var pulse = REDUCED ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.4);
      g.strokeStyle = "rgba(70, 224, 194, " + (0.18 + 0.2 * pulse) + ")";
      g.setLineDash([5, 6]); g.lineWidth = 1.5; g.stroke();
      g.restore();
    }

    for (var r = 0; r < N; r++) {
      for (var c = 0; c < N; c++) {
        var n = grid[r][c];
        if (!n) continue;
        var p = cellXY(r, c), a = anim[n];
        if (a) {
          var e = easeOut(progress(a.tw)), from = cellXY(a.fr, a.fc);
          if (e >= 1) delete anim[n];
          p = { x: from.x + (p.x - from.x) * e, y: from.y + (p.y - from.y) * e };
        }
        var home = n === r * N + c + 1;
        drawTile(n, p.x, p.y, s, inLine(r, c), home && !solved);
      }
    }

    if (solved) {
      var sh = REDUCED ? 0.5 : (t * 0.35) % 1.6 - 0.3;
      g.save();
      roundRect(geo.x + geo.pad, geo.y + geo.pad, inner, inner, geo.size * 0.03);
      g.clip();
      var gx = geo.x + geo.size * sh;
      var shine = g.createLinearGradient(gx - geo.size * 0.2, geo.y, gx + geo.size * 0.2, geo.y + geo.size * 0.3);
      shine.addColorStop(0, "rgba(255, 255, 255, 0)"); shine.addColorStop(0.5, "rgba(255, 255, 255, 0.18)"); shine.addColorStop(1, "rgba(255, 255, 255, 0)");
      g.fillStyle = shine; g.fillRect(geo.x, geo.y, geo.size, geo.size);
      g.restore();
      var fs = geo.size * 0.07;
      g.save();
      g.font = "800 " + fs + "px system-ui, sans-serif";
      g.textAlign = "center"; g.textBaseline = "middle";
      var bw = g.measureText("SOLVED").width + fs * 1.4;
      roundRect(W / 2 - bw / 2, geo.y + geo.size - geo.pad - fs * 2.4, bw, fs * 1.6, fs * 0.8);
      g.fillStyle = "rgba(5, 13, 22, 0.75)"; g.fill();
      glow("rgba(70, 224, 194, 0.9)", 16);
      g.fillStyle = "#eefbff";
      g.fillText("SOLVED", W / 2, geo.y + geo.size - geo.pad - fs * 1.6);
      g.restore();
    }
  }

  /* ===== Start and end effects ===== */

  var stageIntro = null, stageEnd = null, stageWasOver = false, stageAccent = "#ffd166";
  function stageIsOver() { return !!(solved); }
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
