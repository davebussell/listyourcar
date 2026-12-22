/* ============================================================
   listyourcar.ca: Tools (Dave, Dec 22, 2026). Required by build-seo.js.
   Writes /tools/ (the hub), /tools/agreement/ (the builder, js/car-agreement.js),
   /tools/paperwork/ (what each province asks for) and /sign/ (js/sign.js, noindex).

   Every rule in PROV comes from the page linked beside it, read on CHECKED (Saskatchewan's is PLEA, not SGI).
   Recheck the page before changing the date.
   ============================================================ */
const CHECKED = "December 22, 2026";
const PROV = {
  ontario: { name: "Ontario", ink: "ServiceOntario asks for an original bill of sale signed by both of you, so print this one and sign it in pen too. The bill of sale inside the information package also works.",
    points: ["The seller must buy the Used Vehicle Information Package (UVIP) and give it to the buyer.", "The seller signs the Application for Transfer on the back of the ownership permit and keeps the licence plates.", "The bill of sale has to be an original, signed and dated by both of you. It can be handwritten.", "The buyer registers the car within 6 days, and pays the sales tax then, not to the seller.", "A safety standards certificate from a licensed mechanic is part of the paperwork where one is required. Ask ServiceOntario about your car."],
    src: [["Ontario: buy or sell a used vehicle", "https://www.ontario.ca/page/buy-or-sell-used-vehicle-ontario"]] },
  "british-columbia": { name: "British Columbia", ink: "ICBC doesn't accept electronic signatures on its Transfer/Tax Form (APV9T). Sign that form in pen. This agreement sits beside it.",
    points: ["You both complete and sign the Transfer/Tax Form (APV9T), all four pages, in pen.", "The seller signs the vehicle registration and gives it to the buyer.", "Take both to an Autoplan broker to change the owner. Going together is simplest."],
    src: [["ICBC: buying a used vehicle", "https://icbc.com/vehicle-registration/buy-vehicle/buy-a-used-vehicle/Pages/Default.aspx"], ["ICBC: selling a used vehicle", "https://www.icbc.com/vehicle-registration/sell-vehicle/Pages/Selling-a-used-vehicle.aspx"]] },
  alberta: { name: "Alberta", ink: "Ask the registry agent whether they take an electronic signature before you go. If you're not sure, print this and sign it in pen.",
    points: ["A bill of sale is needed to change the owner. Alberta publishes a standard form (REG3126).", "It must have both people's full names and addresses, the VIN, the make, model, style, colour and year, the price, and both signatures.", "The buyer should ask a registry agent for a lien search on the VIN before paying."],
    src: [["Alberta: standard bill of sale", "https://www.alberta.ca/standard-bill-sale"], ["Alberta: buying from a private seller", "https://www.alberta.ca/buying-vehicle-private-seller"]] },
  quebec: { name: "Quebec", ink: "This agreement is the sales contract between you. The transfer itself happens at the SAAQ or on SAAQclic.",
    points: ["The SAAQ recommends a sales contract, because the registration certificate isn't proof of ownership.", "Many passenger vehicles under 25 years old can be transferred online: the seller starts it on SAAQclic and the buyer accepts it. The buyer shouldn't drive away before that.", "Otherwise, you normally go together to an SAAQ service centre.", "The buyer should check for debts on the car in the RDPRM register."],
    src: [["SAAQ: transferring a vehicle between individuals (PDF)", "https://saaq.gouv.qc.ca/blob/saaq/documents/publications/transferring-vehicle-between-individuals.pdf"], ["CAA-Québec: private sales at the SAAQ (French)", "https://www.caaquebec.com/fr/salle-de-presse/nouvelles/vente-de-vehicule-d-occasion-usage-prudent-de-la-procuration-et-conseils-pratiques"]] },
  manitoba: { name: "Manitoba", ink: "Ask your Autopac agent whether they take an electronic signature before you go. If you're not sure, print this and sign it in pen.",
    points: ["Every seller and every buyer must sign the bill of sale. You can write your own or use MPI's.", "The seller completes and signs the Transfer of Ownership Document on the back of the registration.", "The buyer needs a valid Certificate of Inspection to register the car."],
    src: [["MPI: buying and selling a vehicle", "https://www.mpi.mb.ca/Pages/buy-sell-vehicle.aspx"], ["MPI: bill of sale (PDF)", "https://www.mpi.mb.ca/en/PDFs/BillofSaleSample.pdf"]] },
  saskatchewan: { name: "Saskatchewan", ink: "Ask SGI or your motor licence issuer whether they take an electronic signature before you go.",
    points: ["The buyer collects the bill of sale and the Transfer of Ownership attached to the seller's registration certificate.", "This comes from PLEA, a public legal education group. Confirm it with SGI, which runs the registry."],
    src: [["PLEA Saskatchewan: buying a used vehicle", "https://plea.org/consumer-protection-1/vehicles/buying-a-used-vehicle"]] },
  "new-brunswick": { name: "New Brunswick", ink: "Ask Service New Brunswick whether they take an electronic signature before you go.",
    points: ["A bill of sale is required for every change of owner. The province has a template, but you don't have to use it.", "The registered owner signs both pages of the registration certificate, with the buyer's name and address on the transfer part."],
    src: [["New Brunswick: accepted bills of sale (PDF)", "https://www2.gnb.ca/content/dam/gnb/Departments/fin/pdf/Taxes-Impots/pvt-tpv/PVTB-102.pdf"], ["New Brunswick: vehicle registration", "https://www.gnb.ca/en/topic/driving-transportation/registration-inspection/motor-vehicle-registration.html"]] },
  "nova-scotia": { name: "Nova Scotia", ink: "The registry form needs the seller's signature on the certificate itself. This agreement sits beside it.",
    points: ["The registered owner signs the back of the Certificate of Registration.", "The seller also fills in the Transfer of Title Certificate of Sale (Part 1) and gives it to the buyer."],
    src: [["Nova Scotia: transferring a vehicle", "https://novascotia.ca/sns/rmv/registration/vetrans.asp"]] },
  "newfoundland-and-labrador": { name: "Newfoundland and Labrador", ink: "Ask Motor Registration whether they take an electronic signature on the bill of sale.",
    points: ["Every registered owner has to agree to the sale and sign the bill of sale.", "The buyer transfers the car within 10 days. It can be done online at MyGovNL.", "The buyer needs a safety inspection certificate from the last 30 days and the signed insurance declaration on the back of the seller's permit."],
    src: [["Newfoundland and Labrador: buying privately", "https://www.gov.nl.ca/motorregistration/vehicle-ownership/buying-a-vehicle-private-sale/"], ["Newfoundland and Labrador: vehicle transfer", "https://www.gov.nl.ca/motorregistration/vehicle-ownership/vehicle-transfer/"]] },
  other: { name: "PEI, Yukon, NWT or Nunavut", ink: "We haven't read this registry's rules yet. Call it before the handover and ask what it needs signed.", points: ["We haven't checked the official pages for these four yet. Ask your motor vehicle registry what the seller and the buyer each have to sign and bring."], src: [] },
};

