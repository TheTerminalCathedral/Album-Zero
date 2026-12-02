/*
 * Stage 3N, Registrar Observation Protocol v3 (Public Observation Ledger consent markup).
 * Two voices: the Registrar makes the formal archive request; the collapsed personal record
 * holds Dan's honest note explaining that consented aggregate counts are published publicly
 * on the Public Observation Ledger (one ledger, equal access, no private dashboard).
 */
window.CATHEDRAL_OBSERVATION = {
  buildPanel: function (privacyHref) {
    var href = privacyHref || "privacy/";
    var ledgerHref = href.replace(/privacy\/?$/, "records/observation-ledger/");
    return (
      '<section class="observation" id="observation" aria-labelledby="observation-title" hidden>' +
        '<div class="observation-registrar">' +
          '<p class="observation-label" id="observation-title">REGISTRAR · OBSERVATION PROTOCOL</p>' +
          '<div class="observation-text" id="observation-text">' +
            '<p>Visitor.</p>' +
            '<p>The system requests authorization to record aggregate interactions.</p>' +
            '<p>Your decision will not affect your access.</p>' +
            '<p>Awaiting HUMAN authorization.</p>' +
          '</div>' +
          '<p class="observation-public-notice">Factual notice: YES enables anonymous website and ongoing gameplay counts (including Cathedral Breach), published publicly in the Public Observation Ledger as exact live aggregates (even at low volume) and archived weekly on GitHub. Counts actions and runs, not people; zero visitor IDs.</p>' +
          '<details class="observation-more">' +
            '<summary class="observation-more-summary">MORE DETAILS</summary>' +
            '<p class="observation-more-body">One shared decision covers website clicks, broad discovery sources, Cathedral Breach gameplay deltas (batched ~20s while playing; live within ~10 to 30s), and future experiences within this anonymous scope. Completed weekly gameplay archives apply &lt;5 suppression. No private dashboard; withdraw anytime in Observation Preferences or game Settings without touching game saves.</p>' +
          '</details>' +
          '<div class="observation-text observation-response" id="observation-response" hidden></div>' +
        '</div>' +
        '<article class="obs-record">' +
          '<h3 class="rec-heading">' +
            '<button type="button" class="obs-toggle" id="observation-note-toggle" aria-expanded="false" aria-controls="observation-note">' +
              '<span class="rec-line"><span class="rec-id">PERSONAL MESSAGE</span><span class="rec-sep" aria-hidden="true"> · </span><span class="rec-title">FROM THE CREATOR</span></span>' +
              '<span class="rec-sub">A note from the human behind the terminal</span>' +
              '<span class="rec-state" aria-hidden="true"></span>' +
            '</button>' +
          '</h3>' +
          '<div class="rec-body" id="observation-note" role="region" aria-labelledby="observation-note-toggle" hidden>' +
            '<div class="rec-body-inner">' +
              '<p>Hi. I\'m Dan. I built this site because I like making things, and I\'m curious about which parts people find interesting.</p>' +
              '<p>With your permission, one choice covers intentional clicks on projects, articles, audio and links, a broad discovery category like search or GitHub, and ongoing anonymous gameplay counts in Cathedral Breach and future experiences.</p>' +
              '<p>There is no private analytics dashboard here. Exact live aggregate totals (even at low volume) appear openly in the Public Observation Ledger so you can see the exact same numbers I see, and completed weeks are archived on GitHub.</p>' +
              '<p>Nothing is counted just for loading a page, and I don\'t use visitor IDs, Google Analytics, advertising trackers or movement logs. You can change or withdraw your choice anytime in Observation Preferences or game Settings without touching your game saves.</p>' +
              '<p>You\'re completely welcome to say no. Everything still works, including reading the Public Observation Ledger.</p>' +
              '<p>Dan</p>' +
            '</div>' +
          '</div>' +
        '</article>' +
        '<div class="observation-actions">' +
          '<div class="observation-choices" role="group" aria-labelledby="observation-title">' +
            '<button type="button" class="welcome-action welcome-action-primary observation-choice" data-observation="yes" aria-pressed="false">YES · ALLOW STATS</button>' +
            '<button type="button" class="welcome-action welcome-action-primary observation-choice" data-observation="no" aria-pressed="false">NO · THANKS</button>' +
          '</div>' +
          '<p class="observation-current" id="observation-current" hidden></p>' +
          '<div class="observation-foot">' +
            '<a class="observation-privacy" href="' + href + '">PRIVACY DETAILS</a>' +
            '<a class="observation-privacy" href="' + ledgerHref + '">PUBLIC LEDGER</a>' +
            '<button type="button" class="observation-close" hidden>Close</button>' +
          '</div>' +
        '</div>' +
      '</section>'
    );
  },
  preferences: '<button type="button" class="observation-preferences" id="observation-preferences" hidden>OBSERVATION PREFERENCES</button>'
};
