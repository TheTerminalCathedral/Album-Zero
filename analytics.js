(function () {
  // Stage 3N: initialise once per page, even if this script is included or injected twice.
  if (window.TerminalCathedralAnalytics) {
    return;
  }

  /*
   * Stage 3N, Registrar Observation Protocol v2 — privacy-first aggregate interest counters.
   *
   * Guiding principle: "We count what interests people. We don't keep track of people."
   *
   * Key rules enforced by this client:
   * - Counts ONLY intentional, user-initiated interactions (no automatic page-view counters,
   *   no arrival counters, no JS error telemetry, no automatic dialogue progression metrics,
   *   no routing-error telemetry, no time-on-site or duration tracking).
   * - Emits at most ONE broad discovery-source observation (hostname category only) in
   *   conjunction with the first qualifying consented interest action in this page context,
   *   never on page load or immediately upon consent, and never linked to the interest event.
   * - Uses unified versioned consent storage key `tc_observation_v4` ("granted" | "denied") for
   *   website interactions, ongoing gameplay statistics, and live public aggregates.
   *   Migration policy: legacy `tc_observation`, `tc_observation_v2`, `tc_observation_v3`,
   *   and `tc_breach_stats_consent_v1/v2` values are NEVER treated as consent for v4.
   *   Visitors must explicitly consent to the expanded unified scope before any metric is sent.
   * - Retains no production in-memory event history buffer and exposes no event log accessor.
   * - Never calls localStorage.clear() and never touches game save or settings keys.
   *
   * RELEASE SWITCH: AGGREGATE_COLLECTOR_URL is intentionally empty until the site owner deploys
   * the standalone relay, creates the public ledger repository, and explicitly authorizes GO LIVE.
   */
  var AGGREGATE_COLLECTOR_URL = "https://script.google.com/macros/s/AKfycbwTQY_2uICo5QALZULcZ9jIwcwi02-HXpV9VDSsIVtmbiHaJRhS4Q5_B5igbRmrNTyGLQ/exec";
  var SCHEMA_VERSION = 2;
  var CONSENT_KEY = "tc_observation_v4";

  var runtimeConfig = window.TERMINAL_CATHEDRAL_ANALYTICS_CONFIG || {};
  var config = {
    collectorUrl: typeof runtimeConfig.collectorUrl === "string"
      ? runtimeConfig.collectorUrl.trim()
      : AGGREGATE_COLLECTOR_URL,
    allowWebdriver: Boolean(runtimeConfig.allowWebdriver)
  };

  // Fail closed: a Google Apps Script collector only ever receives messages from the live domain.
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

  // ---- Authoritative v2 metric allowlist (49 intentional interest actions + 5 discovery observations = 54) ----
  var INTEREST_METRICS_LIST = [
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

    // Original Registrar Console intentional user actions (9)
    "console_entered",
    "console_album_zero_button",
    "console_album_one_button",
    "console_link_source_materials",
    "console_link_keeper",
    "console_link_album_zero",
    "console_link_album_one",
    "console_link_album_zero_visual",
    "console_link_album_one_visual"
  ];

  var REFERRAL_METRICS_LIST = [
    "ref_search",
    "ref_github",
    "ref_social",
    "ref_other_external",
    "ref_unknown"
  ];

  var ALLOWED_METRICS_LIST = INTEREST_METRICS_LIST.concat(REFERRAL_METRICS_LIST);

  var INTEREST_METRICS = Object.create(null);
  var REFERRAL_METRICS = Object.create(null);
  var ALLOWED_METRICS = Object.create(null);

  for (var i = 0; i < INTEREST_METRICS_LIST.length; i += 1) {
    INTEREST_METRICS[INTEREST_METRICS_LIST[i]] = true;
    ALLOWED_METRICS[INTEREST_METRICS_LIST[i]] = true;
  }
  for (var j = 0; j < REFERRAL_METRICS_LIST.length; j += 1) {
    REFERRAL_METRICS[REFERRAL_METRICS_LIST[j]] = true;
    ALLOWED_METRICS[REFERRAL_METRICS_LIST[j]] = true;
  }

  // Broad discovery-source classification from document.referrer hostname ONLY.
  // Missing, withheld, or ambiguous referrers are classified as ref_unknown (never falsely "direct").
  function classifyReferrer(referrerStr) {
    if (!referrerStr || typeof referrerStr !== "string") {
      return "ref_unknown";
    }
    var trimmed = referrerStr.trim();
    if (!trimmed) {
      return "ref_unknown";
    }
    var lower = trimmed.toLowerCase();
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
      return "ref_unknown";
    }

    if (!host) {
      return "ref_unknown";
    }
    // Same-site navigation is not an external discovery source
    if (
      host === "terminalcathedral.com" ||
      host === "www.terminalcathedral.com" ||
      host === "localhost" ||
      host === "127.0.0.1"
    ) {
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

  // ---- Intentional-action mappings for hub.js and unchanged main.js ----
  // Automatic page views, engagement timers, session_end, script errors, dialogue progression,
  // and routing errors are explicitly NOT mapped and silently ignored.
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

  function isExcludedPath(pathname) {
    var path = String(pathname || "/").toLowerCase();
    return path.indexOf("/archive-probe") === 0 || path.indexOf("/privacy") === 0;
  }

  var PAGE_ALLOWED = !isExcludedPath(window.location.pathname);

  function mapLegacyEvent(eventName, details) {
    var d = details || {};
    if (!PAGE_ALLOWED) {
      return "";
    }
    if (eventName === "hub_destination_select") {
      if (d.option_kind === "gateway" && typeof d.destination === "string") {
        var areaCode = "area_" + d.destination;
        return INTEREST_METRICS[areaCode] ? areaCode : "";
      }
      if (d.option_kind === "record_expand" && typeof d.destination === "string") {
        var recCode = "record_" + d.destination.replace("/", "_").replace(/-/g, "_");
        return INTEREST_METRICS[recCode] ? recCode : "";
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
    switch (eventName) {
      case "registrar_terminal_click":
        return "console_entered";
      case "album_zero_click":
        return "console_album_zero_button";
      case "album_one_click":
        return "console_album_one_button";
      case "terminal_outbound_click":
        return CONSOLE_LINKS[d.destination] || "";
      default:
        // Explicitly ignores landing_page_view, engaged_10_seconds, session_end, js_error,
        // terminal_node_view, terminal_route_select, and passage_depth_reached.
        return "";
    }
  }

  function isLocalPreviewHost() {
    var h = (window.location && window.location.hostname ? String(window.location.hostname) : "").toLowerCase();
    return h === "localhost" || h === "127.0.0.1" || h === "[::1]";
  }

  var LOCAL_CONSENT_PREVIEW =
    isLocalPreviewHost() &&
    /(?:^\?|&)preview-consent=1(?:&|$)/.test(window.location ? String(window.location.search || "") : "");

  // ---- Versioned consent state (localStorage tc_observation_v3 = "granted" | "denied") ----
  // Legacy `tc_observation` and `tc_observation_v2` are never read as consent for v3.
  // In local-only consent preview mode, never read or write the real `tc_observation_v3` key.
  function readStoredConsent() {
    if (LOCAL_CONSENT_PREVIEW && !config.collectorUrl) {
      return null;
    }
    try {
      var stored = window.localStorage.getItem(CONSENT_KEY);
      return stored === "granted" || stored === "denied" ? stored : null;
    } catch (error) {
      return null; // storage blocked: stay undecided, never silently enable
    }
  }

  function writeStoredConsent(value) {
    if (LOCAL_CONSENT_PREVIEW && !config.collectorUrl) {
      return false; // visual preview only: never persist to the real consent key
    }
    try {
      window.localStorage.setItem(CONSENT_KEY, value);
      return true;
    } catch (error) {
      return false; // applies to this page only
    }
  }

  var consent = readStoredConsent();
  var referralSent = false;

  function isCollectorConfigured() {
    return Boolean(config.collectorUrl);
  }

  function isAvailable() {
    return isCollectorConfigured() || LOCAL_CONSENT_PREVIEW;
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

  function maybeSendReferralOnce() {
    if (referralSent) {
      return;
    }
    referralSent = true;
    var refMetric = classifyReferrer(document.referrer);
    if (refMetric && REFERRAL_METRICS[refMetric]) {
      sendPayload({ v: SCHEMA_VERSION, m: refMetric });
    }
  }

  function trackMetric(metricCode) {
    if (!PAGE_ALLOWED || !isGranted()) {
      return false;
    }
    if (!config.allowWebdriver && window.navigator && window.navigator.webdriver) {
      return false;
    }
    // Only intentional interest metrics may be triggered directly; referral observations are
    // emitted automatically (at most once) alongside the first qualifying consented action.
    if (typeof metricCode !== "string" || !INTEREST_METRICS[metricCode]) {
      return false;
    }

    sendPayload({ v: SCHEMA_VERSION, m: metricCode });
    maybeSendReferralOnce();
    return true;
  }

  function trackEvent(eventName, eventDetails) {
    if (!isGranted()) {
      return false;
    }
    var metric = mapLegacyEvent(eventName, eventDetails);
    if (!metric) {
      return false;
    }
    return trackMetric(metric);
  }

  function applyConsent(value) {
    consent = value === "granted" || value === "denied" ? value : null;
  }

  var analyticsApi = {
    schemaVersion: SCHEMA_VERSION,
    consentKey: CONSENT_KEY,
    interestMetrics: Object.freeze(INTEREST_METRICS_LIST.slice()),
    referralMetrics: Object.freeze(REFERRAL_METRICS_LIST.slice()),
    allowedMetrics: Object.freeze(ALLOWED_METRICS_LIST.slice()),
    config: Object.freeze({
      collectorUrl: config.collectorUrl
    }),
    isCollectorConfigured: isCollectorConfigured,
    isLocalConsentPreview: function () {
      return LOCAL_CONSENT_PREVIEW;
    },
    isAvailable: isAvailable,
    classifyReferrer: classifyReferrer,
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

  window.addEventListener("pageshow", function (event) {
    if (!event.persisted) {
      return;
    }
    referralSent = false;
    applyConsent(readStoredConsent());
  });

  window.addEventListener("storage", function (event) {
    if (event.key === CONSENT_KEY || event.key === null) {
      applyConsent(readStoredConsent());
    }
  });
})();
