# listyourcar.ca — rules for Claude

Portfolio-wide rules and the registry of every site live in `davebussell/portfolio-hq` — read its CLAUDE.md too, then `README.md` here.

## Every chat
1. **First:** attach this repo (`list_repos`, then `add_repo` with push access) and clone it.
2. **Last:** commit, then push to `main` with Dave's OK (a push deploys), wait for the Git deploy, then confirm the live URL.
   "Done" means pushed **and** live.
3. If the repo, the deploy path or the Netlify project changes, update the `portfolio-hq` registry row.

## Netlify
- Project `listyourcar` (`b5cd9c62-5562-4838-b6be-cdd6e1405589`) at https://listyourcar.ca. **Linked to this repo: every push to `main`
  deploys** (no build step; `netlify.toml` publishes the repo root). Builds can queue for a few minutes when other projects are
  building, so wait before concluding a push did not deploy (on 2026-10-22 one push took over two minutes to start).
- So never push to `main` without Dave's OK for it to go live, and never deploy by upload: the next push would overwrite it.
- Last deploys: `6ada5be42a150c1008c634f0` (2026-10-22 18:54 UTC, MCP upload of `8ce424e`, the forms fix) and the Git deploys after it.
- 2026-12-15 ~00:55 UTC: Git deploy of `599e719` (home hero: one main button "Find dealers to bid on it", estimate and
  sell-to-a-person as links under it; simulated lot, hero stats, bid ticker and "Ending soon" off the home page; menu and footer say
  "Auctions (pilot)" on every page; from the Dec 14 core-sites review, Dave: "Yes to the first 4"). Checked live at 1280 and 500 px.
- 2026-12-15 ~01:45 UTC: Git deploys `6b209871eeb5701c73c5f230` (`85e301b`) and `6b20993b300760221bb5e26e` (`4f87bab`), Dave: "Yes, put it live".
  Find buyers meta text says 4,337 buyers; step 3 of /start.html counts within one 150 km radius, shows the place and the car
  ("Nearest to K1A 0A6 · Ottawa · 391 buyers within 150 km", "Buyers for 2019 Toyota RAV4"), the ticked count matches the list,
  an independent's take reads "buys across every make, as an independent", and the intro has no dash. Checked live at 1280 and 500 px;
  nothing sent. Data left for Dave: Myers Automotive Group and Dilawri are labelled independent; Prio Auto Sales has an 815 number.
- 2026-12-26 ~21:35 UTC: Git deploy of `57b8020` (Dave by voice: "put everything live"): data/dealers.json edited by hand, read from each
  dealer's own site that day: d4186 is Myers Chevrolet Buick GMC (1200 Baseline Rd, (613) 225-2277, Chevrolet Buick GMC); d4 and d4071
  (the Dilawri group, K1T 1M8) carry the nine makes dilawricanada.com lists and (613) 739-0288; d1882 Prio Auto Sales is (613) 455-0255.
  build-seo.js rerun (Ottawa guide: 42 independent, 117 franchised). dealers-raw.json is not in the repo, so a rebuild from it would undo
  these four records: carry them over. Still labelled independent: group umbrella records with no makes (Myers Automotive Group d1275,
  Tony Graham Automotive Group, Dilawri Auto, Car-On Automotive Group, Fleury Autogroupe). Checked live on the Ottawa guide.
- 2026-12-15 ~14:07 UTC: Git deploys of `bf79b11` and `3df0004` (current: `6b214974d022666301c16732`), from Dave's call ask to
  collect what dealers need before a car can be submitted ("Just push stuff live through Claude"). /sell.html and step 4 of
  /start.html now require year, make, model, trim, km, condition, accident history, money owing, timeline, postal code, name,
  email, phone, and a photo or the 17-character VIN; the server (netlify/functions/new-listing.mjs) checks the same and stores the
  listing and photos in Netlify Blobs (store "listings"). Each submission emails one lead to LEAD_TO, cc LEAD_CC, reply-to the
  seller, photos attached, with a dealer page link /car.html?id=… (netlify/functions/listing.mjs serves it without contact,
  reserve or lowest price). Tests use ?lyctest=1 or a name starting "test" and get a [TEST] subject. Old browser-only auction
  links now fall through to car.html. Two TEST listings exist: MXORYF3SMUCH0E (RAV4) and MXOS6W5WIBRHXC (Corolla).
  Checked live at 500 and 1280 px; nothing sent to sellers or dealers.
