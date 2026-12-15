/* ============================================================
   listyourcar.ca — SMART ESTIMATE
   The valuation engine behind "what will my car actually get?"

   Deterministic, explainable, and offline: every dollar the user
   sees can be traced to a factor we show them. That matters more
   than a black box here — sellers only list if they trust the
   number, and dealers only bid if it isn't fantasy.

   The model:
     value = base × depreciation(age) × mileage × condition
             × demand(body) × season(month)

   then split into the three numbers that actually drive the
   decision: the trade-in lowball, the competitive-bid range,
   and the private-sale ceiling.

   NOTE ON A REAL LLM: to layer a model-written narrative on top,
   call it from a SERVER-SIDE endpoint (e.g. a Netlify function
   reading ANTHROPIC_API_KEY from env) and pass the factors below
   as context. Never put an API key in this file — it ships to
   every visitor's browser. See estimateNarrativeHook() at the end.
   ============================================================ */

/* ---------- Reference values ----------
   Approximate Canadian new-vehicle transaction prices (CAD) for
   the trims people actually buy, plus the body type that drives
   demand. Used as the depreciation starting point. */
const VAL_BASE = {
  // ── Mainstream ──
  "toyota|corolla": [27000, "sedan"],      "toyota|camry": [34000, "sedan"],
  "toyota|rav4": [36000, "suv"],           "toyota|tacoma": [45000, "truck"],
  "toyota|tundra": [58000, "truck"],       "toyota|highlander": [48000, "suv"],
  "toyota|sienna": [45000, "minivan"],     "toyota|prius": [33000, "hybrid"],
  "toyota|4runner": [52000, "suv"],        "toyota|venza": [42000, "suv"],
  "honda|civic": [28000, "sedan"],         "honda|accord": [35000, "sedan"],
  "honda|cr-v": [36000, "suv"],            "honda|crv": [36000, "suv"],
  "honda|pilot": [50000, "suv"],           "honda|odyssey": [46000, "minivan"],
  "honda|hr-v": [30000, "suv"],            "honda|ridgeline": [48000, "truck"],
  "mazda|3": [26000, "sedan"],             "mazda|mazda3": [26000, "sedan"],
  "mazda|cx-5": [34000, "suv"],            "mazda|cx-30": [30000, "suv"],
  "mazda|cx-9": [45000, "suv"],            "mazda|cx-50": [38000, "suv"],
  "mazda|mx-5": [37000, "convertible"],
  "nissan|rogue": [33000, "suv"],          "nissan|sentra": [24000, "sedan"],
  "nissan|altima": [30000, "sedan"],       "nissan|frontier": [40000, "truck"],
  "nissan|murano": [42000, "suv"],         "nissan|kicks": [24000, "suv"],
  "hyundai|elantra": [24000, "sedan"],     "hyundai|tucson": [33000, "suv"],
  "hyundai|santa fe": [40000, "suv"],      "hyundai|kona": [28000, "suv"],
  "hyundai|palisade": [50000, "suv"],      "hyundai|venue": [22000, "suv"],
  "kia|forte": [23000, "sedan"],           "kia|sportage": [32000, "suv"],
  "kia|sorento": [42000, "suv"],           "kia|telluride": [50000, "suv"],
  "kia|soul": [24000, "hatch"],            "kia|seltos": [28000, "suv"],
  "subaru|outback": [36000, "suv"],        "subaru|forester": [33000, "suv"],
  "subaru|crosstrek": [30000, "suv"],      "subaru|impreza": [26000, "sedan"],
  "subaru|wrx": [35000, "sedan"],          "subaru|ascent": [45000, "suv"],
  "volkswagen|golf": [28000, "hatch"],     "volkswagen|jetta": [26000, "sedan"],
  "volkswagen|tiguan": [34000, "suv"],     "volkswagen|atlas": [45000, "suv"],
  "volkswagen|passat": [30000, "sedan"],
  "ford|f-150": [50000, "truck"],          "ford|f150": [50000, "truck"],
  "ford|escape": [33000, "suv"],           "ford|explorer": [45000, "suv"],
  "ford|bronco": [48000, "suv"],           "ford|ranger": [40000, "truck"],
  "ford|mustang": [42000, "coupe"],        "ford|edge": [40000, "suv"],
  "ford|maverick": [32000, "truck"],       "ford|f-250": [62000, "truck"],
  "chevrolet|silverado": [50000, "truck"], "chevrolet|equinox": [32000, "suv"],
  "chevrolet|traverse": [45000, "suv"],    "chevrolet|colorado": [42000, "truck"],
  "chevrolet|camaro": [40000, "coupe"],    "chevrolet|corvette": [90000, "sports"],
  "chevrolet|tahoe": [68000, "suv"],       "chevrolet|malibu": [28000, "sedan"],
  "gmc|sierra": [52000, "truck"],          "gmc|terrain": [34000, "suv"],
  "gmc|yukon": [70000, "suv"],             "gmc|acadia": [42000, "suv"],
  "ram|1500": [52000, "truck"],            "ram|2500": [64000, "truck"],
  "jeep|wrangler": [45000, "suv"],         "jeep|grand cherokee": [48000, "suv"],
  "jeep|cherokee": [38000, "suv"],         "jeep|compass": [32000, "suv"],
  "jeep|gladiator": [50000, "truck"],
  "dodge|charger": [42000, "sedan"],       "dodge|challenger": [42000, "coupe"],
  "dodge|grand caravan": [38000, "minivan"],"dodge|durango": [48000, "suv"],
  "chrysler|pacifica": [45000, "minivan"],
  "mitsubishi|rvr": [26000, "suv"],        "mitsubishi|outlander": [34000, "suv"],
  "buick|encore": [30000, "suv"],          "buick|enclave": [48000, "suv"],
  // ── Premium ──
  "bmw|3 series": [55000, "sedan"],        "bmw|5 series": [70000, "sedan"],
  "bmw|x3": [55000, "suv"],                "bmw|x5": [75000, "suv"],
  "bmw|x1": [45000, "suv"],                "bmw|4 series": [60000, "coupe"],
  "mercedes-benz|c-class": [55000, "sedan"],"mercedes-benz|e-class": [72000, "sedan"],
  "mercedes-benz|glc": [58000, "suv"],     "mercedes-benz|gle": [78000, "suv"],
  "mercedes-benz|gla": [45000, "suv"],     "mercedes-benz|s-class": [125000, "sedan"],
  "audi|a4": [52000, "sedan"],             "audi|q5": [55000, "suv"],
  "audi|q7": [75000, "suv"],               "audi|a3": [42000, "sedan"],
  "audi|q3": [45000, "suv"],
  "lexus|rx": [65000, "suv"],              "lexus|nx": [50000, "suv"],
  "lexus|es": [52000, "sedan"],            "lexus|gx": [75000, "suv"],
  "lexus|is": [48000, "sedan"],
  "acura|mdx": [60000, "suv"],             "acura|rdx": [48000, "suv"],
  "acura|tlx": [45000, "sedan"],           "acura|integra": [38000, "sedan"],
  "infiniti|qx60": [55000, "suv"],         "infiniti|qx50": [48000, "suv"],
  "volvo|xc60": [55000, "suv"],            "volvo|xc90": [70000, "suv"],
  "volvo|xc40": [45000, "suv"],
  "porsche|911": [130000, "sports"],       "porsche|cayenne": [90000, "suv"],
  "porsche|macan": [65000, "suv"],         "porsche|718": [80000, "sports"],
  "land rover|range rover": [140000, "suv"],"land rover|discovery": [75000, "suv"],
  "land rover|defender": [78000, "suv"],
  "genesis|g70": [52000, "sedan"],         "genesis|gv70": [58000, "suv"],
  "jaguar|f-pace": [65000, "suv"],         "cadillac|escalade": [95000, "suv"],
  "cadillac|xt5": [52000, "suv"],          "lincoln|navigator": [95000, "suv"],
  // ── Electric ──
  "tesla|model 3": [55000, "ev"],          "tesla|model y": [65000, "ev"],
  "tesla|model s": [110000, "ev"],         "tesla|model x": [120000, "ev"],
  "chevrolet|bolt": [40000, "ev"],         "nissan|leaf": [40000, "ev"],
  "ford|mustang mach-e": [55000, "ev"],    "hyundai|ioniq 5": [55000, "ev"],
  "kia|ev6": [55000, "ev"],                "volkswagen|id.4": [50000, "ev"],
  "polestar|2": [58000, "ev"],             "rivian|r1t": [95000, "ev"],
};

