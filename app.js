/* Violin Practice Tool — static. All practice data lives in localStorage. No server. */
(function () {
  "use strict";

  var LOG_KEY = "vpt-log-v1";
  var PINS_KEY = "vpt-pins-v1";
  var FING_KEY = "vpt-fingerings-v1";
  var TEMPO_KEY = "vpt-tempo-v1";
  var NOTES_KEY = "vpt-notes-v1";
  var TODAY_KEY = "vpt-today-v1";
  var SECTIONS = ["Scales", "Arpeggios", "String Crossings", "Mixed"];
  var TECHNIQUES = ["scale", "arpeggio", "double stop", "string crossing", "mixed",
    "shifting", "trill", "bow technique", "other"];
  var TECH_LABELS = {
    "scale": "Scale", "arpeggio": "Arpeggio", "double stop": "Double stop",
    "string crossing": "String crossing", "mixed": "Mixed", "shifting": "Shifting",
    "trill": "Trill", "bow technique": "Bow technique", "other": "Other"
  };
  var RATINGS = ["Rough", "Getting there", "Solid"];

  var DATA = null;          // { exercises: [...], references: [...] }
  var byId = {};
  var log = loadLog();
  var pins = loadPins();
  var fingerings = loadFingerings();
  var tempos = loadTempos();
  var notes = loadNotes();
  var today = loadToday();
  if (!today.piece) today.piece = "allegro-assai";
  if (!today.size) today.size = 9;
  if (!today.mode) today.mode = "matched";
  if (!today.fullTempo || typeof today.fullTempo !== "object") today.fullTempo = {};
  var markMode = {}; // exId -> "sharp" | "flat" | "finger" | null (which mark a tap drops)
  var fingerNum = {}; // exId -> 0..4 (which finger a tap drops in finger mode)

  // ---------- storage ----------
  function loadLog() {
    try { return JSON.parse(localStorage.getItem(LOG_KEY) || "[]"); }
    catch (e) { return []; }
  }
  function saveLog() {
    try { localStorage.setItem(LOG_KEY, JSON.stringify(log)); } catch (e) {}
  }
  // ---------- intonation pins ----------
  // pins: { exId: [{ x, y, type }] }, x/y are % of the sheet image, type "sharp"|"flat"
  function loadPins() {
    try {
      var p = JSON.parse(localStorage.getItem(PINS_KEY) || "{}");
      return p && typeof p === "object" ? p : {};
    } catch (e) { return {}; }
  }
  function savePins() {
    try { localStorage.setItem(PINS_KEY, JSON.stringify(pins)); } catch (e) {}
  }
  // ---------- fingering marks ----------
  // fingerings: { exId: [{ x, y, finger }] }, x/y are % of the sheet image,
  // finger 0 = open string, 1-4 = fingers. Same tap-to-mark idea as pins.
  function loadFingerings() {
    try {
      var f = JSON.parse(localStorage.getItem(FING_KEY) || "{}");
      return f && typeof f === "object" ? f : {};
    } catch (e) { return {}; }
  }
  function saveFingerings() {
    try { localStorage.setItem(FING_KEY, JSON.stringify(fingerings)); } catch (e) {}
  }
  function fingsFor(exId) { return fingerings[exId] || []; }
  function fingCount(exId) { return fingsFor(exId).length; }
  // ---------- tempo tracking ----------
  // tempos: { exId: { current: n|null, target: n|null,
  //   history: [{ date, bpm }] } } — current + history come from logged
  // practice (metronome BPM at rating time); target is set by hand.
  function loadTempos() {
    try {
      var t = JSON.parse(localStorage.getItem(TEMPO_KEY) || "{}");
      return t && typeof t === "object" ? t : {};
    } catch (e) { return {}; }
  }
  function saveTempos() {
    try { localStorage.setItem(TEMPO_KEY, JSON.stringify(tempos)); } catch (e) {}
  }
  function tempoFor(exId) {
    return tempos[exId] || { current: null, target: null, history: [] };
  }
  function recordTempo(exId, bpm) {
    if (!bpm) return;
    var t = tempoFor(exId);
    t.current = bpm;
    t.history = (t.history || []).concat([{ date: new Date().toISOString(), bpm: bpm }]);
    if (t.history.length > 50) t.history = t.history.slice(-50);
    tempos[exId] = t;
    saveTempos();
  }
  // ---------- practice notes ----------
  // notes: { exId: "text" } — persistent notes attached to an exercise,
  // shown wherever the exercise appears (detail, session, card).
  function loadNotes() {
    try {
      var n = JSON.parse(localStorage.getItem(NOTES_KEY) || "{}");
      return n && typeof n === "object" ? n : {};
    } catch (e) { return {}; }
  }
  function saveNotes() {
    try { localStorage.setItem(NOTES_KEY, JSON.stringify(notes)); } catch (e) {}
  }
  // ---------- daily session ("Today") ----------
  // today: { piece, size, mode, fullTempo: {pieceId: bpm},
  //   plan: { date, piece, size, mode, items: [exId], stages: [stage] } }
  // Full tempo is the piece's marked/performance tempo, entered by hand.
  // Graduation requires Solid AT the full tempo — never an intermediate one.
  function loadToday() {
    try {
      var t = JSON.parse(localStorage.getItem(TODAY_KEY) || "{}");
      return t && typeof t === "object" ? t : {};
    } catch (e) { return {}; }
  }
  function saveToday() {
    try { localStorage.setItem(TODAY_KEY, JSON.stringify(today)); } catch (e) {}
  }
  function todayDateStr() { return new Date().toISOString().slice(0, 10); }
  function notesFor(exId) { return notes[exId] || ""; }
  function pinsFor(exId) { return pins[exId] || []; }
  function pinCount(exId) { return pinsFor(exId).length; }
  function pinCounts(exId) {
    var s = 0, f = 0;
    pinsFor(exId).forEach(function (p) { if (p.type === "sharp") s++; else f++; });
    return { sharp: s, flat: f, total: s + f };
  }
  function pinBadge(ex) {
    var c = pinCounts(ex.id);
    if (!c.total) return "";
    return '<span class="badge pins">' + c.total + " pin" + (c.total > 1 ? "s" : "") +
      " (" + c.sharp + "♯ " + c.flat + "♭)</span>";
  }
  function fingBadge(ex) {
    var n = fingCount(ex.id);
    if (!n) return "";
    return '<span class="badge fings">' + n + " fingering" + (n > 1 ? "s" : "") + "</span>";
  }
  function tempoBadge(ex) {
    var t = tempoFor(ex.id);
    if (!t.target) return "";
    var cur = t.current ? t.current : "–";
    return '<span class="badge tempo">♩ ' + cur + " / " + t.target + "</span>";
  }
  function noteLine(ex) {
    var n = notesFor(ex.id);
    if (!n) return "";
    var short = n.length > 90 ? n.slice(0, 90) + "…" : n;
    return '<div class="note-line">✎ ' + esc(short) + "</div>";
  }
  function logEntry(exId, rating, reps, note, tempo) {
    var entry = {
      id: Date.now() + "-" + Math.floor(Math.random() * 1e6),
      ex: exId,
      date: new Date().toISOString(),
      rating: rating || null,
      reps: reps || 0,
      note: note || "",
      tempo: tempo || null
    };
    log.unshift(entry);
    saveLog();
    return entry;
  }
  function lastEntryFor(exId) {
    for (var i = 0; i < log.length; i++) if (log[i].ex === exId) return log[i];
    return null;
  }
  function doneSet() {
    var s = {};
    log.forEach(function (e) { s[e.ex] = true; });
    return s;
  }
  // The scale book and the etudes are separate areas; entries with no `area`
  // are scale-book entries (the original 178, plus the Sarabande Double).
  function bookExercises() { return DATA.exercises.filter(function (e) { return e.area !== "etudes"; }); }
  function etudeExercises() { return DATA.exercises.filter(function (e) { return e.area === "etudes"; }); }
  function etudesList() {
    // 29 etudes in the order they appear in the inventory, with episode + refs.
    var seen = {}, out = [];
    etudeExercises().forEach(function (e) {
      if (seen[e.etude]) return;
      seen[e.etude] = true;
      var refs = DATA.references.filter(function (r) { return r.etude === e.etude; });
      out.push({
        id: e.etude, label: e.pieceLabel, composer: e.pieceLabel.split(" — ")[0],
        episodeUrl: e.episodeUrl, episodeNo: e.episodeNo, episodeFocus: e.episodeFocus,
        order: e.etudeOrder, refs: refs,
        count: etudeExercises().filter(function (x) { return x.etude === e.etude; }).length
      });
    });
    out.sort(function (a, b) { return a.order - b.order; });
    return out;
  }

  // ---------- Today helpers: technique profiles, graduation, tempo rungs ----------
  var SECTION_TECHNIQUE = {
    "Scales": "scale", "Arpeggios": "arpeggio",
    "String Crossings": "string crossing", "Mixed": "mixed"
  };
  // Scale-book exercises carry a section, etudes carry a technique; both
  // reduce to the same technique vocabulary, which is the join key that
  // matches etudes to what a piece demands.
  function exerciseTechnique(e) {
    return e.technique || SECTION_TECHNIQUE[e.section] || "other";
  }
  function pieceExercises(pieceId) {
    return DATA.exercises.filter(function (e) { return e.piece === pieceId; })
      .sort(function (a, b) { return a.sort - b.sort; });
  }
  function pieceLabel(pieceId) {
    var ex = DATA.exercises.find(function (e) { return e.piece === pieceId; });
    return ex ? ex.pieceLabel : pieceId;
  }
  function pieceTechniques(pieceId) {
    var s = {};
    pieceExercises(pieceId).forEach(function (e) { s[exerciseTechnique(e)] = true; });
    return Object.keys(s);
  }
  // Keyword layer: an exercise's heading/note can demand a technique its
  // section label doesn't name — e.g. Ysaÿe's "double-stop chord groups"
  // are filed under Arpeggios but demand double-stop work, and bariolage
  // passages demand string-crossing work. This mirrors the Muse tool's
  // demand profile, which scans titles/notes as well as section tags.
  var DEMAND_KEYWORDS = [
    { re: /double[- ]stops?/i, technique: "double stop" },
    { re: /bariolage/i, technique: "string crossing" }
  ];
  // A piece's demand profile: how many of its exercises demand each
  // technique — its exercises' section counts PLUS keyword hits in each
  // exercise's heading + note text. An exercise can count toward two
  // techniques (an Arpeggios entry titled "double-stop chord groups"
  // counts toward both arpeggio and double stop).
  function pieceDemandProfile(pieceId) {
    var counts = {};
    pieceExercises(pieceId).forEach(function (e) {
      var t = exerciseTechnique(e);
      counts[t] = (counts[t] || 0) + 1;
      var text = (e.heading || "") + " " + (e.note || "");
      DEMAND_KEYWORDS.forEach(function (kw) {
        if (kw.re.test(text)) counts[kw.technique] = (counts[kw.technique] || 0) + 1;
      });
    });
    return counts;
  }
  // Techniques the matched-etude slots should draw from: the demand
  // profile with 'scale' dropped when anything else is present (the Scale
  // stage already covers scales). Rarest demand first, so the routine
  // serves the piece's most distinctive demands before the common ones;
  // ties keep first-appearance order.
  function matchedEtudeTechniques(pieceId) {
    var counts = pieceDemandProfile(pieceId);
    var techs = Object.keys(counts);
    if (techs.length > 1) techs = techs.filter(function (t) { return t !== "scale"; });
    var order = {};
    techs.forEach(function (t, i) { order[t] = i; });
    techs.sort(function (a, b) { return (counts[a] - counts[b]) || (order[a] - order[b]); });
    return techs;
  }
  function fullTempoFor(pieceId) {
    var v = (today.fullTempo || {})[pieceId];
    return (v && v >= 30 && v <= 240) ? v : null;
  }
  function lastRating(exId) {
    var last = lastEntryFor(exId);
    return last ? last.rating : null;
  }
  // Graduated = rated Solid AND current tempo has reached the full tempo of
  // the piece the routine is built around. Until a full tempo is set for
  // that piece, the rating alone decides.
  function isGraduated(ex, refPiece) {
    if (lastRating(ex.id) !== "Solid") return false;
    var ft = fullTempoFor(refPiece || ex.piece);
    if (ft == null) return true;
    var t = tempoFor(ex.id);
    return t.current != null && t.current >= ft;
  }
  // Next tempo rung: roughly current + 10%, capped at the full tempo. With
  // no current tempo yet, start at about 60% of full tempo (nearest 5 BPM).
  function nextRung(ex, refPiece) {
    var ft = fullTempoFor(refPiece || ex.piece);
    if (ft == null) return null;
    var cur = tempoFor(ex.id).current;
    if (cur == null) return Math.max(30, Math.round(ft * 0.6 / 5) * 5);
    return Math.min(ft, Math.ceil(cur * 1.1));
  }

  // ---------- helpers ----------
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  // Sheet music with intonation pins. pinnable=true (Piece Mode, sessions) adds the
  // sharp/flat picker; pins are drawn on the image either way. Pins are positioned
  // in % of the image, so they survive resizing. The .sheet div wraps the img
  // tightly (no padding) so % coordinates line up with the notes.
  function pinHTML(ex) {
    return pinsFor(ex.id).map(function (p, i) {
      var label = p.type === "sharp" ? "Sharp" : "Flat";
      return '<span class="pin ' + p.type + '" style="left:' + p.x + "%;top:" + p.y + '%"' +
        ' data-pin="' + i + '" title="' + label + ' — tap to remove">' +
        (p.type === "sharp" ? "♯" : "♭") + "</span>";
    }).join("");
  }
  function fingHTML(ex) {
    return fingsFor(ex.id).map(function (f, i) {
      return '<span class="fing" style="left:' + f.x + "%;top:" + f.y + '%"' +
        ' data-fing="' + i + '" title="Finger ' + f.finger + ' — tap to remove">' +
        f.finger + "</span>";
    }).join("");
  }
  function markToolbar(ex) {
    var m = markMode[ex.id];
    var fn = fingerNum[ex.id] == null ? 1 : fingerNum[ex.id];
    var hint = "Pick sharp, flat, or finger, then tap a note.";
    if (m === "sharp") hint = "Tap a note to drop a sharp pin. Tap a pin to remove it.";
    if (m === "flat") hint = "Tap a note to drop a flat pin. Tap a pin to remove it.";
    if (m === "finger") hint = "Tap a note to mark finger " + fn + ". Tap a mark to remove it.";
    var nums = "";
    if (m === "finger") {
      nums = '<span class="finger-nums">' + [0, 1, 2, 3, 4].map(function (n) {
        return '<button type="button" class="finger-num' + (n === fn ? " active" : "") +
          '" data-finger-num="' + n + '" data-ex="' + esc(ex.id) + '">' + n + "</button>";
      }).join("") + "</span>";
    }
    return '<div class="pin-bar"><span class="muted">Mark:</span>' +
      '<button type="button" class="pin-toggle sharp' + (m === "sharp" ? " active" : "") +
      '" data-pin-type="sharp" data-ex="' + esc(ex.id) + '">♯ Sharp</button>' +
      '<button type="button" class="pin-toggle flat' + (m === "flat" ? " active" : "") +
      '" data-pin-type="flat" data-ex="' + esc(ex.id) + '">♭ Flat</button>' +
      '<button type="button" class="pin-toggle finger' + (m === "finger" ? " active" : "") +
      '" data-mark-type="finger" data-ex="' + esc(ex.id) + '">Finger</button>' +
      nums +
      '<span class="muted pin-hint">' + hint + "</span></div>";
  }
  function tempoPanel(ex) {
    var t = tempoFor(ex.id);
    var hist = (t.history || []).slice(-3).reverse();
    var pct = (t.target && t.current) ? Math.min(100, Math.round(100 * t.current / t.target)) : 0;
    return '<div class="tempo-box"><span class="tempo-label">Tempo</span>' +
      '<label>Now <input type="number" class="tempo-cur" data-ex="' + esc(ex.id) + '" value="' +
      (t.current == null ? "" : t.current) + '" min="30" max="240" placeholder="—"></label>' +
      '<label>Target <input type="number" class="tempo-tgt" data-ex="' + esc(ex.id) + '" value="' +
      (t.target == null ? "" : t.target) + '" min="30" max="240" placeholder="—"></label>' +
      '<span class="muted">BPM</span>' +
      (t.target ? '<span class="tempo-prog"><span style="width:' + pct + '%"></span></span>' +
        '<span class="muted tempo-pct">' + pct + "%</span>" : "") +
      (hist.length ? '<span class="muted tempo-hist">Recent: ' +
        hist.map(function (h) { return h.bpm + " BPM"; }).join(" · ") + "</span>" : "") +
      "</div>";
  }
  function notesBox(ex) {
    return '<textarea class="pnote" data-pnote-for="' + esc(ex.id) +
      '" placeholder="Practice notes for this exercise — saved with it, shown whenever it comes up…">' +
      esc(notesFor(ex.id)) + "</textarea>";
  }
  function imgTag(ex, pinnable) {
    var inner = '<img src="images/' + esc(ex.image) + '" alt="' + esc(ex.heading) +
      '" loading="lazy" data-full="images/' + esc(ex.image) + '" data-cap="' + esc(ex.heading) + '">';
    var sheet = '<div class="sheet' + (pinnable ? " pinnable" : "") + '" data-ex="' + esc(ex.id) + '">' +
      inner + pinHTML(ex) + fingHTML(ex) + "</div>";
    if (!pinnable) return sheet;
    return '<div class="sheet-wrap">' + markToolbar(ex) + sheet + "</div>";
  }
  function ratingBadge(r) {
    if (!r) return "";
    var cls = r === "Rough" ? "rough" : r === "Solid" ? "solid" : "getting";
    return '<span class="badge ' + cls + '">' + esc(r) + "</span>";
  }
  function fmtDate(iso) {
    var d = new Date(iso);
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " " +
      d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // ---------- nav ----------
  function showView(name) {
    nav.querySelectorAll("button").forEach(function (x) {
      x.classList.toggle("active", x.dataset.view === name);
    });
    document.querySelectorAll(".view").forEach(function (v) { v.classList.remove("active"); });
    $("view-" + name).classList.add("active");
    if (name === "log") renderLog();
    if (name === "piece") renderPiece();
    if (name === "etudes") renderEtudes();
    if (name === "today") renderToday();
  }
  var nav = $("nav");
  nav.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-view]");
    if (!b) return;
    showView(b.dataset.view);
  });

  // ---------- lightbox ----------
  var lightbox = $("lightbox");
  document.addEventListener("click", function (e) {
    // A tap on a pinnable sheet while a pin type is picked drops a pin, not the lightbox.
    var sheet = e.target.closest(".sheet.pinnable");
    if (sheet && markMode[sheet.dataset.ex]) return;
    var img = e.target.closest("img[data-full]");
    if (img) {
      $("lightbox-img").src = img.dataset.full;
      $("lightbox-cap").textContent = img.dataset.cap || "";
      lightbox.classList.add("open");
      return;
    }
    if (e.target === lightbox || e.target.closest(".lightbox")) {
      lightbox.classList.remove("open");
      $("lightbox-img").src = "";
    }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { lightbox.classList.remove("open"); stopMetro(); }
  });

  // ---------- metronome (WebAudio, no assets) ----------
  var Metro = {
    ctx: null, timer: null, bpm: 72, beat: 0, playing: false, used: false,
    tick: function () {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state === "suspended") this.ctx.resume();
      var o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.frequency.value = this.beat === 0 ? 1200 : 800;
      g.gain.setValueAtTime(0.25, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.06);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(); o.stop(this.ctx.currentTime + 0.07);
      this.beat = (this.beat + 1) % 4;
      document.querySelectorAll(".metro .beat").forEach(function (el, i) {
        el.classList.toggle("on", i === Metro.beat);
      });
    },
    start: function () {
      var self = this;
      this.stop();
      this.playing = true; this.used = true; this.beat = 0;
      this.tick();
      this.timer = setInterval(function () { self.tick(); }, 60000 / this.bpm);
      syncMetroButtons();
    },
    stop: function () {
      if (this.timer) clearInterval(this.timer);
      this.timer = null; this.playing = false;
      document.querySelectorAll(".metro .beat").forEach(function (el) { el.classList.remove("on"); });
      syncMetroButtons();
    },
    setBpm: function (bpm) {
      bpm = Math.max(30, Math.min(240, bpm | 0 || 72));
      this.bpm = bpm; this.used = true;
      if (this.playing) this.start();
      document.querySelectorAll(".metro-bpm").forEach(function (el) { el.value = bpm; });
    }
  };
  function stopMetro() { Metro.stop(); }
  function syncMetroButtons() {
    document.querySelectorAll("[data-metro-toggle]").forEach(function (b) {
      b.textContent = Metro.playing ? "Stop metronome" : "Start metronome";
    });
  }
  function metroHTML() {
    return '<span class="metro"><label>BPM</label>' +
      '<input type="number" class="metro-bpm" value="' + Metro.bpm + '" min="30" max="240">' +
      '<button type="button" data-metro-toggle>Start metronome</button>' +
      '<span class="beat"></span><span class="beat"></span><span class="beat"></span><span class="beat"></span></span>';
  }

  // ---------- marks: tap handling ----------
  // Tap a pin or fingering mark to remove it; tap the sheet with a mark type
  // picked to drop one; tap a sharp/flat/finger button to pick (or unpick)
  // the type. Marks persist per exercise in localStorage and re-render in
  // place.
  function rerenderCurrent() {
    renderLibrary();
    renderPiece();
    renderEtudes();
    renderToday();
    if (sess) renderSessionStep();
  }
  document.addEventListener("click", function (e) {
    var pin = e.target.closest(".pin");
    if (pin) {
      var sh = pin.closest(".sheet");
      var list = pinsFor(sh.dataset.ex);
      list.splice(parseInt(pin.dataset.pin, 10), 1);
      if (list.length) pins[sh.dataset.ex] = list; else delete pins[sh.dataset.ex];
      savePins();
      rerenderCurrent();
      return;
    }
    var fg = e.target.closest(".fing");
    if (fg) {
      var sh2 = fg.closest(".sheet");
      var flist = fingsFor(sh2.dataset.ex);
      flist.splice(parseInt(fg.dataset.fing, 10), 1);
      if (flist.length) fingerings[sh2.dataset.ex] = flist; else delete fingerings[sh2.dataset.ex];
      saveFingerings();
      rerenderCurrent();
      return;
    }
    var tog = e.target.closest("[data-pin-type]");
    if (tog) {
      var exId = tog.dataset.ex;
      markMode[exId] = markMode[exId] === tog.dataset.pinType ? null : tog.dataset.pinType;
      rerenderCurrent();
      return;
    }
    var mtog = e.target.closest("[data-mark-type]");
    if (mtog) {
      var exId2 = mtog.dataset.ex;
      markMode[exId2] = markMode[exId2] === "finger" ? null : "finger";
      rerenderCurrent();
      return;
    }
    var fnum = e.target.closest("[data-finger-num]");
    if (fnum) {
      fingerNum[fnum.dataset.ex] = parseInt(fnum.dataset.fingerNum, 10);
      rerenderCurrent();
      return;
    }
    var sheetImg = e.target.closest(".sheet.pinnable img");
    if (sheetImg) {
      var sheet2 = sheetImg.closest(".sheet");
      var mode = markMode[sheet2.dataset.ex];
      if (mode) {
        var r = sheetImg.getBoundingClientRect();
        var x = Math.max(0, Math.min(100, 100 * (e.clientX - r.left) / r.width));
        var y = Math.max(0, Math.min(100, 100 * (e.clientY - r.top) / r.height));
        x = Math.round(x * 10) / 10; y = Math.round(y * 10) / 10;
        if (mode === "finger") {
          var farr = fingsFor(sheet2.dataset.ex);
          var fn = fingerNum[sheet2.dataset.ex] == null ? 1 : fingerNum[sheet2.dataset.ex];
          farr.push({ x: x, y: y, finger: fn });
          fingerings[sheet2.dataset.ex] = farr;
          saveFingerings();
        } else {
          var arr = pinsFor(sheet2.dataset.ex);
          arr.push({ x: x, y: y, type: mode });
          pins[sheet2.dataset.ex] = arr;
          savePins();
        }
        rerenderCurrent();
      }
    }
  });

  // ---------- library ----------
  var libPiece = "all", libSection = "all", libQuery = "", libPinsOnly = false;
  function renderPieceChips() {
    var pieces = [];
    bookExercises().forEach(function (e) {
      if (pieces.indexOf(e.piece) < 0) pieces.push(e.piece);
    });
    var html = '<button class="chip active" data-piece="all">All pieces</button>';
    pieces.forEach(function (p) {
      var label = DATA.exercises.find(function (e) { return e.piece === p; }).pieceLabel;
      html += '<button class="chip" data-piece="' + esc(p) + '">' + esc(label) + "</button>";
    });
    $("piece-chips").innerHTML = html;
    var sh = '<button class="chip active" data-section="all">All sections</button>';
    SECTIONS.forEach(function (s) {
      sh += '<button class="chip" data-section="' + esc(s) + '">' + esc(s) + "</button>";
    });
    $("section-chips").innerHTML = sh;
  }
  function renderLibrary() {
    var done = doneSet();
    var q = libQuery.trim().toLowerCase();
    var list = bookExercises().filter(function (e) {
      if (libPiece !== "all" && e.piece !== libPiece) return false;
      if (libSection !== "all" && e.section !== libSection) return false;
      if (libPinsOnly && pinCount(e.id) === 0) return false;
      if (q) {
        var hay = (e.heading + " " + e.note + " " + e.measure + " " + e.pieceLabel).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    $("lib-count").textContent = "(" + list.length + " of " + bookExercises().length + ")";
    $("lib-empty").style.display = list.length ? "none" : "block";
    $("lib-grid").innerHTML = list.map(function (e) {
      var last = lastEntryFor(e.id);
      var pract = last ? '<div class="last-practiced">' + ratingBadge(last.rating) +
        " Last practiced " + esc(fmtDate(last.date)) + "</div>" : "";
      return '<button class="card" data-open="' + esc(e.id) + '">' +
        imgTag(e) +
        '<span class="card-body"><h4>' + esc(e.heading) + "</h4>" +
        '<p><span class="badge">' + esc(e.section) + "</span>" + esc(e.note) + "</p>" +
        (done[e.id] ? '<span class="badge done">Practiced</span>' : "") + pinBadge(e) + fingBadge(e) + tempoBadge(e) + pract + noteLine(e) +
        "</span></button>";
    }).join("");
  }
  $("lib-search").addEventListener("input", function (e) { libQuery = e.target.value; renderLibrary(); });
  $("lib-pins-only").addEventListener("click", function (e) {
    libPinsOnly = !libPinsOnly;
    e.target.classList.toggle("active", libPinsOnly);
    renderLibrary();
  });
  $("piece-chips").addEventListener("click", function (e) {
    var b = e.target.closest("[data-piece]"); if (!b) return;
    libPiece = b.dataset.piece;
    $("piece-chips").querySelectorAll(".chip").forEach(function (x) { x.classList.toggle("active", x === b); });
    renderLibrary();
  });
  $("section-chips").addEventListener("click", function (e) {
    var b = e.target.closest("[data-section]"); if (!b) return;
    libSection = b.dataset.section;
    $("section-chips").querySelectorAll(".chip").forEach(function (x) { x.classList.toggle("active", x === b); });
    renderLibrary();
  });
  // Clicking a library card opens the big image (handled by lightbox via img[data-full]);
  // the button wrapper would also trigger it, so stop the card button from double-handling:
  $("lib-grid").addEventListener("click", function (e) {
    if (!e.target.closest("img")) {
      var card = e.target.closest(".card");
      if (card) {
        var img = card.querySelector("img");
        if (img) {
          $("lightbox-img").src = img.dataset.full;
          $("lightbox-cap").textContent = img.dataset.cap || "";
          lightbox.classList.add("open");
        }
      }
    }
  });

  // ---------- piece mode ----------
  var pieceSel = "allegro-assai";
  function renderPieceSelect() {
    var pieces = [];
    bookExercises().forEach(function (e) {
      if (pieces.indexOf(e.piece) < 0) pieces.push(e.piece);
    });
    $("piece-select").innerHTML = pieces.map(function (p) {
      var label = DATA.exercises.find(function (e) { return e.piece === p; }).pieceLabel;
      return '<option value="' + esc(p) + '"' + (p === pieceSel ? " selected" : "") + ">" + esc(label) + "</option>";
    }).join("");
  }
  // One exercise in detail (Piece Mode + etude detail share this): sheet
  // music with mark toolbar, tempo panel, practice notes, mark-done buttons.
  function exerciseDetailHTML(e, done, last) {
    return '<div class="piece-item' + (done ? " done" : "") + '">' +
      '<div class="head"><h4>' + esc(e.heading) + "</h4>" +
      (e.techniqueLabel ? '<span class="badge">' + esc(e.techniqueLabel) + "</span>" : "") +
      (done ? '<span class="badge done">Practiced</span>' : "") +
      (last ? ratingBadge(last.rating) : "") + pinBadge(e) + fingBadge(e) + tempoBadge(e) + "</div>" +
      '<p class="muted">' + esc(e.note) + "</p>" +
      imgTag(e, true) +
      tempoPanel(e) +
      notesBox(e) +
      (last ? '<div class="last-practiced">Last practiced ' + esc(fmtDate(last.date)) +
        (last.note ? " — " + esc(last.note) : "") + "</div>" : "") +
      '<div class="rate-row"><span class="muted">Mark done:</span>' +
      RATINGS.map(function (r) {
        return '<button data-log="' + esc(e.id) + '" data-rating="' + esc(r) + '">' + esc(r) + "</button>";
      }).join("") + "</div></div>";
  }
  function renderPiece() {
    var list = bookExercises().filter(function (e) { return e.piece === pieceSel; })
      .sort(function (a, b) { return a.sort - b.sort; });
    var done = doneSet();
    var nDone = list.filter(function (e) { return done[e.id]; }).length;
    $("piece-progress-line").textContent = nDone + " of " + list.length + " practiced";
    $("piece-progress-bar").style.width = (list.length ? (100 * nDone / list.length) : 0) + "%";
    $("piece-list").innerHTML =
      '<div class="controls">' + metroHTML() + '<span class="muted">Work through in measure order — this is learning the piece\'s hard spots in sequence.</span></div>' +
      list.map(function (e) { return exerciseDetailHTML(e, done[e.id], lastEntryFor(e.id)); }).join("");
  }
  $("piece-select").addEventListener("change", function (e) { pieceSel = e.target.value; renderPiece(); });

  // ---------- etudes ----------
  var etudeMode = "etude"; // "etude" | "tech"
  var etudeComposer = "all";
  var etudeSel = "kreutzer2";
  var techSel = "scale";
  function renderEtudes() {
    if (!DATA) return;
    var ets = etudesList();
    var total = etudeExercises().length;
    $("etudes-count").textContent = "(" + ets.length + " etudes, " + total + " exercises)";
    $("etudes-mode").querySelectorAll(".chip").forEach(function (x) {
      x.classList.toggle("active", x.dataset.emode === etudeMode);
    });
    $("etudes-by-etude").style.display = etudeMode === "etude" ? "block" : "none";
    $("etudes-by-tech").style.display = etudeMode === "tech" ? "block" : "none";
    if (etudeMode === "tech") { renderTechGrid(); return; }
    var composers = [];
    ets.forEach(function (et) { if (composers.indexOf(et.composer) < 0) composers.push(et.composer); });
    var ch = '<button class="chip' + (etudeComposer === "all" ? " active" : "") + '" data-composer="all">All composers</button>';
    composers.forEach(function (c) {
      ch += '<button class="chip' + (etudeComposer === c ? " active" : "") + '" data-composer="' + esc(c) + '">' + esc(c) + "</button>";
    });
    $("etude-composer-chips").innerHTML = ch;
    var done = doneSet();
    var list = ets.filter(function (et) { return etudeComposer === "all" || et.composer === etudeComposer; });
    $("etude-list").innerHTML = list.map(function (et) {
      var exs = etudeExercises().filter(function (e) { return e.etude === et.id; });
      var n = exs.filter(function (e) { return done[e.id]; }).length;
      return '<button class="etude-row' + (et.id === etudeSel ? " active" : "") + '" data-etude="' + esc(et.id) + '">' +
        "<b>" + esc(et.label) + "</b>" +
        '<span class="muted">' + n + " / " + exs.length + " practiced</span>" +
        "</button>";
    }).join("");
    renderEtudeDetail();
  }
  function renderEtudeDetail() {
    var ets = etudesList();
    var et = null;
    ets.forEach(function (x) { if (x.id === etudeSel) et = x; });
    if (!et) { et = ets[0]; etudeSel = et.id; }
    var done = doneSet();
    var exs = etudeExercises().filter(function (e) { return e.etude === et.id; })
      .sort(function (a, b) { return a.sort - b.sort; });
    var nDone = exs.filter(function (e) { return done[e.id]; }).length;
    var refs = et.refs;
    $("etude-detail").innerHTML =
      '<div class="etude-head"><h3>' + esc(et.label) + "</h3>" +
      '<p><a href="' + esc(et.episodeUrl) + '" target="_blank" rel="noopener">▶ Art of Etude Ep. ' + et.episodeNo + " — watch on YouTube</a>" +
      (et.episodeFocus ? " · " + esc(et.episodeFocus) : "") + "</p>" +
      '<div class="progress-line">' + nDone + " of " + exs.length + " practiced</div>" +
      '<div class="progress"><div style="width:' + (exs.length ? 100 * nDone / exs.length : 0) + '%"></div></div>' +
      (refs.length ? '<div class="ref-strip">' + refs.map(function (r) {
        return '<img src="images/' + esc(r.image) + '" alt="' + esc(r.heading) + '" loading="lazy" data-full="images/' + esc(r.image) + '" data-cap="' + esc(r.heading) + '">';
      }).join("") + "</div>" +
      '<p class="muted">Full etude score — ' + refs.length + " page" + (refs.length > 1 ? "s" : "") + ". Click a page to view it large, or browse page by page under References.</p>" : "") +
      "</div>" +
      exs.map(function (e) { return exerciseDetailHTML(e, done[e.id], lastEntryFor(e.id)); }).join("");
  }
  function renderTechGrid() {
    var ch = TECHNIQUES.map(function (t) {
      var n = etudeExercises().filter(function (e) { return e.technique === t; }).length;
      if (!n) return "";
      return '<button class="chip' + (techSel === t ? " active" : "") + '" data-tech="' + esc(t) + '">' +
        esc(TECH_LABELS[t]) + " (" + n + ")</button>";
    }).join("");
    $("tech-chips").innerHTML = ch;
    var done = doneSet();
    var list = etudeExercises().filter(function (e) { return e.technique === techSel; })
      .sort(function (a, b) { return (a.etudeOrder - b.etudeOrder) || (a.sort - b.sort); });
    $("tech-empty").style.display = list.length ? "none" : "block";
    $("tech-grid").innerHTML = list.map(function (e) {
      var last = lastEntryFor(e.id);
      var pract = last ? '<div class="last-practiced">' + ratingBadge(last.rating) +
        " Last practiced " + esc(fmtDate(last.date)) + "</div>" : "";
      return '<button class="card" data-open="' + esc(e.id) + '">' +
        imgTag(e) +
        '<span class="card-body"><h4>' + esc(e.heading) + "</h4>" +
        '<p><span class="badge">' + esc(e.techniqueLabel) + "</span>" + esc(e.pieceLabel) + " — " + esc(e.note) + "</p>" +
        (done[e.id] ? '<span class="badge done">Practiced</span>' : "") + pinBadge(e) + fingBadge(e) + tempoBadge(e) + pract + noteLine(e) +
        "</span></button>";
    }).join("");
  }
  $("etudes-mode").addEventListener("click", function (e) {
    var b = e.target.closest("[data-emode]"); if (!b) return;
    etudeMode = b.dataset.emode;
    renderEtudes();
  });
  $("etude-composer-chips").addEventListener("click", function (e) {
    var b = e.target.closest("[data-composer]"); if (!b) return;
    etudeComposer = b.dataset.composer;
    renderEtudes();
  });
  $("etude-list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-etude]"); if (!b) return;
    etudeSel = b.dataset.etude;
    renderEtudes();
    var head = $("etude-detail").querySelector(".etude-head");
    if (head) head.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("tech-chips").addEventListener("click", function (e) {
    var b = e.target.closest("[data-tech]"); if (!b) return;
    techSel = b.dataset.tech;
    renderTechGrid();
  });
  $("tech-grid").addEventListener("click", function (e) {
    if (!e.target.closest("img")) {
      var card = e.target.closest(".card");
      if (card) {
        var img = card.querySelector("img");
        if (img) {
          $("lightbox-img").src = img.dataset.full;
          $("lightbox-cap").textContent = img.dataset.cap || "";
          lightbox.classList.add("open");
        }
      }
    }
  });

  // ---------- daily session ("Today") ----------
  // todayDetailId: exercise open in the Today detail view (null = plan list).
  var todayDetailId = null;
  function planQuotas(size) {
    // The piece itself is always the final item (1); the rest splits
    // scales ~35%, exercises ~25%, matched etudes the remainder.
    var rest = size - 1;
    var scales = Math.max(1, Math.round(rest * 0.35));
    var exs = Math.max(1, Math.round(rest * 0.25));
    var ets = rest - scales - exs;
    if (ets < 1) { ets = 1; exs = Math.max(1, rest - scales - 1); }
    return { scales: scales, exercises: exs, etudes: ets, piece: 1 };
  }
  function stageFor(ex) {
    if (exerciseTechnique(ex) === "scale") return "Scale";
    if (ex.area === "etudes") return "Etude";
    return "Exercise";
  }
  // Very similar scales when the piece runs out of its own: same-key scales
  // from other book pieces first (key parsed from the piece label), then any
  // ungraduated scale. `exclude` is a set of exercise ids already in the plan.
  function similarScales(pieceId, count, exclude) {
    var key = null;
    var m = /in ([A-G](?:-sharp|-flat)?(?: major| minor))/.exec(pieceLabel(pieceId));
    if (m) key = m[1];
    var pool = bookExercises().filter(function (e) {
      return e.section === "Scales" && e.piece !== pieceId && !exclude[e.id] && !isGraduated(e, pieceId);
    });
    pool.sort(function (a, b) {
      var ka = key && pieceLabel(a.piece).indexOf("in " + key) >= 0 ? 0 : 1;
      var kb = key && pieceLabel(b.piece).indexOf("in " + key) >= 0 ? 0 : 1;
      return ka - kb || (a.piece < b.piece ? -1 : a.piece > b.piece ? 1 : a.sort - b.sort);
    });
    return pool.slice(0, count);
  }
  function buildMatchedPlan(pieceId, size) {
    var q = planQuotas(size);
    var pieceExs = pieceExercises(pieceId);
    var ungrad = pieceExs.filter(function (e) { return !isGraduated(e, pieceId); });
    // The piece itself, last: its next ungraduated passage.
    var pieceItem = ungrad[0] || pieceExs[0] || null;
    var items = [], stages = [], inPlan = {};
    function add(ex, stage) { items.push(ex.id); stages.push(stage); inPlan[ex.id] = true; }
    var scales = ungrad.filter(function (e) {
      return exerciseTechnique(e) === "scale" && (!pieceItem || e.id !== pieceItem.id);
    });
    var restEx = ungrad.filter(function (e) {
      return exerciseTechnique(e) !== "scale" && (!pieceItem || e.id !== pieceItem.id);
    });
    var n = Math.min(q.scales, scales.length);
    scales.slice(0, n).forEach(function (e) { add(e, "Scale"); });
    if (n < q.scales) {
      similarScales(pieceId, q.scales - n, inPlan).forEach(function (e) { add(e, "Scale"); });
    }
    restEx.slice(0, q.exercises).forEach(function (e) { add(e, "Exercise"); });
    // Matched etudes: the piece's demand profile is its section counts
    // PLUS keyword hits in exercise headings/notes (see
    // pieceDemandProfile). Spread across different etudes (round-robin,
    // one per etude per round) so the routine doesn't come from a single
    // etude.
    var demand = pieceDemandProfile(pieceId);
    var pool = etudeExercises().filter(function (e) {
      return demand[exerciseTechnique(e)] && !isGraduated(e, pieceId) && !inPlan[e.id];
    });
    var byTech = {};
    pool.forEach(function (e) { (byTech[exerciseTechnique(e)] = byTech[exerciseTechnique(e)] || []).push(e); });
    Object.keys(byTech).forEach(function (t) {
      byTech[t].sort(function (a, b) { return (a.etudeOrder - b.etudeOrder) || (a.sort - b.sort); });
    });
    // Cycle through the matched techniques (rarest demand first) so the
    // routine covers the range of what the piece demands (not just the
    // earliest etudes' first exercises), taking at most one exercise per
    // etude per round to spread across etudes.
    var demandList = matchedEtudeTechniques(pieceId);
    var needEt = q.etudes;
    while (needEt > 0) {
      var usedEtudes = {};
      var added = 0;
      demandList.forEach(function (t) {
        if (needEt <= 0) return;
        var list = (byTech[t] || []).filter(function (e) {
          return !inPlan[e.id] && !usedEtudes[e.etude];
        });
        if (list.length) {
          add(list[0], "Etude");
          usedEtudes[list[0].etude] = true;
          needEt--; added++;
        }
      });
      if (!added) break;
    }
    // Top up short stages from the matched pool, then any ungraduated etude.
    var target = size - 1;
    if (items.length < target) {
      var fill = etudeExercises().filter(function (e) {
        return !inPlan[e.id] && !isGraduated(e, pieceId);
      }).sort(function (a, b) {
        var da = demand[exerciseTechnique(a)] ? 0 : 1, db = demand[exerciseTechnique(b)] ? 0 : 1;
        return da - db || (a.etudeOrder - b.etudeOrder) || (a.sort - b.sort);
      });
      fill.slice(0, target - items.length).forEach(function (e) { add(e, "Etude"); });
    }
    if (pieceItem) add(pieceItem, "Piece");
    return { items: items, stages: stages };
  }
  function buildRandomPlan(pieceId, size) {
    var q = planQuotas(size);
    var pieceExs = pieceExercises(pieceId);
    var ungrad = pieceExs.filter(function (e) { return !isGraduated(e, pieceId); });
    var pieceItem = (ungrad.length ? shuffle(ungrad) : shuffle(pieceExs))[0] || null;
    var items = [], stages = [], inPlan = {};
    function add(ex, stage) { items.push(ex.id); stages.push(stage); inPlan[ex.id] = true; }
    function takeFrom(pool, n, stage) {
      var c = 0;
      for (var i = 0; i < pool.length && c < n; i++) {
        if (!inPlan[pool[i].id]) { add(pool[i], stage); c++; }
      }
      return c;
    }
    // Random mode keeps the same structure but draws at random, and
    // graduated exercises stay in the pool — random sessions are maintenance.
    var scalePool = shuffle(DATA.exercises.filter(function (e) {
      return exerciseTechnique(e) === "scale" && (!pieceItem || e.id !== pieceItem.id);
    }));
    var exPool = shuffle(bookExercises().filter(function (e) {
      return e.section !== "Scales" && (!pieceItem || e.id !== pieceItem.id);
    }));
    var etPool = shuffle(etudeExercises().filter(function (e) {
      return !pieceItem || e.id !== pieceItem.id;
    }));
    takeFrom(scalePool, q.scales, "Scale");
    takeFrom(exPool, q.exercises, "Exercise");
    takeFrom(etPool, q.etudes, "Etude");
    var target = size - 1;
    if (items.length < target) {
      var all = shuffle(DATA.exercises);
      for (var i = 0; i < all.length && items.length < target; i++) {
        if (!inPlan[all[i].id] && (!pieceItem || all[i].id !== pieceItem.id)) add(all[i], stageFor(all[i]));
      }
    }
    if (pieceItem) add(pieceItem, "Piece");
    return { items: items, stages: stages };
  }
  // The day's plan is saved so it survives reloads; it rebuilds when the
  // day, piece, size, or mode changes, or on re-roll.
  function getPlan(force) {
    var pieceId = today.piece || "allegro-assai";
    var size = today.size || 9;
    var mode = today.mode || "matched";
    var stored = today.plan;
    if (!force && stored && stored.date === todayDateStr() && stored.piece === pieceId &&
        stored.size === size && stored.mode === mode && stored.items && stored.items.length) {
      return stored;
    }
    var built = mode === "random" ? buildRandomPlan(pieceId, size) : buildMatchedPlan(pieceId, size);
    today.plan = { date: todayDateStr(), piece: pieceId, size: size, mode: mode,
      items: built.items, stages: built.stages };
    saveToday();
    return today.plan;
  }
  function renderTodaySetup() {
    var book = [], ets = [];
    DATA.exercises.forEach(function (e) {
      var arr = e.area === "etudes" ? ets : book;
      if (arr.indexOf(e.piece) < 0) arr.push(e.piece);
    });
    function opts(list) {
      return list.map(function (p) {
        return '<option value="' + esc(p) + '"' + (p === today.piece ? " selected" : "") + ">" +
          esc(pieceLabel(p)) + "</option>";
      }).join("");
    }
    $("today-piece").innerHTML =
      '<optgroup label="Scale book">' + opts(book) + "</optgroup>" +
      '<optgroup label="Etudes">' + opts(ets) + "</optgroup>";
    var ftInput = $("today-fulltempo");
    if (document.activeElement !== ftInput) {
      var ft = fullTempoFor(today.piece);
      ftInput.value = ft == null ? "" : ft;
    }
    // Full-tempo prompt: until a full tempo is set for the current piece,
    // a Solid rating alone graduates exercises, which defeats the
    // full-tempo guard — so surface a prompt to enter it whenever the
    // piece is switched to one with no full tempo set.
    var tpPrompt = $("today-tempo-prompt");
    if (tpPrompt) {
      if (fullTempoFor(today.piece) == null) {
        tpPrompt.style.display = "block";
        tpPrompt.textContent = "No full tempo set for " + pieceLabel(today.piece) +
          " yet — enter it above (BPM). Until one is set, a Solid rating alone " +
          "graduates exercises, so the routine can't tell whether you're at full tempo.";
      } else {
        tpPrompt.style.display = "none";
        tpPrompt.textContent = "";
      }
    }
    $("today-size").value = String(today.size || 9);
    $("today-mode").querySelectorAll(".chip").forEach(function (x) {
      x.classList.toggle("active", x.dataset.tmode === (today.mode || "matched"));
    });
    $("today-date").textContent = "— " + new Date().toLocaleDateString(undefined,
      { weekday: "long", month: "long", day: "numeric" });
  }
  function renderToday() {
    if (!DATA) return;
    renderTodaySetup();
    var plan = getPlan(false);
    var ft = fullTempoFor(today.piece);
    var rows = plan.items.map(function (id, i) {
      var ex = byId[id];
      if (!ex) return "";
      var stage = plan.stages[i] || stageFor(ex);
      var cur = tempoFor(ex.id).current;
      var grad = isGraduated(ex, today.piece);
      var last = lastEntryFor(ex.id);
      return '<div class="piece-item' + (grad ? " done" : "") + '" data-ex="' + esc(ex.id) + '">' +
        '<div class="head"><h4>' + esc(ex.heading) + "</h4>" +
        '<span class="badge stage">' + esc(stage) + "</span>" +
        (grad ? '<span class="badge solid">Graduated</span>' : "") +
        (last ? ratingBadge(last.rating) : "") + "</div>" +
        imgTag(ex) +
        '<p class="muted">' + esc(ex.pieceLabel) +
        (ex.techniqueLabel ? " · " + esc(ex.techniqueLabel) : "") + " — " + esc(ex.note) + "</p>" +
        '<p class="muted">Tempo now: ' + (cur == null ? "—" : cur + " BPM") +
        (ft ? " · full tempo " + ft + " BPM" : " · no full tempo set for this piece yet") + "</p>" +
        (stage === "Piece"
          ? '<div class="controls"><button type="button" data-goto-ref="' + esc(ex.piece) +
            '">View full score</button></div>'
          : "") +
        "</div>";
    }).join("");
    $("today-plan").innerHTML = rows ||
      '<p class="muted">Nothing in today\'s plan — change the piece or size and re-roll.</p>';
    // Today detail: if an exercise is open and still in the plan, show its
    // full detail (same exerciseDetailHTML as Piece Mode / etude detail) in
    // place of the plan list. Re-rendered here so pins, fingerings, tempo
    // and ratings stay fresh after rerenderCurrent() / logging.
    var detailEx = null;
    if (todayDetailId && plan.items.indexOf(todayDetailId) >= 0) detailEx = byId[todayDetailId];
    if (!detailEx) todayDetailId = null;
    if (detailEx) {
      var done = doneSet();
      $("today-detail").innerHTML =
        '<div class="controls"><button type="button" data-today-back>← Back to today\'s plan</button></div>' +
        exerciseDetailHTML(detailEx, done[detailEx.id], lastEntryFor(detailEx.id));
      $("today-detail").style.display = "block";
      $("today-plan").style.display = "none";
      $("today-start-row").style.display = "none";
    } else {
      $("today-detail").innerHTML = "";
      $("today-detail").style.display = "none";
      $("today-plan").style.display = "block";
      $("today-start-row").style.display = "block";
    }
  }
  function startTodaySession() {
    var plan = getPlan(false);
    var items = plan.items.map(function (id) { return byId[id]; }).filter(Boolean);
    if (!items.length) return;
    todayDetailId = null;
    sess = { items: items, idx: 0, reps: {}, notes: {}, origin: "today",
      stages: plan.stages.slice(), piece: today.piece };
    $("today-setup").style.display = "none";
    $("today-done").style.display = "none";
    $("today-run").style.display = "block";
    renderSessionStep();
  }
  // Tap a plan row to open that exercise's detail. Taps on the sheet image
  // are left to the lightbox; taps on buttons (e.g. "View full score") are
  // left to their own handlers.
  $("today-plan").addEventListener("click", function (e) {
    if (e.target.closest("img") || e.target.closest("button")) return;
    var row = e.target.closest(".piece-item[data-ex]");
    if (!row || !byId[row.dataset.ex]) return;
    todayDetailId = row.dataset.ex;
    renderToday();
    var d = $("today-detail");
    if (d) d.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("today-detail").addEventListener("click", function (e) {
    if (!e.target.closest("[data-today-back]")) return;
    todayDetailId = null;
    renderToday();
  });
  $("today-piece").addEventListener("change", function (e) {
    today.piece = e.target.value;
    saveToday();
    renderToday();
  });
  $("today-size").addEventListener("change", function (e) {
    today.size = parseInt(e.target.value, 10) || 9;
    saveToday();
    renderToday();
  });
  $("today-fulltempo").addEventListener("change", function (e) {
    var v = parseInt(e.target.value, 10);
    if (v >= 30 && v <= 240) today.fullTempo[today.piece] = v;
    else delete today.fullTempo[today.piece];
    saveToday();
    renderToday();
  });
  // Tapping the full-tempo prompt focuses the tempo input.
  $("today-tempo-prompt").addEventListener("click", function () {
    $("today-fulltempo").focus();
  });
  $("today-tempo-prompt").addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("today-fulltempo").focus(); }
  });
  $("today-mode").addEventListener("click", function (e) {
    var b = e.target.closest("[data-tmode]");
    if (!b) return;
    today.mode = b.dataset.tmode;
    saveToday();
    renderToday();
  });
  $("today-reroll").addEventListener("click", function () {
    getPlan(true);
    renderToday();
  });
  $("today-start").addEventListener("click", startTodaySession);
  $("today-again").addEventListener("click", function () {
    $("today-done").style.display = "none";
    $("today-setup").style.display = "block";
    renderToday();
  });
  $("today-quit").addEventListener("click", function () { if (sess) endSession(); });
  $("today-prev").addEventListener("click", function () {
    if (sess && sess.idx > 0) { sess.idx--; renderSessionStep(); }
  });

  // ---------- random session ----------
  var sess = null; // { items: [ex], idx: 0, reps: {}, notes: {} }
  function renderSessionSetup() {
    var pieces = [];
    bookExercises().forEach(function (e) {
      if (pieces.indexOf(e.piece) < 0) pieces.push(e.piece);
    });
    var opts = '<option value="all">Everything (' + DATA.exercises.length + ")</option>";
    pieces.forEach(function (p) {
      var label = DATA.exercises.find(function (e) { return e.piece === p; }).pieceLabel;
      var n = bookExercises().filter(function (e) { return e.piece === p; }).length;
      opts += '<option value="piece:' + esc(p) + '">' + esc(label) + " (" + n + ")</option>";
    });
    SECTIONS.forEach(function (s) {
      var n = bookExercises().filter(function (e) { return e.section === s; }).length;
      opts += '<option value="section:' + esc(s) + '">' + esc(s) + " (" + n + ")</option>";
    });
    opts += '<option value="etudes">Etudes (' + etudeExercises().length + ")</option>";
    etudesList().forEach(function (et) {
      opts += '<option value="etude:' + esc(et.id) + '">' + esc(et.label) + " (" + et.count + ")</option>";
    });
    TECHNIQUES.forEach(function (t) {
      var n = etudeExercises().filter(function (e) { return e.technique === t; }).length;
      if (n) opts += '<option value="tech:' + esc(t) + '">Technique: ' + esc(TECH_LABELS[t]) + " (" + n + ")</option>";
    });
    $("sess-pool").innerHTML = opts;
  }
  function startSession() {
    var poolVal = $("sess-pool").value;
    var pool = DATA.exercises.filter(function (e) {
      if (poolVal === "all") return true;
      if (poolVal.indexOf("piece:") === 0) return e.piece === poolVal.slice(6);
      if (poolVal.indexOf("section:") === 0) return e.section === poolVal.slice(8);
      if (poolVal === "etudes") return e.area === "etudes";
      if (poolVal.indexOf("etude:") === 0) return e.etude === poolVal.slice(6);
      if (poolVal.indexOf("tech:") === 0) return e.technique === poolVal.slice(5);
      return true;
    });
    var count = Math.max(1, Math.min(pool.length, parseInt($("sess-count").value, 10) || 5));
    if ($("sess-order").value === "random") pool = shuffle(pool);
    else pool = pool.slice().sort(function (a, b) {
      if (a.area === "etudes" && b.area === "etudes") {
        return (a.etudeOrder - b.etudeOrder) || (a.sort - b.sort);
      }
      return (a.piece < b.piece ? -1 : a.piece > b.piece ? 1 : a.sort - b.sort);
    });
    sess = { items: pool.slice(0, count), idx: 0, reps: {}, notes: {},
      origin: "random", stages: null, piece: null };
    $("session-setup").style.display = "none";
    $("session-done").style.display = "none";
    $("session-run").style.display = "block";
    renderSessionStep();
  }
  function renderSessionStep() {
    var ex = sess.items[sess.idx];
    var reps = sess.reps[ex.id] || 0;
    // The session note starts from the exercise's persistent practice notes,
    // so what you wrote last time is right there when the exercise comes up.
    var note = sess.notes[ex.id] != null ? sess.notes[ex.id] : notesFor(ex.id);
    var etudeLine = ex.area === "etudes"
      ? '<p class="note">' + esc(ex.pieceLabel) + " · " + esc(ex.techniqueLabel) +
        ' · <a href="' + esc(ex.episodeUrl) + '" target="_blank" rel="noopener">Art of Etude Ep. ' + ex.episodeNo + "</a></p>"
      : "";
    // Today sessions show the stage, the tempo climb toward the piece's full
    // tempo, and the next rung — with one tap to set the metronome to it.
    var stageLine = "";
    if (sess.origin === "today") {
      var stage = (sess.stages && sess.stages[sess.idx]) || stageFor(ex);
      var ft = fullTempoFor(sess.piece);
      var rung = nextRung(ex, sess.piece);
      var cur = tempoFor(ex.id).current;
      stageLine = '<p><span class="badge stage">' + esc(stage) + "</span>" +
        (ft ? '<span class="badge tempo">Full tempo ' + ft + " BPM</span>" : "") +
        (isGraduated(ex, sess.piece) ? '<span class="badge solid">Graduated</span>' : "") + "</p>" +
        (ft
          ? '<p class="note">Tempo now: ' + (cur == null ? "—" : cur + " BPM") + " · full tempo " + ft + " BPM" +
            (rung != null
              ? ' · next rung <b>' + rung + ' BPM</b> <button type="button" data-rung="' + rung +
                '">Set metronome to ' + rung + "</button>"
              : "") + "</p>"
          : '<p class="note">No full tempo set for this piece yet — set it above and the climb shows here.</p>') +
        (stage === "Piece"
          ? '<p><button type="button" data-goto-ref="' + esc(ex.piece) + '">View full score</button></p>'
          : "");
    }
    var els = sess.origin === "today"
      ? { line: "today-progress-line", bar: "today-progress-bar", focus: "today-focus", prev: "today-prev" }
      : { line: "sess-progress-line", bar: "sess-progress-bar", focus: "sess-focus", prev: "sess-prev" };
    $(els.line).textContent = "Exercise " + (sess.idx + 1) + " of " + sess.items.length;
    $(els.bar).style.width = (100 * sess.idx / sess.items.length) + "%";
    $(els.focus).innerHTML =
      "<h3>" + esc(ex.heading) + "</h3>" +
      stageLine +
      '<p class="note">' + esc(ex.note) + "</p>" + etudeLine +
      imgTag(ex, true) +
      tempoPanel(ex) +
      '<div class="controls">' + metroHTML() + "</div>" +
      '<div class="rate-row"><span class="reps">Reps: <b>' + reps + "</b></span>" +
      '<button data-rep="' + esc(ex.id) + '">+ 1 rep</button></div>' +
      '<textarea class="session-note" data-note-for="' + esc(ex.id) + '" placeholder="Notes on this one — saved with the exercise…">' + esc(note) + "</textarea>" +
      '<div class="rate-row"><span class="muted">Rate it to move on:</span>' +
      RATINGS.map(function (r) {
        return '<button data-log="' + esc(ex.id) + '" data-rating="' + esc(r) + '" data-session="1">' + esc(r) + "</button>";
      }).join("") +
      '<span class="spacer"></span><button data-skip="1">Skip</button></div>';
    $(els.prev).disabled = sess.idx === 0;
  }
  function endSession() {
    stopMetro();
    var done = sess.items.map(function (ex) {
      var last = lastEntryFor(ex.id);
      return { ex: ex, entry: last };
    });
    var els = sess.origin === "today"
      ? { run: "today-run", done: "today-done", summary: "today-summary", bar: "today-progress-bar" }
      : { run: "session-run", done: "session-done", summary: "session-summary", bar: "sess-progress-bar" };
    $(els.run).style.display = "none";
    $(els.done).style.display = "block";
    $(els.bar).style.width = "100%";
    if (sess.origin === "today") {
      $(els.summary).innerHTML = "<ul>" + done.map(function (d) {
        var grad = isGraduated(d.ex, sess.piece);
        return "<li>" + esc(d.ex.heading) + " — " +
          (d.entry ? ratingBadge(d.entry.rating) + " " + esc(fmtDate(d.entry.date)) : "skipped") +
          (grad ? ' <span class="badge solid">Graduated</span>' : "") + "</li>";
      }).join("") + "</ul>" +
        '<p class="muted">Graduated = rated Solid at the piece\'s full tempo. Graduated exercises leave the matched routine but still come up in Random mode.</p>';
    } else {
      $(els.summary).innerHTML = "<ul>" + done.map(function (d) {
        return "<li>" + esc(d.ex.heading) + " — " +
          (d.entry ? ratingBadge(d.entry.rating) + " " + esc(fmtDate(d.entry.date)) : "skipped") + "</li>";
      }).join("") + "</ul>";
    }
    sess = null;
  }
  $("sess-start").addEventListener("click", startSession);
  $("sess-again").addEventListener("click", function () {
    $("session-done").style.display = "none";
    $("session-setup").style.display = "block";
  });
  $("sess-quit").addEventListener("click", function () { if (sess) endSession(); });
  $("sess-prev").addEventListener("click", function () {
    if (sess && sess.idx > 0) { sess.idx--; renderSessionStep(); }
  });

  // ---------- logging (delegated: piece mode + session) ----------
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-log]");
    if (b) {
      var exId = b.dataset.log;
      var reps = sess && sess.reps[exId] ? sess.reps[exId] : 0;
      var note = sess && sess.notes[exId] != null ? sess.notes[exId] : notesFor(exId);
      // The metronome BPM at rating time is the tempo you practiced at.
      var tempo = Metro.used ? Metro.bpm : null;
      if (tempo) recordTempo(exId, tempo);
      logEntry(exId, b.dataset.rating, reps, note, tempo);
      if (b.dataset.session && sess) {
        if (sess.idx + 1 < sess.items.length) { sess.idx++; renderSessionStep(); }
        else endSession();
      } else {
        renderPiece();
        renderLibrary();
        renderToday();
      }
      return;
    }
    var rep = e.target.closest("[data-rep]");
    if (rep && sess) {
      sess.reps[rep.dataset.rep] = (sess.reps[rep.dataset.rep] || 0) + 1;
      renderSessionStep();
      return;
    }
    var skip = e.target.closest("[data-skip]");
    if (skip && sess) {
      if (sess.idx + 1 < sess.items.length) { sess.idx++; renderSessionStep(); }
      else endSession();
      return;
    }
    var mt = e.target.closest("[data-metro-toggle]");
    if (mt) {
      if (Metro.playing) Metro.stop(); else Metro.start();
      return;
    }
    var rung = e.target.closest("[data-rung]");
    if (rung) {
      Metro.setBpm(parseInt(rung.dataset.rung, 10));
      return;
    }
    var gr = e.target.closest("[data-goto-ref]");
    if (gr) {
      refPiece = gr.dataset.gotoRef;
      refIdx = 0;
      renderRefSelect();
      renderRef();
      showView("refs");
      return;
    }
  });
  document.addEventListener("input", function (e) {
    var t = e.target.closest("[data-note-for]");
    if (t) {
      // Session notes are also the exercise's persistent practice notes.
      if (sess) sess.notes[t.dataset.noteFor] = t.value;
      notes[t.dataset.noteFor] = t.value;
      saveNotes();
    }
    var pn = e.target.closest("[data-pnote-for]");
    if (pn) {
      if (pn.value) notes[pn.dataset.pnoteFor] = pn.value;
      else delete notes[pn.dataset.pnoteFor];
      saveNotes();
    }
    var bpm = e.target.closest(".metro-bpm");
    if (bpm) Metro.setBpm(parseInt(bpm.value, 10));
  });
  // Tempo panel inputs: save on change (blur/Enter), then refresh the panel.
  document.addEventListener("change", function (e) {
    var tc = e.target.closest(".tempo-cur");
    if (tc) {
      var t1 = tempoFor(tc.dataset.ex);
      var v1 = parseInt(tc.value, 10);
      if (v1 >= 30 && v1 <= 240) { t1.current = v1; tempos[tc.dataset.ex] = t1; saveTempos(); }
      rerenderCurrent();
      return;
    }
    var tt = e.target.closest(".tempo-tgt");
    if (tt) {
      var t2 = tempoFor(tt.dataset.ex);
      var v2 = parseInt(tt.value, 10);
      if (v2 >= 30 && v2 <= 240) { t2.target = v2; tempos[tt.dataset.ex] = t2; saveTempos(); }
      else if (!tt.value) { t2.target = null; tempos[tt.dataset.ex] = t2; saveTempos(); }
      rerenderCurrent();
      return;
    }
  });

  // ---------- log view ----------
  function renderLog() {
    // Intonation to watch: every exercise with pins or fingerings.
    var pinEx = DATA.exercises.filter(function (e) { return pinCount(e.id) > 0 || fingCount(e.id) > 0; });
    $("log-pins").innerHTML = pinEx.length ?
      '<div class="watch-list">' + pinEx.map(function (e) {
        var c = pinCounts(e.id);
        var bits = [];
        if (c.sharp) bits.push(c.sharp + " sharp (♯)");
        if (c.flat) bits.push(c.flat + " flat (♭)");
        if (fingCount(e.id)) bits.push(fingCount(e.id) + " fingering" + (fingCount(e.id) > 1 ? "s" : ""));
        return '<div class="watch-item"><b>' + esc(e.heading) + "</b> — " + bits.join(", ") + "</div>";
      }).join("") + "</div>" :
      '<p class="muted">No intonation pins or fingerings yet — pick sharp, flat, or finger on any exercise and tap the note.</p>';
    var done = doneSet();
    var pieces = [];
    bookExercises().forEach(function (e) {
      if (pieces.indexOf(e.piece) < 0) pieces.push(e.piece);
    });
    var cov = pieces.map(function (p) {
      var list = bookExercises().filter(function (e) { return e.piece === p; });
      var n = list.filter(function (e) { return done[e.id]; }).length;
      var pn = list.reduce(function (t, e) { return t + pinCount(e.id); }, 0);
      var label = list[0].pieceLabel;
      return '<div class="cov"><b>' + esc(label) + "</b>" + n + " / " + list.length + " practiced" +
        (pn ? " · " + pn + " pin" + (pn > 1 ? "s" : "") : "") +
        '<div class="progress"><div style="width:' + (list.length ? 100 * n / list.length : 0) + '%"></div></div></div>';
    }).join("");
    cov += SECTIONS.map(function (s) {
      var list = bookExercises().filter(function (e) { return e.section === s; });
      var n = list.filter(function (e) { return done[e.id]; }).length;
      return '<div class="cov"><b>' + esc(s) + "</b>" + n + " / " + list.length + " practiced" +
        '<div class="progress"><div style="width:' + (list.length ? 100 * n / list.length : 0) + '%"></div></div></div>';
    }).join("");
    cov += etudesList().map(function (et) {
      var list = etudeExercises().filter(function (e) { return e.etude === et.id; });
      var n = list.filter(function (e) { return done[e.id]; }).length;
      return '<div class="cov"><b>' + esc(et.label) + "</b>" + n + " / " + list.length + " practiced" +
        '<div class="progress"><div style="width:' + (list.length ? 100 * n / list.length : 0) + '%"></div></div></div>';
    }).join("");
    cov += TECHNIQUES.map(function (t) {
      var list = etudeExercises().filter(function (e) { return e.technique === t; });
      if (!list.length) return "";
      var n = list.filter(function (e) { return done[e.id]; }).length;
      return '<div class="cov"><b>Technique: ' + esc(TECH_LABELS[t]) + "</b>" + n + " / " + list.length + " practiced" +
        '<div class="progress"><div style="width:' + (list.length ? 100 * n / list.length : 0) + '%"></div></div></div>';
    }).join("");
    $("log-coverage").innerHTML = '<div class="coverage">' + cov + "</div>";
    if (!log.length) {
      $("log-history").innerHTML = '<p class="muted">Nothing logged yet — practice something and rate it, and it shows up here.</p>';
      return;
    }
    $("log-history").innerHTML = "<table><thead><tr><th>When</th><th>Exercise</th><th>Rating</th><th>Reps</th><th>Tempo</th><th>Note</th></tr></thead><tbody>" +
      log.map(function (en) {
        var ex = byId[en.ex];
        return "<tr><td>" + esc(fmtDate(en.date)) + "</td><td>" + esc(ex ? ex.heading : en.ex) +
          "</td><td>" + ratingBadge(en.rating) + "</td><td>" + (en.reps || "") +
          "</td><td>" + (en.tempo ? en.tempo + " BPM" : "") +
          "</td><td>" + esc(en.note || "") + "</td></tr>";
      }).join("") + "</tbody></table>";
  }
  $("log-clear").addEventListener("click", function () {
    if (confirm("Clear the whole practice log? This can't be undone.")) {
      log = []; saveLog(); renderLog(); renderLibrary(); renderPiece();
    }
  });

  // ---------- references ----------
  var refPiece = "allegro-assai", refIdx = 0;
  function refPages() {
    return DATA.references.filter(function (r) { return r.piece === refPiece; });
  }
  function renderRefSelect() {
    var book = [], ets = [];
    DATA.references.forEach(function (r) {
      var arr = r.area === "etudes" ? ets : book;
      if (arr.indexOf(r.piece) < 0) arr.push(r.piece);
    });
    function opts(list) {
      return list.map(function (p) {
        var label = DATA.references.find(function (r) { return r.piece === p; }).pieceLabel;
        return '<option value="' + esc(p) + '"' + (p === refPiece ? " selected" : "") + ">" + esc(label) + "</option>";
      }).join("");
    }
    $("ref-piece").innerHTML =
      '<optgroup label="Scale book">' + opts(book) + "</optgroup>" +
      '<optgroup label="Etudes">' + opts(ets) + "</optgroup>";
  }
  function renderRef() {
    var pages = refPages();
    if (!pages.length) return;
    refIdx = Math.max(0, Math.min(pages.length - 1, refIdx));
    var pg = pages[refIdx];
    $("ref-img").src = "images/" + pg.image;
    $("ref-img").dataset.full = "images/" + pg.image;
    $("ref-img").dataset.cap = pg.heading;
    $("ref-label").textContent = "Page " + (refIdx + 1) + " of " + pages.length;
    $("ref-note").textContent = pg.heading + " — " + pg.note;
    $("ref-prev").disabled = refIdx === 0;
    $("ref-next").disabled = refIdx === pages.length - 1;
  }
  $("ref-piece").addEventListener("change", function (e) { refPiece = e.target.value; refIdx = 0; renderRef(); });
  $("ref-prev").addEventListener("click", function () { if (refIdx > 0) { refIdx--; renderRef(); } });
  $("ref-next").addEventListener("click", function () { if (refIdx < refPages().length - 1) { refIdx++; renderRef(); } });

  // ---------- boot ----------
  fetch("exercises.json")
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then(function (data) {
      DATA = data;
      DATA.exercises.forEach(function (e) { byId[e.id] = e; });
      renderPieceChips();
      renderLibrary();
      renderPieceSelect();
      renderPiece();
      renderSessionSetup();
      renderRefSelect();
      renderRef();
      renderEtudes();
      renderToday();
    })
    .catch(function () { $("load-error").style.display = "block"; });
})();
