/*
 * Stage 3N Part F: Unified Terminal Cathedral Observation Consent Contract (v4)
 *
 * One shared, versioned consent decision (`tc_observation_v4` = "granted" | "denied")
 * covering:
 *   - Website interaction statistics (54 allowlisted intentional actions + broad discovery)
 *   - Cathedral Breach ongoing gameplay statistics (36 allowlisted aggregate metrics)
 *   - Exact public live aggregate publication (including low-volume live activity)
 *   - Future experiences (such as EMERGENCE) within this same anonymous aggregate scope
 *
 * Non-analytics gameplay actions (such as EMERGENCE entity release / shared-population
 * contribution) are independent gameplay actions and MUST NOT be gated by this contract.
 *
 * Strict renewal rule: legacy keys (`tc_observation`, `tc_observation_v2`,
 * `tc_observation_v3`, `tc_breach_stats_consent_v1`, `tc_breach_stats_consent_v2`)
 * are NEVER treated as consent for v4.
 */
(function (root) {
  "use strict";

  var CONSENT_KEY = "tc_observation_v4";
  var CONSENT_VERSION = 4;
  var SCOPE = Object.freeze([
    "website_interactions",
    "breach_gameplay",
    "live_public_aggregates",
    "future_experiences_aggregate"
  ]);

  var listeners = [];

  function readStatus(storageObj) {
    var st = storageObj || (typeof root.localStorage !== "undefined" ? root.localStorage : null);
    if (!st) return null;
    try {
      var val = st.getItem(CONSENT_KEY);
      return val === "granted" || val === "denied" ? val : null;
    } catch (_err) {
      return null;
    }
  }

  function writeStatus(granted, storageObj) {
    var st = storageObj || (typeof root.localStorage !== "undefined" ? root.localStorage : null);
    var value = granted ? "granted" : "denied";
    var persisted = false;
    if (st) {
      try {
        st.setItem(CONSENT_KEY, value);
        persisted = true;
      } catch (_err) {
        persisted = false;
      }
    }
    notifyListeners(value);
    return persisted;
  }

  function notifyListeners(status) {
    for (var i = 0; i < listeners.length; i += 1) {
      try {
        listeners[i](status);
      } catch (_err) {
        // isolate subscriber errors
      }
    }
  }

  function subscribe(fn) {
    if (typeof fn !== "function") return function () {};
    listeners.push(fn);
    return function unsubscribe() {
      var idx = listeners.indexOf(fn);
      if (idx !== -1) listeners.splice(idx, 1);
    };
  }

  if (typeof root.addEventListener === "function") {
    root.addEventListener("storage", function (event) {
      if (!event || event.key === CONSENT_KEY || event.key === null) {
        notifyListeners(readStatus());
      }
    });
    root.addEventListener("pageshow", function (event) {
      if (event && event.persisted) {
        notifyListeners(readStatus());
      }
    });
  }

  root.CathedralConsent = {
    CONSENT_KEY: CONSENT_KEY,
    CONSENT_VERSION: CONSENT_VERSION,
    SCOPE: SCOPE,
    getStatus: function (storageObj) {
      return readStatus(storageObj);
    },
    isGranted: function (storageObj) {
      return readStatus(storageObj) === "granted";
    },
    setConsent: function (granted, storageObj) {
      return writeStatus(Boolean(granted), storageObj);
    },
    subscribe: subscribe
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