/* Typical new price by body style, market-wide. Paired with the
   make tier below so an unlisted Ford Focus prices like a compact
   hatch rather than like the F-150 that drags Ford's average up. */
const VAL_BODY_BASE = {
  hatch: 22000, sedan: 30000, coupe: 40000, convertible: 42000,
  sports: 75000, suv: 40000, truck: 50000, minivan: 45000,
  ev: 55000, hybrid: 35000,
};
const MARKET_AVG_NEW = 38000;

/* Fallback new-price by make when the model isn't in the table.
   Keeps unknown-model estimates in a sane band instead of guessing. */
const VAL_MAKE_TIER = {
  toyota: 36000, honda: 36000, mazda: 32000, nissan: 32000, hyundai: 32000,
  kia: 32000, subaru: 34000, volkswagen: 34000, ford: 42000, chevrolet: 42000,
  gmc: 46000, ram: 50000, jeep: 42000, dodge: 42000, chrysler: 40000,
  mitsubishi: 30000, buick: 38000, fiat: 26000, "mini": 38000,
  bmw: 60000, "mercedes-benz": 65000, mercedes: 65000, audi: 55000,
  lexus: 58000, acura: 50000, infiniti: 52000, volvo: 58000, genesis: 55000,
  cadillac: 60000, lincoln: 60000, jaguar: 65000, "land rover": 85000,
  porsche: 95000, tesla: 65000, polestar: 58000, rivian: 90000, lucid: 110000,
  maserati: 110000, bentley: 250000, ferrari: 350000, lamborghini: 350000,
  "aston martin": 220000, "rolls-royce": 450000, mclaren: 300000,
};

