/*
 * Stage 3N: Shared Registrar Observation Protocol controller & consented interaction tracker.
 *
 * Works consistently on:
 *   - Homepage (/)
 *   - Public record pages (/records/ and /records/<slug>/)
 *   - Original Registrar Console (/terminal-cathedral/)
 *
 * Never loaded inside /archive-probe/ (the game) or /privacy/.
 * While statistics are switched off (analytics.isAvailable() === false), this script exits
 * immediately: no DOM elements are injected, no localStorage keys are written, and no requests run.
 */
(function () {
  "use strict";

  var analytics = window.TerminalCathedralAnalytics;
  var markup = window.CATHEDRAL_OBSERVATION;
  if (!analytics || typeof analytics.isAvailable !== "function" || !analytics.isAvailable()) {
    return;
  }

  // ---- Bind approved data-track-metric click & audio-play listeners (fires only after consent) ----
  Array.prototype.forEach.call(document.querySelectorAll("[data-track-metric]"), function (el) {
    var metric = el.getAttribute("data-track-metric");
    if (!metric) {
      return;
    }
    el.addEventListener("click", function () {
      analytics.trackMetric(metric);
    });
  });

  Array.prototype.forEach.call(document.querySelectorAll("audio[data-track-play]"), function (audio) {
    var metric = audio.getAttribute("data-track-play");
    var counted = false;
    if (!metric) {
      return;
    }
    audio.addEventListener("play", function () {
      if (counted) {
        return;
      }
      if (analytics.trackMetric(metric)) {
        counted = true;
      }
    });
  });

  // ---- Mount the two-voice Registrar Observation Protocol panel ----
  if (!markup || typeof markup.buildPanel !== "function" || typeof analytics.getConsent !== "function") {
    return;
  }

  function resolvePrivacyHref() {
    var fromAttr = document.body && document.body.getAttribute("data-privacy-href");
    if (fromAttr) {
      return fromAttr;
    }
    var path = window.location.pathname.replace(/\/index\.html$/i, "/");
    if (path === "/" || path === "") {
      return "privacy/";
    }
    var trimmed = path.replace(/^\/|\/$/g, "");
    var depth = trimmed ? trimmed.split("/").length : 0;
    var prefix = "";
    for (var i = 0; i < depth; i += 1) {
      prefix += "../";
    }
    return prefix + "privacy/";
  }

  var shell = document.querySelector(".site-shell") || document.body.firstElementChild;
  var footer = document.querySelector(".hub-footer");
  if (!shell) {
    return;
  }

  shell.insertAdjacentHTML("beforebegin", markup.buildPanel(resolvePrivacyHref()));

  var createdFooter = false;
  if (!footer) {
    // Original Registrar Console (/terminal-cathedral/) has no .hub-footer: add a discreet bottom bar for preferences.
    var bar = document.createElement("footer");
    bar.className = "hub-footer observation-standalone-footer";
    document.body.appendChild(bar);
    footer = bar;
    createdFooter = true;
  }
  footer.insertAdjacentHTML("beforeend", markup.preferences);

  var panel = document.getElementById("observation");
  var request = document.getElementById("observation-text");
  var response = document.getElementById("observation-response");
  var noteEl = panel.querySelector(".obs-record");
  var noteToggle = noteEl ? noteEl.querySelector(".obs-toggle") : null;
  var noteBody = document.getElementById("observation-note");
  var choices = Array.prototype.slice.call(panel.querySelectorAll("[data-observation]"));
  var current = document.getElementById("observation-current");
  var closeButton = panel.querySelector(".observation-close");
  var preferences = document.getElementById("observation-preferences");
  var live = document.getElementById("hubLive");
  if (!live) {
    live = document.createElement("p");
    live.className = "sr-only";
    live.setAttribute("aria-live", "polite");
    document.body.appendChild(live);
  }

  var RESPONSES = {
    yes: [
      "Authorization received.",
      "Optional observation enabled.",
      "Access remains limited.",
      "Proceed, Visitor."
    ],
    no: [
      "Decision acknowledged.",
      "Optional observation disabled.",
      "Access remains limited.",
      "Proceed, Visitor."
    ]
  };

  function decision() {
    var c = analytics.getConsent();
    return c === "granted" ? "yes" : c === "denied" ? "no" : null;
  }

  function setNoteOpen(open) {
    if (!noteEl || !noteToggle || !noteBody) {
      return;
    }
    noteToggle.setAttribute("aria-expanded", open ? "true" : "false");
    noteEl.classList.toggle("is-open", open);
    noteBody.hidden = !open;
  }

  function reflect() {
    var d = decision();
    choices.forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-observation") === d ? "true" : "false");
    });
    if (d) {
      current.textContent = "Current decision: " + (d === "yes" ? "YES · ALLOW STATS" : "NO · THANKS") + ".";
      current.hidden = false;
    } else {
      current.hidden = true;
    }
  }

  function reserve() {
    var root = document.documentElement;
    if (panel.hidden) {
      root.classList.remove("observation-open");
      root.style.removeProperty("--observation-space");
      return;
    }
    root.style.setProperty("--observation-space", Math.ceil(panel.offsetHeight + 24) + "px");
    root.classList.add("observation-open");
  }

  var autoCloseTimer = null;

  function clearAutoClose() {
    if (autoCloseTimer !== null) {
      window.clearTimeout(autoCloseTimer);
      autoCloseTimer = null;
    }
  }

  function show(reopened) {
    clearAutoClose();
    setNoteOpen(false);
    request.hidden = false;
    response.hidden = true;
    closeButton.hidden = !reopened;
    reflect();
    panel.hidden = false;
    reserve();
  }

  function hide() {
    clearAutoClose();
    var hadFocus = panel.contains(document.activeElement);
    setNoteOpen(false);
    panel.hidden = true;
    reserve();
    if (hadFocus && preferences && !preferences.hidden) {
      preferences.focus({ preventScroll: true });
    }
  }

  function choose(yes) {
    clearAutoClose();
    var remembered = analytics.setConsent(yes);
    var lines = RESPONSES[yes ? "yes" : "no"].slice();
    if (!remembered) {
      lines.push("This browser does not let the site remember the choice; it applies to this page only.");
    }
    response.innerHTML = "";
    lines.forEach(function (line) {
      var p = document.createElement("p");
      p.textContent = line;
      response.appendChild(p);
    });
    request.hidden = true;
    response.hidden = false;
    closeButton.hidden = false;
    reflect();
    reserve();
    if (live) {
      live.textContent = "";
      window.setTimeout(function () {
        live.textContent = lines.join(" ");
      }, 60);
    }
    // Automatically close consent panel after Accept or Decline (reopenable anytime via OBSERVATION PREFERENCES)
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    autoCloseTimer = window.setTimeout(function () {
      autoCloseTimer = null;
      hide();
    }, reduced ? 120 : 1200);
  }

  choices.forEach(function (b) {
    b.addEventListener("click", function () {
      choose(b.getAttribute("data-observation") === "yes");
    });
  });

  if (noteToggle) {
    noteToggle.addEventListener("click", function () {
      var open = noteToggle.getAttribute("aria-expanded") !== "true";
      setNoteOpen(open);
      reserve();
    });
  }

  closeButton.addEventListener("click", hide);
  window.addEventListener("resize", reserve);

  // Escape closes the panel if it is open and has a Close button (or after a decision is already made)
  panel.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !closeButton.hidden) {
      event.stopPropagation();
      hide();
    }
  });

  if (preferences) {
    preferences.hidden = false;
    preferences.addEventListener("click", function () {
      show(true);
      var first = panel.querySelector(".observation-choice[aria-pressed='true']") || choices[0];
      if (first) {
        first.focus({ preventScroll: true });
      }
    });
  }

  window.addEventListener("storage", function () {
    if (!panel.hidden) {
      reflect();
    }
  });

  if (decision() === null) {
    show(false);
  } else if (createdFooter) {
    reserve();
  }
})();
