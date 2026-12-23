/* ============================================================
   listyourcar.ca — shared chrome and helpers
   Formatting, the header behaviour every page needs, the scroll
   motion system, and the per-page dispatch. Auction behaviour
   lives in auction.js; valuation lives in valuation.js.
   ============================================================ */

const D = window.LYC_DATA;
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ---------- Formatting ---------- */
const titleCase = (s) => String(s).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const fmtPrice = (n) => "$" + Number(n).toLocaleString("en-CA");
const fmtKm = (n) => Number(n).toLocaleString("en-CA") + " km";
const cityName = (slug) => (D.CITIES.find((c) => c.slug === slug) || {}).name || slug || "Canada";
const cityBySlug = (slug) => D.CITIES.find((c) => c.slug === slug) || null;
const qs = () => new URLSearchParams(location.search);

/* Set/refresh SEO + Open Graph tags on JS-rendered pages. */
function setSeo({ title, desc, canonical, image }) {
  if (title) document.title = title;
  const meta = (sel, attr, key, val) => {
    if (!val) return;
    let el = document.head.querySelector(sel);
    if (!el) { el = document.createElement("meta"); el.setAttribute(attr, key); document.head.appendChild(el); }
    el.setAttribute("content", val);
  };
  if (desc) meta('meta[name="description"]', "name", "description", desc);
  meta('meta[property="og:title"]', "property", "og:title", title);
  meta('meta[property="og:description"]', "property", "og:description", desc);
  meta('meta[property="og:type"]', "property", "og:type", "website");
  meta('meta[property="og:image"]', "property", "og:image", image);
  meta('meta[name="twitter:card"]', "name", "twitter:card", image ? "summary_large_image" : "summary");
  if (canonical) {
    let link = document.head.querySelector('link[rel="canonical"]');
    if (!link) { link = document.createElement("link"); link.rel = "canonical"; document.head.appendChild(link); }
    link.href = canonical;
  }
}

function statCard(n, label) {
  return `<div class="stat"><div class="stat-num">${n}</div><div class="stat-label">${label}</div></div>`;
}

/* ============================================================
   Header: mobile toggle, "More" disclosure, footer year
   ============================================================ */
function initChrome() {
  const yr = $("#year");
  if (yr) yr.textContent = new Date().getFullYear();

  const toggle = $(".nav-toggle");
  const links = $(".nav-links");
  if (toggle && links) {
    toggle.addEventListener("click", () => {
      const open = links.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
  }

  // Menu disclosures ("Tools", "More"): click to open, outside-click or Esc to close, one open at a time.
  const menus = $$(".nav-more").map((el) => ({ el, btn: $(".nav-more-btn", el) }));
  const close = (m) => { m.el.removeAttribute("aria-expanded"); m.btn.setAttribute("aria-expanded", "false"); };
  menus.forEach((m) => m.btn.addEventListener("click", () => {
    const open = m.el.getAttribute("aria-expanded") === "true";
    menus.forEach(close);
    if (!open) { m.el.setAttribute("aria-expanded", "true"); m.btn.setAttribute("aria-expanded", "true"); }
  }));
  if (menus.length) {
    document.addEventListener("click", (e) => { menus.forEach((m) => { if (!m.el.contains(e.target)) close(m); }); });
    document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; const open = menus.find((m) => m.el.getAttribute("aria-expanded") === "true"); menus.forEach(close); if (open) open.btn.focus(); });
  }

  initImageFallback();
  initMotion();
}

/* A photo that fails to load should degrade to a labelled placeholder,
   not an empty box. Networks, ad blockers and corporate proxies all
   drop images unpredictably, and an empty frame reads as "the site is
   broken". Capture phase, because error events don't bubble. */
function initImageFallback() {
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (!img || img.tagName !== "IMG" || img.dataset.failed) return;
    img.dataset.failed = "1";
    if (img.parentElement) img.parentElement.classList.add("img-failed");
    img.remove();
  }, true);
}

/* ============================================================
   Motion: nav scroll state, scroll reveal, stagger, count-ups.
   Everything degrades to "just show it" under reduced motion.
   ============================================================ */
function initMotion() {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const header = $(".site-header");
  if (header) {
    const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 12);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  // Tag direct children of [data-stagger] so they reveal in sequence.
  $$("[data-stagger]").forEach((grid) => {
    [...grid.children].forEach((child, i) => {
      child.classList.add("reveal", `reveal-delay-${Math.min(i + 1, 5)}`);
    });
  });

  const revealEls = $$(".reveal, .reveal-left");
  if (reduce) {
    revealEls.forEach((el) => el.classList.add("is-visible"));
  } else if ("IntersectionObserver" in window) {
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("is-visible"); obs.unobserve(e.target); }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
    revealEls.forEach((el) => obs.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("is-visible"));
  }

  if (!reduce && "IntersectionObserver" in window) {
    const countObs = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { animateCount(e.target); countObs.unobserve(e.target); }
      });
    }, { threshold: 0.5 });
    $$(".count").forEach((el) => countObs.observe(el));
  }
}

