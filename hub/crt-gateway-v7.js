/**
 * The Terminal Cathedral: Progressive-Enhancement Narrative Boot & CRT Gateway (Stage 3N V7)
 *
 * Enhances approved links to `/records/observation-ledger/` with:
 *   1. Short (~2.4s) cinematic DAJ terminal boot sequence (`DAJ_INTERFACE_LOADER // TTY-1`),
 *      immediately skippable via click / Space / Enter / Skip button, cancellable via Escape.
 *   2. Seamless vertical CRT power-off collapse -> luminous scanline -> center point ->
 *      navigation into `/records/observation-ledger/#crt-enter` for Digital Matter emergence.
 *   3. Zero persistent browser storage, zero tracking, zero sound effects, zero fake security scans.
 *   4. Respects prefers-reduced-motion (skips both boot sequence and CRT collapse cleanly).
 */
(function (root) {
  "use strict";

  var STATES = {
    HOST_VISIBLE: "HOST_VISIBLE",
    BOOT_SEQUENCE: "BOOT_SEQUENCE",
    CRT_POWERING_OFF: "CRT_POWERING_OFF",
    CRT_NAVIGATING: "CRT_NAVIGATING",
    CRT_POWERING_ON: "CRT_POWERING_ON"
  };

  var BOOT_LINES = [
    { delay: 0,    text: "DAJ_INTERFACE_LOADER // TTY-1", tone: "concord", gapAfter: true },
    { delay: 200,  text: "Initializing local runtime...", tone: "muted", gapAfter: true },
    { delay: 440,  text: "DAJ_CATHEDRAL_BREACH_TOOL", tone: "gold" },
    { delay: 620,  prefix: "CORE_FRAGMENT .......... ", status: "FOUND", statusTone: "bright" },
    { delay: 820,  prefix: "CONCORD_PATTERN ........ ", status: "RECOGNIZED", statusTone: "bright", gapAfter: true },
    { delay: 1060, prefix: "NATIVE_STRUCTURE ....... ", status: "DETECTED", statusTone: "concord" },
    { delay: 1260, prefix: "FULL_TOPOLOGY .......... ", status: "UNRESOLVED", statusTone: "amber" },
    { delay: 1460, prefix: "LOCAL_ENVELOPE ......... ", status: "EXCEEDED", statusTone: "amber", gapAfter: true },
    { delay: 1720, prefix: "INTERPRETATION_LAYER ... ", status: "ENGAGED", statusTone: "bright" },
    { delay: 1940, text: "Reducing to accessible local reconstruction...", tone: "muted" },
    { delay: 2180, text: "Mounting observation interface", tone: "concord", cursor: true }
  ];

  var BOOT_TOTAL_MS = 2580;

  function isLedgerHref(href) {
    if (!href || typeof href !== "string") return false;
    return /\/records\/observation-ledger\/?(?:$|[?#])/.test(href) || /^records\/observation-ledger\/?(?:$|[?#])/.test(href) || /^\.\/observation-ledger\/?(?:$|[?#])/.test(href) || /^observation-ledger\/?(?:$|[?#])/.test(href);
  }

  function ensureBootKeyframes() {
    if (typeof document === "undefined" || !document.head) return;
    if (document.getElementById("tc-boot-style")) return;
    var st = document.createElement("style");
    st.id = "tc-boot-style";
    st.textContent =
      "@keyframes tcBootBlink{0%,49%{opacity:1}50%,100%{opacity:0}}" +
      ".tc-boot-cursor{display:inline-block;margin-left:2px;color:#E4F4FF;animation:tcBootBlink 760ms steps(2,start) infinite;}" +
      ".tc-boot-skip:hover,.tc-boot-skip:focus-visible{border-color:#E4F4FF!important;color:#E4F4FF!important;outline:none;}";
    document.head.appendChild(st);
  }

  function toneColor(tone) {
    if (tone === "concord") return "#83B8D7";
    if (tone === "bright") return "#E4F4FF";
    if (tone === "gold") return "#C5A267";
    if (tone === "amber") return "#D69148";
    return "#94ACBE";
  }

  function createWebsiteCrtGateway(options) {
    var opts = options || {};
    var state = STATES.HOST_VISIBLE;
    var token = 0;
    var timers = [];
    var activeSkipFn = null;
    var activeKeyHandler = null;

    function clearTimers() {
      for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
      timers = [];
    }

    function detachKeyHandler() {
      if (activeKeyHandler && typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("keydown", activeKeyHandler);
      }
      activeKeyHandler = null;
      activeSkipFn = null;
    }

    function prefersReduced() {
      if (typeof opts.reducedMotion === "boolean") return opts.reducedMotion;
      return typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }

    function triggerCrtTransitionTo(href, hostRootEl, navigateFn) {
      if (state !== STATES.HOST_VISIBLE) return false;
      if (prefersReduced()) {
        if (typeof navigateFn === "function") navigateFn(href);
        return true;
      }

      clearTimers();
      detachKeyHandler();
      token += 1;
      var myToken = token;
      state = STATES.BOOT_SEQUENCE;

      var overlay = null;
      var terminalBox = null;
      var beam = null;
      var skipBtn = null;
      var crtStarted = false;

      function beginCrtCollapse() {
        if (crtStarted || myToken !== token) return;
        crtStarted = true;
        clearTimers();
        detachKeyHandler();
        state = STATES.CRT_POWERING_OFF;

        if (skipBtn && skipBtn.style) skipBtn.style.opacity = "0";
        if (overlay && overlay.style) {
          overlay.style.pointerEvents = "none";
          overlay.style.cursor = "default";
        }
        if (terminalBox && terminalBox.style) {
          terminalBox.style.transformOrigin = "center center";
          terminalBox.style.transition = "transform 280ms cubic-bezier(0.22,0.85,0.36,1), opacity 260ms ease";
          terminalBox.style.transform = "scaleY(0.014) scaleX(0.96)";
          terminalBox.style.opacity = "0.18";
        }
        if (hostRootEl && hostRootEl.style) {
          hostRootEl.style.transformOrigin = "center center";
          hostRootEl.style.transition = "transform 280ms cubic-bezier(0.22,0.85,0.36,1), opacity 260ms ease";
          hostRootEl.style.transform = "scaleY(0.014) scaleX(0.96)";
          hostRootEl.style.opacity = "0.15";
        }

        timers.push(setTimeout(function () {
          if (myToken !== token) return;
          if (terminalBox && terminalBox.style) terminalBox.style.opacity = "0";
          if (beam && beam.style) beam.style.opacity = "1";
          timers.push(setTimeout(function () {
            if (myToken !== token) return;
            if (beam && beam.style) {
              beam.style.width = "10px";
              beam.style.height = "10px";
              beam.style.borderRadius = "50%";
            }
            timers.push(setTimeout(function () {
              if (myToken !== token) return;
              state = STATES.CRT_NAVIGATING;
              if (typeof navigateFn === "function") navigateFn(href);
            }, 140));
          }, 160));
        }, 260));
      }

      activeSkipFn = beginCrtCollapse;

      if (typeof document !== "undefined" && document.body) {
        ensureBootKeyframes();

        overlay = document.createElement("div");
        overlay.className = "tc-crt-gateway-overlay";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-label", "DAJ Interface Loader");
        overlay.style.cssText =
          "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;" +
          "background:#05080c;" +
          "background-image:repeating-linear-gradient(0deg,rgba(131,184,215,0.032) 0px,rgba(131,184,215,0.032) 1px,transparent 1px,transparent 3px);" +
          "cursor:pointer;padding:24px;box-sizing:border-box;user-select:none;-webkit-user-select:none;";

        terminalBox = document.createElement("div");
        terminalBox.className = "tc-boot-terminal";
        terminalBox.style.cssText =
          "width:min(540px,92vw);font-family:Consolas,'SFMono-Regular',Menlo,Monaco,'Liberation Mono',monospace;" +
          "font-size:clamp(12px,1.8vw,14.5px);line-height:1.62;letter-spacing:0.04em;color:#94ACBE;" +
          "text-align:left;padding:22px 24px;border:1px solid rgba(131,184,215,0.18);" +
          "background:rgba(8,13,18,0.92);box-shadow:0 0 36px rgba(0,0,0,0.85),inset 0 0 24px rgba(131,184,215,0.04);";

        beam = document.createElement("div");
        beam.style.cssText =
          "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:92vw;height:2px;" +
          "background:rgba(214,238,255,0.78);box-shadow:0 0 14px rgba(131,184,215,0.6),-1.5px 0 0 rgba(200,120,50,0.45),1.5px 0 0 rgba(131,184,215,0.45);" +
          "opacity:0;pointer-events:none;transition:opacity 120ms ease,width 160ms ease,height 160ms ease,border-radius 160ms ease;";

        skipBtn = document.createElement("button");
        skipBtn.type = "button";
        skipBtn.className = "tc-boot-skip";
        skipBtn.textContent = "SKIP [SPACE]";
        skipBtn.setAttribute("aria-label", "Skip boot sequence");
        skipBtn.style.cssText =
          "position:fixed;right:18px;bottom:16px;font-family:Consolas,monospace;font-size:10px;letter-spacing:0.14em;" +
          "padding:6px 10px;border-radius:3px;border:1px solid rgba(131,184,215,0.28);background:rgba(8,13,18,0.8);" +
          "color:rgba(198,224,240,0.72);cursor:pointer;transition:opacity 140ms ease,border-color 140ms ease,color 140ms ease;";

        overlay.appendChild(terminalBox);
        overlay.appendChild(beam);
        overlay.appendChild(skipBtn);
        document.body.appendChild(overlay);

        overlay.addEventListener("click", function () {
          beginCrtCollapse();
        });
        skipBtn.addEventListener("click", function (ev) {
          ev.stopPropagation();
          beginCrtCollapse();
        });

        // Reveal boot lines sequentially
        for (var i = 0; i < BOOT_LINES.length; i++) {
          (function (entry) {
            timers.push(setTimeout(function () {
              if (myToken !== token || crtStarted || !terminalBox) return;
              var lineEl = document.createElement("div");
              lineEl.style.marginBottom = entry.gapAfter ? "10px" : "2px";
              if (entry.prefix) {
                var pSpan = document.createElement("span");
                pSpan.style.color = "#89A3B8";
                pSpan.textContent = entry.prefix;
                var sSpan = document.createElement("span");
                sSpan.style.color = toneColor(entry.statusTone);
                sSpan.style.fontWeight = "700";
                sSpan.textContent = entry.status;
                lineEl.appendChild(pSpan);
                lineEl.appendChild(sSpan);
              } else {
                lineEl.style.color = toneColor(entry.tone);
                if (entry.tone === "concord" || entry.tone === "gold") lineEl.style.fontWeight = "700";
                lineEl.textContent = entry.text;
              }
              if (entry.cursor) {
                var cur = document.createElement("span");
                cur.className = "tc-boot-cursor";
                cur.textContent = "_";
                lineEl.appendChild(cur);
              }
              terminalBox.appendChild(lineEl);
            }, entry.delay));
          })(BOOT_LINES[i]);
        }

        if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
          activeKeyHandler = function (ev) {
            if (state !== STATES.BOOT_SEQUENCE) return;
            if (ev.key === " " || ev.key === "Enter") {
              ev.preventDefault();
              beginCrtCollapse();
            }
          };
          window.addEventListener("keydown", activeKeyHandler);
        }
      }

      timers.push(setTimeout(function () {
        beginCrtCollapse();
      }, BOOT_TOTAL_MS));

      return true;
    }

    function skipBoot() {
      if (state === STATES.BOOT_SEQUENCE && typeof activeSkipFn === "function") {
        activeSkipFn();
        return true;
      }
      return false;
    }

    function cancelAndRestore(hostRootEl) {
      clearTimers();
      detachKeyHandler();
      token += 1;
      state = STATES.HOST_VISIBLE;
      if (hostRootEl && hostRootEl.style) {
        hostRootEl.style.transform = "";
        hostRootEl.style.opacity = "";
        hostRootEl.style.transition = "";
      }
      if (typeof document !== "undefined") {
        var existing = document.querySelectorAll(".tc-crt-gateway-overlay");
        for (var i = 0; i < existing.length; i++) existing[i].remove();
      }
    }

    return {
      STATES: STATES,
      BOOT_LINES: BOOT_LINES,
      BOOT_TOTAL_MS: BOOT_TOTAL_MS,
      getState: function () { return state; },
      isLedgerHref: isLedgerHref,
      triggerCrtTransitionTo: triggerCrtTransitionTo,
      skipBoot: skipBoot,
      cancelAndRestore: cancelAndRestore
    };
  }

  function attachToDocument() {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    // Do not intercept links when already on the Ledger page itself
    if (/\/records\/observation-ledger\/?$/.test(window.location.pathname)) return;
    var gw = createWebsiteCrtGateway();
    var hostRoot = document.querySelector(".site-shell") || document.body;

    document.addEventListener("click", function (ev) {
      if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      var link = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
      if (!link || link.target === "_blank") return;
      var href = link.getAttribute("href");
      if (!isLedgerHref(href)) return;
      ev.preventDefault();
      gw.triggerCrtTransitionTo(link.href, hostRoot, function (dest) {
        var nextUrl = dest.indexOf("#") === -1 ? dest + "#crt-enter" : dest;
        window.location.assign(nextUrl);
      });
    });

    // bfcache-safe restoration when visitor presses Browser Back from Ledger!
    window.addEventListener("pageshow", function () {
      gw.cancelAndRestore(hostRoot);
    });
    window.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && gw.getState() !== STATES.HOST_VISIBLE) gw.cancelAndRestore(hostRoot);
    });
  }

  root.CathedralCrtGatewayV7 = {
    STATES: STATES,
    BOOT_LINES: BOOT_LINES,
    BOOT_TOTAL_MS: BOOT_TOTAL_MS,
    isLedgerHref: isLedgerHref,
    createWebsiteCrtGateway: createWebsiteCrtGateway
  };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", attachToDocument);
    else attachToDocument();
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