/* Demand multipliers — how the Canadian used market treats each
   body style once the car is a few years old. */
const VAL_DEMAND = {
  truck: 1.10, suv: 1.06, hybrid: 1.04, sports: 1.02, coupe: 1.00,
  minivan: 0.98, convertible: 0.97, sedan: 0.96, hatch: 0.95, ev: 0.90,
};

const VAL_CONDITION = {
  excellent: 1.05, good: 1.00, fair: 0.90, "needs-work": 0.75,
};

/* Brand retention — the single biggest thing buyers under-price.
   A ten-year-old Toyota and a ten-year-old Land Rover do not sit
   on the same depreciation curve, and pretending they do produces
   estimates nobody believes. */
const VAL_RETENTION = {
  toyota: 1.10, honda: 1.10, lexus: 1.10, subaru: 1.09,
  mazda: 1.05, acura: 1.04, porsche: 1.08, ram: 1.04, gmc: 1.02,
  ford: 1.00, chevrolet: 1.00, hyundai: 1.00, kia: 1.00,
  nissan: 0.98, volkswagen: 0.97, jeep: 1.02, dodge: 0.98,
  chrysler: 0.94, mitsubishi: 0.94, buick: 0.95, fiat: 0.86,
  bmw: 0.90, "mercedes-benz": 0.89, mercedes: 0.89, audi: 0.90,
  infiniti: 0.92, volvo: 0.91, cadillac: 0.90, lincoln: 0.90,
  jaguar: 0.82, "land rover": 0.84, maserati: 0.78, alfa: 0.80,
  tesla: 0.86, polestar: 0.86, genesis: 0.92,
};
/* Since the Dec 2026 market check, brand retention compounds with age
   (factor ^ (age / 5), capped at 12 years): a 10-year-old Toyota holds
   far more than a 2-year-old one does against its peers. Chevrolet and
   Tesla were lowered after that check (Equinox and Model 3 ran high). */
