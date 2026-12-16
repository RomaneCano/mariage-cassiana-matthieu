/* Covoiturage : annonces des invités (aller vers le domaine, retour après la soirée).
   Données : table Supabase « covoiturage » (lecture publique sans le code secret, écriture contrôlée),
   suppression / mise à jour des places via des fonctions protégées par un code propre à chaque annonce. */
(function () {
  const LS_MINE = "mariage:covoit-mine";
  const LS_LOCAL = "mariage:covoit";
  const SENS = { aller: "De l'église au domaine", retour: "Du domaine à l'hébergement", venir: "Pour se rendre au mariage", rentrer: "Pour rentrer chez soi" };
  const SUBS = { aller: "Après la cérémonie, environ 40 min", retour: "Après la soirée, vers 4 h", venir: "De chez vous jusqu'au mariage", rentrer: "Du mariage jusqu'à chez vous" };
  let list = [], filter = "all", isAdm = false, panelBuilt = false;

  const mine = () => { try { return JSON.parse(localStorage.getItem(LS_MINE) || "{}"); } catch { return {}; } };
  const saveMine = m => { try { localStorage.setItem(LS_MINE, JSON.stringify(m)); } catch {} };
  const code = () => (crypto.randomUUID ? crypto.randomUUID() : uid() + uid()).replace(/-/g, "");
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : null);

  const api = {
    async list() {
      if (remote) {
        const { data, error } = await remote.from("covoiturage").select("id,created_at,type,sens,prenom,lieu,heure,places,contact,note").order("created_at", { ascending: false });
        if (error) throw error;
        const rows = data || [], codes = Object.values(mine());
        if (codes.length) {   // mes propres annonces et, pour un conducteur, les demandes de son trajet (réservées par la base)
          try { const r = await remote.rpc("covoit_prives", { p_codes: codes.slice(0, 50) }); if (!r.error) (r.data || []).forEach(x => { if (!rows.some(y => y.id === x.id)) rows.push(x); }); } catch {}
        }
        return rows;
      }
      return local.read("covoit");
    },
    async add(rec) {
      if (remote) { const { error } = await remote.from("covoiturage").insert(rec); if (error) throw error; return; }
      const l = local.read("covoit"); const { edit_code, ...pub } = rec; l.unshift({ created_at: new Date().toISOString(), ...pub, _code: edit_code }); local.write("covoit", l);
    },
    async remove(id, c, admin) {
      if (remote) {
        if (admin) { const { error } = await remote.from("covoiturage").delete().eq("id", id); if (error) throw error; return; }
        const { error } = await remote.rpc("covoit_supprimer", { p_id: id, p_code: c }); if (error) throw error; return;
      }
      local.write("covoit", local.read("covoit").filter(r => r.id !== id));
    },
    async take(id, prenom, contact, nb) {
      nb = nb || 1;
      if (remote) { const args = { p_id: id, p_prenom: prenom, p_contact: contact }; if (nb > 1) args.p_nb = nb; const { error } = await remote.rpc("covoit_prendre", args); if (error) throw error; return; }
      const l = local.read("covoit"), r = l.find(x => x.id === id); if (!r || r.places < nb) throw new Error("complet");
      r.places -= nb; local.write("covoit", l);
      const res = local.read("covoit-res"); res.push({ offer_id: id, prenom, contact, nb, created_at: new Date().toISOString() }); local.write("covoit-res", res);
    },
    async passengers(id, c) {
      if (remote) { const { data, error } = await remote.rpc("covoit_passagers", { p_id: id, p_code: c }); if (error) throw error; return data || []; }
      return local.read("covoit-res").filter(x => x.offer_id === id);
    },
    async places(id, c, n) {
      if (remote) { const { error } = await remote.rpc("covoit_places", { p_id: id, p_code: c, p_places: n }); if (error) throw error; return; }
      const l = local.read("covoit"); const r = l.find(x => x.id === id); if (r) r.places = n; local.write("covoit", l);
    }
  };

  function notifyCouple(payload) {   // prévient les mariés par e-mail (uniquement depuis le vrai site)
    try { if (typeof CONFIG !== "undefined" && CONFIG.APPS_SCRIPT_URL && /\.github\.io$/.test(location.hostname)) fetch(CONFIG.APPS_SCRIPT_URL, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ action: "covoit", ...payload }) }).catch(() => {}); } catch {}
  }
  const clean = s => String(s || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  const digits = s => String(s || "").replace(/[^\d+]/g, "");
  function waLink(tel) {
    let d = String(tel || "").replace(/\(0\)/g, "").replace(/[^\d+]/g, "");
    if (d.startsWith("+")) d = d.slice(1); else if (d.startsWith("00")) d = d.slice(2); else if (/^0\d{9}$/.test(d)) d = "33" + d.slice(1);
    d = d.replace(/^330/, "33");
    return /^\d{9,15}$/.test(d) ? "https://api.whatsapp.com/send?phone=" + d : "";
  }
  const isPhone = s => /^(\+?\d[\d .-]{7,17}\d)$/.test(String(s).trim());
  const isMail = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s).trim());

  const DEF = { aller: ["L'église", "Le domaine"], retour: ["Le domaine", ""], venir: ["", "Le mariage (Lagny-sur-Marne)"], rentrer: ["", ""] };
  const LEG = { aller: ["L'église", "Le domaine"], retour: ["Le domaine", "Mon hébergement"] };
  function route(r) {
    const parts = String(r.lieu || "").split(" → ");
    if (parts.length === 2 && parts[0] && parts[1]) return { from: parts[0], to: parts[1] };
    const d = LEG[r.sens === "retour" ? "retour" : "aller"];      // anciennes annonces : un seul lieu
    return r.type === "demande" ? { from: r.lieu, to: d[1] } : { from: d[0], to: r.lieu };
  }
  function card(r) {
    const m = mine()[r.id]; const full = r.type === "offre" && Number(r.places) <= 0;
    const kind = r.type === "demande" ? (Number(r.places) > 1 ? "Recherche pour " + r.places + " personnes" : "Recherche") : full ? "Complet" : r.places + " place" + (r.places > 1 ? "s" : "") + " disponible" + (r.places > 1 ? "s" : "");
    const ct = String(r.contact || ""); const wa = isPhone(ct) ? waLink(ct) : "";
    const actions = el("div", { class: "cv-actions" });
    if (isPhone(ct)) actions.append(el("a", { class: "btn small solid", href: "tel:" + digits(ct), text: "Appeler" }));
    if (isPhone(ct)) {
      actions.append(el("a", { class: "btn small", href: "sms:" + digits(ct), text: "SMS" }));
    }
    if (isMail(ct)) actions.append(el("a", { class: "btn small solid", href: "mailto:" + ct.trim(), text: "Écrire" }));
    const own = el("div", { class: "cv-own" });
    if (m && r.type === "offre") own.append(
      el("button", { class: "btn small", type: "button", text: full ? "Il reste des places" : "Complet", onclick: async () => { try { await api.places(r.id, m, full ? 1 : 0); load(); } catch { toast("Action impossible pour le moment."); } } }));
    if (m || isAdm) own.append(el("button", { class: "btn small danger", type: "button", text: m ? "Retirer mon annonce" : "Supprimer", onclick: async () => { try { const concerned = m ? suggestFor(r).slice(0, 6).map(x => ({ prenom: x.prenom, contact: x.contact, lieu: x.lieu, places: x.places, heure: x.heure || "" })) : []; await api.remove(r.id, m, !m && isAdm); const mm = mine(); delete mm[r.id]; saveMine(mm); if (m) notifyCouple({ event: "retrait", type: r.type, sens: r.sens, prenom: r.prenom, contact: r.contact, lieu: r.lieu, heure: r.heure || "", places: r.places, note: r.note || "", matches: concerned }); load(); } catch { toast("Suppression impossible pour le moment."); } } }));
    const extra = el("div", { class: "cv-extra" });
    if (r.type === "offre" && !full && !m) {
      let dlg = null; const closeDlg = () => { if (dlg) { try { dlg.close(); } catch {} dlg.remove(); dlg = null; } };
      const rt0 = route(r), recap = (rt0.from && rt0.to ? rt0.from + " → " + rt0.to : SENS[r.sens] || "") + (r.heure ? " · départ " + r.heure : "");
      const f = el("form", { class: "cv-take", novalidate: true },
        el("h3", { class: "cv-mt", text: "Réserver chez " + r.prenom }), el("p", { class: "cv-mr", text: recap }),
        el("label", {}, el("span", { text: "Votre prénom" }), el("input", { name: "prenom", maxlength: "40", autocomplete: "given-name", required: true })),
        el("label", {}, el("span", { text: "Votre numéro de téléphone" }), el("input", { name: "contact", type: "tel", inputmode: "tel", maxlength: "30", placeholder: "06 12 34 56 78", autocomplete: "tel", required: true })),
        Number(r.places) > 1 ? el("label", {}, el("span", { text: "Nombre de places à réserver" }), el("select", { name: "nb" }, ...Array.from({ length: Math.min(8, Number(r.places)) }, (_, i) => el("option", { value: String(i + 1), text: i === 0 ? "1 place (moi seul)" : (i + 1) + " places (moi + " + i + " autre" + (i > 1 ? "s" : "") + ")" })))) : "",
        el("label", { class: "cv-ok" }, el("input", { type: "checkbox", name: "ok" }), el("span", { text: "J'accepte que ces informations soient transmises à " + r.prenom + "." })),
        el("p", { class: "cv-warn", text: "Après avoir confirmé, vous devrez prévenir " + r.prenom + " par SMS ou par appel : le conducteur n'est pas averti automatiquement." }),
        el("p", { class: "msg", hidden: true }),
        el("button", { class: "btn small solid", type: "submit", text: "Confirmer ma réservation" }));
      f.addEventListener("submit", async e => {
        e.preventDefault(); const msg = f.querySelector(".msg"), d = new FormData(f), pr = clean(d.get("prenom")), co = clean(d.get("contact"));
        if (!pr || !co) return showMsg(msg, "Merci d'indiquer votre prénom et votre numéro de téléphone.", "err");
        if (!isPhone(co)) return showMsg(msg, "Indiquez un numéro de téléphone valide (ex. 06 12 34 56 78). Les adresses e-mail ne sont pas acceptées.", "err");
        if (!d.get("ok")) return showMsg(msg, "Cochez la case pour confirmer.", "err");
        const nb = Math.max(1, parseInt(d.get("nb"), 10) || 1);
        try {
          await api.take(r.id, pr, co, nb); toast(nb > 1 ? nb + " places réservées." : "Place réservée.");
          // prévenir le conducteur : message déjà écrit, à envoyer d'un geste depuis son propre téléphone
          const txt = "Bonjour " + r.prenom + ", c'est " + pr + ". Je viens de réserver " + (nb > 1 ? nb + " places" : "une place") + " dans votre voiture pour le mariage de Cassiana et Matthieu (" + (r.lieu || "").replace(/ → /g, " vers ") + "). Voici mon contact : " + co + ". À bientôt !";
          const ct0 = String(r.contact || ""), ok = el("div", { class: "cv-notify" }, el("p", { class: "cv-step", text: "Dernière étape" }), el("p", { class: "cv-notify-t" }, el("b", { text: "Prévenez " + r.prenom + " maintenant." }), " Le conducteur n'est pas averti automatiquement : sans votre SMS ou votre appel, votre réservation passera inaperçue."));
          const row = el("div", { class: "cv-actions" });
          if (isPhone(ct0)) { row.append(el("a", { class: "btn solid", href: "sms:" + digits(ct0) + "?&body=" + encodeURIComponent(txt), text: "Envoyer un SMS à " + r.prenom })); row.append(el("a", { class: "btn", href: "tel:" + digits(ct0), text: "Appeler " + r.prenom })); const w = waLink(ct0); if (w) row.append(el("a", { class: "btn", href: w + (w.includes("?") ? "&" : "?") + "text=" + encodeURIComponent(txt), target: "_blank", rel: "noopener", text: "WhatsApp" })); }
          if (isMail(ct0)) row.append(el("a", { class: "btn small solid", href: "mailto:" + ct0.trim() + "?subject=" + encodeURIComponent("Place réservée dans votre voiture") + "&body=" + encodeURIComponent(txt), text: "Prévenir " + r.prenom + " par e-mail" }));
          load(); if (row.children.length) { ok.append(row, el("button", { class: "btn small", type: "button", text: "Fermer", onclick: closeDlg })); f.replaceChildren(ok); } else closeDlg();
        }
        catch (err) { showMsg(msg, err && err.code === "PGRST202" ? "Réserver plusieurs places n'est pas encore activé. Réservez une place à la fois pour l'instant." : "Il ne reste plus assez de places ou la réservation a échoué. Réessayez.", "err"); load(); }
      });
      extra.append(el("button", { class: "btn small solid", type: "button", text: Number(r.places) > 1 ? "Réserver une place" : "Réserver la dernière place", onclick: () => {
        closeDlg(); dlg = el("dialog", { class: "cv-modal", "aria-label": "Réserver une place" }, el("button", { type: "button", class: "cv-x", "aria-label": "Fermer", text: "×", onclick: closeDlg }), f);
        dlg.addEventListener("click", e => { if (e.target === dlg) closeDlg(); }); dlg.addEventListener("close", () => { if (dlg) { dlg.remove(); dlg = null; } });
        document.body.append(dlg); if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", ""); const i0 = f.querySelector("input"); if (i0) i0.focus();
      } }));
    }
    if (m && r.type === "offre") {
      const det = el("details", { class: "cv-pass" }, el("summary", { text: "Mes passagers" }));
      let loaded = false;
      det.addEventListener("toggle", async () => {
        if (!det.open || loaded) return; loaded = true;
        try {
          const ps = await api.passengers(r.id, m);
          det.append(ps.length ? el("ul", {}, ...ps.map(x => el("li", {}, el("b", { text: x.prenom }), (x.nb > 1 ? " (" + x.nb + " places)" : "") + " · " + x.contact + " ", isPhone(x.contact) ? el("a", { href: "tel:" + digits(x.contact), text: "Appeler" }) : isMail(x.contact) ? el("a", { href: "mailto:" + x.contact.trim(), text: "Écrire" }) : ""))) : el("p", { class: "hint", text: "Personne n'a encore pris de place." }));
        } catch { det.append(el("p", { class: "hint", text: "Liste indisponible pour le moment." })); }
      });
      extra.append(det);
    }
    const rt = route(r);
    // trajet déjà indiqué par le titre de la colonne (« De l'église au domaine » / « Du domaine à l'hébergement ») : inutile de le répéter
    const nzr = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
    const f0 = nzr(rt.from), t0 = nzr(rt.to);
    const generic = (r.sens === "aller" && f0 === "l'eglise" && t0 === "le domaine") || (r.sens === "retour" && f0 === "le domaine" && ["", "mon hebergement", "l'hebergement", "hebergement", "mon logement"].includes(t0));
    return el("article", { class: "cv-item" + (full ? " full" : "") + (r.type === "demande" ? " ask" : ""), "data-cvid": r.id },
      el("div", { class: "cv-top" }, el("span", { class: "cv-who" }, el("b", { text: r.prenom }), el("span", { class: "cv-kind", text: r.type === "demande" ? "cherche une place" : "propose" })), r.type === "offre" && !full ? "" : el("span", { class: "cv-badge", text: kind })),
      r.type === "offre" && !full ? el("div", { class: "cv-places" }, el("b", { text: String(r.places) }), el("span", { text: Number(r.places) > 1 ? "places disponibles" : "place disponible" })) : "",
      generic ? "" : el("div", { class: "cv-trk", role: "text", "aria-label": "Départ : " + rt.from + ". Arrivée : " + rt.to }, el("div", { class: "cv-st" }, el("i", { "aria-hidden": "true" }), el("span", { text: rt.from })), el("div", { class: "cv-st to" }, el("i", { "aria-hidden": "true" }), el("span", { text: rt.to }))),
      r.heure ? el("p", { class: "cv-when" }, el("small", { text: "Départ" }), el("b", { text: r.heure })) : "",
      r.note ? el("p", { class: "cv-note", text: r.note }) : "",
      el("p", { class: "cv-tel", "aria-label": "Téléphone" }, ct),
      actions, extra, own);
  }
  const toast = t => { if (typeof showToast === "function") showToast(t); else alert(t); };

  const isFull = r => r.type === "offre" && Number(r.places) <= 0;
  let mode = null;   // null | "cherche" | "propose"
  let sug = null;    // dernière annonce publiée : on lui suggère les trajets qui correspondent
  const nzs = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const farCity = r => { const p = String(r.lieu || "").split(" → "); return nzs(r.sens === "venir" ? p[0] : r.sens === "rentrer" || r.sens === "retour" ? p[1] : ""); };
  const sameSens = (a, b) => a.sens === b.sens || a.sens === "both" || b.sens === "both";
  const score = (a, b) => { const x = farCity(a), y = farCity(b); return x && y && (x.includes(y) || y.includes(x) || x.split(" ")[0] === y.split(" ")[0]) ? 1 : 0; };
  const suggestFor = rec => list.filter(x => x.id !== rec.id && sameSens(rec, x) && (rec.type === "offre" ? x.type === "demande" : x.type === "offre" && Number(x.places) > 0)).sort((p, q) => score(rec, q) - score(rec, p) || String(q.created_at).localeCompare(String(p.created_at)));
  const sensOf = r => r.sens === "both" ? ["aller", "retour"] : [r.sens];
  function renderList() {
    const host = $("#cv-list"); if (!host) return; host.replaceChildren();
    const mm = mine(), isMine = r => !!mm[r.id], cnt = $("#cv-count"); if (cnt) cnt.hidden = true;
    const grid = rows => el("div", { class: "cv-grid" }, ...rows.map(card));
    const title = t => el("h3", { class: "cat", text: t });
    if (mode === "cherche") {
      if (!filter || filter === "all") { host.append(el("p", { class: "cv-hint0", text: "Choisissez votre trajet pour voir les places proposées." })); return; }
      const offers0 = list.filter(r => r.type === "offre" && !isFull(r) && sensOf(r).includes(filter)), ma = list.find(r => r.type === "demande" && isMine(r) && sensOf(r).includes(filter)), offers = ma ? offers0.slice().sort((p, q) => score(ma, q) - score(ma, p)) : offers0;
      const mineAsk = list.filter(r => r.type === "demande" && isMine(r) && sensOf(r).includes(filter));
      host.append(title(SENS[filter]), el("p", { class: "cv-sub", text: mineAsk.length && offers.length ? "Places qui correspondent à votre demande" : SUBS[filter] }));
      if (offers.length) host.append(grid(offers)); else host.append(el("p", { class: "hint cv-empty", text: "Aucune place proposée pour ce trajet pour l'instant." }));
      if (mineAsk.length) host.append(title("Ma demande"), grid(mineAsk));
      else host.append(el("p", { class: "cv-more" }, el("span", { class: "hint", text: "Rien ne vous convient ? Votre prénom et votre numéro seront visibles seulement des conducteurs de ce trajet : c'est eux qui vous appelleront." }), el("br"), el("button", { class: "btn", type: "button", id: "cv-want", text: offers.length ? "Aucun ne me convient : laisser mon numéro" : "Laisser mon numéro aux conducteurs", onclick: () => openForm("demande") })));
      return;
    }
    // propose / accueil : mes annonces, et pour un conducteur les personnes qui cherchent le même trajet
    const own = list.filter(isMine);
    const driverSens = new Set(); own.filter(r => r.type === "offre").forEach(r => sensOf(r).forEach(s => driverSens.add(s)));
    const sr = sug && list.find(x => x.id === sug), sm = sr ? suggestFor(sr) : [], smIds = new Set(sm.map(x => x.id));
    if (sr) host.append(el("div", { class: "cv-suggest" }, title(sm.length ? (sr.type === "offre" ? "Ils cherchent justement ce trajet" : "Ces conducteurs font votre trajet") : "Pas encore de correspondance"), el("p", { class: "cv-sub", text: sm.length ? (sr.type === "offre" ? "Appelez-les : ils attendent une place." : "Appelez-en un pour réserver.") : "Votre annonce est publiée. Dès qu'une personne cherche ou propose le même trajet, elle la verra ou vous la verrez ici." }), sm.length ? grid(sm.slice(0, 6)) : ""));
    const asks = list.filter(r => r.type === "demande" && !isMine(r) && !smIds.has(r.id) && (isAdm || sensOf(r).some(s => driverSens.has(s))));
    const rest = isAdm ? list.filter(r => !isMine(r) && r.type === "offre") : [];
    if (!own.length && !asks.length && !rest.length && !sug) { if (mode !== "propose") host.append(el("p", { class: "cv-hint0", text: "Choisissez une des deux options ci-dessus pour commencer." })); return; }
    if (own.length) host.append(title("Mes annonces"), grid(own));
    if (!own.length && !asks.length && !rest.length && sr) return;
    if (asks.length) host.append(title("Ils cherchent une place"), el("p", { class: "cv-sub", text: isAdm ? "Visible par vous seuls" : "Sur vos trajets, visibles uniquement par les conducteurs" }), grid(asks));
    if (rest.length) host.append(title("Autres places proposées"), grid(rest));
  }
  async function load() {
    try { list = await api.list(); } catch { list = []; const h = $("#cv-list"); if (h) h.replaceChildren(el("p", { class: "hint", text: "Les annonces ne peuvent pas être chargées pour le moment. Réessayez dans un instant." })); return; }
    renderList();
  }
  let openForm = () => {}, refreshT = () => {};

  function build() {
    if (panelBuilt) return; panelBuilt = true;
    const trips = $("#cv-trips"), form = $("#cv-form"), msg = $("#cv-msg"), btns = document.querySelectorAll("[data-cvt]");
    const typeSel = form.querySelector("[name=type]"), placesLbl = $("#cv-places-l"), ft = $("#cv-ft"), sub = $("#cv-submit");
    const dep = form.querySelector("[name=depart]"), arr = form.querySelector("[name=arrivee]"), sensSel = form.querySelector("[name=sens]");
    refreshT = () => { trips.querySelectorAll("[data-sens]").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.sens === filter))); btns.forEach(x => x.setAttribute("aria-pressed", String((mode === "cherche" && x.dataset.cvt === "demande") || (mode === "propose" && x.dataset.cvt === "offre")))); };
    const closeForm = () => { form.hidden = true; };
    openForm = type => {
      typeSel.value = type; typeSel.dispatchEvent(new Event("change"));
      if (type === "demande" && filter && filter !== "all") { sensSel.value = filter; sensSel.dispatchEvent(new Event("change")); }
      form.hidden = false; form.scrollIntoView({ block: "nearest", behavior: "smooth" }); form.querySelector("[name=prenom]").focus({ preventScroll: true });
    };
    btns.forEach(b => b.addEventListener("click", () => {
      const t = b.dataset.cvt, m = t === "demande" ? "cherche" : "propose";
      sug = null;
      if (mode === m) { mode = null; trips.hidden = true; closeForm(); }
      else { mode = m; closeForm(); trips.hidden = m !== "cherche"; if (m === "propose") { filter = "all"; openForm("offre"); } else filter = "all"; }
      refreshT(); renderList();
    }));
    trips.addEventListener("click", e => { const b = e.target.closest("[data-sens]"); if (!b) return; filter = b.dataset.sens; closeForm(); refreshT(); renderList(); });
    form.addEventListener("submit", async e => {
      e.preventDefault(); msg.hidden = true;
      const f = new FormData(form); if (f.get("website")) return; // piège à robots
      const type = f.get("type"), sens = f.get("sens"), prenom = clean(f.get("prenom")), depart = clean(f.get("depart")), arrivee = clean(f.get("arrivee")), heure = clean(f.get("heure")), contact = clean(f.get("contact")), note = clean(f.get("note"));
      let places = parseInt(f.get("places"), 10);
      const arriveeF = arrivee || (sens === "retour" ? "Mon hébergement" : "");
      if (!prenom || !depart || !arriveeF || !contact) return showMsg(msg, "Merci de remplir votre prénom, votre ville et votre numéro de téléphone.", "err");
      if (!heure && sens !== "aller" && sens !== "retour") return showMsg(msg, "Précisez le jour et l'heure de départ (ex. sam. 10 h).", "err");
      const lieu = depart.slice(0, 38) + " → " + arriveeF.slice(0, 38);
      if (!isPhone(contact)) return showMsg(msg, "Indiquez un numéro de téléphone valide (ex. 06 12 34 56 78). Les adresses e-mail ne sont pas acceptées.", "err");
      if (!(places >= 1 && places <= 8)) return showMsg(msg, type === "offre" ? "Indiquez entre 1 et 8 places." : "Indiquez entre 1 et 8 personnes.", "err");
      if (!f.get("ok")) return showMsg(msg, "Cochez la case pour confirmer.", "err");
      const last = Number(localStorage.getItem("mariage:covoit-last") || 0);
      if (Date.now() - last < 15000) return showMsg(msg, "Un instant avant de publier une nouvelle annonce.", "err");
      const edit_code = code(), id = newId() || uid();
      try {
        await api.add({ id, type, sens, prenom, lieu, heure: heure || null, places, contact, note: note || null, edit_code });
        const m = mine(); m[id] = edit_code; saveMine(m); try { localStorage.setItem("mariage:covoit-last", String(Date.now())); } catch {}
        form.reset(); closeForm(); syncType();
        toast(type === "offre" ? "Annonce publiée. Merci !" : "C'est noté. Un conducteur pourra vous appeler.");
        sug = id;
        if (type === "demande") { mode = "cherche"; filter = sens; trips.hidden = false; } else { mode = "propose"; trips.hidden = true; }
        refreshT(); await load();
        const same = x => x.id !== id && (x.sens === sens || x.sens === "both" || sens === "both");
        const matches = list.filter(x => same(x) && (type === "offre" ? x.type === "demande" : x.type === "offre" && Number(x.places) > 0)).slice(0, 6).map(x => ({ prenom: x.prenom, contact: x.contact, lieu: x.lieu, places: x.places, heure: x.heure || "", type: x.type }));
        notifyCouple({ type, sens, prenom, contact, lieu, heure: heure || "", places, note: note || "", matches });   // prévient les mariés par e-mail, avec les correspondances trouvées
        const c = document.querySelector('[data-cvid="' + id + '"]');
        if (c) { c.classList.add("cv-new"); c.scrollIntoView({ block: "center", behavior: "smooth" }); setTimeout(() => c.classList.remove("cv-new"), 4000); }
      } catch (err) {
        showMsg(msg, /covoiturage/i.test(String(err && err.message)) || (err && err.code === "PGRST205") ? "Le covoiturage n'est pas encore activé sur le site. Revenez plus tard." : "Publication impossible pour le moment. Réessayez dans un instant.", "err");
      }
    });
    let auto = { d: "", a: "" };
    const PH = { aller: ["l'église", "le domaine"], retour: ["le domaine", "Hôtel Ibis Meaux"], venir: ["Paris, Toulouse, Meaux…", "le mariage"], rentrer: ["Hôtel Ibis Meaux, gîte à Lagny", "Paris, Toulouse, Meaux…"] };
    const syncSens = () => {
      const sv = sensSel.value, d = DEF[sv]; if (!d) return;
      const hideD = sv === "aller" || sv === "retour", hideA = sv === "aller" || sv === "venir", noHeure = sv === "aller" || sv === "retour";
      if (hideD || !dep.value || dep.value === auto.d) dep.value = d[0];
      if (hideA || !arr.value || arr.value === auto.a) arr.value = d[1];
      auto = { d: d[0], a: d[1] };
      dep.closest("label").hidden = hideD; arr.closest("label").hidden = hideA;
      dep.required = !hideD; arr.required = !hideA;
      const hr = form.querySelector("[name=heure]"); if (hr) { hr.closest("label").hidden = noHeure; hr.required = !noHeure; hr.placeholder = "ex. sam. 10 h, lundi 9 h"; hr.closest("label").firstChild.nodeValue = "Jour et heure de départ"; if (noHeure) hr.value = ""; }
      requestAnimationFrame(() => { const hs = [...form.querySelectorAll("label:not(.full):not(.cv-ok)")].filter(l => !l.hidden); hs.forEach(l => l.classList.remove("span2")); if (hs.length % 2) hs[hs.length - 1].classList.add("span2"); });
      const ph = PH[sv]; dep.placeholder = "ex. " + ph[0]; arr.placeholder = "ex. " + ph[1];
      dep.closest("label").firstChild.nodeValue = sv === "rentrer" ? "Départ (votre hébergement)" : "Ville de départ"; arr.closest("label").firstChild.nodeValue = sv === "retour" ? "Votre hébergement" : "Ville d'arrivée";
    };
    sensSel.addEventListener("change", syncSens);
    const placesIn = placesLbl.querySelector("input"); let lastOffre = null;
    const syncType = () => {
      const offre = typeSel.value === "offre";
      placesLbl.firstChild.nodeValue = offre ? "Places" : "Personnes";
      if (lastOffre !== offre) { placesIn.value = offre ? "3" : "1"; lastOffre = offre; }
      sensSel.closest("label").hidden = !offre;
      ft.textContent = offre ? "Je propose des places" : "Laissez votre numéro : les conducteurs de ce trajet pourront vous appeler";
      const okt = form.querySelector(".cv-ok span"); if (okt) okt.textContent = offre ? "J'accepte que mon prénom et mon numéro soient visibles par les invités sur cette page." : "J'accepte que mon prénom et mon numéro soient visibles uniquement par les conducteurs de ce trajet, qui pourront m'appeler.";
      sub.textContent = offre ? "Publier mon trajet" : "Laisser mon numéro";
      syncSens();
    };
    typeSel.addEventListener("change", syncType); syncType();
  }

  window.covoitInit = async function () {
    build();
    try { localStorage.setItem("mariage:seen:covoit", new Date().toISOString()); document.querySelectorAll('.tabs a[href="#covoiturage"] > .nb').forEach(n => n.remove()); } catch {}   // annonces vues : la pastille de nouveautés disparaît
    try { isAdm = typeof checkAdmin === "function" ? await checkAdmin() : false; } catch { isAdm = false; }
    load();
  };
  if (document.querySelector("#panel-covoiturage.active")) window.covoitInit();
})();