- Everything in the repo root is public, including `README.md`, the `build-*.js` scripts and `schema.sql`; `netlify.toml` hides
  `/CLAUDE.md`. Keep secrets out of the repo.

- 2026-12-15 ~14:24 UTC: Git deploy `6b214d6ef47c67b642b520d9` (`3ccdd6a`), Dave's call ask for an estimated value when a car is
  entered. See "Value estimate" below. Checked live at 500 px on the dealers path (2019 RAV4, 85,000 km: $18,950 to $20,850).
- 2026-12-15 ~14:55 UTC: Git deploys `6b215417fefafa277b6ddb2e` (`cf1a17e`, market price table) and `6b2154a70f543b7103666778`
  (`7c4bc6f`, value page copy, 16,000 km a year on value pages). Checked live: 2019 RAV4, 85,000 km, $18,300 to $20,150.
- 2026-12-15 ~15:35 UTC: Git deploy `6b215e30204d87f9cea60acc` (`060832e`), Dave's call ask: private car rentals off this
  site (members area /private/ and the homepage section removed, archived in Dave's project files under
  outreach/listyourcar/rentals-archive/; the rental club gets its own site later), "pilot" dropped from Auctions everywhere,
  and the homepage is now the What's it worth page (value.html deleted; /value, /value.html, /private and /private/* 301 to /,
  query strings pass through and prefill the home estimate). Replaces the Dec 14 "Auctions (pilot)" label. Checked live at
  1280 and 500 px.
