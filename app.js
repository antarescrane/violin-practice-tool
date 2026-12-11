/* Violin Practice Tool — static. All practice data lives in localStorage. No server. */
(function () {
  "use strict";

  var LOG_KEY = "vpt-log-v1";
  var PINS_KEY = "vpt-pins-v1";
  var SECTIONS = ["Scales", "Arpeggios", "String Crossings", "Mixed"];
  var RATINGS = ["Rough", "Getting there", "Solid"];

  var DATA = null;          // { exercises: [...], references: [...] }
  var byId = {};
  var log = loadLog();
  var pins = loadPins();
  var pinMode = {}; // exId -> "sharp" | "flat" | null (which pin type a tap drops)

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
  function logEntry(exId, rating, reps, note) {
    var entry = {
      id: Date.now() + "-" + Math.floor(Math.random() * 1e6),
      ex: exId,
      date: new Date().toISOString(),
      rating: rating || null,
      reps: reps || 0,
      note: note || ""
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
  function pinToolbar(ex) {
    var m = pinMode[ex.id];
    return '<div class="pin-bar"><span class="muted">Mark intonation:</span>' +
      '<button type="button" class="pin-toggle sharp' + (m === "sharp" ? " active" : "") +
      '" data-pin-type="sharp" data-ex="' + esc(ex.id) + '">♯ Sharp</button>' +
      '<button type="button" class="pin-toggle flat' + (m === "flat" ? " active" : "") +
      '" data-pin-type="flat" data-ex="' + esc(ex.id) + '">♭ Flat</button>' +
      '<span class="muted pin-hint">' +
      (m ? "Tap a note to drop a " + m + " pin. Tap a pin to remove it." : "Pick sharp or flat, then tap a note.") +
      "</span></div>";
  }
  function imgTag(ex, pinnable) {
    var inner = '<img src="images/' + esc(ex.image) + '" alt="' + esc(ex.heading) +
      '" loading="lazy" data-full="images/' + esc(ex.image) + '" data-cap="' + esc(ex.heading) + '">';
    var sheet = '<div class="sheet' + (pinnable ? " pinnable" : "") + '" data-ex="' + esc(ex.id) + '">' +
      inner + pinHTML(ex) + "</div>";
    if (!pinnable) return sheet;
    return '<div class="sheet-wrap">' + pinToolbar(ex) + sheet + "</div>";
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
  });

  // ---------- lightbox ----------
  var lightbox = $("lightbox");
  document.addEventListener("click", function (e) {
    // A tap on a pinnable sheet while a pin type is picked drops a pin, not the lightbox.
    var sheet = e.target.closest(".sheet.pinnable");
    if (sheet && pinMode[sheet.dataset.ex]) return;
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
    ctx: null, timer: null, bpm: 72, beat: 0, playing: false,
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
      this.playing = true; this.beat = 0;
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
      this.bpm = bpm;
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

  // ---------- intonation pins: tap handling ----------
  // Tap a pin to remove it; tap the sheet with a type picked to drop a pin;
  // tap a sharp/flat button to pick (or unpick) the type. Pins persist per
  // exercise in localStorage and re-render in place.
  function rerenderCurrent() {
    renderLibrary();
    renderPiece();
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
    var tog = e.target.closest("[data-pin-type]");
    if (tog) {
      var exId = tog.dataset.ex;
      pinMode[exId] = pinMode[exId] === tog.dataset.pinType ? null : tog.dataset.pinType;
      rerenderCurrent();
      return;
    }
    var sheetImg = e.target.closest(".sheet.pinnable img");
    if (sheetImg) {
      var sheet2 = sheetImg.closest(".sheet");
      var mode = pinMode[sheet2.dataset.ex];
      if (mode) {
        var r = sheetImg.getBoundingClientRect();
        var x = Math.max(0, Math.min(100, 100 * (e.clientX - r.left) / r.width));
        var y = Math.max(0, Math.min(100, 100 * (e.clientY - r.top) / r.height));
        var arr = pinsFor(sheet2.dataset.ex);
        arr.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, type: mode });
        pins[sheet2.dataset.ex] = arr;
        savePins();
        rerenderCurrent();
      }
    }
  });

  // ---------- library ----------
  var libPiece = "all", libSection = "all", libQuery = "", libPinsOnly = false;
  function renderPieceChips() {
    var pieces = [];
    DATA.exercises.forEach(function (e) {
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
    var list = DATA.exercises.filter(function (e) {
      if (libPiece !== "all" && e.piece !== libPiece) return false;
      if (libSection !== "all" && e.section !== libSection) return false;
      if (libPinsOnly && pinCount(e.id) === 0) return false;
      if (q) {
        var hay = (e.heading + " " + e.note + " " + e.measure + " " + e.pieceLabel).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    $("lib-count").textContent = "(" + list.length + " of " + DATA.exercises.length + ")";
    $("lib-empty").style.display = list.length ? "none" : "block";
    $("lib-grid").innerHTML = list.map(function (e) {
      var last = lastEntryFor(e.id);
      var pract = last ? '<div class="last-practiced">' + ratingBadge(last.rating) +
        " Last practiced " + esc(fmtDate(last.date)) + "</div>" : "";
      return '<button class="card" data-open="' + esc(e.id) + '">' +
        imgTag(e) +
        '<span class="card-body"><h4>' + esc(e.heading) + "</h4>" +
        '<p><span class="badge">' + esc(e.section) + "</span>" + esc(e.note) + "</p>" +
        (done[e.id] ? '<span class="badge done">Practiced</span>' : "") + pinBadge(e) + pract +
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
    DATA.exercises.forEach(function (e) {
      if (pieces.indexOf(e.piece) < 0) pieces.push(e.piece);
    });
    $("piece-select").innerHTML = pieces.map(function (p) {
      var label = DATA.exercises.find(function (e) { return e.piece === p; }).pieceLabel;
      return '<option value="' + esc(p) + '"' + (p === pieceSel ? " selected" : "") + ">" + esc(label) + "</option>";
    }).join("");
  }
  function renderPiece() {
    var list = DATA.exercises.filter(function (e) { return e.piece === pieceSel; })
      .sort(function (a, b) { return a.sort - b.sort; });
    var done = doneSet();
    var nDone = list.filter(function (e) { return done[e.id]; }).length;
    $("piece-progress-line").textContent = nDone + " of " + list.length + " practiced";
    $("piece-progress-bar").style.width = (list.length ? (100 * nDone / list.length) : 0) + "%";
    $("piece-list").innerHTML =
      '<div class="controls">' + metroHTML() + '<span class="muted">Work through in measure order — this is learning the piece\'s hard spots in sequence.</span></div>' +
      list.map(function (e) {
        var last = lastEntryFor(e.id);
        return '<div class="piece-item' + (done[e.id] ? " done" : "") + '">' +
          '<div class="head"><h4>' + esc(e.heading) + "</h4>" +
          (done[e.id] ? '<span class="badge done">Practiced</span>' : "") +
          (last ? ratingBadge(last.rating) : "") + pinBadge(e) + "</div>" +
          '<p class="muted">' + esc(e.note) + "</p>" +
          imgTag(e, true) +
          (last ? '<div class="last-practiced">Last practiced ' + esc(fmtDate(last.date)) +
            (last.note ? " — " + esc(last.note) : "") + "</div>" : "") +
          '<div class="rate-row"><span class="muted">Mark done:</span>' +
          RATINGS.map(function (r) {
            return '<button data-log="' + esc(e.id) + '" data-rating="' + esc(r) + '">' + esc(r) + "</button>";
          }).join("") + "</div></div>";
      }).join("");
  }
  $("piece-select").addEventListener("change", function (e) { pieceSel = e.target.value; renderPiece(); });

  // ---------- random session ----------
  var sess = null; // { items: [ex], idx: 0, reps: {}, notes: {} }
  function renderSessionSetup() {
    var pieces = [];
    DATA.exercises.forEach(function (e) {
      if (pieces.indexOf(e.piece) < 0) pieces.push(e.piece);
    });
    var opts = '<option value="all">Everything (178)</option>';
    pieces.forEach(function (p) {
      var label = DATA.exercises.find(function (e) { return e.piece === p; }).pieceLabel;
      var n = DATA.exercises.filter(function (e) { return e.piece === p; }).length;
      opts += '<option value="piece:' + esc(p) + '">' + esc(label) + " (" + n + ")</option>";
    });
    SECTIONS.forEach(function (s) {
      var n = DATA.exercises.filter(function (e) { return e.section === s; }).length;
      opts += '<option value="section:' + esc(s) + '">' + esc(s) + " (" + n + ")</option>";
    });
    $("sess-pool").innerHTML = opts;
  }
  function startSession() {
    var poolVal = $("sess-pool").value;
    var pool = DATA.exercises.filter(function (e) {
      if (poolVal === "all") return true;
      if (poolVal.indexOf("piece:") === 0) return e.piece === poolVal.slice(6);
      if (poolVal.indexOf("section:") === 0) return e.section === poolVal.slice(8);
      return true;
    });
    var count = Math.max(1, Math.min(pool.length, parseInt($("sess-count").value, 10) || 5));
    if ($("sess-order").value === "random") pool = shuffle(pool);
    else pool = pool.slice().sort(function (a, b) { return (a.piece < b.piece ? -1 : a.piece > b.piece ? 1 : a.sort - b.sort); });
    sess = { items: pool.slice(0, count), idx: 0, reps: {}, notes: {} };
    $("session-setup").style.display = "none";
    $("session-done").style.display = "none";
    $("session-run").style.display = "block";
    renderSessionStep();
  }
  function renderSessionStep() {
    var ex = sess.items[sess.idx];
    var reps = sess.reps[ex.id] || 0;
    var note = sess.notes[ex.id] || "";
    $("sess-progress-line").textContent = "Exercise " + (sess.idx + 1) + " of " + sess.items.length;
    $("sess-progress-bar").style.width = (100 * sess.idx / sess.items.length) + "%";
    $("sess-focus").innerHTML =
      "<h3>" + esc(ex.heading) + "</h3>" +
      '<p class="note">' + esc(ex.note) + '</p>' +
      imgTag(ex, true) +
      '<div class="controls">' + metroHTML() + "</div>" +
      '<div class="rate-row"><span class="reps">Reps: <b>' + reps + "</b></span>" +
      '<button data-rep="' + esc(ex.id) + '">+ 1 rep</button></div>' +
      '<textarea class="session-note" data-note-for="' + esc(ex.id) + '" placeholder="Notes on this one (optional)…">' + esc(note) + "</textarea>" +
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
      var note = sess && sess.notes[exId] ? sess.notes[exId] : "";
      logEntry(exId, b.dataset.rating, reps, note);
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
    if (t && sess) sess.notes[t.dataset.noteFor] = t.value;
    var bpm = e.target.closest(".metro-bpm");
    if (bpm) Metro.setBpm(parseInt(bpm.value, 10));
  });

  // ---------- log view ----------
  function renderLog() {
    // Intonation to watch: every exercise with pins, sharp/flat counts.
    var pinEx = DATA.exercises.filter(function (e) { return pinCount(e.id) > 0; });
    $("log-pins").innerHTML = pinEx.length ?
      '<div class="watch-list">' + pinEx.map(function (e) {
        var c = pinCounts(e.id);
        return '<div class="watch-item"><b>' + esc(e.heading) + "</b> — " +
          c.sharp + " sharp (♯), " + c.flat + " flat (♭)</div>";
      }).join("") + "</div>" :
      '<p class="muted">No intonation pins yet — pick sharp or flat on any exercise and tap the note.</p>';
    var done = doneSet();
    var pieces = [];
    DATA.exercises.forEach(function (e) {
      if (pieces.indexOf(e.piece) < 0) pieces.push(e.piece);
    });
    var cov = pieces.map(function (p) {
      var list = DATA.exercises.filter(function (e) { return e.piece === p; });
      var n = list.filter(function (e) { return done[e.id]; }).length;
      var pn = list.reduce(function (t, e) { return t + pinCount(e.id); }, 0);
      var label = list[0].pieceLabel;
      return '<div class="cov"><b>' + esc(label) + "</b>" + n + " / " + list.length + " practiced" +
        (pn ? " · " + pn + " pin" + (pn > 1 ? "s" : "") : "") +
        '<div class="progress"><div style="width:' + (list.length ? 100 * n / list.length : 0) + '%"></div></div></div>';
    }).join("");
    cov += SECTIONS.map(function (s) {
      var list = DATA.exercises.filter(function (e) { return e.section === s; });
      var n = list.filter(function (e) { return done[e.id]; }).length;
      return '<div class="cov"><b>' + esc(s) + "</b>" + n + " / " + list.length + " practiced" +
        '<div class="progress"><div style="width:' + (list.length ? 100 * n / list.length : 0) + '%"></div></div></div>';
    }).join("");
    $("log-coverage").innerHTML = '<div class="coverage">' + cov + "</div>";
    if (!log.length) {
      $("log-history").innerHTML = '<p class="muted">Nothing logged yet — practice something and rate it, and it shows up here.</p>';
      return;
    }
    $("log-history").innerHTML = "<table><thead><tr><th>When</th><th>Exercise</th><th>Rating</th><th>Reps</th><th>Note</th></tr></thead><tbody>" +
      log.map(function (en) {
        var ex = byId[en.ex];
        return "<tr><td>" + esc(fmtDate(en.date)) + "</td><td>" + esc(ex ? ex.heading : en.ex) +
          "</td><td>" + ratingBadge(en.rating) + "</td><td>" + (en.reps || "") +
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
    var pieces = [];
    DATA.references.forEach(function (r) {
      if (pieces.indexOf(r.piece) < 0) pieces.push(r.piece);
    });
    $("ref-piece").innerHTML = pieces.map(function (p) {
      var label = DATA.references.find(function (r) { return r.piece === p; }).pieceLabel;
      return '<option value="' + esc(p) + '"' + (p === refPiece ? " selected" : "") + ">" + esc(label) + "</option>";
    }).join("");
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
    })
    .catch(function () { $("load-error").style.display = "block"; });
})();