function animateCount(el) {
  const raw = el.dataset.value || el.textContent.trim();
  el.dataset.value = raw;
  const prefix = (raw.match(/^[^\d]*/) || [""])[0];
  const suffix = (raw.match(/[^\d.]*$/) || [""])[0];
  const num = parseFloat(raw.replace(/[^\d.]/g, ""));
  if (isNaN(num)) return;
  const dur = 1100, start = performance.now(), dec = String(num).includes(".");
  const tick = (now) => {
    const p = Math.min((now - start) / dur, 1);
    const cur = num * (1 - Math.pow(1 - p, 3));
    el.textContent = prefix + (dec ? cur.toFixed(1) : Math.floor(cur)) + suffix;
    if (p < 1) requestAnimationFrame(tick); else el.textContent = raw;
  };
  requestAnimationFrame(tick);
}

/* ============================================================
   Contact form (contact.html). One form, one intake and one ending
   per topic. Links can open it on a topic: contact.html?subject=dealer
   (also ?topic=), and prefill &dealership=, &car= or &about=.
   Posts via config.js to the Netlify Form "lead", kind unchanged.
   ============================================================ */
const CONTACT_TOPICS = {
  selling: {
    label: "Selling my car", ask: "Your question *", button: "Send my question",
    tip: `Want offers now? You don't need to write to us: <a class="link-inline" href="start.html?path=dealers">send your car to several buyers near you</a>.`,
    done: (f) => ({
      head: `Thanks, ${f.name}. We have your question about selling ${f.car ? "your " + f.car : "your car"}.`,
      text: `We read every message and reply to ${f.email}. You don't have to wait for us to start:`,
      next: [["start.html?path=dealers", "Find buyers for my car"], ["/", "See what it's worth"], ["how-it-works.html", "How selling works"]],
    }),
  },
  buying: {
    label: "Buying a car", ask: "Your question *", button: "Send my question",
    done: (f) => ({
      head: `Thanks, ${f.name}. We have your question about buying a car.`,
      text: `We read every message and reply to ${f.email}. In the meantime:`,
      next: [["auctions.html#buyers", "Hear when auctions open"], ["/skip-the-dealer/#buyers", "What to check when you buy from an owner"], ["/used-car-dealers/", "Used car dealers by city"]],
    }),
  },
  dealer: {
    label: "Adding my dealership", ask: "Anything else we should know?", optional: true, button: "Send my dealership's details",
    tip: `More than 4,300 dealers are already in our network. <a class="link-inline" href="dealers.html#claim">Check for yours first</a>: if it's there, you can tell us right away where seller requests should go.`,
    done: (f) => ({
      head: `Thanks, ${f.name}. We have the details for ${f.dealership}.`,
      text: `A person checks each dealership before it's added, and we'll write to ${f.email} about yours. Once it's in, sellers near you can pick you, and you choose where their requests go on the For dealers page.`,
      next: [["find-buyers.html", "See the buyer map sellers use"], ["auctions.html", "How auctions will work"]],
    }),
  },
  "dealer-question": {
    label: "A question from a dealership", ask: "Your question *", button: "Send my question",
    tip: `To correct your listing, or to start or stop seller requests, <a class="link-inline" href="dealers.html#claim">find your dealership here</a> instead.`,
    done: (f) => ({
      head: `Thanks, ${f.name}. We have your question from ${f.dealership}.`,
      text: `We read every message and reply to ${f.email}. In the meantime:`,
      next: [["dealers.html#claim", "Check what sellers see about you"], ["auctions.html", "How auctions will work"]],
    }),
  },
  correction: {
    label: "Something on the site is wrong", ask: "What's wrong, and what should it say? *", button: "Report it",
    done: (f) => ({
      head: `Thanks for telling us, ${f.name}.`,
      text: `We'll look into it and correct what's wrong. If we have a question, we'll write to ${f.email}.`,
      next: [["/tools/", "See all the tools"], ["index.html", "Back to the home page"]],
    }),
  },
  other: {
    label: "Something else", ask: "Message *", button: "Send message",
    done: (f) => ({
      head: `Thanks, ${f.name}. We have your message.`,
      text: `We read every message and reply to ${f.email}.`,
      next: [["how-it-works.html", "How the site works"], ["/tools/", "See all the tools"]],
    }),
  },
};

