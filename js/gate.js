/* gate.js: the free-account gate (Dave, Dec 21, 2026). Fills every [data-gate-card] with an
 * email -> 6-digit code form for visitors who aren't members yet, and hides it for members.
 * Elements with [data-gate-member] show only to members, [data-gate-guest] only to guests.
 * The gate's words are all in COPY below, so they are easy to change in one place. */
(function () {
  'use strict';
  var COPY = {
    title: "Prove you're not a robot to see the details",
    lead: "Enter your email and we'll send you a 6-digit code. It's free: entering the code creates your account, and the site remembers what you open, like any signed-in visitor.",
    email: 'Your email', send: 'Email me a code', code: 'The 6-digit code from the email',
    verify: 'Verify and continue', again: 'Send a new code',
    fine: "No password and no payment. We won't send you newsletters unless you ask for them."
  };
  if (window.GATE_COPY) for (var k in window.GATE_COPY) COPY[k] = window.GATE_COPY[k];
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var state = { member: false };
  function post(route, body) {
    return fetch('/api/gate/' + route, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._ok = r.ok; return j; }); });
  }
  function card(el) {
    var id = 'g' + Math.random().toString(36).slice(2, 8);
    el.innerHTML = '<div class="gate-card" role="region" aria-labelledby="' + id + 'h">' +
      '<p class="gate-h" id="' + id + 'h">' + esc(el.getAttribute('data-gate-title') || COPY.title) + '</p>' +
      '<p class="gate-lead">' + esc(COPY.lead) + '</p>' +
      '<form class="gate-form" novalidate>' +
      '<div data-step="email"><label for="' + id + 'e">' + esc(COPY.email) + '</label><div class="gate-row">' +
      '<input id="' + id + 'e" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com" required>' +
      '<button type="submit">' + esc(COPY.send) + '</button></div></div>' +
      '<div data-step="code" hidden><label for="' + id + 'c">' + esc(COPY.code) + '</label><div class="gate-row">' +
      '<input id="' + id + 'c" type="text" autocomplete="one-time-code" inputmode="numeric" maxlength="6" placeholder="123456">' +
      '<button type="submit">' + esc(COPY.verify) + '</button></div>' +
      '<button type="button" class="gate-link" data-again>' + esc(COPY.again) + '</button></div>' +
      '<p class="gate-msg" role="status" aria-live="polite" hidden></p>' +
      '<p class="gate-fine">' + esc(COPY.fine) + '</p></form></div>';
    var form = el.querySelector('form'), stepE = form.querySelector('[data-step=email]'), stepC = form.querySelector('[data-step=code]');
    var email = stepE.querySelector('input'), code = stepC.querySelector('input'), msg = form.querySelector('.gate-msg'), busy = false;
    function say(t, bad) { msg.textContent = t; msg.hidden = !t; msg.classList.toggle('bad', !!bad); }
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (busy) return;
      if (stepC.hidden) {
        var v = email.value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { say("That email address doesn't look right.", true); return; }
        busy = true; say('Sending your code...');
        post('code', { email: v }).then(function (j) {
          busy = false;
          if (!j._ok) { say(j.error || 'The code could not be sent. Try again in a minute.', true); return; }
          stepE.hidden = true; stepC.hidden = false; code.value = ''; code.focus();
          say('We sent a code to ' + v + '. It can take a minute, and it may land in spam.');
        }).catch(function () { busy = false; say('The code could not be sent. Check your connection and try again.', true); });
      } else {
        var c = code.value.replace(/\D/g, '');
        if (c.length !== 6) { say('Enter the 6-digit code from the email.', true); return; }
        busy = true; say('Checking...');
        post('verify', { email: email.value.trim(), code: c }).then(function (j) {
          busy = false;
          if (!j._ok) { say(j.error || "That code isn't right.", true); return; }
          say("You're in. Loading the details...");
          location.reload();
        }).catch(function () { busy = false; say('That did not go through. Check your connection and try again.', true); });
      }
    });
    stepC.querySelector('[data-again]').addEventListener('click', function () { stepC.hidden = true; stepE.hidden = false; say(''); email.focus(); });
  }
  var shown = false;   // [data-gate-float] cards wait for a 'gate:show' event (the page found gated details)
  function apply() {
    [].forEach.call(document.querySelectorAll('[data-gate-card]'), function (el) {
      var float = el.hasAttribute('data-gate-float');
      if (state.member || (float && !shown)) { el.hidden = true; if (state.member) el.innerHTML = ''; return; }
      if (!el.firstChild) {
        card(el);
        if (float) {
          el.classList.add('gate-float', 'gate-min');   // starts as a small bar; the title opens it
          var hd = el.querySelector('.gate-h');
          hd.setAttribute('role', 'button'); hd.tabIndex = 0;
          var open = function () { el.classList.remove('gate-min'); };
          hd.addEventListener('click', open);
          hd.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(); } });
          var x = document.createElement('button');
          x.type = 'button'; x.className = 'gate-x'; x.setAttribute('aria-label', 'Hide'); x.textContent = '\u00d7';
          x.addEventListener('click', function (ev) { ev.stopPropagation(); el.classList.toggle('gate-min'); });
          el.firstChild.insertBefore(x, el.firstChild.firstChild);
        }
      }
      el.hidden = false;
    });
    [].forEach.call(document.querySelectorAll('[data-gate-member]'), function (el) { el.hidden = !state.member; });
    [].forEach.call(document.querySelectorAll('[data-gate-guest]'), function (el) { el.hidden = state.member; });
  }
  document.addEventListener('gate:show', function () { shown = true; apply(); });
  // Any [data-gate-open] (e.g. "Verify your email to see it" where a detail is gated) opens the card.
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest && ev.target.closest('[data-gate-open]');
    if (!t) return;
    ev.preventDefault(); shown = true; apply();
    var c = document.querySelector('[data-gate-card]:not([hidden])');
    if (c) { c.classList.remove('gate-min'); var i = c.querySelector('input'); if (i) i.focus(); }
  });
  window.SiteGate = { isMember: function () { return state.member; }, refresh: apply };
  fetch('/api/gate/me', { credentials: 'same-origin', cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : { member: false }; })
    .catch(function () { return { member: false }; })
    .then(function (j) {
      state.member = !!(j && j.member);
      apply();
      if (state.member && document.querySelector('[data-gate-view]')) post('view', { path: location.pathname });
      document.dispatchEvent(new CustomEvent('gate:ready', { detail: state }));
    });
  new MutationObserver(function () { if (document.querySelector('[data-gate-card]:empty:not([hidden])') && !state.member) apply(); })
    .observe(document.documentElement, { childList: true, subtree: true });
})();
