/* sign.js: getting an agreement signed by everyone in it (Dave, Dec 22, 2026).
 * The same file runs on listyourspace.ca and listyourcar.ca.
 *   SignKit.panel(el, { kind, getText, getPeople, getDates, getFile, roles })  the "Get it signed" form under a builder
 *   #sign-app on /sign/                                                        read, sign, follow, print
 * Text people typed is always written with textContent or esc(), never as HTML. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var day = function (d) { return d ? new Date(d + "T12:00:00").toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric" }) : ""; };
  var stamp = function (d) { return d ? new Date(d).toLocaleString("en-CA", { year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }) : ""; };
  function api(route, body) {
    return fetch("/api/sign/" + route, body ? { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : { credentials: "same-origin", cache: "no-store" })
      .then(function (r) { return r.json().catch(function () { return { error: "That didn't go through. Try again in a minute." }; }).then(function (j) { j._ok = r.ok; j._status = r.status; return j; }); })
      .catch(function () { return { _ok: false, error: "That didn't go through. Check your connection and try again." }; });
  }
  function copy(text, btn, node) {
    var was = btn.dataset.label || (btn.dataset.label = btn.textContent);
    var done = function (t) { btn.textContent = t; setTimeout(function () { btn.textContent = was; }, 2200); };
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { done("Copied"); }).catch(function () {
      if (node) { node.focus(); node.select(); done("Press copy"); }
    });
  }

  /* ---------- calendar file ---------- */
  function ics(title, dates) {
    var e = function (s) { return String(s).replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n"); };
    var now = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
    var next = function (d) { return new Date(Date.parse(d + "T12:00:00Z") + 864e5).toISOString().slice(0, 10).replace(/-/g, ""); };
    var out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//" + location.hostname + "//agreement//EN"];
    dates.forEach(function (d, i) {
      var x = d.date.replace(/-/g, "");
      out.push("BEGIN:VEVENT", "UID:" + now + "-" + i + "@" + location.hostname, "DTSTAMP:" + now);
      if (d.time) out.push("DTSTART:" + x + "T" + d.time.replace(":", "") + "00", "DURATION:PT1H");
      else out.push("DTSTART;VALUE=DATE:" + x, "DTEND;VALUE=DATE:" + next(d.date));
      out.push("SUMMARY:" + e(d.label + " (" + title + ")"), "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + e(d.label), "TRIGGER:-P1D", "END:VALARM", "END:VEVENT");
    });
    out.push("END:VCALENDAR");
    return out.join("\r\n");
  }
  function save(blob, name) {
    var url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }
  function saveDates(title, dates) { save(new Blob([ics(title, dates)], { type: "text/calendar;charset=utf-8" }), "agreement-dates.ics"); }

  /* ---------- the "Get it signed" form ---------- */
  var n = 0;
  function panel(el, opts) {
    var id = "sk" + (++n), cfg = { mail: false, member: false, email: "" }, delivery = "links", busy = false;
    var roles = opts.roles || [];
    el.className = "sk-panel";
    el.setAttribute("data-clarity-mask", "true");
    el.innerHTML =
      '<h2 class="sk-h">Get it signed</h2>' +
      '<p class="sk-lead">Each person gets their own private link, reads the same agreement on their phone or computer, and signs it. Once everyone has signed, each link opens the signed copy to print or save.</p>' +
      '<form novalidate><fieldset class="sk-set"><legend>Who signs</legend><div class="sk-people"></div>' +
      '<button type="button" class="sk-link" data-add>Add another person</button></fieldset>' +
      '<fieldset class="sk-set" data-how hidden><legend>How they get it</legend>' +
      '<label class="sk-radio"><input type="radio" name="' + id + 'how" value="email"> <span>Email it to everyone for me</span></label>' +
      '<label class="sk-radio"><input type="radio" name="' + id + 'how" value="links"> <span>Give me the links and I\'ll send them myself</span></label></fieldset>' +
      '<div class="sk-row"><label class="sk-f">Sign by <span>(optional)</span><input type="date" name="signBy"></label>' +
      '<label class="sk-f" data-mail hidden>Send it on <span>(empty means now)</span><input type="date" name="sendOn"></label></div>' +
      '<div data-verify hidden class="sk-verify"><p>First, confirm your own email, so the people you send this to know who it\'s from. We email you a 6-digit code. It also makes your free account here.</p>' +
      '<div class="sk-row"><label class="sk-f">Your email<input type="email" name="me" autocomplete="email"></label><button type="button" class="btn btn-ghost btn-sm" data-code>Email me a code</button></div>' +
      '<div class="sk-row" data-codebox hidden><label class="sk-f">The 6-digit code<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></label><button type="button" class="btn btn-ghost btn-sm" data-check>Confirm</button></div></div>' +
      '<p hidden><label>Leave this empty <input name="website" tabindex="-1" autocomplete="off"></label></p>' +
      '<button type="submit" class="btn btn-primary" data-go>Create the signing links</button>' +
      '<p class="sk-msg" role="status" aria-live="polite"></p>' +
      '<p class="sk-fine">This saves the agreement on our server for up to 12 months so everyone can open it. You can delete it any time from your own link. Don\'t include bank account, card, licence or SIN numbers.</p></form>' +
      '<div class="sk-done" hidden tabindex="-1"></div>';
    var form = $("form", el), box = $(".sk-people", el), msg = $(".sk-msg", el), go = $("[data-go]", el);
    var say = function (t, bad) { msg.textContent = t || ""; msg.classList.toggle("is-bad", !!bad); };
    function addPerson(p) {
      var rows = box.children.length;
      if (rows >= 8) { say("Up to 8 people can sign one agreement.", true); return; }
      p = p || {};
      var row = document.createElement("div");
      row.className = "sk-person";
      row.innerHTML = '<label class="sk-f">Full name<input name="name" autocomplete="off" value="' + esc(p.name) + '"></label>' +
        '<label class="sk-f">Signing as<select name="role">' + roles.map(function (r) { return "<option" + (r === p.role ? " selected" : "") + ">" + esc(r) + "</option>"; }).join("") + "</select></label>" +
        '<label class="sk-f" data-mail' + (delivery === "email" ? "" : " hidden") + '>Email<input type="email" name="email" autocomplete="off" value="' + esc(p.email) + '"></label>' +
        '<button type="button" class="sk-link" data-drop>Remove</button>';
      $("[data-drop]", row).addEventListener("click", function () { if (box.children.length > 2) row.remove(); else say("An agreement needs at least two people.", true); });
      box.appendChild(row);
    }
    function mode() {
      var m = delivery === "email";
      [].forEach.call(el.querySelectorAll("[data-mail]"), function (x) { x.hidden = !m; });
      $("[data-verify]", el).hidden = !m || cfg.member;
      go.disabled = m && !cfg.member;
      go.textContent = m ? "Send it for signing" : "Create the signing links";
    }
    $("[data-add]", el).addEventListener("click", function () { addPerson({ role: roles[roles.length - 1] }); });
    form.addEventListener("change", function (e) { if (e.target.name === id + "how") { delivery = e.target.value; mode(); } });
    function gate(route, body) {
      return fetch("/api/gate/" + route, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._ok = r.ok; return j; }); }).catch(function () { return { error: "That didn't go through. Try again." }; });
    }
    $("[data-code]", el).addEventListener("click", function () {
      var v = form.elements.me.value.trim();
      say("Sending your code...");
      gate("code", { email: v }).then(function (j) {
        if (!j._ok) { say(j.error || "The code couldn't be sent.", true); return; }
        $("[data-codebox]", el).hidden = false; form.elements.code.focus();
        say("We sent a code to " + v + ". It may land in spam.");
      });
    });
    $("[data-check]", el).addEventListener("click", function () {
      gate("verify", { email: form.elements.me.value.trim(), code: form.elements.code.value }).then(function (j) {
        if (!j._ok) { say(j.error || "That code isn't right.", true); return; }
        cfg.member = true; cfg.email = form.elements.me.value.trim(); mode(); say("Confirmed. You can send it now.");
      });
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (busy) return;
      var people = [].map.call(box.children, function (r) { return { name: $("[name=name]", r).value.trim(), role: $("[name=role]", r).value, email: $("[name=email]", r).value.trim() }; });
      if (people.some(function (p) { return p.name.length < 2; })) { say("Fill in everyone's full name.", true); return; }
      busy = true; go.disabled = true; say(delivery === "email" ? "Sending..." : "Creating the links...");
      Promise.resolve(opts.getFile ? opts.getFile() : null).then(function (file) {
        var dates = (opts.getDates ? opts.getDates() : []).filter(function (d) { return d.date; });
        return api("create", { kind: opts.kind(), text: opts.getText ? opts.getText(people) : "", file: file, people: people, dates: dates,
          delivery: delivery, signBy: form.elements.signBy.value, sendOn: form.elements.sendOn.value, website: form.elements.website.value });
      }).then(function (j) {
        busy = false; go.disabled = false;
        if (!j._ok || !j.id) { if (j._status === 401) { cfg.member = false; mode(); } say(j.error || "That didn't go through. Try again.", true); return; }
        say(""); form.hidden = true; done(j);
      }).catch(function (err) { busy = false; go.disabled = false; say((err && err.message) || "That didn't go through. Try again.", true); });
    });
    function linkRow(name, role, link, forMe) {
      var row = document.createElement("div");
      row.className = "sk-linkrow";
      var text = "Here's the agreement for you to read and sign: " + link;
      row.innerHTML = "<p><strong></strong> <span></span></p><input readonly><div class='sk-acts'><button type='button' class='btn btn-ghost btn-sm' data-copy>Copy link</button>" +
        (forMe ? "<a class='btn btn-ghost btn-sm' data-open>Open</a>" : "<a class='btn btn-ghost btn-sm' data-sms>Text it</a><a class='btn btn-ghost btn-sm' data-mailto>Email it</a>") + "</div>";
      $("strong", row).textContent = name; $("span", row).textContent = role || "";
      var inp = $("input", row); inp.value = link; inp.setAttribute("aria-label", "Link for " + name);
      $("[data-copy]", row).addEventListener("click", function () { copy(link, this, inp); });
      if (forMe) { $("[data-open]", row).href = link; $("[data-open]", row).target = "_blank"; $("[data-open]", row).rel = "noopener"; }
      else { $("[data-sms]", row).href = "sms:?&body=" + encodeURIComponent(text); $("[data-mailto]", row).href = "mailto:?subject=" + encodeURIComponent("An agreement to sign") + "&body=" + encodeURIComponent(text); }
      return row;
    }
    function done(j) {
      var d = $(".sk-done", el);
      d.innerHTML = "<h3></h3><p></p><div data-links></div><h3>Your link</h3><p>Keep this one for yourself. It shows who has signed, and lets you cancel or delete the agreement. There's no other way back to it, so save it now.</p>";
      $("h3", d).textContent = j.delivery === "email" ? (j.sendOn ? "It goes out on " + day(j.sendOn) + "." : "Sent. Everyone has their own link by email.") : "Send each person their own link.";
      $("p", d).textContent = j.failed && j.failed.length ? "We couldn't email " + j.failed.join(", ") + ". The address may be wrong, or it has had several of these today. Delete this one from your link below and send it again, or pass them the link yourself."
        : j.delivery === "email" ? "Replies come straight to you, and everyone gets an email once it's fully signed." : "The link is how we know who is signing, so give each one only to the person named on it. One of them may be yours. We don't send anyone a message when it's signed, so check your own link below.";
      j.people.forEach(function (p) { if (p.link && j.delivery === "links") $("[data-links]", d).appendChild(linkRow(p.name, p.role, p.link)); });
      d.appendChild(linkRow("Follow this agreement", "", j.manage, true));
      d.hidden = false; d.focus();
      try { if (window.gtag) window.gtag("event", "agreement_for_signing", { kind: opts.kind(), people: j.people.length, delivery: j.delivery }); } catch (_) {}
    }
    (opts.getPeople ? opts.getPeople() : [{}, {}]).forEach(addPerson);
    while (box.children.length < 2) addPerson({});
    api("config").then(function (c) {
      if (!c._ok || !c.mail) return;
      cfg = c; delivery = "email"; $("[data-how]", el).hidden = false;
      $('input[value="email"]', el).checked = true; mode();
    });
  }

  /* ---------- /sign/: read it, sign it, follow it ---------- */
  var STATUS = { waiting: "Waiting for signatures", signed: "Signed by everyone", cancelled: "Cancelled", declined: "Someone said no", expired: "The date to sign by has passed", scheduled: "Not sent yet" };
  function page(app) {
    var key = null, V = null, fileOpened = false;
    function start() {
      var raw = (location.hash || "").slice(1);
      if (/^[a-f0-9]{20}\.(m|\d)\.[a-f0-9]{40}$/.test(raw)) {
        try { sessionStorage.setItem("sign-link", raw); } catch (_) {}
        try { history.replaceState(null, "", location.pathname); } catch (_) {}
      } else { raw = window.SIGN_LINK || ""; try { raw = raw || sessionStorage.getItem("sign-link") || ""; } catch (_) {} }
      window.SIGN_LINK = "";
      var p = raw.split(".");
      if (p.length !== 3) { app.innerHTML = '<h1 class="sk-title">Read and sign an agreement</h1><p class="sk-lead">This page opens from the private link in your email or text. If you have one, open it again.</p>'; return; }
      key = { id: p[0], who: p[1], token: p[2] }; fileOpened = false;
      app.innerHTML = '<h1 class="sk-title">Opening the agreement</h1>';
      api("view", key).then(draw);
    }
    function draw(v) {
      if (!v._ok) { app.innerHTML = '<h1 class="sk-title">We couldn\'t open that</h1><p class="sk-lead"></p>'; app.lastChild.textContent = v.error; return; }
      V = v;
      var mine = v.you === "m" ? null : v.people[v.you], canSign = mine && !mine.signedAt && v.status === "waiting";
      app.innerHTML =
        '<div class="sk-top no-print"><p class="sk-status is-' + esc(v.status) + '">' + esc(STATUS[v.status] || "") + "</p><h1 class='sk-title'></h1><p class='sk-lead' data-sum></p></div>" +
        '<article class="sk-doc"><div class="sk-body"></div><div class="sk-file" hidden></div><section class="sk-sigs"><h2>Signatures</h2><div data-sigs></div></section><section class="sk-rec"><h2>Signing record</h2><dl></dl></section></article>' +
        '<div data-act class="no-print"></div>' +
        '<div class="sk-acts no-print"><button type="button" class="btn btn-ghost btn-sm" data-print>Print or save as PDF</button>' + (v.dates.length ? '<button type="button" class="btn btn-ghost btn-sm" data-ics>Add the dates to my calendar</button>' : "") +
        '<button type="button" class="btn btn-ghost btn-sm" data-mylink>Copy my private link</button></div>';
      $(".sk-title", app).textContent = v.title;
      var left = v.people.filter(function (p) { return !p.signedAt; }).map(function (p) { return p.name; });
      $("[data-sum]", app).textContent = v.status === "signed" ? "Print it or save it as a PDF now. We keep it until " + day(v.keepUntil) + ", and the person who made it can delete it sooner."
        : canSign ? "Hello " + mine.name + ". Read the whole agreement below. If you agree, sign at the bottom." + (v.signBy ? " Please sign by " + day(v.signBy) + "." : "") + " The person who made it can see that you've opened it."
        : v.status === "waiting" ? "Still to sign: " + left.join(", ") + "." + (v.signBy ? " Sign by " + day(v.signBy) + "." : "")
        : v.status === "scheduled" ? "It goes out on " + day(v.sendOn) + "." : v.status === "declined" ? "Nobody else can sign this one. Agree on the changes and make a new one." : "Nobody can sign this one any more.";
      $(".sk-body", app).textContent = v.text;
      $(".sk-body", app).hidden = !v.text;
      if (v.file) {
        var f = $(".sk-file", app); f.hidden = false;
        f.innerHTML = "<p>The document to sign: <strong></strong></p><button type='button' class='btn btn-primary btn-sm no-print'>Open the document</button><p class='sk-msg' role='status'></p>";
        $("strong", f).textContent = v.file.name;
        $("button", f).addEventListener("click", function () { openFile(f); });
      }
      var sigs = $("[data-sigs]", app);
      v.people.forEach(function (p) {
        var d = document.createElement("div"); d.className = "sk-sig";
        d.innerHTML = "<div class='sk-mark'></div><p class='sk-who'><strong></strong> <span></span></p><p class='sk-when'></p>";
        if (p.img && /^data:image\/png;base64,/.test(p.img)) { var im = new Image(); im.src = p.img; im.alt = "Signature of " + p.name; $(".sk-mark", d).appendChild(im); }
        else $(".sk-mark", d).textContent = p.signedAs || "";
        $("strong", d).textContent = p.name; $("span", d).textContent = p.role;
        $(".sk-when", d).textContent = p.signedAt ? "Signed as " + p.signedAs + ", " + stamp(p.signedAt) : p.declinedAt ? "Said no, " + stamp(p.declinedAt) + (p.note ? ": " + p.note : "") : "Not signed yet" + (p.openedAt ? ". Opened " + stamp(p.openedAt) : "");
        sigs.appendChild(d);
      });
      var dl = $(".sk-rec dl", app), row = function (k, t) { var a = document.createElement("dt"), b = document.createElement("dd"); a.textContent = k; b.textContent = t; dl.appendChild(a); dl.appendChild(b); };
      row("Agreement", v.title + ", number " + v.id);
      row("Made", stamp(v.created));
      if (v.file) row("Document", v.file.name + ", fingerprint (SHA-256) " + v.file.sha);
      row("Fingerprint", v.hash + ". Every signature above is for this exact version.");
      row("How links were sent", v.delivery === "email" ? "Each person got their own link by email from " + location.hostname + ". It was made by " + v.madeBy + ", who confirmed that address with a code." : "The person who made the agreement passed each person their link. " + location.hostname + " did not check who opened it.");
      $("[data-print]", app).addEventListener("click", function () { window.print(); });
      if ($("[data-ics]", app)) $("[data-ics]", app).addEventListener("click", function () { saveDates(v.title, v.dates); });
      $("[data-mylink]", app).addEventListener("click", function () { copy(location.origin + "/sign/#" + key.id + "." + key.who + "." + key.token, this); });
      if (canSign) signForm($("[data-act]", app), mine);
      if (v.you === "m") manage($("[data-act]", app));
    }
    function openFile(f) {
      var m = $(".sk-msg", f), w = window.open("", "_blank");
      m.textContent = "Opening...";
      fetch("/api/sign/file", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(key) }).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) {
        var url = URL.createObjectURL(new Blob([b], { type: "application/pdf" }));
        if (w) w.location = url; else save(b, V.file.name);
        m.textContent = ""; fileOpened = true;
      }).catch(function () { if (w) w.close(); m.textContent = "The document couldn't be opened. Try again."; });
    }
    function signForm(el, me) {
      el.innerHTML = '<form class="sk-panel" novalidate data-clarity-mask="true"><h2 class="sk-h">Sign it</h2><label class="sk-f">Type your full name<input name="name" autocomplete="name"></label>' +
        '<p class="sk-lab" id="sk-dl">Draw your signature <span>(optional)</span></p><canvas class="sk-pad" width="1000" height="300" role="img" aria-labelledby="sk-dl"></canvas><button type="button" class="sk-link" data-clear>Clear the drawing</button>' +
        '<label class="sk-tick"><input type="checkbox" name="agree"> <span></span></label>' +
        '<div class="sk-acts"><button type="submit" class="btn btn-primary">Sign the agreement</button><button type="button" class="btn btn-ghost" data-no>I don\'t agree</button></div>' +
        '<div data-nobox hidden><label class="sk-f">What would need to change? <span>(optional, everyone sees it)</span><textarea name="note" rows="3" maxlength="500"></textarea></label><button type="button" class="btn btn-ghost btn-sm" data-sure>Send my no</button></div><p class="sk-msg" role="status" aria-live="polite"></p></form>';
      $(".sk-tick span", el).textContent = "I am " + me.name + ". I've read the whole agreement, I agree to it, and I'm signing it electronically.";
      var form = $("form", el), cv = $("canvas", el), g = cv.getContext("2d"), drawn = false, on = false, msg = $(".sk-msg", form), busy = false;
      g.lineWidth = 5; g.lineCap = g.lineJoin = "round"; g.strokeStyle = "#14110c";
      var at = function (e) { var r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
      cv.addEventListener("pointerdown", function (e) { on = true; cv.setPointerCapture(e.pointerId); var p = at(e); g.beginPath(); g.moveTo(p[0], p[1]); e.preventDefault(); });
      cv.addEventListener("pointermove", function (e) { if (!on) return; var p = at(e); g.lineTo(p[0], p[1]); g.stroke(); drawn = true; });
      ["pointerup", "pointercancel"].forEach(function (t) { cv.addEventListener(t, function () { on = false; }); });
      $("[data-clear]", el).addEventListener("click", function () { g.clearRect(0, 0, cv.width, cv.height); drawn = false; });
      var say = function (t, bad) { msg.textContent = t; msg.classList.toggle("is-bad", !!bad); };
      function small() { var c = document.createElement("canvas"); c.width = 500; c.height = 150; c.getContext("2d").drawImage(cv, 0, 0, 500, 150); return c.toDataURL("image/png"); }
      function send(route, body) {
        if (busy) return; busy = true; say("One moment...");
        api(route, Object.assign({}, key, body)).then(function (j) { busy = false; if (!j._ok) { say(j.error, true); return; } draw(j); window.scrollTo(0, 0); });
      }
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        if (V.file && !fileOpened) { say("Open the document and read it first. The button is above.", true); return; }
        if (form.elements.name.value.trim().length < 2) { say("Type your full name to sign.", true); form.elements.name.focus(); return; }
        if (!form.elements.agree.checked) { say("Tick the box to say you've read it and agree.", true); return; }
        send("sign", { name: form.elements.name.value.trim(), img: drawn ? small() : "", agree: true, hash: V.hash });
      });
      $("[data-no]", el).addEventListener("click", function () { $("[data-nobox]", el).hidden = false; form.elements.note.focus(); });
      $("[data-sure]", el).addEventListener("click", function () { send("decline", { note: form.elements.note.value }); });
    }
    function manage(el) {
      el.innerHTML = '<div class="sk-panel"><h2 class="sk-h">Your controls</h2><div data-links></div><div class="sk-acts">' +
        (V.delivery === "email" && V.status === "waiting" ? '<button type="button" class="btn btn-ghost btn-sm" data-do="remind">Remind whoever hasn\'t signed</button>' : "") +
        (/waiting|scheduled/.test(V.status) ? '<button type="button" class="btn btn-ghost btn-sm" data-do="cancel">Cancel it</button>' : "") +
        '<button type="button" class="btn btn-ghost btn-sm" data-do="delete">Delete it for everyone</button></div><p class="sk-msg" role="status" aria-live="polite"></p></div>';
      var msg = $(".sk-msg", el), armed = "";
      if (V.status === "waiting") V.people.forEach(function (p) {
        if (p.signedAt || !p.link) return;
        var r = document.createElement("div"); r.className = "sk-linkrow";
        r.innerHTML = "<p><strong></strong> <span></span></p><input readonly><div class='sk-acts'><button type='button' class='btn btn-ghost btn-sm'>Copy link</button></div>";
        $("strong", r).textContent = p.name; $("span", r).textContent = p.role; var inp = $("input", r); inp.value = p.link; inp.setAttribute("aria-label", "Link for " + p.name);
        $("button", r).addEventListener("click", function () { copy(p.link, this, inp); });
        $("[data-links]", el).appendChild(r);
      });
      el.addEventListener("click", function (e) {
        var b = e.target.closest("[data-do]"); if (!b) return;
        var what = b.dataset.do;
        if (what !== "remind" && armed !== what) { armed = what; msg.textContent = what === "delete" ? "This removes the agreement and every signature, for everyone. Make sure each person has their own copy. Press Delete again to do it." : "Nobody will be able to sign it. Press Cancel again to do it."; return; }
        armed = ""; msg.textContent = "One moment...";
        api(what, key).then(function (j) {
          if (!j._ok) { msg.textContent = j.error; return; }
          if (what === "delete") { try { sessionStorage.removeItem("sign-link"); } catch (_) {} app.innerHTML = '<h1 class="sk-title">Deleted</h1><p class="sk-lead">Nobody can open it here any more.</p>'; return; }
          if (what === "remind") { msg.textContent = j.failed.length ? "We couldn't email " + j.failed.join(", ") + "." : "Reminder sent."; return; }
          draw(j);
        });
      });
    }
    /* While signatures are still coming in, look again every minute. Never while this person still has the
       signing form open (it would wipe what they typed) or a confirm step armed. */
    var polls = 0, quiet = function () { return !V || !key || document.hidden || !/waiting|scheduled/.test(V.status) || $("form.sk-panel", app) || /again to do it|One moment/.test(app.textContent); };
    setInterval(function () {
      if (quiet() || ++polls > 30) return;   // a minute apart, for half an hour of looking at the page
      api("view", key).then(function (j) {
        if (j._ok && !quiet() && JSON.stringify([j.status, j.people.map(function (p) { return [p.signedAt, p.declinedAt, p.openedAt]; })]) !== JSON.stringify([V.status, V.people.map(function (p) { return [p.signedAt, p.declinedAt, p.openedAt]; })])) draw(j);
      });
    }, 60000);
    window.addEventListener("hashchange", function () { if (location.hash.length > 60) start(); });
    start();
  }
  window.SignKit = { panel: panel, saveDates: saveDates };
  var app = $("#sign-app");
  if (app) page(app);
})();
