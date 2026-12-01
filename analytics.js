(function () {
  // Stage 3N: initialise once per page, even if this script is included or injected twice.
  if (window.TerminalCathedralAnalytics) {
    return;
  }

  /*
   * Stage 3N, Registrar Observation Protocol — privacy-first aggregate click & interest counters.
   *
   * Guiding principle: "We count what interests people. We don't keep track of people."
   *
   * Each counted interaction sends a single tiny JSON message containing only a schema version
   * and an allowlisted metric code: {"v":2,"m":"<code>"}.
   * Nothing else is sent or stored: no visitor ID, no session ID, no timestamps, no time-on-site
   * or duration measurements, no device/browser analytics, no IP addresses in our database, no full
   * URLs, no query parameters, no search terms, and no gameplay data.
   *
   * RELEASE SWITCH: AGGREGATE_COLLECTOR_URL is intentionally empty until the site owner deploys
   * the private collector, confirms privacy details, and explicitly authorizes GO LIVE.
   * While empty, statistics are completely switched off: nothing is sent, nothing is stored, and
   * the Registrar Observation Protocol panel is never injected into the page.
   */
  var AGGREGATE_COLLECTOR_URL = "";
  var SCHEMA_VERSION = 2;
  var CONSENT_KEY = "tc_observation";

  var runtimeConfig = window.TERMINAL_CATHEDRAL_ANALYTICS_CONFIG || {};
  var config = {
    collectorUrl: typeof runtimeConfig.collectorUrl === "string"
      ? runtimeConfig.collectorUrl.trim()
      : AGGREGATE_COLLECTOR_URL,
    allowWebdriver: Boolean(runtimeConfig.allowWebdriver)
  };

  // Fail closed: a Google Apps Script collector only ever receives messages from the live domain.
  // Localhost, 127.0.0.1, file:// and preview origins never send to script.google.com.
  var PRODUCTION_ORIGINS = [
    "https://terminalcathedral.com",
    "https://www.terminalcathedral.com"
  ];

  function isProductionCollector(candidate) {
    if (!candidate) {
      return false;
    }
    try {
      return new URL(candidate, window.location.href).hostname.replace(/\.$/, "").toLowerCase() === "script.google.com";
    } catch (error) {
      return true; // unparseable: fail closed
    }
  }

  if (
    isProductionCollector(config.collectorUrl) &&
    PRODUCTION_ORIGINS.indexOf(window.location.protocol + "//" + window.location.host) === -1
  ) {
    config.collectorUrl = "";
  }

  // Defensive cleanup for legacy ?tc_visit= links from pre-Stage 3D versions. Never read or stored.
  (function removeLegacyVisitParameter() {
    try {
      var here = new URL(window.location.href);
      if (here.searchParams.has("tc_visit")) {
        here.searchParams.delete("tc_visit");
        window.history.replaceState(window.history.state, "", here.href);
      }
    } catch (error) {
      // Ignore if URL or history API is unavailable
    }
  })();

  // ---- Fixed metric allowlist (the ONLY metric codes this client can ever send) ----
  var ALLOWED_METRICS_LIST = [
    // Pages (10)
    "page_home",
    "page_console",
    "page_records_index",
    "page_record_dan_almer_jensen",
    "page_record_ai_madpakken",
    "page_record_theme_park_world",
    "page_record_sandwich_studio",
    "page_record_the_terminal_cathedral",
    "page_record_field_note_theme_park_world",
    "page_record_building_sandwich_studio",

    // Homepage sections / areas (7)
    "area_electronics",
    "area_ai",
    "area_software",
    "area_mechanical",
    "area_music",
    "area_lab",
    "area_human",

    // Homepage expandable records (13)
    "record_electronics_archive",
    "record_ai_madpakken",
    "record_software_theme_park_world",
    "record_software_sandwich_studio",
    "record_mechanical_archive",
    "record_music_cathedral",
    "record_music_workshop",
    "record_lab_console",
    "record_lab_case_study_001",
    "record_human_identity",
    "record_human_linkedin",
    "record_human_github",
    "record_human_reddit",

    // Content, media & entry-point actions (16)
    "entry_registrar_console",
    "entry_breach_tool",
    "action_case_study_pdf_read",
    "action_case_study_pdf_download",
    "action_audio_albums_play",
    "action_audio_albums_download",
    "action_audio_case_study_play",
    "action_audio_case_study_download",
    "link_ai_madpakken_github",
    "link_theme_park_world_github",
    "link_sandwich_studio_github",
    "link_sandwich_studio_release",
    "link_sandwich_studio_issues",
    "link_album_zero",
    "link_album_one",
    "link_dans_workshop_suno",

    // Creator & professional interest signals (4)
    "link_linkedin_contact",
    "link_linkedin_profile",
    "link_github_profile",
    "link_reddit_profile",

    // Original Registrar Console interactions (18)
    "console_entered",
    "console_album_zero_button",
    "console_album_one_button",
    "console_link_source_materials",
    "console_link_keeper",
    "console_link_album_zero",
    "console_link_album_one",
    "console_link_album_zero_visual",
    "console_link_album_one_visual",
    "console_passage_passage_intro",
    "console_passage_sequence_one",
    "console_passage_sequence_two",
    "console_passage_sequence_three",
    "console_passage_sequence_four",
    "console_passage_sequence_five",
    "console_passage_track_15_signal",
    "console_passage_loopback_notice",
    "console_routing_error",

    // Broad discovery sources (5)
    "ref_search",
    "ref_github",
    "ref_social",
    "ref_other_external",
    "ref_direct_or_unknown",

    // System health (1)
    "script_error"
  ];

  var ALLOWED_METRICS = Object.create(null);
  for (var i = 0; i < ALLOWED_METRICS_LIST.length; i += 1) {
    ALLOWED_METRICS[ALLOWED_METRICS_LIST[i]] = true;
  }

  // Normalize current page path to an allowlisted page metric (never tracks /archive-probe/ or /privacy/).
  function resolvePageMetric(pathname) {
    var path = String(pathname || "/").toLowerCase();
    path = path.replace(/\/index\.html$/, "/");
    if (path === "/" || path === "") {
      return "page_home";
    }
    if (path === "/terminal-cathedral" || path === "/terminal-cathedral/") {
      return "page_console";
    }
    if (path === "/records" || path === "/records/") {
      return "page_records_index";
    }
    var recordMap = {
      "/records/dan-almer-jensen/": "page_record_dan_almer_jensen",
      "/records/ai-madpakken/": "page_record_ai_madpakken",
      "/records/theme-park-world/": "page_record_theme_park_world",
      "/records/sandwich-studio/": "page_record_sandwich_studio",
      "/records/the-terminal-cathedral/": "page_record_the_terminal_cathedral",
      "/records/field-note-theme-park-world/": "page_record_field_note_theme_park_world",
      "/records/building-sandwich-studio/": "page_record_building_sandwich_studio"
    };
    var normalized = path.charAt(path.length - 1) === "/" ? path : path + "/";
    return recordMap[normalized] || "";
  }

  var PAGE_METRIC = resolvePageMetric(window.location.pathname);

  // Broad discovery-source classification from document.referrer hostname ONLY.
  // Never reads URL query strings, full paths, or search terms.
  function classifyReferrer(referrerStr) {
    if (!referrerStr || typeof referrerStr !== "string") {
      return "ref_direct_or_unknown";
    }
    var trimmed = referrerStr.trim();
    if (!trimmed) {
      return "ref_direct_or_unknown";
    }
    var lower = trimmed.toLowerCase();
    // Handle Android app referrers (e.g., android-app://com.reddit.frontpage/)
    if (lower.indexOf("android-app://") === 0) {
      if (lower.indexOf("googlequicksearchbox") !== -1) {
        return "ref_search";
      }
      if (lower.indexOf("reddit") !== -1 || lower.indexOf("linkedin") !== -1 || lower.indexOf("facebook") !== -1) {
        return "ref_social";
      }
      return "ref_other_external";
    }

    var host = "";
    try {
      host = new URL(trimmed).hostname.replace(/\.$/, "").toLowerCase();
    } catch (error) {
      return "ref_direct_or_unknown";
    }

    if (!host) {
      return "ref_direct_or_unknown";
    }
    // Same-site navigation is not an external discovery source
    if (host === "terminalcathedral.com" || host === "www.terminalcathedral.com" ||
        host === "localhost" || host === "127.0.0.1") {
      return "";
    }
    if (host === "github.com" || host.endsWith(".github.com") || host.endsWith(".github.io")) {
      return "ref_github";
    }
    if (
      host === "google.com" || host.indexOf("google.") === 0 || host.indexOf(".google.") !== -1 ||
      host === "bing.com" || host.endsWith(".bing.com") ||
      host === "duckduckgo.com" || host.endsWith(".duckduckgo.com") ||
      host === "ecosia.org" || host.endsWith(".ecosia.org") ||
      host === "search.brave.com" || host === "startpage.com" || host.endsWith(".startpage.com") ||
      host === "kagi.com" || host === "qwant.com" || host.endsWith(".qwant.com") ||
      host === "search.yahoo.com" || host === "yandex.com" || host === "yandex.ru" ||
      host === "perplexity.ai" || host.endsWith(".perplexity.ai")
    ) {
      return "ref_search";
    }
    if (
      host === "reddit.com" || host.endsWith(".reddit.com") ||
      host === "linkedin.com" || host.endsWith(".linkedin.com") || host === "lnkd.in" ||
      host === "facebook.com" || host.endsWith(".facebook.com") ||
      host === "x.com" || host === "twitter.com" || host === "t.co" ||
      host === "bsky.app" || host === "news.ycombinator.com" ||
      host === "mastodon.social" || host.indexOf("mastodon.") === 0
    ) {
      return "ref_social";
    }
    return "ref_other_external";
  }

  // ---- Backward-compatible event mapping for hub.js and unchanged main.js ----
  var HOME_OUTBOUND_MAP = {
    "ai-madpakken": "link_ai_madpakken_github",
    "theme-park-world": "link_theme_park_world_github",
    "sandwich-studio": "link_sandwich_studio_github",
    "sandwich-studio-release": "link_sandwich_studio_release",
    "sandwich-studio-issues": "link_sandwich_studio_issues",
    "album-zero": "link_album_zero",
    "album-one": "link_album_one",
    "dans-workshop-suno": "link_dans_workshop_suno",
    "linkedin": "link_linkedin_profile",
    "linkedin-contact": "link_linkedin_contact",
    "github": "link_github_profile",
    "reddit": "link_reddit_profile"
  };

  var CONSOLE_LINKS = {
    "https://drive.google.com/drive/folders/1DXBSEI1ghVsJoKKkrqZzUqLKpnEdp64I?usp=sharing": "console_link_source_materials",
    "https://chatgpt.com/g/g-69d216e50f688191b4d5adc9bf1a1284-keeper-of-the-records": "console_link_keeper",
    "https://distrokid.com/hyperfollow/theterminalcathedral/album-one": "console_link_album_one",
    "https://drive.google.com/file/d/1gywkhx_4sFD092doKK3WM2iP4EOW24yM/view?usp=drive_link": "console_link_album_one_visual",
    "https://distrokid.com/hyperfollow/theterminalcathedral/album-zero/": "console_link_album_zero",
    "https://drive.google.com/file/d/1NZ5XlsjbmeYp02UHFX8ljuF6njeNaOde/view?usp=drive_link": "console_link_album_zero_visual"
  };

  function isKnownDialogueNode(nodeId) {
    var tree = window.REGISTRAR_DIALOGUE ||
      (typeof REGISTRAR_DIALOGUE !== "undefined" ? REGISTRAR_DIALOGUE : null);
    return Boolean(tree && Object.prototype.hasOwnProperty.call(tree, nodeId));
  }

  function mapLegacyEvent(eventName, details) {
    var d = details || {};
    if (!PAGE_METRIC) {
      return "";
    }
    // Time-on-site and engagement timers are explicitly forbidden in Stage 3N.
    if (eventName === "engaged_10_seconds" || eventName === "session_end") {
      return "";
    }
    if (eventName === "landing_page_view") {
      return PAGE_METRIC;
    }
    if (eventName === "js_error") {
      return "script_error";
    }
    if (PAGE_METRIC === "page_home") {
      if (eventName === "hub_destination_select") {
        if (d.option_kind === "gateway" && typeof d.destination === "string") {
          var areaCode = "area_" + d.destination;
          return ALLOWED_METRICS[areaCode] ? areaCode : "";
        }
        if (d.option_kind === "record_expand" && typeof d.destination === "string") {
          var recCode = "record_" + d.destination.replace("/", "_").replace(/-/g, "_");
          return ALLOWED_METRICS[recCode] ? recCode : "";
        }
        if (d.option_kind === "record_link" && d.destination === "registrar_console") {
          return "entry_registrar_console";
        }
        return "";
      }
      if (eventName === "hub_outbound_click" && typeof d.button_id === "string") {
        var key = d.button_id.replace(/^outbound_/, "");
        return HOME_OUTBOUND_MAP[key] || "";
      }
      return "";
    }
    if (PAGE_METRIC === "page_console") {
      switch (eventName) {
        case "registrar_terminal_click":
          return "console_entered";
        case "album_zero_click":
          return "console_album_zero_button";
        case "album_one_click":
          return "console_album_one_button";
        case "terminal_outbound_click":
          return CONSOLE_LINKS[d.destination] || "";
        case "passage_depth_reached":
          if (typeof d.depth_marker === "string") {
            var passageCode = "console_passage_" + d.depth_marker;
            return ALLOWED_METRICS[passageCode] ? passageCode : "";
          }
          return "";
        case "terminal_route_select":
          return typeof d.target_node_id === "string" && d.target_node_id && !isKnownDialogueNode(d.target_node_id)
            ? "console_routing_error"
            : "";
        default:
          return "";
      }
    }
    return "";
  }

  // ---- Consent state (localStorage tc_observation = "granted" | "denied") ----
  // Written ONLY after the visitor makes an explicit choice. Never stores a visitor ID or timestamp.
  function readStoredConsent() {
    try {
      var stored = window.localStorage.getItem(CONSENT_KEY);
      return stored === "granted" || stored === "denied" ? stored : null;
    } catch (error) {
      return null; // storage blocked or unavailable: stay undecided, never silently enable
    }
  }

  function writeStoredConsent(value) {
    try {
      window.localStorage.setItem(CONSENT_KEY, value);
      return true;
    } catch (error) {
      return false; // applies to this page only
    }
  }

  var consent = readStoredConsent();
  var sentLog = [];
  var pageViewSent = false;
  var referrerSent = false;
  var errorSent = false;

  function isCollectorConfigured() {
    return Boolean(config.collectorUrl);
  }

  function isGranted() {
    return consent === "granted" && isCollectorConfigured();
  }

  function sendPayload(payload) {
    if (typeof window.fetch !== "function") {
      return false;
    }
    var body = JSON.stringify(payload);
    window.fetch(config.collectorUrl, {
      method: "POST",
      mode: "no-cors",
      keepalive: true,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      headers: {
        "Content-Type": "text/plain;charset=UTF-8"
      },
      body: body
    }).catch(function () {
      return undefined; // fail safely, never disrupt site navigation
    });
    return true;
  }

  function trackMetric(metricCode) {
    if (!isGranted()) {
      return undefined;
    }
    if (!config.allowWebdriver && window.navigator && window.navigator.webdriver) {
      return undefined;
    }
    if (typeof metricCode !== "string" || !ALLOWED_METRICS[metricCode]) {
      return undefined;
    }
    if (metricCode === "script_error") {
      if (errorSent) {
        return undefined;
      }
      errorSent = true;
    }

    var payload = { v: SCHEMA_VERSION, m: metricCode };
    sentLog.push(payload);
    sendPayload(payload);
    return { v: payload.v, m: payload.m };
  }

  function trackEvent(eventName, eventDetails) {
    if (!isGranted()) {
      return undefined;
    }
    var metric = mapLegacyEvent(eventName, eventDetails);
    if (!metric) {
      return undefined;
    }
    return trackMetric(metric);
  }

  function recordInitialArrival() {
    if (!isGranted() || !PAGE_METRIC) {
      return;
    }
    if (!pageViewSent) {
      pageViewSent = true;
      trackMetric(PAGE_METRIC);
    }
    if (!referrerSent) {
      referrerSent = true;
      var refMetric = classifyReferrer(document.referrer);
      if (refMetric) {
        trackMetric(refMetric);
      }
    }
  }

  function applyConsent(value) {
    consent = value === "granted" || value === "denied" ? value : null;
    if (isGranted()) {
      recordInitialArrival();
    }
  }

  var analyticsApi = {
    schemaVersion: SCHEMA_VERSION,
    allowedMetrics: Object.freeze(ALLOWED_METRICS_LIST.slice()),
    config: Object.freeze({
      collectorUrl: config.collectorUrl
    }),
    getEventLog: function () {
      return sentLog.map(function (p) { return { v: p.v, m: p.m }; });
    },
    isCollectorConfigured: isCollectorConfigured,
    isAvailable: isCollectorConfigured,
    classifyReferrer: classifyReferrer,
    resolvePageMetric: resolvePageMetric,
    trackMetric: trackMetric,
    trackEvent: trackEvent,
    getConsent: function () {
      return consent;
    },
    setConsent: function (granted) {
      var value = granted ? "granted" : "denied";
      var stored = writeStoredConsent(value);
      applyConsent(value);
      return stored;
    }
  };

  window.TerminalCathedralAnalytics = analyticsApi;

  // Runs only if the visitor already chose YES earlier; otherwise nothing happens until they opt in.
  recordInitialArrival();

  window.addEventListener("pageshow", function (event) {
    if (!event.persisted) {
      return;
    }
    pageViewSent = false;
    referrerSent = false;
    errorSent = false;
    applyConsent(readStoredConsent());
  });

  window.addEventListener("storage", function (event) {
    if (event.key === CONSENT_KEY || event.key === null) {
      applyConsent(readStoredConsent());
    }
  });

  window.addEventListener("error", function () {
    trackMetric("script_error");
  });
})();