const TOOLS = [
  ["Agreements", [
    ["Agreement builder", "/tools/agreement/", "Sell a car, hold one with a deposit, let someone test drive it or lend it out. Fill it in, print it, or have everyone sign online."],
    ["Paperwork by province", "/tools/paperwork/", "What the seller and the buyer each sign and bring, with the page each rule comes from."],
  ]],
  ["Price", [
    ["What's it worth", "/", "What a dealer would ask, what a private sale brings and what dealers should pay."],
    ["Values by model", "/what-is-my-car-worth/", "Prices by year, kilometres and condition for the models people look up most."],
  ]],
  ["Buyers and sellers", [
    ["Buyer map", "/find-buyers.html", "The dealers near a postal code that buy cars."],
    ["Dealer head to head", "/compare/", "Two dealers side by side, before you choose one."],
    ["Private listing maker", "/start.html?path=private", "One page for your car, with a link you can share anywhere."],
  ]],
];

module.exports = ({ ROOT, ORIGIN, shell, track, esc, breadcrumbLd }) => {
  const fs = require("fs"), path = require("path");
  const ext = ([t, u]) => `<a class="link" href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`;
  const crumbs = (last) => `<nav class="crumbs"><a href="/index.html">Home</a> / ${last === "Tools" ? "Tools" : `<a href="/tools/">Tools</a> / ${esc(last)}`}</nav>`;
  const after = (file, fn) => { const p = path.join(ROOT, file); fs.writeFileSync(p, fn(fs.readFileSync(p, "utf8"))); };
  const css = (h) => h.replace("</head>", `<link rel="stylesheet" href="/css/sign.css?v=1" />\n</head>`);

  /* ---------- /tools/ ---------- */
  shell({
    file: "tools/index.html", dataPage: "static", canonical: `${ORIGIN}/tools/`,
    title: "Free tools for buying, selling and lending a car | listyourcar.ca",
    desc: "Make a car sale agreement and have everyone sign it online, see what each province asks for, check what a car is worth and find the dealers near it.",
    body: `<main class="container section" id="main">
  ${crumbs("Tools")}
  <div class="page-head"><h1>Tools for the whole deal, not just the listing.</h1>
    <p class="lead narrow">Price the car, find the buyer, put what you agreed in writing and get it signed. They're free, and they work whether or not the car is listed here.</p></div>
  ${TOOLS.map(([g, list]) => `<section class="tool-group"><h2>${g}</h2><div class="tool-list">${list.map(([t, u, d]) => `<a class="tool-row" href="${u}"><h3>${t}</h3><p>${d}</p></a>`).join("")}</div></section>`).join("\n  ")}
</main>`,
    jsonld: [breadcrumbLd([["Home", "/"], ["Tools", null]])],
  });
  track(`${ORIGIN}/tools/`, "0.8");

  /* ---------- /tools/agreement/ ---------- */
  const f = (label, name, o = {}) => `<label${o.kind ? ` data-kind="${o.kind}"` : ""}>${label}${o.opt ? ` <em>(${o.opt === true ? "optional" : o.opt})</em>` : ""}${o.area ? `<textarea name="${name}" rows="3" placeholder="${esc(o.ph || "")}"></textarea>` : `<input name="${name}" type="${o.type || "text"}"${o.num ? ' inputmode="numeric"' : ""} autocomplete="off" placeholder="${esc(o.ph || "")}" />`}</label>`;
  const sel = (label, name, opts, kind) => `<label${kind ? ` data-kind="${kind}"` : ""}>${label}<select name="${name}">${opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></label>`;
  const tick = (name, t, kind, on) => `<label class="ag-tick"${kind ? ` data-kind="${kind}"` : ""}><input type="checkbox" name="${name}"${on ? " checked" : ""} /> <span>${t}</span></label>`;
  const row = (...x) => `<div class="form-row">${x.join("")}</div>`;
  shell({
    file: "tools/agreement/index.html", dataPage: "static", canonical: `${ORIGIN}/tools/agreement/`,
    title: "Car sale agreement builder, with online signing | listyourcar.ca",
    desc: "Make a car sale agreement, a deposit agreement, a test drive agreement or an agreement to lend a car. Free, for Canada. Print it, or send it to everyone to sign online.",
    body: `<main class="container section" id="main">
  ${crumbs("Agreement builder")}
  <div class="page-head"><h1>Put the deal in writing, then get it signed.</h1>
    <p class="lead narrow">Answer a few questions and get a plain-language agreement for a private sale, a deposit, a test drive or a loan of the car. Print it, or send each person a link to sign it online.</p></div>
  <form id="car-agreement" class="form-card ag-form" novalidate data-clarity-mask="true">
    <fieldset class="ag-kinds"><legend>What are you agreeing on?</legend><div class="chipbar">
      <label class="fchip"><input type="radio" name="kind" value="sale" checked /> Selling the car</label>
      <label class="fchip"><input type="radio" name="kind" value="deposit" /> Holding it with a deposit</label>
      <label class="fchip"><input type="radio" name="kind" value="testdrive" /> A test drive</label>
      <label class="fchip"><input type="radio" name="kind" value="lend" /> Lending or renting it out</label></div></fieldset>
    ${row(sel("Province or territory", "province", Object.entries(PROV).map(([k, p]) => [k, p.name])), f("Town or city", "city", { opt: true }))}
    <h2>The people</h2>
    ${row(f("Owner or seller, full name", "owner", { ph: "Add a second owner after a comma" }), f("Their address", "ownerAddr"))}
    ${row(f("Buyer or driver, full name", "other", { ph: "Add a second person after a comma" }), f("Their address", "otherAddr"))}
    <h2>The car</h2>
    ${row(f("Year", "year", { num: 1 }), f("Make", "make"))}
    ${row(f("Model and trim", "model"), f("Colour", "colour"))}
    ${row(f("VIN", "vin", { ph: "17 characters, on the ownership" }), f("Odometer, km", "km", { num: 1 }))}
    ${row(f("Body style", "body", { opt: true, ph: "e.g. SUV" }), f("Power", "fuel", { opt: true, ph: "gas, diesel, hybrid, electric" }))}
    <p class="field-note is-error" id="ag-vin" hidden>A VIN has 17 characters and never uses the letters I, O or Q. Check it against the ownership.</p>
    <h2>The terms</h2>
    <div data-kind="sale deposit">
      ${row(f("Price, $", "price", { num: 1 }), f("Deposit paid, $", "deposit", { num: 1, opt: "for a sale, leave empty if none" }))}
      ${f("How the money is paid", "paid", { ph: "e.g. bank draft at the handover" })}
    </div>
    <div data-kind="sale">
      ${row(f("Handover date", "date", { type: "date" }), f("Time", "time", { type: "time", opt: true }))}
      ${f("Where", "where", { opt: true, ph: "e.g. the ServiceOntario on Bank Street" })}
      ${row(sel("Accidents", "accidents", [["none", "None the seller knows of"], ["yes", "Yes, described below"], ["unsure", "The seller doesn't know"]]), sel("Money owing on the car", "lien", [["none", "None"], ["payout", "Yes, paid off before the handover"], ["unsure", "The seller isn't sure"]]))}
      ${row(sel("Branding", "brand", [["clean", "Never branded, as far as the seller knows"], ["rebuilt", "Rebuilt"], ["salvage", "Salvage"], ["unsure", "The seller doesn't know"]]), sel("Safety certificate", "safety", [["none", "Sold without one"], ["included", "Included in the price"], ["buyer", "The buyer will get it"]]))}
      ${f("Accidents, repairs and problems the seller knows about", "issues", { area: 1, ph: "Be specific. Naming a problem here protects both of you." })}
      ${f("What comes with it", "includes", { opt: true, ph: "e.g. winter tires on rims, two keys, roof rack" })}
      ${tick("asis", "Sold as is: no warranty from the seller", "", true)}
      ${tick("inspected", "The buyer has had the chance to have a mechanic look at it")}
      ${tick("liencheck", "The buyer has done, or chosen not to do, a lien search")}
    </div>
    <div data-kind="deposit">
      ${f("Hold the car until", "hold", { type: "date" })}
      ${sel("If the buyer changes their mind", "back", [["conditions", "Deposit goes back only if a condition below isn't met"], ["full", "Deposit goes back in full, whatever the reason"], ["kept", "The seller keeps the deposit"]])}
      ${tick("cInspect", "Condition: the buyer is happy with a mechanic's inspection", "", true)}
      ${tick("cLien", "Condition: a lien search shows no money owing", "", true)}
      ${tick("cLoan", "Condition: the buyer's loan is approved")}
    </div>
    <div data-kind="testdrive lend">
      ${row(f("Starts, date", "start", { type: "date" }), f("Time", "startTime", { type: "time", opt: true }))}
      ${row(f("Back by, date", "end", { type: "date" }), f("Time", "endTime", { type: "time", opt: true }))}
      ${f("Where it can go", "area", { opt: true, ph: "e.g. within Ottawa; no highways" })}
      ${tick("licence", "The owner has seen the driver's valid licence")}
      ${tick("insOwner", "The owner has asked their insurer and knows this driver is covered")}
    </div>
    <div data-kind="lend">
      ${row(f("Price, $", "rent", { num: 1, opt: "empty means no charge" }), sel("Per", "per", [["total", "the whole time"], ["day", "day"], ["week", "week"], ["month", "month"]]))}
      ${row(f("Damage deposit, $", "damage", { num: 1, opt: true }), f("Kilometre limit", "limit", { opt: true, ph: "e.g. 200 km a day, then 20 cents a km" }))}
      ${f("Fuel or charge", "gas", { opt: true, ph: "e.g. back with the same amount" })}
      ${f("Other rules", "rules", { area: 1, opt: true, ph: "e.g. no smoking, no pets, winter tires stay on" })}
    </div>
    ${f("Anything else you agreed", "extra", { area: 1, opt: true })}
    <button type="submit" class="btn btn-primary">Make the agreement</button>
    <p class="field-note">Made in your browser. Nothing you type is sent to us unless you choose to get it signed online.</p>
  </form>
  <section id="ag-out" class="ag-out" hidden data-clarity-mask="true">
    <div class="ag-actions"><button type="button" class="btn btn-primary btn-sm" data-sign>Get it signed online</button><button type="button" class="btn btn-ghost btn-sm" data-print>Print or save as PDF</button><button type="button" class="btn btn-ghost btn-sm" data-copy>Copy the text</button><button type="button" class="btn btn-ghost btn-sm" data-cal>Add the dates to my calendar</button></div>
    <div class="ag-ink" id="ag-ink"></div>
    <div class="ag-text" id="ag-text"></div>
  </section>
  <div id="ag-sign" hidden></div>
  <section class="seo-block ag-notes"><span></span><div>
    <h2>What this does, and what it doesn't</h2>
    <p class="muted">The agreement records what the two of you decided. It doesn't change who owns the car at the registry: each province has its own forms for that, and some need a signature in pen. <a class="link" href="/tools/paperwork/">See your province's paperwork</a>.</p>
    <p class="muted">Lending or renting your car can leave you without insurance. Ask your insurer first and get the answer in writing. A dealer's sale has its own rules and forms, so this is for private people.</p>
    <p class="muted">This is general information, not legal advice. For an expensive car, a loan between you or anything unusual, have a lawyer or notary read it.</p>
  </div></section>
  <script type="application/json" id="ag-prov">${JSON.stringify(Object.fromEntries(Object.entries(PROV).map(([k, p]) => [k, { name: p.name, ink: p.ink }]))).replace(/</g, "\\u003c")}</script>
</main>`,
    scripts: ["/js/sign.js", "/js/car-agreement.js"],
    jsonld: [breadcrumbLd([["Home", "/"], ["Tools", "/tools/"], ["Agreement builder", null]])],
  });
  after("tools/agreement/index.html", css);
  track(`${ORIGIN}/tools/agreement/`, "0.9");

  /* ---------- /tools/paperwork/ ---------- */
  shell({
    file: "tools/paperwork/index.html", dataPage: "static", canonical: `${ORIGIN}/tools/paperwork/`,
    title: "Private car sale paperwork by province | listyourcar.ca",
    desc: "What the seller and the buyer each sign and bring in a private car sale, province by province, with the page each rule comes from and where a pen signature is needed.",
    body: `<main class="container section" id="main">
  ${crumbs("Paperwork by province")}
  <div class="page-head"><h1>What each province needs when a car changes hands.</h1>
    <p class="lead narrow">For a private sale between two people. Each rule links to the page we read on ${CHECKED}. Rules change, so open it before the handover.</p>
    <div class="hero-actions"><a class="btn btn-primary" href="/tools/agreement/">Make the sale agreement</a></div></div>
  ${Object.entries(PROV).map(([k, p]) => `<section class="tool-group" id="${k}"><h2>${p.name}</h2><div><ul class="checklist">${p.points.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><p><strong>Signing online:</strong> ${esc(p.ink)}</p>${p.src.length ? `<p class="small">${p.src.map(ext).join(" &nbsp; ")}</p>` : ""}</div></section>`).join("\n  ")}
</main>`,
    jsonld: [breadcrumbLd([["Home", "/"], ["Tools", "/tools/"], ["Paperwork by province", null]])],
  });
  track(`${ORIGIN}/tools/paperwork/`, "0.7");

  /* ---------- /sign/: opened from a private link; never indexed ---------- */
  shell({
    file: "sign/index.html", dataPage: "static", canonical: `${ORIGIN}/sign/`,
    title: "Read and sign an agreement | listyourcar.ca", desc: "Open an agreement from your private link, read it and sign it.",
    body: `<main class="container section" id="main"><div id="sign-app" class="sk-page" data-clarity-mask="true"><h1 class="sk-title">Read and sign an agreement</h1></div><noscript><p>This page needs JavaScript to show your agreement.</p></noscript></main>`,
    scripts: ["/js/sign.js"],
  });
  after("sign/index.html", (h) => css(h)
    // The private link is lifted out of the address before any analytics tag can read it.
    .replace("<head>", `<head>\n<script>(function(){var h=location.hash.slice(1);if(h.length>60){window.SIGN_LINK=h;try{sessionStorage.setItem("sign-link",h)}catch(e){}try{history.replaceState(null,"",location.pathname)}catch(e){}}})();</script>\n<meta name="robots" content="noindex, nofollow" />\n<meta name="referrer" content="no-referrer" />`)
    .replace('<body data-page="static"', '<body class="sign-page" data-page="static"'));
  return { pages: 4 };
};
module.exports.TOOLS = TOOLS;