VAL_RETENTION.chevrolet = 0.95;

const KM_PER_YEAR = 16000; // Ontario average annual distance (calibrated Dec 2026)

/* New-vehicle sticker understates what people actually pay.
   Depreciation runs off the transaction price — freight, PDI,
   admin and tax-in delivery — so lift the table before curving. */
const TRANSACTION_UPLIFT = 1.10;

/* ---------- Market price table ----------
   Median Ontario dealer asking prices (CAD) and the median km of those
   listings, for common models by model year: [year, price, km].
   Read on CarGurus.ca, AutoTrader.ca, Kijiji Autos and Clutch.ca in
   Dec 2026, 1 to 27 listings each (mostly 5 to 12). Where a model is
   here, the estimate comes from these prices, not the curve below.
   Refresh every few months; notes in CLAUDE.md, "Value estimate". */
const VAL_MARKET = {
  "acura|rdx": [[2016,16000,156000],[2018,17400,145000],[2020,27100,118000],[2022,34800,71000]],
  "audi|a4": [[2016,16000,122000],[2018,17300,113000],[2020,23000,90000],[2022,24500,65000]],
  "audi|q5": [[2016,13000,139000],[2018,18400,104000],[2020,21900,99000],[2022,27500,78000]],
  "bmw|3 series": [[2016,11200,146000],[2018,17200,128000],[2020,26000,90000],[2022,31100,81000]],
  "bmw|x3": [[2016,12200,149000],[2018,18600,127000],[2020,24600,85000],[2022,34600,67000]],
  "chevrolet|equinox": [[2016,9500,115000],[2018,11500,74000],[2020,15000,74000],[2022,19000,76000]],
  "chevrolet|silverado": [[2016,24000,166000],[2018,23000,146000],[2020,33500,121000],[2022,38500,97000]],
  "dodge|grand caravan": [[2016,12900,147000],[2018,13700,159000],[2020,17600,144000]],
  "ford|edge": [[2016,10000,149000],[2018,13000,127000],[2020,16400,98000],[2022,22300,71000]],
  "ford|escape": [[2016,8200,130000],[2018,10500,126000],[2020,15900,92000],[2022,17000,100000]],
  "ford|explorer": [[2016,13000,149000],[2018,15200,151000],[2020,22000,102000],[2022,29900,76000]],
  "ford|f-150": [[2016,20000,155000],[2018,24200,131000],[2020,30000,85000],[2022,32600,84000]],
  "gmc|sierra": [[2016,18200,179000],[2018,20900,166000],[2020,31400,129000],[2022,35900,111000]],
  "honda|accord": [[2016,14200,151000],[2018,15700,153000],[2020,19600,93000],[2022,27500,84000]],
  "honda|civic": [[2016,13500,136000],[2018,14000,121000],[2020,16000,133000],[2022,19700,88000]],
  "honda|cr-v": [[2016,15700,160000],[2018,18000,138000],[2020,19300,120000],[2022,27500,71000]],
  "honda|hr-v": [[2016,15000,126000],[2018,14000,163000],[2020,20000,101000],[2022,24500,40000]],
  "honda|odyssey": [[2016,15700,158000],[2018,22700,143000],[2020,25500,115000],[2022,30900,112000]],
  "honda|pilot": [[2016,18000,137000],[2018,20000,152000],[2020,26000,136000],[2022,32300,97000]],
  "hyundai|elantra": [[2016,6900,134000],[2018,12000,128000],[2020,13800,88000],[2022,16000,105000]],
  "hyundai|kona": [[2018,13900,125000],[2020,14200,102000],[2022,18200,83000]],
  "hyundai|santa fe": [[2016,11000,110000],[2018,13000,122000],[2020,18400,92000],[2022,23600,65000]],
  "hyundai|tucson": [[2016,12000,154000],[2018,11800,115000],[2020,15600,132000],[2022,21500,72000]],
  "jeep|compass": [[2018,11500,104000],[2022,17300,107000]],
  "jeep|grand cherokee": [[2018,20000,117000],[2020,21300,122000],[2022,30000,92000]],
  "jeep|wrangler": [[2016,18000,150000],[2018,21000,119000],[2020,26200,80000],[2022,28800,57000]],
  "kia|forte": [[2016,7500,164000],[2018,11000,127000],[2020,13000,97000],[2022,18500,54000]],
  "kia|sorento": [[2016,11000,132000],[2018,11900,166000],[2020,14500,144000],[2022,25300,104000]],
  "kia|soul": [[2016,9400,105000],[2018,10900,121000],[2020,14000,71000],[2022,14900,85000]],
  "kia|sportage": [[2018,11700,95000],[2020,16000,129000],[2022,19300,72000]],
  "lexus|rx": [[2016,25100,154000],[2018,30600,122000],[2020,35600,79000],[2022,42900,73000]],
  "mazda|cx-5": [[2016,12600,148000],[2018,16300,132000],[2020,22900,102000],[2022,23000,83000]],
  "mazda|mazda3": [[2016,10500,131000],[2018,14500,128000],[2020,18100,99000],[2022,20000,129000]],
  "mercedes-benz|c-class": [[2016,16000,116000],[2018,19000,107000],[2020,24900,114000],[2022,34600,58000]],
  "mercedes-benz|glc": [[2016,16500,135000],[2018,20000,114000],[2020,25300,101000],[2022,34900,56000]],
  "nissan|rogue": [[2016,9500,145000],[2018,12500,129000],[2020,11200,162000],[2022,17500,115000]],
  "nissan|sentra": [[2016,7700,151000],[2018,9200,151000],[2020,13500,87000],[2022,16700,70000]],
  "ram|1500": [[2016,14500,157000],[2018,18900,181000],[2020,35000,83000],[2022,31500,68000]],
  "subaru|crosstrek": [[2016,13200,148000],[2018,16000,147000],[2020,22400,116000],[2022,22800,113000]],
  "subaru|forester": [[2016,13500,119000],[2018,15800,109000],[2020,20900,106000],[2022,26600,69000]],
  "subaru|outback": [[2016,12400,167000],[2018,15400,148000],[2020,21500,105000],[2022,24500,93000]],
  "tesla|model 3": [[2018,19400,150000],[2019,20000,139000],[2020,23500,113000],[2021,26000,96000],[2022,30100,78000]],
  "tesla|model y": [[2020,33000,107000],[2021,34000,99000],[2022,39000,78000],[2023,41000,82000]],
  "toyota|camry": [[2016,16500,123000],[2018,18800,128000],[2020,21300,126000],[2022,23000,109000]],
  "toyota|corolla": [[2016,14100,112000],[2018,15000,144000],[2020,17900,82000],[2022,18000,89000]],
  "toyota|highlander": [[2016,20400,156000],[2018,23900,158000],[2020,32900,89000],[2022,36000,90000]],
  "toyota|rav4": [[2016,16600,140000],[2018,19000,110000],[2020,25000,92000],[2022,27300,96000]],
  "toyota|sienna": [[2016,23000,128000],[2018,23000,140000],[2020,27000,129000],[2022,42800,80000]],
  "toyota|tacoma": [[2016,31400,148000],[2018,30900,135000],[2020,35200,136000],[2022,40800,65000]],
  "volkswagen|jetta": [[2016,7500,175000],[2020,16600,101000],[2022,20500,84000]],
  "volkswagen|tiguan": [[2016,10000,112000],[2018,12500,145000],[2020,18700,98000],[2022,20600,99000]],
};
const MKT_KM_COEF = 0.25;   // 2.5% of price per 10,000 km above or below average
function mktKmFactor(km, age) {
  if (km == null || isNaN(km)) return 1;
  const expected = Math.max(KM_PER_YEAR, age * KM_PER_YEAR);
  return clamp(1 - ((km - expected) / 100000) * MKT_KM_COEF, 0.6, 1.12);
}
function findMarketKey(make, model) {
  const k = `${make}|${model}`;
  if (VAL_MARKET[k]) return k;
  if (!model) return null;
  return Object.keys(VAL_MARKET).find((x) => {
    if (!x.startsWith(make + "|")) return false;
    const m = x.split("|")[1];
    return model.includes(m) || m.includes(model);
  }) || null;
}
/* Fits one smooth line through the model's prices (log price by year,
   each listing price first brought to average km for its age), so a
   thin or odd year can't swing the answer. Returns the dealer asking
   price for an average-km car of that year, or null if the model isn't
   in the table. */
