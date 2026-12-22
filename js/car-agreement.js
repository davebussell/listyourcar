/* car-agreement.js: the builder on /tools/agreement/ (page written by seo-tools.js).
 * Runs in the browser. Nothing typed here leaves it unless the visitor uses "Get it signed online" (js/sign.js). */
(function () {
  "use strict";
  var form = document.getElementById("car-agreement");
  if (!form) return;
  var $ = function (s, r) { return (r || document).querySelector(s); }, all = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var PROV = JSON.parse($("#ag-prov").textContent), out = $("#ag-out"), signBox = $("#ag-sign");
  var v = function (n) { return String((form.elements[n] || {}).value || "").trim(); }, on = function (n) { return form.elements[n].checked; };
  var kind = function () { return form.querySelector("[name=kind]:checked").value; };
  var names = function (n) { return v(n).split(/\s*,\s*|\s+and\s+/).filter(Boolean); };
  /* An amount we can't read ("25k") becomes a blank to fill in, never a guess. */
  var cash = function (n) { if (v(n) && !/^\$?\s*[\d,\s]+(\.\d{1,2})?$/.test(v(n))) return "[amount in dollars]"; var x = Number(v(n).replace(/[^0-9.]/g, "")); return x > 0 ? "$" + x.toLocaleString("en-CA", { minimumFractionDigits: x % 1 ? 2 : 0, maximumFractionDigits: 2 }) : ""; };
  var day = function (n) { return v(n) ? new Date(v(n) + "T12:00:00").toLocaleDateString("en-CA", { weekday: "long", year: "numeric", month: "long", day: "numeric" }) : ""; };
  var at = function (d, t, blank) { return (day(d) || blank) + (v(t) ? " at " + new Date("2000-01-01T" + v(t)).toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" }) : ""); };
  var WORDS = {
    sale: { title: "Car sale agreement", a: "Seller", b: "Buyer" }, deposit: { title: "Deposit agreement for a car", a: "Seller", b: "Buyer" },
    testdrive: { title: "Test drive agreement", a: "Owner", b: "Driver" }, lend: { title: "Agreement to lend or rent a car", a: "Owner", b: "Driver" },
  };
  function show() {
    var k = kind();
    all("[data-kind]", form).forEach(function (el) { el.hidden = el.dataset.kind.split(" ").indexOf(k) < 0; });
    all(".ag-kinds .fchip").forEach(function (c) { c.classList.toggle("active", c.firstElementChild.checked); });
    out.hidden = signBox.hidden = true;
  }
  /* people: who signs, when it goes for online signing. Without it, the text ends in lines for a pen. */
  function build(people) {
    var k = kind(), w = WORDS[k], L = [], n = 0, prov = PROV[v("province")];
    var H = function (t) { L.push("", (++n) + ". " + t.toUpperCase(), ""); }, P = function (t) { L.push(t); };
    var who = function (n, role) { return people ? people.filter(function (p) { return p.role === role; }).map(function (p) { return p.name; }) : names(n); };
    var A = who("owner", w.a).join(" and ") || "[" + w.a + "'s name]", B = who("other", w.b).join(" and ") || "[" + w.b + "'s name]";
    P(w.title.toUpperCase());
    P([v("city"), v("province") === "other" ? "" : prov.name].filter(Boolean).join(", "));
    H("Who this is between");
    P(w.a + ": " + A + ", " + (v("ownerAddr") || "[address]")); P(w.b + ": " + B + ", " + (v("otherAddr") || "[address]"));
    H("The car");
    P([v("year") || "[year]", v("make") || "[make]", v("model") || "[model]"].join(" ") + (v("colour") ? ", " + v("colour") : ""));
    P("VIN: " + (v("vin").toUpperCase() || "[VIN]"));
    if (v("body")) P("Body style: " + v("body")); if (v("fuel")) P("Power: " + v("fuel"));
    var km = Number(v("km").replace(/\D/g, ""));
    P("Odometer: " + (km ? km.toLocaleString("en-CA") + " km" : "[kilometres]") + " when this was written.");
    if (k === "sale" || k === "deposit") {
      H("Price");
      P("The price is " + (cash("price") || "[amount]") + ".");
      if (cash("deposit") || k === "deposit") P("The buyer has paid a deposit of " + (cash("deposit") || "[deposit amount]") + ", which counts toward the price.");
      P("How it's paid: " + (v("paid") || "[for example, bank draft at the handover]") + ". The money goes directly from the buyer to the seller.");
      P("Any sales tax and registration fees are the buyer's, paid when they register the car.");
    }
    if (k === "sale") {
      H("Handover");
      P("The seller gives the buyer the car, its keys and the signed ownership papers on " + at("date", "time", "[date]") + (v("where") ? ", at " + v("where") : "") + ", once the full price is paid.");
      P("Ownership and risk pass to the buyer at that moment. Until then the seller keeps the car insured.");
      if (v("includes")) P("Included with the car: " + v("includes") + ".");
      H("What the seller says about the car");
      P("The seller owns the car and has the right to sell it.");
      P({ none: "No money is owing on it.", payout: "Money is owing on it. The seller pays that off before the handover and shows the buyer proof.", unsure: "The seller isn't sure whether money is owing on it. The buyer should do a lien search before paying." }[v("lien")]);
      P({ none: "The seller knows of no accidents.", yes: "The car has been in at least one accident, described below.", unsure: "The seller doesn't know whether it has been in an accident." }[v("accidents")]);
      P({ clean: "As far as the seller knows, it has never been branded salvage, rebuilt or irreparable.", rebuilt: "It is branded rebuilt.", salvage: "It is branded salvage.", unsure: "The seller doesn't know whether it has ever been branded salvage or rebuilt." }[v("brand")]);
      P("As far as the seller knows, the odometer reading above is true.");
      P("Accidents, repairs and problems the seller knows about: " + (v("issues") || (v("accidents") === "yes" ? "[describe the accident]" : "none")) + ".");
      P({ none: "It is sold without a safety certificate.", included: "The seller provides a valid safety certificate at the handover.", buyer: "The buyer is responsible for getting the safety certificate." }[v("safety")]);
      H("Condition");
      if (on("asis")) P("The car is sold as is. The seller gives no warranty, and repairs after the handover are the buyer's. This doesn't cover anything untrue in section " + (n - 1) + ", or a serious problem the seller knew about and didn't mention.");
      if (on("inspected")) P("The buyer has had the chance to drive the car and have a mechanic of their choice inspect it.");
      if (on("liencheck")) P("The buyer has done a lien search, or chose not to.");
      P("If the seller can't hand over the car as described, the buyer gets everything they paid back.");
      H("After the handover");
      P("The buyer registers the car in their own name within the time their province allows, and doesn't drive it uninsured. Tickets and tolls from before the handover are the seller's. Later ones are the buyer's.");
    }
    if (k === "deposit") {
      H("Holding the car");
      P("The seller keeps the car for the buyer until the end of " + (day("hold") || "[date]") + ", and won't sell it or promise it to anyone else before then.");
      var c = [on("cInspect") && "a mechanic chosen by the buyer inspects the car and the buyer is satisfied", on("cLien") && "a lien search shows no money owing", on("cLoan") && "the buyer's loan is approved"].filter(Boolean);
      if (c.length) { P("The buyer completes the purchase if:"); c.forEach(function (x) { P("- " + x + "."); }); P("The buyer arranges these before that date. If one isn't met, the deposit goes back in full within 3 days."); }
      P({ conditions: c.length ? "If every condition is met and the buyer still doesn't buy, the seller keeps the deposit." : "If the buyer changes their mind, the seller keeps the deposit.", full: "If the buyer changes their mind for any reason, the deposit goes back in full within 3 days.", kept: "If the buyer changes their mind" + (c.length ? " for any other reason" : "") + ", the seller keeps the deposit." }[v("back")]);
      P("If the seller doesn't sell the car to the buyer at this price, the deposit goes back in full within 3 days.");
      P("When you complete the sale, sign a sale agreement as well.");
    }
    if (k === "testdrive" || k === "lend") {
      H(k === "lend" ? "When" : "The drive");
      P("The driver has the car from " + at("start", "startTime", "[date]") + " until " + (v("start") && v("end") && (v("end") < v("start") || (v("end") === v("start") && v("startTime") && v("endTime") && v("endTime") < v("startTime"))) ? "[a date after the start]" : at("end", "endTime", "[date]")) + ".");
      if (v("area")) P("Where it can go: " + v("area") + ".");
      P("Only the driver named here may drive it. They have a valid licence, and won't drive after drinking or using drugs.");
      if (on("licence")) P("The owner has seen the driver's licence.");
      P("It won't be used for deliveries, ride-hailing, racing or towing.");
      if (k === "lend") {
        H("Money");
        P(cash("rent") ? "The driver pays " + cash("rent") + " for " + (v("per") === "total" ? "the whole time" : "each " + v("per")) + ", directly to the owner." : "There is no charge for using the car.");
        if (cash("damage")) P("The driver leaves a damage deposit of " + cash("damage") + ". The owner returns it within 7 days of the car coming back, less the cost of any damage, with an explanation of anything kept.");
        if (v("limit")) P("Kilometres: " + v("limit") + ".");
        P("Fuel or charge: " + (v("gas") || "the car comes back with the same amount") + ".");
        if (v("rules")) { H("Rules"); v("rules").split(/\n+/).forEach(function (r) { if (r.trim()) P("- " + r.trim()); }); }
      }
      H("Insurance, damage and tickets");
      P(on("insOwner") ? "The owner has asked their insurer and says this driver is covered for this use." : "The owner has not confirmed insurance for this driver. Neither of us should start until the owner's insurer has said this driver is covered.");
      P("Tickets, tolls and parking from this time are the driver's.");
      P("If the car is damaged or stolen, the driver tells the owner right away and pays for damage they caused that insurance doesn't cover. They don't pay for theft, weather or damage someone else caused, if they took reasonable care of the car.");
      if (on("insOwner")) P("If the owner was wrong about the insurance, the owner bears the loss that insurance would have covered.");
      P("If it breaks down through no fault of the driver, the owner pays for the repair. The driver doesn't have it repaired without the owner's agreement.");
      if (k === "testdrive") P("This isn't a promise to buy or to sell.");
    }
    if (v("extra")) { H("Also agreed"); P(v("extra")); }
    H("Changes");
    P("This is the whole agreement between us. A change counts only if we all agree to it in writing.");
    H("Signatures");
    P("We have read this agreement, we understand it, and we agree to it.");
    if (people) { P("Signed electronically by:"); people.forEach(function (p) { P("- " + p.name + (p.role ? ", " + p.role.toLowerCase() : "")); }); }
    else signers().forEach(function (p) { P(""); P((p.name || "[" + p.role + "]") + "  ____________________________   Date: ____________"); });
    L.push("", "Made with the free agreement builder at listyourcar.ca, which is not a party to it. General information, not legal advice." + (k === "sale" ? " The province's own transfer forms still have to be signed." : ""));
    return L.join("\n");
  }
  function signers() {
    var w = WORDS[kind()], r = [];
    [["owner", w.a], ["other", w.b]].forEach(function (x) { var list = names(x[0]); (list.length ? list : [""]).forEach(function (n) { r.push({ name: n, role: x[1] }); }); });
    return r;
  }
  function dates() {
    var k = kind();
    return k === "sale" ? [{ label: "Car handover", date: v("date"), time: v("time") }] : k === "deposit" ? [{ label: "Last day the car is held", date: v("hold") }]
      : [{ label: "Car goes out", date: v("start"), time: v("startTime") }, { label: "Car is due back", date: v("end"), time: v("endTime") }];
  }
  form.addEventListener("change", function (e) { if (e.target.name === "kind") show(); });
  form.addEventListener("input", function () { signBox.hidden = true; out.hidden = true; });
  form.elements.vin.addEventListener("blur", function () { var x = v("vin"); $("#ag-vin").hidden = !x || /^[A-HJ-NPR-Z0-9]{17}$/i.test(x); });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    $("#ag-text").textContent = build();
    var k = kind();
    $("#ag-ink").innerHTML = k !== "sale" ? "" : "<p><strong></strong> <span></span></p>";
    if ($("#ag-ink p")) { $("#ag-ink strong").textContent = PROV[v("province")].name + ":"; $("#ag-ink span").textContent = PROV[v("province")].ink; }
    $("[data-cal]", out).hidden = !dates().some(function (d) { return d.date; });
    out.hidden = false; signBox.hidden = true;
    out.scrollIntoView({ block: "start" });
    try { if (window.gtag) window.gtag("event", "agreement_made", { kind: k, province: v("province") }); } catch (_) {}
  });
  $("[data-print]", out).addEventListener("click", function () { window.print(); });
  $("[data-cal]", out).addEventListener("click", function () { window.SignKit.saveDates(WORDS[kind()].title, dates().filter(function (d) { return d.date; })); });
  $("[data-copy]", out).addEventListener("click", function () {
    var b = this;
    (navigator.clipboard ? navigator.clipboard.writeText($("#ag-text").textContent) : Promise.reject()).then(function () { b.textContent = "Copied"; }).catch(function () {
      var r = document.createRange(); r.selectNodeContents($("#ag-text")); var s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = "Selected: press copy";
    }).then(function () { setTimeout(function () { b.textContent = "Copy the text"; }, 2500); });
  });
  $("[data-sign]", out).addEventListener("click", function () {
    var gaps = ($("#ag-text").textContent.match(/\[[^\]\n]+\]/g) || []);
    if (gaps.length) { $("#ag-ink").innerHTML = "<p class='field-note is-error' role='alert'></p>"; $("#ag-ink p").textContent = "Fill in the blanks first, so nobody signs an unfinished agreement: " + gaps.filter(function (x, i) { return gaps.indexOf(x) === i; }).join(", ") + "."; return; }
    var w = WORDS[kind()];
    signBox.hidden = false;
    window.SignKit.panel(signBox, { kind: kind, roles: [w.a, w.b], getPeople: signers, getText: build, getDates: dates });
    signBox.scrollIntoView({ block: "start" });
  });
  /* A link from a listing or the estimate can fill in the car: ?year=&make=&model=&mileage=&kind= */
  var q = new URLSearchParams(location.search);
  [["year", "year"], ["make", "make"], ["model", "model"], ["mileage", "km"], ["vin", "vin"], ["price", "price"]].forEach(function (p) { if (q.get(p[0])) form.elements[p[1]].value = q.get(p[0]).slice(0, 60); });
  if (WORDS[q.get("kind")]) form.querySelector('[name=kind][value="' + q.get("kind") + '"]').checked = true;
  show();
})();
