/* Violin Practice Tool — static. All practice data lives in localStorage. No server. */
(function () {
  "use strict";

  var LOG_KEY = "vpt-log-v1";
  var PINS_KEY = "vpt-pins-v1";
  var FING_KEY = "vpt-fingerings-v1";
  var TEMPO_KEY = "vpt-tempo-v1";
  var NOTES_KEY = "vpt-notes-v1";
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
  // are scale-book entries (the original 178).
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
  var nav = $("nav");
  nav.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-view]");
    if (!b) return;
    nav.querySelectorAll("button").forEach(function (x) { x.classList.remove("active"); });
    b.classList.add("active");
    document.querySelectorAll(".view").forEach(function (v) { v.classList.remove("active"); });
    $("view-" + b.dataset.view).classList.add("active");
    if (b.dataset.view === "log") renderLog();
    if (b.dataset.view === "piece") renderPiece();
    if (b.dataset.view === "etudes") renderEtudes();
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
    sess = { items: pool.slice(0, count), idx: 0, reps: {}, notes: {} };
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
    $("sess-progress-line").textContent = "Exercise " + (sess.idx + 1) + " of " + sess.items.length;
    $("sess-progress-bar").style.width = (100 * sess.idx / sess.items.length) + "%";
    $("sess-focus").innerHTML =
      "<h3>" + esc(ex.heading) + "</h3>" +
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
    $("sess-prev").disabled = sess.idx === 0;
  }
  function endSession() {
    stopMetro();
    var done = sess.items.map(function (ex) {
      var last = lastEntryFor(ex.id);
      return { ex: ex, entry: last };
    });
    $("session-run").style.display = "none";
    $("session-done").style.display = "block";
    $("sess-progress-bar").style.width = "100%";
    $("session-summary").innerHTML = "<ul>" + done.map(function (d) {
      return "<li>" + esc(d.ex.heading) + " — " +
        (d.entry ? ratingBadge(d.entry.rating) + " " + esc(fmtDate(d.entry.date)) : "skipped") + "</li>";
    }).join("") + "</ul>";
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
    })
    .catch(function () { $("load-error").style.display = "block"; });
})();