- 2026-12-15: added /llms.txt (deploy `6b21d5b24c84eb7df415acef`, commit `f772a45`).
- 2026-12-21 ~17:52 UTC: Git deploy `6b296782a2a4c45ce906d0c2` (`8c57a86`, merge of branch `free-account-gate`), Dave: "Start the
  rollout" of free sign-in, with his rules: gate only the useful part (dealers), keep every page open, at most 30% of a page gated,
  sign-in by emailed code. Visitors who aren't members get data/dealers.json without phone numbers (edge function
  `netlify/edge-functions/dealer-contacts.js`; the page for dealers, /dealers.html, keeps them by referer); where a number is gated the
  UI says "Verify your email to see it" and opens the card. Sign-in: `netlify/functions/gate.mjs` on /api/gate/* (code, verify, me,
  check, view, logout), Netlify Blobs store `gate`, codes from contact@listyourcar.ca through Resend; the card and its words are in
  `js/gate.js` (COPY) and `css/gate.css`, shown as a small bar on find-buyers, start, dealer and head-to-head. Checked live: anonymous
  file has 0 phones, a code to dave@ arrived and signed in (4,195 phones), a view was counted, sign-out gates again. The static city
  guides still show phone numbers (left open on purpose: search pages). Deploy previews have no RESEND_API_KEY, so codes only send in
  production. Pre-existing: /dealer.html scrolls sideways at 375px (the dealer-facts list), also on the live site before this change.
## Tools and signing (Dave, 2026-12-22, by voice: agreements for the transaction, signed by everyone, under a visible Tools menu)
- LIVE since 2026-12-22 ~18:57 UTC (Dave: "Yes - push and continue to refine"): Git deploy `6b2ac8040d82d700816535dc` of `4ade044`. Checked live:
  new pages 200, a links test agreement signed and deleted, and a real email run to Dave's own two addresses (code, two invitations with plain
  links, two "Signed by everyone" mails). Two checker rounds; emails carry no names since round 2 (Git deploy `6b2acb806fdb33900ffbce2e` of `d79c6eb`, retested live).
  One signed TEST agreement (Dave Bussell and Test Buyer) was left in place so the links in his inbox open; it deletes itself in 12 months. `seo-tools.js` (run by build-seo.js) writes /tools/, /tools/agreement/,
  /tools/paperwork/ and /sign/ (noindex). The builder is `js/car-agreement.js`: sale, deposit, test drive, lending or renting a car.
- Private car rentals stay off this site as a listing product (Dec 15). The lending agreement is only a document, asked for on Dec 22.
- Signing: `netlify/functions/sign.mjs` + `sign-daily.mjs` (once a day), `netlify/lib/sign-core.mjs`, `js/sign.js`, `css/sign.css` are the SAME
  files as in listyourspace (change both). What differs is `netlify/lib/sign-site.mjs`. Storage: Netlify Blobs store "agreements", 12 months.
- Email goes out only for someone who confirmed their own address with the free-account code (gate.mjs), with fixed wording, no names and no free text
  in the email itself (the agreement text is free text, shown only on the /sign/ page). One address gets at most 6 a day. The maker never sees the other people's links in email mode.
- Rules on /tools/paperwork/ were read on 2026-12-22 and each links its page. PEI and the territories are not researched, and say so.
  ICBC refuses electronic signatures on APV9T; ServiceOntario wants an original bill of sale.
- "What's It Worth" leaves the top row between 1261 and 1500 px to make room; it is in Tools and the logo goes there.

## Forms
- Every form (contact, sell/auction listings, bids, dealer claims) goes through `window.submitForm` in `js/config.js`. With
  `FORM_ENDPOINT` empty it posts to the Netlify Form `lead`, registered by the hidden form at the bottom of `index.html`. Its fields:
  kind, subject, name, email, phone, message, page, details (the whole payload as JSON). Netlify drops any field the hidden form
  does not list, so add new fields there too. Before 2026-10-22 every form ran in "demo mode" and nothing was sent.
- The dealer-email and seller-email buttons in `js/start.js` and `js/listing.js` are deliberate `mailto:` links (the visitor emails
  the dealer or seller directly); they are not lead capture.

## Analytics
The GA4 tag is in the page source; Netlify's snippet injection adds Clarity only. Do not add a second GA4 tag.

## Standards
- Check every change at 375px and at 1280px+ before saying done.
- Keep the SEO basics (title, description, canonical, Open Graph, `sitemap.xml`, `robots.txt`) intact.

## Search visibility (read 2026-11-28)
- **Google has barely crawled this domain.** Search Console (`sc-domain:listyourcar.ca`): the sitemap was
  submitted on September 11 and last read on November 27 (223 addresses found), yet the hub pages sit at
  "Discovered – currently not indexed" with no crawl date. Crawl stats for 90 days: 59 requests in all,
  every one a "refresh", about 7% of them HTML. 19% answered 404, and every 404 example is `/favicon.ico`
  (the site had no favicon). The pages themselves are not the problem: 228 pages, 500 to 2,200 words on
  most, canonicals in place, no orphan pages, the home page links to every hub.
- **Done on 2026-11-28:** indexing requested by hand in Search Console for `/used-car-dealers/`,
  `/what-is-my-car-worth/`, `/sell-my-car/`, `/compare/`, `/used-car-dealers/toronto/` and `/car-auctions/`
  (each confirmed "Indexing requested"). The inspection box at the top of the property is the way in; a
  guessed inspection address answers 404.
- **Shipped on 2026-11-28** (Dave: "Push listyourcar"; it had waited on branch `favicon-and-crawl`):
  `favicon.ico`, `favicon.svg` and `apple-touch-icon.png` with their link tags on the home page, and 95
  broken accented characters repaired in `data/evidence/*.json` and five `/compare/` pages (dealer quotes
  saved in the wrong encoding: "v?hicule", "d'?change").
- **Words each page has that no sibling has** (a rough run of the publishing gate from the new-site skill:
  the page's own names blanked, numbers kept): `/compare/` 118 pages, median 548 of 1,207 words, lowest
  372; `/used-car-dealers/` 41 pages, median 1,568; `/what-is-my-car-worth/` 31 pages, median 214, four
  under 150; `/sell-my-car/` 8 pages, median 167, one under 150; `/car-auctions/` 8 pages, median 146 of
  233 words, four under 150. So the two big sets clear the 150-word floor; the city pages for auctions and
  a few valuation pages are the thin ones. Changing what the sitemap lists is Dave's call.
- **Next levers, in order:** links from sites of Dave's that Google already crawls. Not
  b2bhighlights.com: it is private on purpose (noindex, robots.txt disallows everything), so its link to
  this site passes nothing. listyourspace.ca links here from its footer but is barely indexed itself.
  Candidates: a profile on proudtowork.ca (a Canadian business directory) and clickshift.ca; a few more
  indexing requests each day (the tool allows about ten); read crawl stats weekly and expect "discovery"
  requests to appear before any page is indexed; only then judge the thin sets.

## Crawlers (2026-12-04)
- `robots.txt` asks **Baiduspider** to stay out; every other crawler is welcome. In the seven days to
  December 3, 2026 it made about 31,600 requests (about 1.3 GB of transfer) on a 228-page site, and Baidu
  sends no Canadian buyers or sellers. Web requests and bandwidth are what this site spends Netlify
  credits on.
- **Check a week after the deploy** (Netlify → Observability, filter on the user agent): if requests under
  that name continue, a scraper is borrowing it and ignores `robots.txt`. The block then has to move to
  the edge (a Netlify edge function or a firewall rule), which is Dave's call.

## Value estimate (2026-12-15)
- js/valuation.js is one formula used by /start.html, the homepage estimate (the What's it worth page since 2026-12-15), the sell rail and the generated
  /what-is-my-car-worth/ pages (build-seo.js; rerun it after any change and bump V and the ?v= on valuation.js).
- Calibrated against dealer asking prices for 16 cars (AutoTrader.ca, CarGurus.ca, Clutch.ca, Toronto and Ottawa, 2026-12-15):
  retail = base x 0.94 x 0.88^(age-1), 16,000 km a year (1 - 0.36 per extra year of km), brand retention ^ (age/5),
  condition 1.05 / 1.00 / 0.90 / 0.75. Dealer-bid range is 80 to 88% of retail, trade-in 75%.
- Accuracy: about 8% median on the 10 tuned cars, about 18% median leave-one-out across all 16; Ram 1500, Sportage and Q5
  still run about a third high. The base price table (new prices) is the limit, not the curve. Data: /home/user/lyc-val in the
  session that did it (not kept); summary in portfolio-hq queue/site/2026-12-15-listyourcar-value-estimate.md.
- Get started shows the range on the where and details steps of every path, labelled "an estimate ... not an offer".
- Since 2026-12-15 ~14:55 UTC, 51 common models are priced from VAL_MARKET in js/valuation.js: median Ontario dealer asking
  price and km per model year (2016, 2018, 2020, 2022; 198 rows, CarGurus.ca, AutoTrader.ca, Kijiji, Clutch.ca, read Dec 2026).
  One log-linear fit per model through km-adjusted prices (2.5% per 10,000 km off 16,000 km a year), years outside the table
  follow the curve from the nearest table year. On 24 test cars (16 above plus 8 new): median 8% from dealer prices, all 24
  within 15%; the curve alone was 13% median, 15 of 24. Refresh the table every few months (prices drift).

## Homepage pricing engine (2026-12-15)
- Dave asked for the pricing engine on the homepage, the headline "Get more from your trade-in", the prices different buyers
  may pay, and a nudge to send the car to dealers. Live in deploys 6b2157c6f717de591c7aea9c and 6b2158338b975a4f9aa70fc0
  (commits 8e0d507, 3c1c9df), plus the link-text follow-up after them.
- index.html hero: year, make, model, km, condition; js/auction.js homeAuctions() renders #hero-est as the car is typed
  (example RAV4 until year, make and model are in). Datalists come from LYC_VAL.VAL_MARKET.
- Levels are shares of the dealer asking price from js/valuation.js: shopper pays a dealer retailLow-retailHigh (90-110%),
  sell it yourself bidHigh-privateHigh (88-95%), dealers bidding bidLow-bidHigh (80-88%), trade-in about 75%.
  Used-car dealers work on a 10-30% gross margin (finder.com/ca car-resale-value), the gap these sit in.
- "Send it to dealers near you" opens start.html?path=dealers with year, make, model, mileage and condition; start.js now
  takes condition from the URL. The old "Smart Estimate" section is now "Where the numbers come from".
- Cache versions: build-seo.js V=41; styles, valuation and auction at ?v=41 everywhere.

## Deploy log
- 2026-12-16: dealers.html?dealer=ID#claim opens that dealer's own claim card (branch dealer-verify-link, for verify-your-listing emails), dealer-claim.js ?v=38. Git deploy `6b2205f6ddfdeabb89a5906b` from `27ac194`. Checked locally at 375 and 1280 (one h1, no sideways scroll, no script errors; ?dealer=d0 opens HGrégoire's card); live serves v=38.
- 2026-12-16 ~14:18 UTC: Git deploy `6b229d70dbba03bd8ea4e65b` (`a2e5e87`, after `5deb960`), Dave's chat ask: auctions are a
  coming-soon feature, launching **May 1, 2027** (time to reach dealers and build demand; keeps the site looking legit), with a dual
  path: now, reach several buyers directly (start.html?path=dealers); from May 1, 2027, online auctions where dealers and everyday
  car buyers bid. auctions.html is the launch page (no sample lots; days-to-go; dealers register at dealers.html#claim; everyday
  buyers leave an email, posted to the Netlify form `lead` as kind `auction-notify`). sell.html is "Auction early access" (car,
  reserve, contact; no opening bid or closing time; still new-listing.mjs kind `auction`, headed "Auction early access" in the
  lead email). Home "Two ways to sell" replaces the four auction steps. Header flag "Auctions open May 1" (only over 1760 px), nav
  tag "May 1", footer "Auction early access". Sample lots (auction.html?id=auc-…) redirect to auctions.html. AUCTION_LAUNCH lives in
  js/auction.js. Cache V=43. Checked by a separate checker (round 1 FAIL: start.js last step, location popover, Ottawa tip; round 2
  PASS) and live at 1280 and 375 px. When auctions launch, every "May 1, 2027" string and the early-access flow need revisiting.
  Not changed: dashboard.html still shows the old demo account screens.
- 2026-12-23 ~16:10 UTC: Git deploy of `value-pages-indexing` (Dave, by voice: "keep on working on anything that's open that you can continue to push
  ahead"; separate checker: SHIP). Search Console, 28 days to Dec 21: 45 pages indexed, 206 "Discovered, currently not indexed". The indexed value
  pages rank at once (Honda Civic 7.8, Hyundai Elantra 7.3, Tesla Model Y 4.7), but only 4 of 31 were indexed and 16 had one internal link. Now every
  value page has 27+ links (home block "Trade-in values by model" in index.html, ten per city guide, a rotated "Other models"), titles say
  "<Model> trade-in value in Canada, 2016 to 2025" (rebuild each January), and Tesla Model 3 and Y start at 2018 and 2020.
- **Sitemap dates are real since then:** build-seo.js keeps a hash of each page's title and main content in data/lastmod.json, and the date moves only
  when that changes. After editing a hand-written page (index.html, start.html ...), run `node build-seo.js` so its date follows.

## Dec 26 2026 core-review fixes
- 2026-12-26 core-review fixes: `fde6d61` live as Git deploy `6b30520b7f50ca1838958b30`: dealer message drops "Photos attached", floor placeholder uses the bid estimate, step 4 says how messages get sent, buyer map scrolls to results on phones, how-it-works send wording.
