/*
 * Stage 3N, Registrar Observation Protocol (two-voice consent markup).
 * Two voices: the Registrar makes the formal archive request; the collapsed personal record
 * holds Dan's honest note. hub/observation.js injects this markup only when statistics are
 * enabled (analytics.isAvailable()), and shows it only while no choice has been made (or when
 * reopened via OBSERVATION PREFERENCES). While statistics are switched off, none of this markup
 * enters the document.
 */
window.CATHEDRAL_OBSERVATION = {
  buildPanel: function (privacyHref) {
    var href = privacyHref || "privacy/";
    return (
      '<section class="observation" id="observation" aria-labelledby="observation-title" hidden>' +
        '<div class="observation-registrar">' +
          '<p class="observation-label" id="observation-title">REGISTRAR · OBSERVATION PROTOCOL</p>' +
          '<div class="observation-text" id="observation-text">' +
            '<p>Visitor.</p>' +
            '<p>The system requests authorization to record aggregate interactions with this external archive.</p>' +
            '<p>Your decision will not affect your access.</p>' +
            '<p>Awaiting HUMAN authorization.</p>' +
          '</div>' +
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
              '<p>With your permission, I\'d like to count clicks on selected projects, articles and links, along with broad discovery sources like search or GitHub.</p>' +
              '<p>I don\'t need to know who you are. I\'m interested in aggregate daily totals, not in following individual visitors or measuring time on site.</p>' +
              '<p>This is my own small statistics project. It doesn\'t use Google Analytics or advertising trackers. Daily totals are collected via a small Google Apps Script and stored in my private Google Sheet, explained in the privacy details below.</p>' +
              '<p>You\'re completely welcome to say no. Everything still works.</p>' +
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
            '<a class="observation-privacy" href="' + href + '">WHAT GETS RECORDED? · PRIVACY DETAILS</a>' +
            '<button type="button" class="observation-close" hidden>Close</button>' +
          '</div>' +
        '</div>' +
      '</section>'
    );
  },
  preferences: '<button type="button" class="observation-preferences" id="observation-preferences" hidden>OBSERVATION PREFERENCES</button>'
};