function marketRetail(make, model, year, nowYear) {
  const key = findMarketKey(make, model);
  if (!key) return null;
  const pts = VAL_MARKET[key];
  if (pts.length < 2) return null;
  const ymin = pts[0][0], ymax = pts[pts.length - 1][0];
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const [y, price, km] of pts) {
    const v = Math.log(price / mktKmFactor(km, Math.max(0, nowYear - y)));
    n++; sx += y; sy += v; sxx += y * y; sxy += y * v;
  }
  let b = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  b = clamp(b, Math.log(1 / 0.97), Math.log(1 / 0.80)); // keeps 3 to 20% a year
  const a = sy / n - b * (sx / n);
  /* Outside the table's years, start from its nearest year and follow
     the depreciation curve, so values stay smooth from year to year. */
  const edge = clamp(year, ymin, ymax);
  const curve = (y) => {
    const age = Math.max(0, nowYear - y);
    const ret = age <= 0 ? 1 : Math.max(0.08, 0.94 * Math.pow(0.88, age - 1));
    return ret * Math.pow(VAL_RETENTION[make] || 1.0, Math.min(age, 12) / 5);
  };
  const price = Math.exp(a + b * edge) * (year === edge ? 1 : curve(year) / curve(edge));
  return { key, price, ymin, ymax };
}