function initContactForm() {
  const f = document.getElementById("contact-page-form");
  if (!f) return;
  const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const btn = $('button[type="submit"]', f), err = $("#contact-err"), tip = $("#contact-tip"), done = $("#contact-done");
  const topicOf = () => CONTACT_TOPICS[f.topic.value];

  // Show the chosen topic's questions; the rest are hidden and disabled, so they are never sent.
  const show = () => {
    const t = topicOf();
    $$("[data-topics]", f).forEach((box) => {
      const on = box.dataset.topics.split(" ").includes(f.topic.value);
      box.hidden = !on;
      $$("input", box).forEach((i) => { i.disabled = !on; });
    });
    $("#contact-message-label").textContent = t ? t.ask : "Message *";
    f.message.required = !(t && t.optional);
    btn.textContent = t ? t.button : "Send message";
    tip.innerHTML = (t && t.tip) || "";
    tip.hidden = !tip.innerHTML;
  };

  const q = qs();
  const wanted = String(q.get("subject") || q.get("topic") || "").toLowerCase();
  if (Object.prototype.hasOwnProperty.call(CONTACT_TOPICS, wanted)) f.topic.value = wanted;
  show();
  [["dealership", "dealership"], ["car", "car"], ["about", "about_page"]].forEach(([key, name]) => {
    const v = (q.get(key) || "").slice(0, 200);
    if (v) $$(`[name="${name}"]`, f).forEach((i) => { i.value = v; });
  });
  f.topic.addEventListener("change", show);

  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const t = topicOf();
    if (!t) { err.textContent = "Choose what it's about."; f.topic.focus(); return; }
    err.textContent = "";
    const v = {};
    new FormData(f).forEach((val, key) => { v[key] = String(val).trim(); });
    // The lead email shows subject and message, so the topic and its answers go in both.
    const answers = [
      ["Dealership", v.dealership], ["Where", v.dealer_city], ["Website", v.dealer_website], ["Phone", v.phone], ["Makes", v.makes],
      ["Car", v.car], ["City", v.city], ["Page or dealer", v.about_page],
    ].filter(([, a]) => a).map(([k, a]) => `${k}: ${a}`);
    const detail = v.dealership || v.car || v.about_page || v.subject;
    btn.disabled = true; btn.textContent = "Sending…";
    const r = await window.submitForm({
      ...v,
      _subject: "listyourcar.ca contact form",
      subject: t.label + (detail ? ": " + detail : ""),
      message: [answers.join("\n"), v.message].filter(Boolean).join("\n\n"),
    });
    btn.disabled = false; btn.textContent = t.button;
    if (!r.ok) {
      err.innerHTML = `That didn't go through, so we haven't received it. Try again, or email <a class="link-inline" href="mailto:contact@listyourcar.ca">contact@listyourcar.ca</a>.`;
      return;
    }
    const safe = Object.fromEntries(Object.entries(v).map(([k, a]) => [k, esc(a)]));
    const end = t.done(safe);
    done.innerHTML = `<h2>${end.head}</h2><p>${end.text}</p>
      <div class="hero-actions">${end.next.map(([href, text], i) => `<a class="btn ${i ? "btn-ghost" : "btn-primary"}" href="${href}">${text}</a>`).join("")}</div>`;
    f.reset();
    f.hidden = true;
    $("#contact-lead").hidden = true;
    done.hidden = false;
    done.focus();
    done.scrollIntoView({ block: "center" });
  });
}

/* ============================================================
   Dispatch — page behaviour keyed off <body data-page="...">
   ============================================================ */
document.addEventListener("DOMContentLoaded", () => {
  initChrome();
  initContactForm();
  const page = document.body.dataset.page;
  ({
    home:      () => window.homeAuctions && window.homeAuctions(),
    value:     () => window.pageValue && window.pageValue(),
    auctions:  () => window.pageAuctions && window.pageAuctions(),
    auction:   () => window.pageAuction && window.pageAuction(),
    sell:      () => window.pageSell && window.pageSell(),
    car:       () => window.pageCar && window.pageCar(),
    dashboard: () => window.pageAuctionDashboard && window.pageAuctionDashboard(),
    dealers:   () => window.pageDealers && window.pageDealers(),
    buyers:    () => window.pageBuyerMap && window.pageBuyerMap(),
    dealer:    () => window.pageDealer && window.pageDealer(),
    compare:   () => window.pageCompare && window.pageCompare(),
    start:     () => window.pageStart && window.pageStart(),
    listing:   () => window.pageListing && window.pageListing(),
    city:      () => window.pageCity && window.pageCity(),
    model:     () => window.pageModel && window.pageModel(),
  }[page] || (() => {}))();
});
