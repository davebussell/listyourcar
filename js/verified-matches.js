(() => {
  const byId = id => document.getElementById(id);
  let filter;
  let challenge;
  const msg = text => { byId("message").textContent = text; };
  const request = async (action, fields = {}) => {
    const response = await fetch("/.netlify/functions/verified-matches", {
      method:"POST", headers:{"Content-Type":"application/json"}, credentials:"same-origin",
      keepalive:action === "event",
      body:JSON.stringify({action, ...fields})
    });
    const data = await response.json().catch(()=>({}));
    if (!response.ok) {
      const error = new Error(data.error || "The matcher is unavailable. Please try again.");
      error.status = response.status;
      throw error;
    }
    return data;
  };
  function clearDetails() {
    byId("results").hidden = true;
    byId("matches").replaceChildren();
    byId("snapshot").textContent = "";
  }
  function signedOut() {
    clearDetails();
    byId("logout").hidden = true;
    byId("email").value = "";
    byId("code").value = "";
    byId("verify").hidden = true;
    challenge = null;
  }
  function showExpiry() {
    signedOut();
    byId("gate").hidden = !filter;
    msg("Your session ended. Verify your email again to see dealer details.");
  }
  function dealerItem({name,city,province,km,criteria,website,row}, submitted) {
    const item = document.createElement("li");
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    const strong = document.createElement("strong");
    strong.textContent = name;
    summary.append(strong, " · " + city + ", " + province + " · about " + km + " km");
    const why = document.createElement("p");
    why.textContent = criteria.join(". ") + ".";
    details.append(summary, why);
    const track = event => request("event", {event,row}).catch(e => {
      if (e.status === 401 && filter === submitted) showExpiry();
    });
    let opened = false;
    details.addEventListener("toggle", () => {
      if (details.open && !opened) {
        opened = true;
        track("dealer_detail");
      }
    });
    if (website) {
      const visit = document.createElement("a");
      visit.href = website;
      visit.rel = "noopener noreferrer nofollow";
      visit.target = "_blank";
      visit.textContent = "Visit dealer website (new tab)";
      visit.addEventListener("click", () => track("website_click"));
      details.append(visit);
    }
    const report = document.createElement("button");
    report.type = "button";
    report.className = "btn btn-sm";
    report.textContent = "I contacted this dealer";
    report.addEventListener("click", async () => {
      report.disabled = true;
      try {
        await request("event", {event:"contact_reported",row});
        report.textContent = "Contact marked";
      } catch (e) {
        if (submitted !== filter) return;
        if (e.status === 401) return showExpiry();
        report.disabled = false;
        msg("Couldn’t record that contact. Please try again.");
      }
    });
    details.append(report);
    item.append(details);
    return item;
  }
  function bind(formId, operation) {
    const form = byId(formId);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const button = form.querySelector("button");
      button.disabled = true;
      try { await operation(); } catch (e) { msg(e.message); }
      finally { button.disabled = false; }
    });
  }
  async function details() {
    const submitted = filter;
    let data;
    try { data = await request("details",submitted); }
    catch (e) {
      if (submitted !== filter) return;
      if (e.status === 401) return showExpiry();
      throw e;
    }
    if (submitted !== filter) return;
    const {matches, count, sourceSnapshot} = data;
    byId("gate").hidden = true;
    byId("email").value = "";
    byId("code").value = "";
    challenge = null;
    byId("verify").hidden = true;
    byId("matches").replaceChildren(...matches.map(m=>dealerItem(m,submitted)));
    byId("logout").hidden = false;
    byId("snapshot").textContent = (count > matches.length ? "Showing the closest " + matches.length + " of " + count + " matches. " : "") +
      (sourceSnapshot ? "Directory snapshot: " + sourceSnapshot + ". " : "") + "Confirm interest directly with the dealer.";
    byId("results").hidden = false;
    byId("matches-title").focus();
  }
  byId("search").addEventListener("input", () => {
    filter = null;
    challenge = null;
    byId("gate").hidden = true;
    byId("verify").hidden = true;
    clearDetails();
    msg("");
  });
  bind("search", async () => {
    clearDetails();
    byId("gate").hidden = true;
    const submitted = {area:byId("area").value, make:byId("make").value};
    filter = submitted;
    const {count, radius, district} = await request("preview", submitted);
    if (filter !== submitted) return;
    msg(count + (count === 1 ? " potential buyer" : " potential buyers") + " within " + radius + " km of " + district + ".");
    if (!count) return;
    const status = await request("status");
    if (filter !== submitted) return;
    if (status.verified) return details();
    signedOut();
    if (status.enabled) byId("gate").hidden = false;
    else msg(byId("message").textContent + " Email verification is currently unavailable.");
  });
  bind("send", async () => {
    const submitted = filter;
    if (!submitted) return;
    const result = await request("send",{email:byId("email").value});
    if (submitted !== filter) return;
    challenge = result.challenge;
    byId("verify").hidden = false;
    byId("code").value = "";
    byId("code").focus();
    msg("Code sent. Check your inbox and spam folder.");
  });
  bind("verify", async () => {
    const submitted = filter;
    if (!challenge || !submitted) return;
    await request("verify",{challenge, code:byId("code").value});
    if (submitted === filter) {
      byId("logout").hidden = false;
      byId("gate").hidden = true;
      msg("Email verified. You can sign out at any time.");
      await details();
    }
  });
  byId("logout").addEventListener("click", async () => {
    filter = null;
    clearDetails();
    byId("gate").hidden = true;
    try {
      await request("logout");
      signedOut();
      msg("Signed out.");
      byId("area").focus();
    } catch { msg("Sign-out could not be confirmed. Try signing out again."); }
  });
  // Restoring a tab from the browser cache must not restore dealer results.
  window.addEventListener("pagehide", () => {
    filter = null;
    signedOut();
    byId("gate").hidden = true;
    msg("");
  });
  window.addEventListener("pageshow", () => {
    request("status").then(data => {
      if (!filter) byId("logout").hidden = !data.verified;
    }).catch(()=>{});
  });
})();