/* ---------- Core model ---------- */
function estimateValue(input) {
  const make = String(input.make || "").toLowerCase().trim();
  const model = String(input.model || "").toLowerCase().trim();
  const year = Number(input.year) || new Date().getFullYear();
  const km = input.mileage == null || input.mileage === "" ? null : Number(input.mileage);
  const condition = input.condition || "good";
  const now = new Date();
  const age = Math.max(0, now.getFullYear() - year);
  const factors = [];

  /* 1. Base — exact model, else make tier, else market median */
  let base, body, matched;
  const key = `${make}|${model}`;
  if (VAL_BASE[key]) {
    [base, body] = VAL_BASE[key]; matched = "model";
  } else {
    // try a loose model match within the same make (e.g. "f-150 xlt")
    const loose = Object.keys(VAL_BASE).find((k) => {
      if (!k.startsWith(make + "|")) return false;
      const m = k.split("|")[1];
      return model.includes(m) || m.includes(model);
    });
    if (loose && model) {
      [base, body] = VAL_BASE[loose]; matched = "model";
    } else {
      // Price the segment, then scale it by where the make sits
      // relative to the market — not the make's raw average.
      body = guessBody(model);
      const bodyBase = VAL_BODY_BASE[body] || MARKET_AVG_NEW;
      if (VAL_MAKE_TIER[make]) {
        base = bodyBase * (VAL_MAKE_TIER[make] / MARKET_AVG_NEW);
        matched = "make";
      } else {
        base = bodyBase; matched = "segment";
      }
    }
  }
  base = base * TRANSACTION_UPLIFT;
  factors.push({
    label: matched === "model" ? "Comparable when new" : matched === "make" ? `${titleish(make)} segment average` : "Market segment average",
    detail: fmtCad(base) + " delivered",
    weight: "base",
  });

  /* 2. Depreciation — steep first year, then compounding decline
     that flattens with age. Calibrated against observed Canadian
     retention, which has run high since 2021. */
  let retained;
  /* Calibrated on 2026-12-15 against Ontario dealer asking prices
     (AutoTrader.ca, CarGurus.ca, Clutch) for 10 cars, then checked on
     6 more it was not tuned on. Notes: CLAUDE.md, "Value estimate". */
  if (age <= 0) retained = 1.0;
  else retained = 0.94 * Math.pow(0.88, age - 1);
  const isClassic = age >= 25;
  const floor = isClassic ? 0.14 : 0.08;
  retained = Math.max(floor, retained);
  factors.push({
    label: `${age} ${age === 1 ? "year" : "years"} old`,
    detail: age === 0 ? "New — no depreciation applied" : `${Math.round(retained * 100)}% of value retained`,
    weight: pct(retained - 1),
  });

  /* 3. Mileage vs what's expected for the age */
  let kmAdj = 1.0, kmNote = "Not provided — estimate assumes average distance";
  if (km != null && km >= 0) {
    const expected = Math.max(KM_PER_YEAR, age * KM_PER_YEAR);
    const delta = (km - expected) / expected;
    // Buyers punish high distance harder than they reward low, and a
    // 0.15 coefficient under-priced genuinely worn-out examples.
    kmAdj = clamp(1 - delta * 0.36, 0.6, 1.12);
    const pctOff = Math.round(Math.abs(delta) * 100);
    kmNote = delta < -0.08
      ? `${valKm(km)} — about ${pctOff}% below average for the age`
      : delta > 0.08
      ? `${valKm(km)} — about ${pctOff}% above average for the age`
      : `${valKm(km)} — right around average for the age`;
  }
  factors.push({ label: "Distance", detail: kmNote, weight: pct(kmAdj - 1) });

  /* 4. Condition */
  const condAdj = VAL_CONDITION[condition] || 1.0;
  factors.push({
    label: "Condition",
    detail: titleish(String(condition).replace("-", " ")),
    weight: pct(condAdj - 1),
  });

  /* 5. Body-type demand */
  const demandAdj = VAL_DEMAND[body] || 1.0;
  factors.push({
    label: `${bodyLabel(body)} demand`,
    detail: demandAdj > 1.02 ? "Strong in the Canadian market"
      : demandAdj < 0.97 ? "Softer in the Canadian market" : "Steady in the Canadian market",
    weight: pct(demandAdj - 1),
  });

  /* 6. Brand retention */
  const retAdj = Math.pow(VAL_RETENTION[make] || 1.0, Math.min(age, 12) / 5);
  if (Math.abs(retAdj - 1) > 0.005) {
    factors.push({
      label: `${titleish(make)} resale`,
      detail: retAdj > 1 ? "Holds value better than the segment" : "Depreciates faster than the segment",
      weight: pct(retAdj - 1),
    });
  }

  /* 7. Seasonality — real and worth timing a sale around */
  const month = now.getMonth(); // 0-11
  let seasonAdj = 1.0, seasonNote = "No meaningful seasonal swing this month";
  const summer = month >= 4 && month <= 7;      // May–Aug
  const deepWinter = month >= 10 || month <= 1; // Nov–Feb
  if (body === "convertible" || body === "sports") {
    if (summer) { seasonAdj = 1.06; seasonNote = "Peak season — buyers pay up in summer"; }
    else if (deepWinter) { seasonAdj = 0.94; seasonNote = "Off season — consider waiting for spring"; }
  } else if (body === "truck" || body === "suv") {
    if (deepWinter) { seasonAdj = 1.04; seasonNote = "Winter demand lifts trucks and SUVs"; }
  }
  factors.push({ label: "Season", detail: seasonNote, weight: pct(seasonAdj - 1) });

  /* Assemble: what a dealer would ask for a car like this one.
     A model in the market table is priced from real listings instead:
     tested on 2026-12-15 against 24 cars, it landed a median 7% from
     dealer prices, against 13% for the curve. */
  let retail = base * retained * kmAdj * condAdj * demandAdj * retAdj * seasonAdj;
  const mkt = marketRetail(make, model, year, now.getFullYear());
  if (mkt) {
    const mKm = mktKmFactor(km, age);
    retail = mkt.price * mKm * condAdj;
    matched = "market";
    factors.length = 0;
    factors.push({
      label: "Ontario dealer prices",
      detail: `${fmtCad(round50(mkt.price))} typical asking price for a ${year} with average km`,
      weight: "base",
    });
    factors.push({ label: "Distance", detail: kmNote, weight: pct(mKm - 1) });
    factors.push({ label: "Condition", detail: titleish(String(condition).replace("-", " ")), weight: pct(condAdj - 1) });
  }

  /* The numbers that drive the decision, all below the dealer's
     asking price: a dealer has to recondition, carry and warranty
     the car before reselling it. Competitive bidding closes some of
     that gap; a private sale closes most of it. */
  const tradeIn = round50(retail * 0.75);
  const bidLow = round50(retail * 0.80);
  const bidHigh = round50(retail * 0.88);
  const privateHigh = round50(retail * 0.95);
  const retailLow = round50(retail * 0.9);
  const retailHigh = round50(retail * 1.1);
  const mid = round50((bidLow + bidHigh) / 2);

  /* Confidence: tested against market prices on 2026-12-15, the
     estimate landed within about 20% on cars it was not tuned on, so
     keep these numbers modest. */
  let confidence = matched === "market" ? 75 : matched === "model" ? 70 : matched === "make" ? 55 : 45;
  if (km == null) confidence -= 10;
  if (age > 20) confidence -= 12;
  if (isClassic) confidence -= 8; // enthusiast values diverge from curves
  if (km != null && age > 0 && km / Math.max(1, age) > 40000) confidence -= 6;
  confidence = clamp(Math.round(confidence), 30, 75);

  return {
    tradeIn, bidLow, bidHigh, mid, privateHigh,
    retail: round50(retail), retailLow, retailHigh,
    upside: Math.max(0, mid - tradeIn),
    body, age, confidence, matched, isClassic,
    factors,
    suggestedReserve: round50(bidLow * 0.94),
    suggestedStart: round50(bidLow * 0.70),
  };
}

