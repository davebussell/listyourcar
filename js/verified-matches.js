(() => {
  const byId = id => document.getElementById(id);
  let filter;
  let challenge;
  const msg = text => { byId("message").textContent = text; };
  const request = async (action, fields = {}) => {
    const response = await fetch("/.netlify/functions/verified-matches", {
      method:"POST", headers:{"Content-Type":"application/json"}, credentials:"same-origin",
      body:JSON.stringify({action, ...fields})
    });
    const data = await response.json().catch(()=>({}));
    if (!response.ok) throw new Error(data.error || "The matcher is unavailable. Please try again.");
    return data;
  };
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
    const {matches, count, sourceSnapshot} = await request("details", submitted);
    if (submitted !== filter) return;
    byId("gate").hidden = true;
    byId("email").value = "";
    byId("code").value = "";
    challenge = null;
    byId("verify").hidden = true;
    byId("matches").replaceChildren();
    matches.forEach(({name, city, province, km, criteria}) => {
      const item = document.createElement("li");
      const strong = document.createElement("strong");
      strong.textContent = name;
      item.append(strong, " · " + city + ", " + province + " · about " + km + " km", document.createElement("br"), criteria.join(". ") + ".");
      byId("matches").append(item);
    });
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
    byId("results").hidden = true;
    byId("matches").replaceChildren();
    msg("");
  });
  bind("search", async () => {
    const submitted = {area:byId("area").value, make:byId("make").value};
    filter = submitted;
    const {count, radius, district} = await request("preview", submitted);
    if (filter !== submitted) return;
    msg(count + (count === 1 ? " potential buyer" : " potential buyers") + " within " + radius + " km of " + district + ".");
    if (!count) return;
    const status = await request("status");
    if (filter !== submitted) return;
    if (status.verified) return details();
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
    if (submitted === filter) await details();
  });
  byId("logout").addEventListener("click", async () => {
    try {
      await request("logout");
      byId("results").hidden = true;
      byId("matches").replaceChildren();
      msg("Signed out.");
      byId("area").focus();
    } catch (e) { msg(e.message); }
  });
})();
