/* Breakthrough — Manmauji browser edition. Original code, art, and music. */
(function () {
  "use strict";

  var SLUG = "breakthrough-web";
  var MUSIC = {
    root: 130.81, tempo: 100, wave: "sawtooth",
    chords: [[0, 3], [8, 4], [3, 4], [10, 4]],
    pattern: [0, -1, -1, 2, -1, -1, 3, -1, 2, -1, 1, -1, 0, -1, 4, -1]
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
        tone(hz(root), t, BEAT * 15, "sine", 0.05, musicBus);
        tone(hz(root + third), t, BEAT * 15, "sine", 0.04, musicBus);
        tone(hz(root + 7), t, BEAT * 15, "sine", 0.04, musicBus);
      }
      if (pos === 0 || pos === 3 || pos === 8 || pos === 11) {
        tone(hz(root - 12), t, BEAT * 1.2, "sine", 0.24, musicBus, hz(root - 14));
        hiss(t, 0.09, 0.06, musicBus, 180);
      }
      if (pos === 4 || pos === 12) hiss(t, 0.14, 0.05, musicBus, 1400);
      var p = MUSIC.pattern[(pos + (bar % 2 ? 8 : 0)) % 16];
      if (p >= 0) tone(hz(root + tones[p] + 12), t, BEAT * 1.6, MUSIC.wave, 0.025, musicBus);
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
      select: function (t) { tone(hz(24), t, 0.07, "triangle", 0.12, sfxBus); },
      move: function (t) { hiss(t, 0.16, 0.08, sfxBus, 900); tone(hz(12), t + 0.2, 0.08, "triangle", 0.16, sfxBus); hiss(t + 0.2, 0.04, 0.2, sfxBus, 2500); },
      capture: function (t) { tone(hz(5), t + 0.2, 0.25, "sawtooth", 0.1, sfxBus, hz(-7)); for (var i = 0; i < 6; i++) hiss(t + 0.2 + i * 0.03, 0.06, 0.18, sfxBus, 2000 + i * 700); },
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
      d[i + 3] = Math.random() * 26;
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

  /* ===== Breakthrough ===== */

  /* Board squares hold 0 (empty), 1 (Ivory, moves up) or 2 (Obsidian, moves down). */
  var LOOK = {
    1: { hi: "#fffaf0", mid: "#e9dcc2", lo: "#9c8664", crest: "#d4a640", spark: ["#fff6dc", "#f3d27a", "#ffffff"] },
    2: { hi: "#6f6a86", mid: "#24202f", lo: "#08070c", crest: "#9d7bff", spark: ["#b9a4ff", "#6f6a86", "#ffffff"] }
  };
  var WIN = 100000, DEPTH = 3;
  var FILES = "abcdefgh";

  var modeEl = $("mode"), scoreEl = $("score");
  var board = [], turn = 1, over = false, busy = false, selected = -1, hover = -1, cursor = 51;
  var lastMove = null, moving = null, shatter = null;
  var geo = { x: 0, y: 0, size: 0, cell: 0, frame: 0 };

  function vsComputer() { return modeEl.value === "ai"; }
  function computerTurn() { return vsComputer() && turn === 2 && !over; }
  function sideName(p) { return p === 1 ? "Ivory" : "Obsidian"; }
  function who(p) { return vsComputer() ? (p === 1 ? "You" : "The computer") : sideName(p); }
  function sq(i) { return FILES[i % 8] + (8 - Math.floor(i / 8)); }

  function layout() {
    var s = Math.min(W, H);
    geo.frame = s * 0.055;
    geo.size = s - geo.frame * 2;
    geo.cell = geo.size / 8;
    geo.x = (W - s) / 2 + geo.frame; geo.y = (H - s) / 2 + geo.frame;
  }
  function center(i) { return { x: geo.x + (i % 8 + 0.5) * geo.cell, y: geo.y + (Math.floor(i / 8) + 0.5) * geo.cell }; }

  function genMoves(b, p) {
    var out = [], dr = p === 1 ? -1 : 1, enemy = 3 - p;
    for (var i = 0; i < 64; i++) {
      if (b[i] !== p) continue;
      var r = Math.floor(i / 8), c = i % 8, nr = r + dr;
      if (nr < 0 || nr > 7) continue;
      for (var dc = -1; dc <= 1; dc++) {
        var nc = c + dc;
        if (nc < 0 || nc > 7) continue;
        var j = nr * 8 + nc;
        if (b[j] === 0) out.push({ from: i, to: j, cap: false });
        else if (dc !== 0 && b[j] === enemy) out.push({ from: i, to: j, cap: true });
      }
    }
    return out;
  }
  function reachesGoal(p, to) { return p === 1 ? to < 8 : to >= 56; }
  function count(b, p) { var n = 0; for (var i = 0; i < 64; i++) if (b[i] === p) n++; return n; }

  function evaluate(b, p) {
    var s = 0;
    for (var i = 0; i < 64; i++) {
      var v = b[i];
      if (!v) continue;
      var r = Math.floor(i / 8), adv = v === 1 ? 7 - r : r;
      var val = 100 + adv * adv * 3;
      if (adv === 0) val += 10;
      if (adv === 6) val += 60;
      var c = i % 8, back = v === 1 ? 1 : -1, br = r + back;
      if (br >= 0 && br <= 7) {
        if (c > 0 && b[br * 8 + c - 1] === v) val += 6;
        if (c < 7 && b[br * 8 + c + 1] === v) val += 6;
      }
      s += v === p ? val : -val;
    }
    return s;
  }
  function negamax(b, p, depth, alpha, beta, ply) {
    var moves = genMoves(b, p);
    if (!moves.length) return -WIN + ply;
    for (var k = 0; k < moves.length; k++) if (reachesGoal(p, moves[k].to)) return WIN - ply;
    if (depth === 0) return evaluate(b, p);
    moves.sort(function (a, c) { return (c.cap ? 1 : 0) - (a.cap ? 1 : 0); });
    var best = -Infinity;
    for (var m = 0; m < moves.length; m++) {
      var mv = moves[m], taken = b[mv.to];
      b[mv.to] = p; b[mv.from] = 0;
      var v = count(b, 3 - p) === 0 ? WIN - ply - 1 : -negamax(b, 3 - p, depth - 1, -beta, -alpha, ply + 1);
      b[mv.from] = p; b[mv.to] = taken;
      if (v > best) best = v;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }
  function chooseMove() {
    var b = board.slice(), p = 2, moves = genMoves(b, p), best = null, bestV = -Infinity;
    for (var k = 0; k < moves.length; k++) if (reachesGoal(p, moves[k].to)) return moves[k];
    moves.forEach(function (mv) {
      var taken = b[mv.to];
      b[mv.to] = p; b[mv.from] = 0;
      var v = count(b, 1) === 0 ? WIN : -negamax(b, 1, DEPTH - 1, -Infinity, Infinity, 1);
      b[mv.from] = p; b[mv.to] = taken;
      v += Math.random() * 4;
      if (v > bestV) { bestV = v; best = mv; }
    });
    return best;
  }

  function updateScore() {
    scoreEl.textContent = (vsComputer() ? "You (Ivory) " : "Ivory ") + count(board, 1) + "  ·  " +
      (vsComputer() ? "Computer (Obsidian) " : "Obsidian ") + count(board, 2) + "  pieces";
  }

  function restart() {
    clearTimers();
    particles.length = 0;
    board = [];
    for (var i = 0; i < 64; i++) board.push(i < 16 ? 2 : (i >= 48 ? 1 : 0));
    turn = 1; over = false; busy = false; selected = -1; cursor = 51;
    lastMove = null; moving = null; shatter = null;
    updateScore();
    announce(vsComputer() ? "New game. You play Ivory and move first — pick a piece." : "New game. Ivory moves first.");
  }

  function makeMove(mv) {
    var p = board[mv.from];
    var victim = mv.cap ? board[mv.to] : 0;
    board[mv.to] = p; board[mv.from] = 0;
    lastMove = mv; selected = -1; cursor = mv.to;
    moving = { p: p, from: mv.from, to: mv.to, tw: tween(260) };
    if (victim) {
      shatter = { p: victim, at: mv.to, tw: tween(360, 200) };
      var c = center(mv.to);
      later(function () { burst(c.x, c.y, LOOK[victim].spark, 34, 0.7); }, REDUCED ? 0 : 220);
    }
    Sound.play(victim ? "capture" : "move");
    updateScore();
    var desc = who(p) + " moved " + sq(mv.from) + (victim ? " × " : " → ") + sq(mv.to) + (victim ? ", capturing a piece." : ".");
    var opp = 3 - p;
    if (reachesGoal(p, mv.to) || count(board, opp) === 0 || genMoves(board, opp).length === 0) {
      finish(p, desc, reachesGoal(p, mv.to) ? "broke through to the far row" : (count(board, opp) === 0 ? "captured every enemy piece" : "left the opponent without a legal move"));
      return;
    }
    turn = opp;
    if (computerTurn()) {
      busy = true;
      announce(desc + " The computer is thinking…");
      later(function () { var m = chooseMove(); busy = false; if (m) makeMove(m); }, REDUCED ? 200 : 520);
    } else {
      busy = false;
      announce(desc + (vsComputer() ? " Your move." : " " + sideName(turn) + " to move."));
    }
  }

  function finish(p, desc, how) {
    over = true; busy = false;
    var lost = vsComputer() && p === 2;
    later(function () {
      Sound.play(lost ? "lose" : "win");
      if (!lost) celebrate(LOOK[p].spark.concat(["#7cf3ff"]));
    }, REDUCED ? 0 : 320);
    var res = vsComputer() ? (lost ? "The computer " + how + " and wins." : "You " + how + " — you win!") : sideName(p) + " " + how + " and wins!";
    announce(desc + " " + res + " Press New game to play again.");
  }

  function movesFrom(i) { return genMoves(board, turn).filter(function (m) { return m.from === i; }); }
  function select(i) {
    if (i < 0) return;
    if (over) { Sound.play("invalid"); announce("The game is over. Press New game to play again."); return; }
    if (busy || computerTurn()) { Sound.play("invalid"); announce("Please wait — the computer is moving."); return; }
    if (selected >= 0) {
      var mv = movesFrom(selected).filter(function (m) { return m.to === i; })[0];
      if (mv) { makeMove(mv); return; }
      if (i === selected) { selected = -1; Sound.play("select"); announce("Selection cleared."); return; }
    }
    if (board[i] === turn) {
      var ms = movesFrom(i);
      if (!ms.length) { selected = -1; Sound.play("invalid"); announce("The piece on " + sq(i) + " is blocked. Pick another piece."); return; }
      selected = i;
      Sound.play("select");
      announce("Selected " + sq(i) + ". Choose a marked square: straight or diagonal forward, capturing only diagonally.");
      return;
    }
    Sound.play("invalid");
    if (selected >= 0) announce("That isn't a legal move. Pieces move one square forward and capture only diagonally.");
    else if (board[i]) announce("That piece belongs to your opponent. Pick one of your " + sideName(turn) + " pieces.");
    else announce("Pick one of your " + sideName(turn) + " pieces first.");
  }

  function squareAt(x, y) {
    var c = Math.floor((x - geo.x) / geo.cell), r = Math.floor((y - geo.y) / geo.cell);
    if (r < 0 || c < 0 || r > 7 || c > 7) return -1;
    return r * 8 + c;
  }
  function onHover(x, y) { hover = squareAt(x, y); }
  function onPress(x, y) { select(squareAt(x, y)); }
  function onKey(key) {
    var d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[key];
    if (d) {
      var r = clamp(Math.floor(cursor / 8) + d[0], 0, 7), c = clamp(cursor % 8 + d[1], 0, 7);
      cursor = r * 8 + c;
      Sound.play("select");
      return true;
    }
    if (key === "Enter" || key === " ") { select(cursor); return true; }
    if (key === "Escape") { if (selected >= 0) { selected = -1; announce("Selection cleared."); } return true; }
    return false;
  }

  function drawPiece(x, y, p, scale, alpha, lift) {
    var L = LOOK[p], rad = geo.cell * 0.36 * scale;
    g.save();
    g.globalAlpha = alpha;
    dropShadow("rgba(0, 0, 0, 0.6)", 6 + lift * 14, 3 + lift * 8);
    var base = g.createRadialGradient(x - rad * 0.3, y - rad * 0.4, rad * 0.1, x, y, rad);
    base.addColorStop(0, L.hi); base.addColorStop(0.6, L.mid); base.addColorStop(1, L.lo);
    g.fillStyle = base;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    g.shadowColor = "transparent";
    g.strokeStyle = "rgba(0, 0, 0, 0.35)"; g.lineWidth = rad * 0.08;
    g.beginPath(); g.arc(x, y, rad * 0.74, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = p === 1 ? "rgba(255, 255, 255, 0.6)" : "rgba(180, 160, 255, 0.35)"; g.lineWidth = rad * 0.04;
    g.beginPath(); g.arc(x, y, rad * 0.8, Math.PI * 1.05, Math.PI * 1.7); g.stroke();
    var dir = p === 1 ? -1 : 1;
    g.fillStyle = L.crest;
    glow(L.crest, 6);
    g.beginPath();
    g.moveTo(x, y + dir * rad * 0.48);
    g.lineTo(x + rad * 0.34, y - dir * rad * 0.06);
    g.lineTo(x + rad * 0.14, y - dir * rad * 0.06);
    g.lineTo(x + rad * 0.14, y - dir * rad * 0.36);
    g.lineTo(x - rad * 0.14, y - dir * rad * 0.36);
    g.lineTo(x - rad * 0.14, y - dir * rad * 0.06);
    g.lineTo(x - rad * 0.34, y - dir * rad * 0.06);
    g.closePath(); g.fill();
    g.shadowColor = "transparent";
    g.fillStyle = "rgba(255, 255, 255, " + (p === 1 ? 0.7 : 0.35) + ")";
    g.beginPath(); g.ellipse(x - rad * 0.35, y - rad * 0.45, rad * 0.25, rad * 0.12, -0.6, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  function render(t) {
    var pulse = REDUCED ? 0.5 : 0.5 + 0.5 * Math.sin(t * 3);
    var ox = geo.x - geo.frame, oy = geo.y - geo.frame, os = geo.size + geo.frame * 2;

    g.save();
    roundRect(ox, oy, os, os, 18);
    var fr = g.createLinearGradient(ox, oy, ox + os, oy + os);
    fr.addColorStop(0, "#3a2816"); fr.addColorStop(0.5, "#24180c"); fr.addColorStop(1, "#140c05");
    g.fillStyle = fr; g.fill();
    g.clip();
    texture(ox, oy, os, os, 1);
    g.restore();

    g.save();
    g.fillStyle = "rgba(240, 220, 180, 0.55)";
    g.font = "600 " + Math.max(9, geo.frame * 0.42) + "px system-ui, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    for (var f = 0; f < 8; f++) {
      g.fillText(FILES[f], geo.x + (f + 0.5) * geo.cell, geo.y + geo.size + geo.frame * 0.5);
      g.fillText(String(8 - f), geo.x - geo.frame * 0.5, geo.y + (f + 0.5) * geo.cell);
    }
    g.restore();

    for (var i = 0; i < 64; i++) {
      var r = Math.floor(i / 8), c = i % 8, x = geo.x + c * geo.cell, y = geo.y + r * geo.cell;
      var light = (r + c) % 2 === 0;
      var sg = g.createLinearGradient(x, y, x + geo.cell, y + geo.cell);
      if (light) { sg.addColorStop(0, "#e3cfa6"); sg.addColorStop(1, "#c4a979"); }
      else { sg.addColorStop(0, "#7a5a3a"); sg.addColorStop(1, "#5b4029"); }
      g.fillStyle = sg;
      g.fillRect(x, y, geo.cell + 0.5, geo.cell + 0.5);
      if (lastMove && (i === lastMove.from || i === lastMove.to)) {
        g.fillStyle = "rgba(124, 243, 255, 0.22)";
        g.fillRect(x, y, geo.cell, geo.cell);
      }
    }
    texture(geo.x, geo.y, geo.size, geo.size, 0.9);
    g.save();
    g.fillStyle = "rgba(212, 166, 64, 0.12)"; g.fillRect(geo.x, geo.y, geo.size, geo.cell);
    g.fillStyle = "rgba(157, 123, 255, 0.12)"; g.fillRect(geo.x, geo.y + geo.size - geo.cell, geo.size, geo.cell);
    g.strokeStyle = "rgba(0, 0, 0, 0.5)"; g.lineWidth = 2;
    g.strokeRect(geo.x, geo.y, geo.size, geo.size);
    g.restore();

    var canPlay = !over && !busy && !computerTurn();
    var shown = selected >= 0 ? selected : (canPlay && hover >= 0 && board[hover] === turn ? hover : -1);
    if (canPlay && shown >= 0) {
      movesFrom(shown).forEach(function (m) {
        var q = center(m.to);
        g.save();
        if (m.cap) {
          glow("rgba(255, 90, 90, 0.9)", 10);
          g.strokeStyle = "rgba(255, 110, 110, " + (selected >= 0 ? 0.6 + 0.4 * pulse : 0.45) + ")";
          g.lineWidth = 3;
          g.beginPath(); g.arc(q.x, q.y, geo.cell * 0.43, 0, Math.PI * 2); g.stroke();
        } else {
          glow("rgba(124, 243, 255, 0.9)", 8);
          g.fillStyle = "rgba(124, 243, 255, " + (selected >= 0 ? 0.55 + 0.3 * pulse : 0.35) + ")";
          g.beginPath(); g.arc(q.x, q.y, geo.cell * 0.12, 0, Math.PI * 2); g.fill();
        }
        g.restore();
      });
    }

    var mp = moving ? progress(moving.tw) : 1;
    if (moving && mp >= 1) moving = null;
    for (var k = 0; k < 64; k++) {
      if (!board[k]) continue;
      if (moving && moving.to === k) continue;
      var cc = center(k), isSel = k === selected;
      if (isSel) {
        g.save();
        glow("rgba(255, 209, 102, 0.95)", 16);
        g.strokeStyle = "rgba(255, 209, 102, 0.95)"; g.lineWidth = 3;
        g.beginPath(); g.arc(cc.x, cc.y - geo.cell * 0.05, geo.cell * 0.42, 0, Math.PI * 2); g.stroke();
        g.restore();
      }
      var lift = isSel ? 0.6 : (canPlay && k === hover && board[k] === turn ? 0.25 : 0);
      drawPiece(cc.x, cc.y - lift * geo.cell * 0.08, board[k], 1 + lift * 0.05, 1, lift);
    }

    if (shatter) {
      var sp = progress(shatter.tw);
      if (sp >= 1) shatter = null;
      else {
        var sc = center(shatter.at), started = now() >= shatter.tw.start, se = started ? easeOut(sp) : 0;
        drawPiece(sc.x, sc.y, shatter.p, 1 + se * 0.4, 1 - se, 0);
      }
    }
    if (moving) {
      var e = easeInOut(mp), a = center(moving.from), b = center(moving.to);
      var arc = Math.sin(e * Math.PI);
      drawPiece(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e - arc * geo.cell * 0.18, moving.p, 1 + arc * 0.08, 1, arc);
    }

    if (cursorVisible()) {
      var cr = Math.floor(cursor / 8), cl = cursor % 8;
      g.save();
      g.strokeStyle = "#7cf3ff"; g.lineWidth = 3; g.setLineDash([6, 5]);
      g.strokeRect(geo.x + cl * geo.cell + 3, geo.y + cr * geo.cell + 3, geo.cell - 6, geo.cell - 6);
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