/* ---------- helpers ---------- */
function guessBody(model) {
  const m = String(model).toLowerCase();
  if (/truck|pickup|f-?\d|silverado|sierra|ram|tacoma|tundra|ranger|colorado/.test(m)) return "truck";
  if (/suv|crossover|cx-|rav|cr-v|explorer|tahoe|yukon|highlander|pilot/.test(m)) return "suv";
  if (/van|caravan|sienna|odyssey|pacifica/.test(m)) return "minivan";
  if (/convertible|cabrio|roadster|spyder|miata|mx-5/.test(m)) return "convertible";
  if (/coupe|mustang|camaro|challenger|corvette|911/.test(m)) return "coupe";
  if (/hatch|golf|soul|fit|yaris/.test(m)) return "hatch";
  if (/ev|electric|tesla|leaf|bolt|ioniq|ev6|mach-e/.test(m)) return "ev";
  if (/hybrid|prius/.test(m)) return "hybrid";
  return "sedan";
}
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const round50 = (n) => Math.max(500, Math.round(n / 50) * 50);
const pct = (d) => (Math.abs(d) < 0.005 ? "0%" : (d > 0 ? "+" : "") + Math.round(d * 100) + "%");
const fmtCad = (n) => "$" + Math.round(n).toLocaleString("en-CA");
const valKm = (n) => Number(n).toLocaleString("en-CA") + " km";
const titleish = (s) => String(s).replace(/\b\w/g, (c) => c.toUpperCase());
/* Body styles that read wrong under naive title-casing. */
const BODY_LABELS = { suv: "SUV", ev: "EV", hatch: "Hatchback", minivan: "Minivan" };
const bodyLabel = (b) => BODY_LABELS[b] || titleish(b);

/* ---------- Server-side narrative hook (not wired) ----------
   If you want a model-written summary of the estimate, add a
   Netlify function at /.netlify/functions/estimate-narrative that
   reads ANTHROPIC_API_KEY from the environment, and POST the
   factor list to it. The key must never appear in client code. */
async function estimateNarrativeHook(estimate, vehicle) {
  const endpoint = (window.LYC_CONFIG || {}).ESTIMATE_NARRATIVE_ENDPOINT;
  if (!endpoint) return null;
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ estimate, vehicle }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.narrative || null;
  } catch { return null; }
}

window.LYC_VAL = { estimateValue, estimateNarrativeHook, guessBody, VAL_BASE, VAL_DEMAND, VAL_MARKET };
