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
          '<p class="observation-public-notice">Factual notice: if you choose YES, exact anonymous interaction counts are published publicly in the Public Observation Ledger (live within ~10 seconds and archived weekly on GitHub; counts clicks, not people; no private dashboard, no visitor IDs).</p>' +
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
              '<p>With your permission, I\'d like to count intentional clicks on selected projects, articles, audio and links, plus a broad discovery category like search or GitHub when you interact.</p>' +
              '<p>There is no private analytics dashboard here. Weekly aggregate totals are published openly in the Public Observation Ledger on GitHub so you can see the exact same numbers I see.</p>' +
              '<p>Nothing is counted just for loading a page, and I don\'t use visitor IDs, Google Analytics, advertising trackers or time-on-site tracking. A small Google Apps Script temporarily buffers counts before weekly publication to GitHub.</p>' +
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
