/* Peg Solitaire — Manmauji browser edition. Original code, art, and music. */
(function () {
  "use strict";

  var SLUG = "peg-solitaire-web";
  var MUSIC = {
    root: 174.61, tempo: 76, wave: "sine",
    chords: [[0, 4], [4, 3], [9, 3], [5, 4]],
    pattern: [2, -1, 4, -1, 3, -1, 1, -1, 2, -1, 5, 4, -1, 3, -1, -1]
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
        tone(hz(root - 12), t, BEAT * 10, "sine", 0.2, musicBus);
        tone(hz(root), t, BEAT * 15, "sine", 0.05, musicBus);
        tone(hz(root + third), t, BEAT * 15, "sine", 0.045, musicBus);
        tone(hz(root + 7), t, BEAT * 15, "sine", 0.045, musicBus);
      }
      var p = MUSIC.pattern[(pos + (bar % 2 ? 8 : 0)) % 16];
      if (p >= 0) {
        tone(hz(root + tones[p] + 12), t, BEAT * 3, MUSIC.wave, 0.08, musicBus);
        tone(hz(root + tones[p] + 24), t + BEAT * 0.5, BEAT * 2, "sine", 0.015, musicBus);
      }
      if (pos === 4 || pos === 12) hiss(t, 0.08, 0.03, musicBus, 5000);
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
    function clack(t, f, v) { tone(f, t, 0.05, "triangle", v, sfxBus); hiss(t, 0.03, v * 1.4, sfxBus, 3800); }
    var effects = {
      start: function (t) { [0, 7, 12, 19].forEach(function (iv, i) { tone(hz(iv + 12), t + i * 0.07, 0.4, "triangle", 0.09, sfxBus); }); hiss(t, 0.35, 0.05, sfxBus, 1800); },
      finish: function (t) { hiss(t, 0.5, 0.06, sfxBus, 5200); [12, 19, 24].forEach(function (iv, i) { tone(hz(iv + 12), t + 0.04 + i * 0.05, 1.1, "sine", 0.05, sfxBus); }); },
      select: function (t) { clack(t, hz(31), 0.12); },
      move: function (t) { tone(hz(19), t, 0.26, "sine", 0.1, sfxBus, hz(26)); clack(t + 0.27, hz(24), 0.16); },
      capture: function (t) { for (var i = 0; i < 4; i++) clack(t + 0.32 + i * 0.07, hz(34 - i * 2), 0.1 / (i + 1)); },
      undo: function (t) { tone(hz(26), t, 0.22, "sine", 0.1, sfxBus, hz(17)); },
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
      d[i + 3] = Math.random() * 24;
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

  /* ===== Peg Solitaire ===== */

  var GLASS = [
    ["#d9fff0", "#2fd39a", "#05452f"], ["#e2f1ff", "#4f9dff", "#0b2a6b"],
    ["#ffe2ec", "#ff5f8f", "#6b0c2a"], ["#fff3d6", "#ffb63b", "#6b4004"],
    ["#efe2ff", "#a46bff", "#33116b"], ["#e0fbff", "#2cc6e0", "#064a55"]
  ];
  var DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  var TOTAL_HOLES = 33;

  var modeEl = $("mode"), scoreEl = $("score"), undoBtn = $("undo");
  var holes = [], history = [], ring = [], startHole = { r: 3, c: 3 };
  var selected = null, hover = null, cursor = { r: 3, c: 3 }, over = false;
  var jumping = null;
  var geo = { cx: 0, cy: 0, R: 0, cell: 0, hole: 0 };

  function valid(r, c) { return r >= 0 && r < 7 && c >= 0 && c < 7 && (r >= 2 && r <= 4 || c >= 2 && c <= 4); }
  function layout() {
    geo.cx = W / 2; geo.cy = H / 2;
    geo.R = Math.min(W, H) * 0.49;
    geo.cell = (geo.R * 1.56) / 7;
    geo.hole = geo.cell * 0.32;
  }
  function holeXY(r, c) { return { x: geo.cx + (c - 3) * geo.cell, y: geo.cy + (r - 3) * geo.cell }; }
  function ringXY(k) {
    var a = -Math.PI / 2 + (k + 0.5) * (Math.PI * 2 / 32);
    var rr = geo.R * 0.885;
    return { x: geo.cx + Math.cos(a) * rr, y: geo.cy + Math.sin(a) * rr };
  }
  function marbleCount() {
    var n = 0;
    for (var r = 0; r < 7; r++) for (var c = 0; c < 7; c++) if (holes[r][c]) n++;
    return n;
  }
  function jumpsFrom(r, c) {
    var out = [];
    if (!valid(r, c) || !holes[r][c]) return out;
    DIRS.forEach(function (d) {
      var mr = r + d[0], mc = c + d[1], tr = r + d[0] * 2, tc = c + d[1] * 2;
      if (valid(tr, tc) && holes[mr][mc] && !holes[tr][tc]) out.push({ r: tr, c: tc, mr: mr, mc: mc });
    });
    return out;
  }
  function anyMoves() {
    for (var r = 0; r < 7; r++) for (var c = 0; c < 7; c++) if (jumpsFrom(r, c).length) return true;
    return false;
  }

  function bestKey() { return "manmauji:" + SLUG + ":best:" + modeEl.value; }
  function loadBest() {
    try { var b = Number(localStorage.getItem(bestKey())); return b > 0 ? b : 0; } catch (err) { return 0; }
  }
  function saveBest(n) { try { localStorage.setItem(bestKey(), String(n)); } catch (err) { /* ignore */ } }

  function updateScore() {
    var best = loadBest();
    scoreEl.textContent = "Marbles left " + marbleCount() + "  ·  Moves " + history.length + "  ·  Best " + (best ? best + " left" : "—");
    undoBtn.disabled = history.length === 0;
  }

  function restart() {
    clearTimers();
    particles.length = 0;
    holes = []; history = []; ring = []; jumping = null; selected = null; over = false;
    for (var r = 0; r < 7; r++) {
      holes.push([]);
      for (var c = 0; c < 7; c++) {
        holes[r].push(valid(r, c) ? { col: GLASS[Math.floor(Math.random() * GLASS.length)], swirl: Math.random() * Math.PI * 2 } : null);
      }
    }
    if (modeEl.value === "random") {
      var cells = [];
      for (var r2 = 0; r2 < 7; r2++) for (var c2 = 0; c2 < 7; c2++) if (valid(r2, c2)) cells.push({ r: r2, c: c2 });
      startHole = cells[Math.floor(Math.random() * cells.length)];
    } else {
      startHole = { r: 3, c: 3 };
    }
    holes[startHole.r][startHole.c] = null;
    cursor = { r: 3, c: 3 };
    updateScore();
    announce(modeEl.value === "random"
      ? "New game. The empty hole is at row " + (startHole.r + 1) + ", column " + (startHole.c + 1) + ". Pick a marble that can jump."
      : "New game. The centre hole is empty. Pick a marble that can jump into it.");
  }

  function doJump(fr, fc, j) {
    var marble = holes[fr][fc], victim = holes[j.mr][j.mc];
    holes[j.r][j.c] = marble;
    holes[fr][fc] = null;
    holes[j.mr][j.mc] = null;
    var slot = ring.length;
    ring.push(victim);
    history.push({ fr: fr, fc: fc, tr: j.r, tc: j.c, mr: j.mr, mc: j.mc, marble: marble, victim: victim });
    var from = holeXY(fr, fc), mid = holeXY(j.mr, j.mc);
    jumping = { marble: marble, from: from, tr: j.r, tc: j.c, tw: tween(330), victim: victim, vfrom: mid, slot: slot, vtw: tween(520, 260) };
    later(function () { burst(mid.x, mid.y, [victim.col[1], victim.col[0], "#ffffff"], 18, 0.5); }, REDUCED ? 0 : 300);
    selected = null;
    cursor = { r: j.r, c: j.c };
    Sound.play("move");
    Sound.play("capture");
    updateScore();
    checkEnd();
  }

  function rating(n, centre) {
    if (n === 1 && centre) return "Master's finish — one marble, right in the centre!";
    if (n === 1) return "Perfect — only one marble left!";
    if (n === 2) return "Excellent — two marbles left.";
    if (n === 3) return "Very good — three marbles left.";
    if (n <= 5) return "Good — " + n + " marbles left.";
    return n + " marbles left. Keep practising — try Undo to explore other lines.";
  }
  function checkEnd() {
    var n = marbleCount();
    if (anyMoves()) {
      over = false;
      announce("Jumped. " + n + (n === 1 ? " marble" : " marbles") + " left.");
      return;
    }
    over = true;
    var centre = n === 1 && !!holes[3][3];
    var best = loadBest(), record = !best || n < best;
    if (record) saveBest(n);
    updateScore();
    later(function () {
      if (n <= 2) { Sound.play("win"); celebrate(GLASS.map(function (g2) { return g2[1]; }).concat(["#ffffff"])); }
      else Sound.play(n <= 5 ? "win" : "lose");
    }, REDUCED ? 0 : 420);
    announce("No more jumps. " + rating(n, centre) + (record ? " New personal best." : "") + " Press Undo or New game.");
  }

  function undo() {
    var m = history.pop();
    if (!m) { Sound.play("invalid"); announce("Nothing to undo."); return; }
    clearTimers();
    jumping = null;
    holes[m.fr][m.fc] = m.marble;
    holes[m.mr][m.mc] = m.victim;
    holes[m.tr][m.tc] = null;
    ring.pop();
    selected = null; over = false;
    cursor = { r: m.fr, c: m.fc };
    Sound.play("undo");
    updateScore();
    announce("Undid the last jump. " + marbleCount() + " marbles on the board.");
  }

  function select(r, c) {
    if (over) { Sound.play("invalid"); announce("No more jumps are possible. Press Undo or New game."); return; }
    if (selected) {
      var hit = jumpsFrom(selected.r, selected.c).filter(function (j) { return j.r === r && j.c === c; })[0];
      if (hit) { doJump(selected.r, selected.c, hit); return; }
      if (selected.r === r && selected.c === c) { selected = null; Sound.play("select"); announce("Marble put down."); return; }
    }
    if (holes[r][c]) {
      var js = jumpsFrom(r, c);
      if (!js.length) {
        selected = null;
        Sound.play("invalid");
        announce("That marble has no jump. It needs a neighbouring marble with an empty hole straight beyond it.");
        return;
      }
      selected = { r: r, c: c };
      Sound.play("select");
      announce("Marble picked up. " + js.length + (js.length === 1 ? " jump available." : " jumps available — choose a glowing hole."));
      return;
    }
    Sound.play("invalid");
    announce(selected ? "A marble can't jump there. Choose a glowing hole." : "That hole is empty. Pick a marble first.");
  }

  function holeAt(x, y) {
    var c = Math.round((x - geo.cx) / geo.cell) + 3, r = Math.round((y - geo.cy) / geo.cell) + 3;
    if (!valid(r, c)) return null;
    var p = holeXY(r, c);
    if (Math.hypot(x - p.x, y - p.y) > geo.cell * 0.5) return null;
    return { r: r, c: c };
  }
  function onHover(x, y) { hover = holeAt(x, y); }
  function onPress(x, y) { var h = holeAt(x, y); if (h) select(h.r, h.c); }
  function onKey(key) {
    var d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[key];
    if (d) {
      var r = cursor.r + d[0], c = cursor.c + d[1];
      while (r >= 0 && r < 7 && c >= 0 && c < 7 && !valid(r, c)) { r += d[0]; c += d[1]; }
      if (valid(r, c)) { cursor = { r: r, c: c }; Sound.play("select"); }
      return true;
    }
    if (key === "Enter" || key === " ") { select(cursor.r, cursor.c); return true; }
    if (key === "u" || key === "U" || key === "Backspace") { undo(); return true; }
    if (key === "Escape") {
      if (selected) { selected = null; announce("Marble put down."); }
      return true;
    }
    return false;
  }

  function drawMarble(x, y, rad, m, lift) {
    g.save();
    dropShadow("rgba(0, 0, 0, 0.55)", 6 + lift * 14, 3 + lift * 10);
    var body = g.createRadialGradient(x - rad * 0.35, y - rad * 0.4, rad * 0.05, x, y, rad);
    body.addColorStop(0, m.col[0]); body.addColorStop(0.5, m.col[1]); body.addColorStop(1, m.col[2]);
    g.fillStyle = body;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    g.shadowColor = "transparent";
    g.save();
    g.beginPath(); g.arc(x, y, rad * 0.92, 0, Math.PI * 2); g.clip();
    g.globalAlpha = 0.45;
    g.strokeStyle = m.col[0]; g.lineWidth = rad * 0.16;
    g.beginPath();
    g.ellipse(x, y, rad * 0.75, rad * 0.28, m.swirl, 0.3, Math.PI * 1.4);
    g.stroke();
    g.restore();
    g.fillStyle = "rgba(255, 255, 255, 0.85)";
    g.beginPath(); g.ellipse(x - rad * 0.36, y - rad * 0.42, rad * 0.26, rad * 0.15, -0.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(255, 255, 255, 0.25)";
    g.beginPath(); g.arc(x + rad * 0.35, y + rad * 0.45, rad * 0.14, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  function render(t) {
    var R = geo.R, pulse = REDUCED ? 0.5 : 0.5 + 0.5 * Math.sin(t * 3);

    g.save();
    dropShadow("rgba(0, 0, 0, 0.7)", 30, 10);
    var stone = g.createRadialGradient(geo.cx - R * 0.3, geo.cy - R * 0.35, R * 0.1, geo.cx, geo.cy, R);
    stone.addColorStop(0, "#2f7a5c"); stone.addColorStop(0.6, "#145039"); stone.addColorStop(1, "#06261a");
    g.fillStyle = stone;
    g.beginPath(); g.arc(geo.cx, geo.cy, R, 0, Math.PI * 2); g.fill();
    g.restore();

    g.save();
    g.beginPath(); g.arc(geo.cx, geo.cy, R, 0, Math.PI * 2); g.clip();
    g.globalAlpha = 0.12;
    g.strokeStyle = "#d8fff0"; g.lineWidth = 1;
    for (var v = 0; v < 9; v++) {
      g.beginPath();
      var y0 = geo.cy - R + (v + 0.5) * (R * 2 / 9);
      g.moveTo(geo.cx - R, y0);
      g.bezierCurveTo(geo.cx - R * 0.3, y0 - R * 0.25 * Math.sin(v * 1.7), geo.cx + R * 0.3, y0 + R * 0.25 * Math.cos(v * 2.3), geo.cx + R, y0 + R * 0.1);
      g.stroke();
    }
    g.globalAlpha = 1;
    texture(geo.cx - R, geo.cy - R, R * 2, R * 2, 1);
    var sheen = g.createLinearGradient(geo.cx - R, geo.cy - R, geo.cx + R * 0.2, geo.cy + R * 0.2);
    sheen.addColorStop(0, "rgba(255, 255, 255, 0.16)"); sheen.addColorStop(0.5, "rgba(255, 255, 255, 0)");
    g.fillStyle = sheen; g.fillRect(geo.cx - R, geo.cy - R, R * 2, R * 2);
    g.restore();

    g.save();
    g.strokeStyle = "rgba(0, 0, 0, 0.5)"; g.lineWidth = geo.hole * 1.25;
    g.beginPath(); g.arc(geo.cx, geo.cy, R * 0.885, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = "rgba(200, 255, 230, 0.12)"; g.lineWidth = 1.5;
    g.beginPath(); g.arc(geo.cx, geo.cy, R * 0.885 + geo.hole * 0.62, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(geo.cx, geo.cy, R * 0.985, 0, Math.PI * 2);
    g.strokeStyle = "rgba(255, 220, 140, 0.35)"; g.lineWidth = 2; g.stroke();
    g.restore();

    var targets = selected && !over ? jumpsFrom(selected.r, selected.c) : [];
    var hoverJumps = !selected && hover && !over && holes[hover.r][hover.c] ? jumpsFrom(hover.r, hover.c) : [];

    for (var r = 0; r < 7; r++) {
      for (var c = 0; c < 7; c++) {
        if (!valid(r, c)) continue;
        var p = holeXY(r, c);
        g.save();
        var well = g.createRadialGradient(p.x, p.y - geo.hole * 0.3, geo.hole * 0.1, p.x, p.y, geo.hole * 1.1);
        well.addColorStop(0, "#020d08"); well.addColorStop(0.8, "#04170f"); well.addColorStop(1, "rgba(160, 255, 210, 0.25)");
        g.fillStyle = well;
        g.beginPath(); g.arc(p.x, p.y, geo.hole * 1.08, 0, Math.PI * 2); g.fill();
        g.restore();
        var isTarget = targets.some(function (j) { return j.r === r && j.c === c; });
        var isHoverTarget = hoverJumps.some(function (j) { return j.r === r && j.c === c; });
        if (isTarget || isHoverTarget) {
          g.save();
          glow("rgba(120, 255, 200, 0.95)", isTarget ? 16 + pulse * 10 : 8);
          g.strokeStyle = isTarget ? "rgba(140, 255, 210, " + (0.6 + 0.4 * pulse) + ")" : "rgba(140, 255, 210, 0.45)";
          g.lineWidth = isTarget ? 3 : 2;
          g.beginPath(); g.arc(p.x, p.y, geo.hole * 1.25, 0, Math.PI * 2); g.stroke();
          g.restore();
        }
      }
    }

    var jp = jumping ? progress(jumping.tw) : 1, vp = jumping ? progress(jumping.vtw) : 1;
    if (jumping && jp >= 1 && vp >= 1) { jumping = null; }

    for (var r2 = 0; r2 < 7; r2++) {
      for (var c2 = 0; c2 < 7; c2++) {
        var m = valid(r2, c2) && holes[r2][c2];
        if (!m) continue;
        if (jumping && jp < 1 && jumping.tr === r2 && jumping.tc === c2) continue;
        var q = holeXY(r2, c2), isSel = selected && selected.r === r2 && selected.c === c2;
        var lift = isSel ? 0.6 + 0.2 * pulse : (hover && hover.r === r2 && hover.c === c2 && !over ? 0.25 : 0);
        if (isSel) {
          g.save();
          glow("rgba(255, 220, 120, 0.9)", 18);
          g.strokeStyle = "rgba(255, 220, 120, 0.9)"; g.lineWidth = 2.5;
          g.beginPath(); g.arc(q.x, q.y - lift * geo.hole * 0.4, geo.hole * 1.2, 0, Math.PI * 2); g.stroke();
          g.restore();
        }
        drawMarble(q.x, q.y - lift * geo.hole * 0.4, geo.hole * (1 + lift * 0.08), m, lift);
      }
    }

    for (var k = 0; k < ring.length; k++) {
      if (jumping && vp < 1 && k === jumping.slot) continue;
      var rp = ringXY(k);
      drawMarble(rp.x, rp.y, geo.hole * 0.55, ring[k], 0);
    }

    if (jumping) {
      if (vp < 1) {
        var target = ringXY(jumping.slot), started = now() >= jumping.vtw.start, ve = started ? easeInOut(vp) : 0;
        var vx = jumping.vfrom.x + (target.x - jumping.vfrom.x) * ve, vy = jumping.vfrom.y + (target.y - jumping.vfrom.y) * ve;
        drawMarble(vx, vy, geo.hole * (1 - 0.45 * ve), jumping.victim, started ? Math.sin(ve * Math.PI) * 0.4 : 0);
      }
      if (jp < 1) {
        var e = easeOut(jp), to = holeXY(jumping.tr, jumping.tc);
        var x = jumping.from.x + (to.x - jumping.from.x) * e, y = jumping.from.y + (to.y - jumping.from.y) * e;
        var arc = Math.sin(e * Math.PI);
        drawMarble(x, y - arc * geo.cell * 0.55, geo.hole * (1 + arc * 0.25), jumping.marble, arc);
      }
    }

    if (cursorVisible()) {
      var cp = holeXY(cursor.r, cursor.c);
      g.save();
      g.setLineDash([5, 5]);
      g.strokeStyle = "#ffd166"; g.lineWidth = 2.5;
      g.beginPath(); g.arc(cp.x, cp.y, geo.hole * 1.45, 0, Math.PI * 2); g.stroke();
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
  undoBtn.addEventListener("click", undo);
  modeEl.addEventListener("change", restart);

  resize();
  restart();
  requestAnimationFrame(frame);
})();
