/* ============================================================================
   Espace des mariés étendu : Aujourd'hui (verset du jour), Organisation, Photos, Prière.
   Ce fichier s'appuie sur les fonctions du script principal (el, $, remote, store,
   showToast, showMsg, explainErr, CONTENT, state...). Tout ce qui est ici est réservé
   aux mariés connectés, sauf la galerie publique des photos affichée après le mariage.
   ============================================================================ */
"use strict";

const WEDDING_ISO = "2027-10-09";
/* version du site affichée dans l'espace des mariés (déduite du numéro ?v= du script) : permet de vérifier qu'on a bien la dernière mise à jour */
const BUILD_LABEL = (() => { try { const m = /v=(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/.exec((document.currentScript && document.currentScript.src) || ""); return m ? "Version du " + m[3] + "/" + m[2] + " à " + m[4] + "h" + m[5] : ""; } catch { return ""; } })();
const dayMs = 86400000;
const isoOf = d => d.toISOString().slice(0, 10);
const addDays = (iso, n) => isoOf(new Date(Date.parse(iso + "T12:00:00Z") + n * dayMs));
const todayISO = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const daysBetween = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / dayMs);
const eur2 = n => (Number(n) || 0).toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: Number.isInteger(Number(n) || 0) ? 0 : 2, maximumFractionDigits: 2 });
const eur = n => (Number(n) || 0).toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const frDate = iso => { try { return new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }); } catch { return iso || ""; } };
const stripHtml = h => { const d = new DOMParser().parseFromString(String(h || "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n"), "text/html"); return (d.body.textContent || "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(); };

/* ---------------------------------------------------------------------------
   1. Verset du jour (Évangile de la messe du jour, AELF)
   --------------------------------------------------------------------------- */
const FALLBACK_VERSES = [
  { t: "Que l'homme ne sépare donc pas ce que Dieu a joint.", r: "Évangile selon saint Matthieu 19, 6 (Louis Segond)" },
  { t: "Maintenant ces trois choses demeurent : la foi, l'espérance, la charité ; mais la plus grande de ces choses, c'est la charité.", r: "1 Corinthiens 13, 13 (Louis Segond)" },
  { t: "Si l'Éternel ne bâtit la maison, ceux qui la bâtissent travaillent en vain.", r: "Psaume 127, 1 (Louis Segond)" }
];
function firstSentences(text, max = 280) {
  const t = text.replace(/\s+/g, " ").trim(); if (t.length <= max) return t;
  const cut = t.slice(0, max), i = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "), cut.lastIndexOf(" ; "));
  return (i > 80 ? cut.slice(0, i + 1) : cut.replace(/\s+\S*$/, "") + "…");
}
async function fetchGospel(dateStr) {
  const key = "mariage:evangile:" + dateStr;
  try { const c = JSON.parse(localStorage.getItem(key) || "null"); if (c) return c; } catch {}
  const r = await fetch("https://api.aelf.org/v1/messes/" + dateStr + "/france", { headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error("AELF " + r.status);
  const j = await r.json();
  const lectures = ((j.messes || [])[0] || {}).lectures || [];
  const ev = lectures.find(l => /evangile/i.test(l.type || "")) || null;
  if (!ev) throw new Error("pas d'évangile");
  const full = stripHtml(ev.contenu);
  const out = {
    jour: (j.informations || {}).jour_liturgique_nom || "",
    ref: ev.ref || "",
    titre: ev.titre || "Évangile",
    verset: ev.verset_evangile ? stripHtml(ev.verset_evangile) : firstSentences(full),
    full
  };
  try { localStorage.setItem(key, JSON.stringify(out)); } catch {}
  return out;
}
async function renderVerse(host, opts = {}) {
  host.replaceChildren(el("p", { class: "hint", text: "Chargement du verset du jour…" }));
  const d = todayISO();
  let g = null;
  try { g = await fetchGospel(d); } catch {}
  host.replaceChildren();
  const cross = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  cross.setAttribute("viewBox", "0 0 40 40"); cross.setAttribute("class", "verse-cross"); cross.setAttribute("aria-hidden", "true");
  cross.innerHTML = '<path d="M20 4v32M11 14h18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M6 31c5-1 9 0 14 5M34 31c-5-1-9 0-14 5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity=".7"/>';
  host.append(cross);
  if (g) {
    host.append(
      el("p", { class: "verse-day", text: frDate(d) }),
      el("blockquote", { class: "verse-text", text: "« " + g.verset + " »" }),
      el("p", { class: "verse-ref", text: g.titre + (g.ref ? " (" + g.ref + ")" : "") }));
    if (opts.full !== false && g.full) host.append(el("details", { class: "verse-more" }, el("summary", { text: "Lire l'Évangile du jour" }), el("div", { class: "verse-full", text: String(g.full).replace(/\n{3,}/g, "\n\n").trim() })));
  } else {
    const f = FALLBACK_VERSES[Math.floor(Date.parse(d) / dayMs) % FALLBACK_VERSES.length];
    host.append(
      el("p", { class: "verse-day", text: frDate(d) }),
      el("blockquote", { class: "verse-text", text: "« " + f.t + " »" }),
      el("p", { class: "verse-ref", text: f.r }),
      el("p", { class: "hint", text: "L'Évangile du jour n'a pas pu être chargé. Verset proposé à la place." }));
  }
  host.append(el("p", { class: "verse-link" }, el("a", { href: "https://www.aelf.org/" + d + "/romain/messe", target: "_blank", rel: "noopener", text: "Toutes les lectures du jour sur aelf.org" })));
  return g;
}

/* ---------------------------------------------------------------------------
   2. Organisation : modules (tâches, budget, prestataires, plan de tables, jour J, notes)
   --------------------------------------------------------------------------- */
const CATS_TASK = ["Administratif & église", "Lieu & réception", "Prestataires", "Tenues & beauté", "Cérémonie religieuse", "Invités & faire-part", "Budget", "Jour J & logistique", "Après le mariage"];
const CATS_BUDGET = ["Lieu", "Traiteur", "Photographe", "DJ", "Musicien", "Fleuriste", "Coiffure / Maquillage", "Jeux & animations", "Cérémonie", "Tenues", "Décoration", "Papeterie", "Transport", "Imprévus"];
const ROLES = ["Lieu", "Traiteur", "Photographe", "DJ", "Musicien", "Fleuriste", "Coiffure / Maquillage", "Autre"];
const STATUS = ["À contacter", "En attente de devis", "En attente de réponse", "Réponse finale à donner", "Réponse négative à donner", "Retenu (OUI)", "Refusé (NON)", "Réservé", "Acompte versé", "Soldé"];
const RETAINED = ["Retenu (OUI)", "Réservé", "Acompte versé", "Soldé"];
const WHO = ["Cassiana", "Matthieu", "Les deux", "Autre"];

const MOMENTS_GAME = ["Après la cérémonie", "Cocktail", "Dîner", "Soirée dansante", "Fin de soirée"];
const TRIP_BOOK = ["Vol", "Train / bus", "Hébergement", "Location de voiture", "Activité", "Restaurant", "Assurance", "Autre réservation"], TRIP_TODO = ["À faire", "Document", "Valise"];
const TRIP_VIEWS = [["trip_map", "Carte"], ["trip_chrono", "Chronologie"], ["trip_book", "Réservations"], ["trip_reco", "Recommandations"], ["trip_todo", "À faire et valise"], ["trip_ideas", "Idées"]];
const AFTER_PHASES = [{ k: "j1", l: "Dès le lendemain", d: 1 }, { k: "m1", l: "Dans le mois", d: 30 }, { k: "m3", l: "Sous 3 mois", d: 90 }, { k: "an", l: "Dans l'année", d: 365 }, { k: "tard", l: "Plus tard", d: null }];
const afterPhase = r => AFTER_PHASES.some(x => x.k === r.phase) ? r.phase : "m1";
const CATS_AFTER = ["Papiers d'identité", "Impôts et argent", "Santé et social", "Travail", "Assurances", "Logement et contrats", "Souvenirs et remerciements", "Organisation"];
/* Palette : une couleur par onglet, et une couleur stable par catégorie (tâches, budget…) */
const TAB_COL = { today: "#c58a1a", org: "#4f8a5b", later: "#b5586e", site: "#3d6a97", photos: "#2f8a86", pray: "#7d5aa6", guests: "#4f8a5b", seating: "#3d6a97", budget: "#b07d1a", deco: "#b5586e", tasks: "#2f8a86", timeline: "#7d5aa6", games: "#d0762b", notes: "#8a5a3b", trip: "#2f8aa6", after: "#8a7a2f", al: "#3d6a97", so: "#7d5aa6", fq: "#2f8a86", gi: "#b5586e" };
const CAT_PAL = ["#4f8a5b", "#3d6a97", "#b07d1a", "#b5586e", "#2f8a86", "#7d5aa6", "#d0762b", "#8a5a3b", "#6d8a2f", "#a3592f"];
const catCol = c => { let h = 0; for (const ch of String(c || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return CAT_PAL[h % CAT_PAL.length]; };
const KINDS_TL = ["Préparatifs", "Photos", "Cérémonie", "Trajet", "Cocktail", "Repas", "Discours", "Jeu / animation", "Danse", "Logistique", "Autre"];
const KIND_COL = { "Préparatifs": "#e0a100", "Photos": "#3d8fd1", "Cérémonie": "#4f5020", "Trajet": "#1f9e8e", "Cocktail": "#c58a4a", "Repas": "#a3592f", "Discours": "#7d6a9a", "Jeu / animation": "#c0605a", "Danse": "#d08aa0", "Logistique": "#6c8f2f", "Autre": "#8d8d80" };
const STATUS_TASK = ["À faire", "En cours", "En attente de retour", "Terminé"];
const ORG = {
  tasks: { table: "org_tasks", label: "Tâches", order: "due", defaults: { done: false, status: STATUS_TASK[0], cat: CATS_TASK[0], who: "Les deux" }, fields: [
    { k: "done", l: "Fait", t: "check" }, { k: "title", l: "Tâche", t: "text", req: true, wide: true }, { k: "status", l: "Statut", t: "select", o: STATUS_TASK }, { k: "cat", l: "Catégorie", t: "select", o: CATS_TASK, newable: true },
    { k: "due", l: "Échéance", t: "date" }, { k: "who", l: "Qui", t: "select", o: WHO }, { k: "notes", l: "Notes", t: "text" }] },
  budget: { table: "org_budget", label: "Budget", order: "cat", defaults: { cat: CATS_BUDGET[0] }, fields: [
    { k: "cat", l: "Poste", t: "select", o: CATS_BUDGET, newable: true, span: 2 }, { k: "item", l: "Dépense", t: "text", req: true, span: 4 },
    { k: "estimated", l: "Prévu (€)", t: "number", span: 2 }, { k: "family", l: "Famille (€)", t: "number", span: 2 }, { k: "paid", l: "Payé (€)", t: "number", span: 2 },
    { k: "notes", l: "Notes", t: "text", span: 6 }] },
  deco: { table: "org_deco", label: "Décoration et papeterie", order: "created_at", defaults: { qty: 1 }, fields: [
    { k: "name", l: "Article", t: "text", req: true, span: 6, ph: "ex. miroirs, bougies, menus…" },
    { k: "link", l: "Lien", t: "text", span: 6, ph: "https://… (page du produit)" },
    { k: "img", l: "Image (lien d'une photo, facultatif)", t: "text", span: 6, ph: "https://… (si la photo du produit ne s'affiche pas toute seule)", det: true },
    { k: "unit", l: "Prix à l'unité (€)", t: "number", sec: "Achat", span: 2 }, { k: "qty", l: "Nombre", t: "number", span: 2 }, { k: "bought", l: "Payé", t: "check", span: 2 }, { k: "paid", l: "Prix d'achat réel, au total (€), si différent", t: "number", span: 6 },
    { k: "for_sale", l: "À revendre après le mariage", t: "check", noform: true }, { k: "sale_price", l: "Prix de revente souhaité, au total (€)", t: "number", noform: true },
    { k: "sold", l: "Vendu", t: "check", noform: true }, { k: "sold_price", l: "Vendu pour (€)", t: "number", noform: true }, { k: "sold_to", l: "Vendu à / où", t: "text", noform: true, ph: "ex. Leboncoin, Vinted, une amie…" },
    { k: "notes", l: "Notes", t: "text", span: 6 }] },
  vendors: { table: "org_vendors", label: "Prestataires", order: "role", defaults: { status: "À contacter", role: "Autre" }, fields: [
    { k: "name", l: "Prestataire", t: "text", req: true, wide: true }, { k: "role", l: "Catégorie", t: "select", o: ROLES, newable: true },
    { k: "status", l: "Statut", t: "select", o: STATUS }, { k: "location", l: "Localisation", t: "text" },
    { k: "price", l: "Prix (€)", t: "number" }, { k: "distance", l: "Distance", t: "text" },
    { k: "contact", l: "Contact", t: "text" }, { k: "phone", l: "Téléphone", t: "text" }, { k: "email", l: "E-mail", t: "text" },
    { k: "availability", l: "Disponibilité", t: "text" }, { k: "deposit", l: "Acompte (€)", t: "number" }, { k: "notes", l: "Notes", t: "long", wide: true }] },
  guests: { table: "org_guests", label: "Invités", order: "position", defaults: { presence: "ATT" }, fields: [
    { k: "nom", l: "Nom de famille", t: "long" }, { k: "prenom", l: "Prénom", t: "long", req: true }, { k: "tel", l: "Téléphone", t: "text" },
    { k: "presence_mairie", l: "Présence mairie", t: "select", o: ["ATT", "OUI", "NON"], labels: { ATT: "En attente", OUI: "Présent(e)", NON: "Absent(e)" }, blank: "Non invité(e)" },
    { k: "presence", l: "Présence cérémonie", t: "select", o: ["ATT", "OUI", "NON"], labels: { ATT: "En attente", OUI: "Présent(e)", NON: "Absent(e)" } },
    { k: "allergie", l: "Allergie", t: "long" }, { k: "adresse", l: "Adresse", t: "long" },
    { k: "envoi", l: "Invitation", t: "select", o: ["Courrier", "Lien", "Remise en main"] }, { k: "age", l: "Âge", t: "text" }, { k: "notes", l: "Notes", t: "long" }, { k: "a_verifier", l: "À vérifier", t: "check" }] },
  games: { table: "org_games", label: "Jeux", order: "created_at", defaults: { chosen: false, ready: false }, fields: [
    { k: "chosen", l: "Retenu", t: "check" }, { k: "name", l: "Jeu / animation", t: "text", req: true, wide: true },
    { k: "moment", l: "Moment de la journée", t: "select", o: MOMENTS_GAME }, { k: "start_time", l: "Heure prévue", t: "time" }, { k: "duration", l: "Durée (min)", t: "number" },
    { k: "place", l: "Lieu", t: "text", ph: "ex. jardin, salle, piste de danse" }, { k: "people", l: "Participants", t: "text", ph: "ex. tout le monde, les enfants, 2 équipes" }, { k: "owner", l: "Qui l'anime", t: "text" },
    { k: "material", l: "Matériel", t: "text", wide: true }, { k: "ready", l: "Matériel prêt", t: "check" }, { k: "price", l: "Prix (€)", t: "number" },
    { k: "prize", l: "Lots à gagner", t: "text" }, { k: "rules", l: "Règles / déroulé", t: "long", wide: true }, { k: "notes", l: "Notes", t: "long", wide: true }] },
  after: { table: "org_after", label: "Après le mariage", order: "done", defaults: { done: false, phase: AFTER_PHASES[1].k, cat: CATS_AFTER[0], who: "Les deux" }, fields: [
    { k: "done", l: "Fait", t: "check" }, { k: "title", l: "À faire", t: "text", req: true, wide: true, span: 6 },
    { k: "phase", l: "Quand", t: "select", o: AFTER_PHASES.map(x => x.k), labels: Object.fromEntries(AFTER_PHASES.map(x => [x.k, x.l])), span: 2 }, { k: "cat", l: "Rubrique", t: "select", o: CATS_AFTER, newable: true, span: 2 },
    { k: "who", l: "Qui", t: "select", o: WHO, span: 1 }, { k: "due", l: "Pour le", t: "date", span: 1 },
    { k: "instructions", l: "Comment faire (étapes)", t: "long", det: true, sec: "Comment faire", span: 6, ph: "ex. 1. Prendre rendez-vous en mairie · 2. Apporter le livret de famille…" },
    { k: "docs", l: "Pièces à fournir", t: "long", det: true, span: 6, ph: "ex. pièce d'identité, justificatif de domicile, acte de mariage…" }, { k: "link", l: "Lien utile", t: "text", span: 6 },
    { k: "contact", l: "Organisme / personne", t: "text", det: true, sec: "Contact", span: 3 }, { k: "phone", l: "Téléphone", t: "text", det: true, span: 3 },
    { k: "email", l: "E-mail", t: "text", det: true, span: 3 }, { k: "address", l: "Adresse / horaires", t: "text", det: true, span: 3 },
    { k: "cost", l: "Frais prévus (€)", t: "number", det: true, sec: "Frais", span: 2 }, { k: "paid", l: "Déjà payé (€)", t: "number", det: true, span: 2 }, { k: "ref", l: "N° de dossier", t: "text", det: true, span: 2 },
    { k: "notes", l: "Notes", t: "long", det: true, sec: "Notes et documents", span: 6 }] },
  trip_map: { table: "org_trip", label: "Carte du voyage", accept: () => true, defaults: {}, fields: [] },
  trip_chrono: { table: "org_trip", label: "Chronologie du voyage", accept: () => true, defaults: {}, fields: [] },
  trip_help: { table: "org_trip", label: "Aide à réserver", accept: () => true, defaults: {}, fields: [] },
  trip_reco: { table: "org_trip", label: "Recommandations", accept: () => true, defaults: {}, fields: [] },
  trip_book: { table: "org_trip", label: "Réservations du voyage", order: "date", accept: r => TRIP_BOOK.includes(r.kind), defaults: { kind: "Vol" }, fields: [
    { k: "kind", l: "Type", t: "select", o: TRIP_BOOK, span: 2 }, { k: "title", l: "Réservation", t: "text", req: true, span: 4, ph: "ex. Vol Paris → Lisbonne, Hôtel Bairro Alto…" },
    { k: "date", l: "Du", t: "date", sec: "Dates et lieu", span: 2 }, { k: "end_date", l: "Au", t: "date", span: 2 }, { k: "place", l: "Lieu / ville", t: "text", span: 2 },
    { k: "price", l: "Prix (€)", t: "number", sec: "Paiement", span: 2 }, { k: "paid", l: "Payé (€)", t: "number", span: 2 }, { k: "ref", l: "N° de réservation", t: "text", span: 2 },
    { k: "link", l: "Lien", t: "text", span: 6, ph: "https://… (confirmation, billet, annonce)" }, { k: "notes", l: "Notes", t: "text", span: 6 }] },
  trip_days: { table: "org_trip", label: "Itinéraire", order: "date", accept: r => r.kind === "Étape", defaults: { kind: "Étape" }, fields: [
    { k: "date", l: "Jour", t: "date", span: 2 }, { k: "time", l: "Heure", t: "time", span: 2 }, { k: "title", l: "Programme", t: "text", req: true, span: 6, ph: "ex. Visite du château, dîner chez Maria…" },
    { k: "place", l: "Lieu", t: "text", span: 3 }, { k: "price", l: "Coût estimé (€)", t: "number", span: 3 }, { k: "link", l: "Lien", t: "text", span: 6 }, { k: "notes", l: "Notes", t: "text", span: 6 }] },
  trip_todo: { table: "org_trip", label: "À faire et valise", order: "done", accept: r => TRIP_TODO.includes(r.kind), defaults: { kind: "À faire", done: false }, fields: [
    { k: "done", l: "Fait", t: "check" }, { k: "title", l: "Tâche", t: "text", req: true, wide: true }, { k: "kind", l: "Rubrique", t: "select", o: TRIP_TODO }, { k: "due", l: "Pour le", t: "date" }, { k: "notes", l: "Notes", t: "text" }] },
  trip_ideas: { table: "org_trip", label: "Idées de voyage", order: "created_at", accept: r => r.kind === "Idée", defaults: { kind: "Idée", done: false }, fields: [
    { k: "done", l: "Retenu", t: "check" }, { k: "title", l: "Idée", t: "text", req: true, wide: true, ph: "ex. Randonnée au lever du soleil, restaurant à tester…" }, { k: "place", l: "Lieu", t: "text" }, { k: "price", l: "Coût estimé (€)", t: "number" }, { k: "link", l: "Lien", t: "text" }, { k: "notes", l: "Notes", t: "text" }] },
  seating: { table: "org_tables", label: "Plan de tables", order: "position", defaults: { capacity: 10, shape: "Ronde", ends: 0 }, fields: [
    { k: "name", l: "Nom de la table", t: "text", req: true, ph: "ex. Table 1, Famille Martin, Amis…" }, { k: "shape", l: "Forme", t: "select", o: ["Ronde", "Rectangulaire"] }, { k: "capacity", l: "Nombre de places", t: "number" }, { k: "ends", l: "Places en bout de table (0, 1 ou 2)", t: "number", ph: "0" },
    { k: "guests", l: "Invités", t: "long", wide: true }, { k: "notes", l: "Notes", t: "text" }] },
  timeline: { table: "org_timeline", label: "Jour J", order: "time", defaults: {}, fields: [
    { k: "time", l: "Début", t: "time", req: true }, { k: "end_time", l: "Fin", t: "time" }, { k: "title", l: "Étape", t: "text", req: true, wide: true },
    { k: "kind", l: "Type", t: "select", o: KINDS_TL }, { k: "place", l: "Lieu", t: "text", ph: "ex. Église, salle, jardin…" }, { k: "game", l: "Jeu / activité prévu", t: "select", o: [] },
    { k: "who", l: "Qui", t: "text" }, { k: "notes", l: "Notes", t: "text" }] }
};

const TPL = {
  tasks: () => [
    [365, 0, "Contacter la paroisse Notre-Dame des Ardents (Lagny) pour la préparation au mariage"], [330, 0, "Fixer les dates de préparation au mariage (rencontres, week-end)"],
    [270, 0, "Rassembler les pièces du dossier de mariage : extraits d'acte de naissance, baptême, pièces d'identité"], [210, 0, "Rendez-vous avec le prêtre : date de la cérémonie, lectures, déroulé"],
    [150, 0, "Démarches à la mairie pour le mariage civil et la publication des bans"], [120, 0, "Contrat de mariage : rendez-vous chez le notaire si souhaité"], [60, 0, "Confirmer la date et l'heure du mariage civil à la mairie"],
    [330, 1, "Verser l'acompte du Clos du Colombier et relire le contrat"], [180, 1, "Valider le menu et le nombre de convives avec le traiteur"], [90, 1, "Visite de repérage et plan de salle au Clos du Colombier"],
    [30, 1, "Confirmer le nombre définitif d'invités au domaine"], [14, 1, "Transmettre la liste des allergies au traiteur"],
    [330, 2, "Réserver le photographe"], [300, 2, "Réserver le DJ ou les musiciens"], [270, 2, "Réserver le fleuriste (église et réception)"],
    [240, 2, "Choisir la pièce montée ou le gâteau"], [180, 2, "Réserver coiffure et maquillage, prévoir un essai"], [150, 2, "Réserver la voiture des mariés"],
    [300, 3, "Choisir la robe de la mariée"], [240, 3, "Choisir le costume du marié"], [150, 3, "Choisir les alliances"], [60, 3, "Dernier essayage des tenues"], [14, 3, "Essai coiffure et maquillage"],
    [150, 4, "Choisir les chants de la messe et préparer la chorale"], [150, 4, "Choisir les lectures et le psaume"], [90, 4, "Préparer le livret de messe"],
    [60, 4, "Choisir les témoins et les personnes qui liront"], [30, 4, "Répétition de la cérémonie à l'église"],
    [330, 5, "Finaliser la liste d'invités"], [270, 5, "Commander et envoyer les faire-part"], [200, 5, "Envoyer le lien du site aux invités numériques"],
    [92, 5, "Relancer les invités sans réponse (date limite de confirmation : 9 juillet)"], [60, 5, "Faire le plan de tables"], [45, 5, "Conseiller des logements aux invités venant de loin"],
    [365, 6, "Définir le budget global et se répartir les dépenses"], [180, 6, "Faire le point sur les acomptes et paiements"], [30, 6, "Préparer les paiements des prestataires du jour J"],
    [14, 7, "Préparer le déroulé de la journée et le partager aux témoins"], [7, 7, "Préparer la valise des mariés et la trousse de secours"], [7, 7, "Confirmer les horaires avec tous les prestataires"],
    [3, 7, "Récupérer les tenues, les alliances et les fleurs"], [1, 7, "Préparer les affaires pour l'église (livrets, offrande, alliances)"],
    [-1, 8, "Rendre les tenues de location et récupérer la décoration"], [-7, 8, "Remercier les invités (cartes ou message)"], [-14, 8, "Déposer les photos sur le site (Espace mariés > Photos)"], [-30, 8, "Faire le bilan du budget et solder les prestataires"]
  ].map(([d, c, title]) => ({ title, cat: CATS_TASK[c], due: addDays(WEDDING_ISO, -d), who: "Les deux", done: false })),
  budget: () => [
    ["Lieu", "Location du Clos du Colombier", 3950, "Clos du Colombier"], ["Lieu", "Ménage", 260, "Clos du Colombier"], ["Lieu", "Chambre de la mariée", 80, "Clos du Colombier"], ["Lieu", "Hébergement des mariés"],
    ["Traiteur", "Dîner et cocktail (110 adultes)", 10428, "La graine d'envie"], ["Traiteur", "Boissons et vins"], ["Traiteur", "Pièce montée / gâteau"],
    ["Photographe", "Photographe", 1100, "Thomas Vallette"], ["DJ", "DJ", 990, "L'onirique"], ["DJ", "Photobooth", 400, "L'onirique"],
    ["Musicien", "Saxophoniste (cocktail, 2 h)", 380, "Alexandre Adler"], ["Fleuriste", "Fleurs (pose facturée 40 €/h)", 500, "L'onirique"], ["Coiffure / Maquillage", "Coiffure et maquillage"],
    ["Jeux & animations", "Matériel des jeux"],
    ["Cérémonie", "Offrande à la paroisse"], ["Cérémonie", "Livrets de messe"], ["Cérémonie", "Chorale / musiciens"], ["Cérémonie", "Fleurs de l'église"],
    ["Tenues", "Robe de la mariée"], ["Tenues", "Costume du marié"], ["Tenues", "Alliances"], ["Décoration", "Décoration de la salle"],
    ["Papeterie", "Faire-part et enveloppes"], ["Transport", "Voiture des mariés"], ["Imprévus", "Imprévus (environ 5 % du budget)"]
  ].map(([cat, item, estimated, vendor]) => ({ cat, item, ...(estimated ? { estimated, vendor } : {}) })),
  vendors: () => {
    const V = (role, status, name, location, price, extra) => ({ role, status, name, location, price, ...extra });
    const OUI = "Retenu (OUI)", DEV = "En attente de devis", REP = "En attente de réponse", FIN = "Réponse finale à donner", NEG = "Réponse négative à donner", CON = "À contacter", NON = "Refusé (NON)";
    return [
      V("Lieu", CON, "Domaine de Champigny (nom à confirmer)", "Champigny", null, { distance: "40 min", phone: "01.64.38.89.42", email: "Vajou@ledomainedeChampigny.com", availability: "18-25 septembre / 2-9 octobre", notes: "Réservation du vendredi 14 h au dimanche 19 h · 90 places de parking · gardiennage · pas de musique autorisée pendant le cocktail dehors" }),
      V("Lieu", OUI, "Clos du Colombier", "Fontenay-Trésigny (77)", 3950, { distance: "40 min", phone: "07.62.44.12.12", email: "Closducolombier77@gmail.com", availability: "9, 16, 23 oct 2027 / novembre", notes: "Prix HS 3 950 € · capacité 150 pers · ménage 260 € · traiteur non imposé · droit de bouchon 0 € · réservation vendredi 9 h-18 h, samedi 9 h, dimanche 18 h · 100 places de parking · 80 € pour la chambre de la mariée · salle pour faire dormir les bébés · écran projecteur déjà présent" }),
      V("Traiteur", FIN, "Mademoiselle Marguerite", "Clais (Normandie)", 8400, { distance: "350", notes: "Prix pour 110 adultes · droit de bouchon 0 € · serveurs/cuisto inclus · vaisselle/nappes non incluses · soft non inclus · dégustation 28/29 novembre à Clais, 50 €/pers" }),
      V("Traiteur", OUI, "La graine d'envie", "Tournan-en-Brie", 10428, { phone: "06 81 08 45 34", notes: "Prix pour 110 adultes · droit de bouchon 0 € · serveurs et vaisselle/nappes inclus · dégustations : vendredi 30/10 à 18 h, samedi 31/10 à 11 h et à 14 h à Pontault-Combault · super gentil, lui donner toutes les allergies" }),
      V("Traiteur", DEV, "Guyot traiteur", "Bruyères-le-Châtel", 9400, { notes: "Prix pour 110 adultes · serveurs et vaisselle inclus · dégustation 12 nov (35 €) · à demander : le DJ est-il en repas presta ? combien coûte l'heure supp jusqu'à 4 h ?" }),
      V("Traiteur", FIN, "Idélice traiteur", "Fontenay-Trésigny", 11070, { notes: "Prix pour 110 adultes · serveurs et vaisselle inclus · dégustation 30 € · heure supp déjà incluse" }),
      V("Traiteur", NON, "Prog traiteur 77", "Moissy-Cramayel", 11118.8, { notes: "Noté « donner réponse finale, NON » dans le tableur · serveurs et vaisselle inclus · dégustation : 120 € pour 2, déduite du devis si on continue (200 €)" }),
      V("Traiteur", DEV, "La marinade", "Combs-la-Ville", null, {}),
      V("Traiteur", DEV, "Romain Merlet", "", 10649, { distance: "??", notes: "Prix pour 110 adultes · droit de bouchon 0 € · 3510 (à préciser)" }),
      V("Traiteur", FIN, "Axel : Le petit gourmet", "Tournan-en-Brie", 11355, { notes: "Prix pour 110 adultes · serveurs inclus · droit de bouchon 0 €" }),
      V("Traiteur", NON, "KB traiteur", "Croissy-Beaubourg", 12440, { notes: "Serveurs et vaisselle inclus" }),
      V("Traiteur", NON, "Traiteur artisan 77", "Ozoir-la-Ferrière", 9500, { distance: "22 min", email: "artisantraiteur77@gmail.com", notes: "Vins à discrétion · pas de ristourne si c'est NOTRE vin · soft non inclus · jusqu'à 1 h" }),
      V("Traiteur", DEV, "Gourmet traiteur", "Normandie / Île-de-France", null, {}),
      V("Traiteur", DEV, "L'heure des mets", "Montigny", null, { notes: "Serveurs et vaisselle inclus" }),
      V("Traiteur", REP, "Dolcezza Gourmet", "Cesson (77)", null, { notes: "Pièce montée en choux" }),
      V("Photographe", OUI, "Thomas Vallette", "", 1100, { contact: "mail / insta", availability: "2, 9, 16 oct 2027", notes: "Catho · photo avant le mariage · aime le jeu du bouquet" }),
      V("Photographe", REP, "unrayon2solene", "Paris", null, { email: "unrayon2solene@gmail.com", notes: "Catho" }),
      V("Photographe", NON, "Salomé Orieux", "Perpignan", 1100, { contact: "insta", notes: "300 photos (j'aime beaucoup) · attente d'un autre couple sur cette date" }),
      V("Photographe", NEG, "Elise Delattre", "Provins", 1600, { contact: "insta", notes: "1600 à 2000 € · catho" }),
      V("Photographe", REP, "Alaïs Rousseau", "Paris", 1500, { email: "contact@alais-rousseau.com" }),
      V("Photographe", REP, "Joséphine Gilbert", "Paris", 1400, { email: "josephineglbt@gmail.com", notes: "Catho" }),
      V("Photographe", NON, "tesbellesphotos", "Paris", 1350, { email: "contact@tesbellesphotos.fr", notes: "150 à 250 photos retouchées (pas fan du style photos 2012)" }),
      V("Photographe", NON, "Marguerite de Gastines", "Paris", 2100, { email: "margueritedegastines.pro@gmail.com" }),
      V("Photographe", NEG, "Albane CT (albanect)", "Paris", 2550, { email: "albanect@gmail.com" }),
      V("Photographe", CON, "Domitille Daief", "Toulon", 1775, { distance: "inclus dans le tarif", email: "domi.photographie.dd@gmail.com", availability: "ok" }),
      V("DJ", OUI, "L'onirique", "77", 990, { distance: "20 min", availability: "visio le 13", notes: "400 € le photobooth · faire une playlist, déroulé de la journée / soirée" }),
      V("Musicien", CON, "Cyril Morin", "Paris", 850, { contact: "insta", notes: "Saxo · durée 2 h" }),
      V("Musicien", FIN, "Music tous style", "Étampes", 590, { contact: "saxo", notes: "Saxo · durée 2 h" }),
      V("Musicien", CON, "Joosax", "Bussy-Saint-Georges", null, { contact: "saxo", phone: "06 65 60 10 31", notes: "Revenir vers lui en janvier" }),
      V("Musicien", REP, "Sevsax", "Sainte-Aulde (77)", null, { contact: "saxo" }),
      V("Musicien", REP, "Marc Denouel", "La Ferté-sous-Jouarre", 600, { contact: "saxo", notes: "Saxo + piano" }),
      V("Musicien", OUI, "Alexandre Adler", "Montcourt-Fromonville", 380, { contact: "saxo", notes: "Saxo · durée 2 h" }),
      V("Fleuriste", REP, "L'onirique (fleurs)", "77", 500, { availability: "OK pour le 09 oct 27", notes: "Rencontre en vrai nécessaire · temps de pose des fleurs facturé 40 € de l'heure" }),
      V("Coiffure / Maquillage", CON, "Mélise Bycoiff", "Andrezel (77)", 80, { notes: "À partir de 80 €" }),
      V("Coiffure / Maquillage", CON, "BLD coiffure", "Provins (77)", 50, { notes: "À partir de 50 €" }),
      V("Coiffure / Maquillage", CON, "L'atelier beauté", "Varennes-sur-Seine", 70, { notes: "À partir de 70 €" })
    ];
  },
  games: () => [
    ["Chaise musicale", "10", "Chaises", 0], ["LUI ou ELLE", "Toutes les tables", "1 panneau CASS / MATT par table", 0], ["Premier qui trouve l'objet", "5", "", 0],
    ["Pétanque", "Illimité", "Cagette + boules", 0], ["Molkky", "Illimité", "", null], ["Blind test", "Toutes les tables", "Sono", null], ["Jeu des binômes", "Tout le monde", "Papier", null],
    ["Course saucisson", "Les hommes", "Saucisson", 15], ["Pallet breton", "Illimité", "", null], ["Jeu photo : imiter des poses", "Illimité", "Imprimer des images", null],
    ["Jeu des pinces à linge à accrocher sur les autres", "Illimité", "Pinces à linge + corbeille", 20]
  ].map(([name, people, material, price]) => ({ name, people, material: material || null, price, chosen: false })),
  seating: () => ["Table d'honneur", ...Array.from({ length: 10 }, (_, i) => "Table " + (i + 1))].map((name, i) => ({ name, capacity: 10, guests: "", position: i })),
  timeline: () => {
    const EG = "Église Notre-Dame des Ardents, Lagny-sur-Marne", DOM = "Le Clos du Colombier, Fontenay-Trésigny";
    return [
      ["08:30", "", "Petit-déjeuner et début des préparatifs", "Préparatifs", ""], ["10:00", "12:00", "Coiffure et maquillage de la mariée", "Préparatifs", ""],
      ["12:30", "13:00", "Habillage et photos de préparation", "Photos", ""], ["13:00", "13:30", "Arrivée à l'église, accueil des invités", "Cérémonie", EG],
      ["13:30", "15:00", "Cérémonie religieuse à Notre-Dame des Ardents", "Cérémonie", EG], ["15:00", "16:30", "Sortie de l'église et photos de groupe (heure indicative)", "Photos", EG],
      ["16:30", "17:15", "Trajet vers le Clos du Colombier (environ 40 minutes)", "Trajet", "Lagny-sur-Marne → Fontenay-Trésigny"], ["17:30", "19:30", "Cocktail", "Cocktail", DOM],
      ["18:30", "19:00", "Animation du cocktail (jeu ou activité à choisir)", "Jeu / animation", DOM], ["19:30", "", "Entrée dans la salle, mot de bienvenue", "Discours", DOM],
      ["19:45", "22:30", "Dîner", "Repas", DOM], ["21:00", "21:30", "Discours et surprises des proches", "Discours", DOM],
      ["22:30", "23:00", "Gâteau et pièce montée", "Repas", DOM], ["23:00", "", "Ouverture de bal (à préciser)", "Danse", DOM],
      ["00:30", "01:00", "Jeu ou animation de soirée (à choisir)", "Jeu / animation", DOM], ["03:30", "04:00", "Dernière danse", "Danse", DOM],
      ["04:00", "", "Fin de la soirée, départs et covoiturages", "Logistique", DOM]
    ].map(([time, end_time, title, kind, place]) => ({ time, end_time: end_time || null, title, kind, place: place || null }));
  }
};

function infoTip(text) {
  const pop = el("div", { class: "info-pop", role: "note", hidden: true, text });
  const b = el("button", { type: "button", class: "info-btn", "aria-label": "Informations d'utilisation", title: "Comment ça marche ?", text: "i", onclick: e => { e.stopPropagation(); const open = pop.hidden; document.querySelectorAll(".info-pop").forEach(x => x.hidden = true); pop.hidden = !open; if (open) { const r = e.currentTarget.getBoundingClientRect(), w = Math.min(340, window.innerWidth - 24); Object.assign(pop.style, { position: "fixed", width: w + "px", left: Math.max(12, Math.min(r.left, window.innerWidth - w - 12)) + "px", right: "auto", top: Math.min(r.bottom + 8, window.innerHeight - 160) + "px", zIndex: "400" }); } } });
  const wrap = el("span", { class: "info-wrap" }, b, pop); wrap.pop = pop; return wrap;
}
document.addEventListener("click", e => { if (!e.target.closest(".info-wrap")) document.querySelectorAll(".info-pop").forEach(x => x.hidden = true); });
const seatHist = { undo: [], redo: [], live: null, grp: false, busy: false, ui: null };
function histSnap() {
  const l = seatHist.live; if (!l) return null;
  return { rows: JSON.parse(JSON.stringify(l.rows || [])), rot: l.rot(), layout: l.layout() };
}
function histPush() {                      // appelée AVANT une modification ; les modifications d'un même geste (≈ 0,7 s) forment une seule étape
  if (seatHist.busy || seatHist.grp || !seatHist.live) return;
  seatHist.grp = true; setTimeout(() => { seatHist.grp = false; }, 700);
  const snap = histSnap(); if (!snap) return;
  seatHist.undo.push(snap); if (seatHist.undo.length > 60) seatHist.undo.shift(); seatHist.redo.length = 0; histRefresh();
}
function histRefresh() { if (seatHist.ui) seatHist.ui(); }
async function histRestore(snap) {
  const cur = seatHist.live.rows, curBy = new Map(cur.map(r => [r.id, r])), snapBy = new Map(snap.rows.map(r => [r.id, r]));
  const same = (a, b) => ["name", "capacity", "shape", "guests", "notes", "position"].every(k => String(a[k] ?? "") === String(b[k] ?? ""));
  for (const r of snap.rows) {
    const c = curBy.get(r.id);
    if (!c) await orgStore.insert("org_tables", r);
    else if (!same(c, r)) await orgStore.update("org_tables", r.id, { name: r.name, capacity: r.capacity, shape: r.shape || null, guests: r.guests || null, notes: r.notes || null, position: r.position });
  }
  for (const c of cur) if (!snapBy.has(c.id)) await orgStore.remove("org_tables", c.id);
  if (snap.rot !== seatHist.live.rot()) await store.setSetting("seat_rot", snap.rot);
  if (snap.layout !== seatHist.live.layout()) await store.setSetting("seat_layout", snap.layout);
}
async function histMove(from, to) {
  if (!from.length || seatHist.busy || !seatHist.live) return;
  seatHist.busy = true;
  try {
    const here = histSnap(), snap = from.pop(); to.push(here); await histRestore(snap);
    showToast(from === seatHist.undo ? "Modification annulée" : "Modification rétablie");
  } catch (e) { showToast(orgErr(e)); }
  seatHist.busy = false; seatHist.grp = false; histRefresh();
  renderOrg("seating");
}
const histUndo = () => histMove(seatHist.undo, seatHist.redo), histRedo = () => histMove(seatHist.redo, seatHist.undo);
document.addEventListener("keydown", e => {
  if (orgState.key !== "seating" || !(e.ctrlKey || e.metaKey) || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || "") || (e.target && e.target.isContentEditable)) return;
  if (!document.querySelector("#org-body .seat-plan-wrap") && !seatHist.undo.length && !seatHist.redo.length) return;
  const k = String(e.key).toLowerCase();
  if (k === "z" && !e.shiftKey) { e.preventDefault(); histUndo(); } else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); histRedo(); }
});
/* Flèche « annuler » : retour arrière sur les dernières modifications de l'onglet affiché (plan de tables : son propre historique) */
const gUndo = { stacks: {}, busy: false, btn: null, top: null };
const gCan = () => orgState.key !== "seating" && orgState.key !== "notes" && !gUndo.busy;
const gOld = async (t, id) => { try { const { data } = await remote.from(t).select("*").eq("id", id); return (data && data[0]) || null; } catch { return null; } };
function gRecord(op) {
  const k = orgState.key, st = gUndo.stacks[k] || (gUndo.stacks[k] = []), now = Date.now(), last = st[st.length - 1];
  if (last && now - last.t < 900) { last.ops.push(op); last.t = now; } else { st.push({ ops: [op], t: now }); if (st.length > 40) st.shift(); }   // les ajouts d'un même geste forment une seule étape
  gUndoRefresh();
}
function gUndoRefresh() {
  const org = document.querySelector("#org-body"), k = orgState.key, visible = !!org && !org.closest("[hidden]") && org.offsetParent !== null && k !== "notes";
  const n = k === "seating" ? seatHist.undo.length : (gUndo.stacks[k] || []).length;
  const ttl = n ? "Annuler la dernière modification (Ctrl+Z) · " + n + " possible" + (n > 1 ? "s" : "") : "Rien à annuler pour l'instant";
  for (const b of [gUndo.top]) if (b && b.isConnected) { b.hidden = !visible; b.disabled = !n; b.title = ttl; }
  let fab = document.getElementById("org-fab");
  if (!fab) { fab = el("button", { type: "button", id: "org-fab", class: "org-fab", hidden: true, title: "Ajouter", "aria-label": "Ajouter", onclick: () => { if (orgState.fab) orgState.fab(); } }, uic("plus", 26)); document.body.append(fab); }
  fab.hidden = !(visible && orgState.fab); if (!visible) { const a = document.querySelector("#org-body details.org-addbox[open]"); if (a) a.open = false; }
}
setInterval(gUndoRefresh, 700);
async function gUndoRun() {
  const k = orgState.key; if (k === "seating") return histUndo();
  const st = gUndo.stacks[k]; if (!st || !st.length || gUndo.busy) return;
  const step = st.pop(); gUndo.busy = true;
  try {
    for (const op of step.ops.reverse()) {
      if (op.t === "org_guests") scheduleSheetSync();
      let r;
      if (op.k === "update") r = await remote.from(op.t).update(op.patch).eq("id", op.id);
      else if (op.k === "insert") r = await remote.from(op.t).insert(op.row);
      else for (const id of op.ids) { r = await remote.from(op.t).delete().eq("id", id); if (r.error) break; }
      if (r && r.error) throw r.error;
    }
    showToast("Modification annulée");
  } catch (e) { showToast(orgErr(e)); }
  gUndo.busy = false; gUndoRefresh(); renderOrg(k);
}
document.addEventListener("keydown", e => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || String(e.key).toLowerCase() !== "z" || orgState.key === "seating") return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || "") || (e.target && e.target.isContentEditable)) return;
  const org = document.querySelector("#org-body"); if (!org || org.closest("[hidden]")) return;
  e.preventDefault(); gUndoRun();
});
/* La fenêtre d'ajout (bouton +) se ferme en cliquant ailleurs sur la page ou avec Échap */
const closeAddPanels = e => {
  const path = e && e.composedPath ? e.composedPath() : [];
  if (path.some(n => n && n.id === "org-fab")) return;
  const a = document.querySelector("#org-body details.org-addbox[open]"); if (a && !path.includes(a)) a.open = false;
  const g = document.querySelector(".gl-add:not([hidden])"); if (g && !path.includes(g)) g.hidden = true;
};
document.addEventListener("click", closeAddPanels);
document.addEventListener("keydown", e => { if (e.key === "Escape") closeAddPanels(null); });
const orgStore = {
  async list(t) { const { data, error } = await remote.from(t).select("*"); if (error) throw error; return data || []; },
  async insert(t, rows) { if (t === "org_trip" && orgState.tripId) rows = Array.isArray(rows) ? rows.map(x => ({ ...x, trip_id: orgState.tripId })) : { ...rows, trip_id: orgState.tripId }; if (t === "org_tables") histPush(); if (t === "org_guests") scheduleSheetSync(); const { data, error } = await remote.from(t).insert(rows).select(); if (error) throw error; if (!data || !data.length) throw { code: "42501", message: "row-level security" }; if (gCan()) gRecord({ k: "delete", t, ids: data.map(r => r.id) }); return data; },
  async update(t, id, patch) { if (t === "org_tables") histPush(); if (t === "org_guests") scheduleSheetSync(); const old = gCan() ? await gOld(t, id) : null; const { data, error } = await remote.from(t).update(patch).eq("id", id).select(); if (error) throw error; if (!data || !data.length) throw { code: "42501", message: "row-level security" }; if (old && Object.keys(patch).some(c => String(old[c] ?? "") !== String(patch[c] ?? ""))) gRecord({ k: "update", t, id, patch: Object.fromEntries(Object.keys(patch).map(c => [c, old[c] === undefined ? null : old[c]])) }); },
  async remove(t, id) { if (t === "org_tables") histPush(); const old = gCan() ? await gOld(t, id) : null; const { error } = await remote.from(t).delete().eq("id", id); if (error) throw error; if (old) gRecord({ k: "insert", t, row: old }); }
};
const orgErr = e => "Non enregistré : " + explainErr(e) + (/table|relation|schema/i.test(String((e && e.message) || "")) || (e && e.code === "PGRST205") ? " Exécutez supabase-tout-en-un.sql dans Supabase." : "");

const orgOpen = new Set();
const statusOf = r => r.status || (r.done ? "Terminé" : "À faire");
/* Nom affiché d'un invité (celui qu'on retrouve dans le plan de tables) */
const guestDisplay = r => ((r.prenom || "") + " " + (r.nom || "")).trim();
/* Quand on corrige le nom ou le prénom d'un invité, la personne déjà placée dans le plan de tables est renommée (au lieu de réapparaître « à placer » sous son nouveau nom) */
async function renameSeated(oldName, newName, othersWithSame) {
  if (!oldName || !newName || norm(oldName) === norm(newName)) return 0;
  const tabs = await orgStore.list("org_tables"), key0 = norm(oldName), lines = t => String(t.guests || "").split("\n");
  let toRename = tabs.reduce((n, t) => n + lines(t).filter(x => norm(x.trim()) === key0).length, 0) - (othersWithSame || 0), renamed = 0;
  for (const t of tabs) {
    if (toRename <= 0) break;
    const arr = lines(t); let changed = false;
    for (let i = 0; i < arr.length && toRename > 0; i++) if (norm(arr[i].trim()) === key0) { arr[i] = newName; toRename--; renamed++; changed = true; }
    if (changed) await orgStore.update("org_tables", t.id, { guests: arr.join("\n") });
  }
  return renamed;
}
/* Un invité qui confirme son absence est retiré de tous les plans de tables (sa place devient libre) ; il n'apparaît plus « à placer » */
async function purgeAbsentSeated() {
  let guests, tabs; try { guests = await orgStore.list("org_guests"); tabs = await orgStore.list("org_tables"); } catch { return 0; }
  const abs = new Map(), pres = new Map(), occ = new Map(), lines = t => String(t.guests || "").split("\n");
  guests.forEach(g => { const k = norm(guestDisplay(g)); if (!k) return; if (g.presence === "NON") abs.set(k, (abs.get(k) || 0) + 1); else pres.set(k, (pres.get(k) || 0) + 1); });
  if (!abs.size) return 0;
  tabs.forEach(t => lines(t).forEach(x => { const k = norm(x.trim()); if (abs.has(k)) occ.set(k, (occ.get(k) || 0) + 1); }));
  const budget = new Map([...abs].map(([k, n]) => [k, Math.min(n, Math.max(0, (occ.get(k) || 0) - (pres.get(k) || 0)))]));
  let removed = 0;
  for (const t of tabs) {
    const arr = lines(t); let changed = false;
    arr.forEach((x, i) => { const k = norm(x.trim()); if (k && (budget.get(k) || 0) > 0) { budget.set(k, budget.get(k) - 1); arr[i] = ""; removed++; changed = true; } });
    if (changed) { try { await remote.from("org_tables").update({ guests: arr.join("\n") }).eq("id", t.id); } catch {} }
  }
  return removed;
}
const orgState = { key: "guests", filter: { status: "todo", cat: "", gp: "", gq: "", gsort: "list", envoi: "" } };

function sortRows(key, rows) {
  const by = (f) => rows.slice().sort(f);
  if (key === "guests") {
    const k = r => String(r.nom || r.prenom || "").trim(), cmp = (x, y) => String(x).localeCompare(String(y), "fr", { sensitivity: "base", numeric: true });
    if (orgState.filter.gsort === "az") return by((a, b) => cmp(k(a), k(b)) || cmp(a.prenom || "", b.prenom || ""));
    return by((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0) || String(a.created_at || "").localeCompare(String(b.created_at || "")));   // ordre de la liste d'origine
  }
  if (key === "tasks") return by((a, b) => (statusOf(a) === "Terminé") - (statusOf(b) === "Terminé") || String(a.due || "9999").localeCompare(String(b.due || "9999")) || String(a.created_at || "").localeCompare(String(b.created_at || "")) || String(a.title).localeCompare(String(b.title), "fr"));
  if (key === "budget") return by((a, b) => CATS_BUDGET.indexOf(a.cat) - CATS_BUDGET.indexOf(b.cat) || String(a.item).localeCompare(String(b.item)));
  if (key === "vendors") return by((a, b) => { const ia = ROLES.indexOf(a.role), ib = ROLES.indexOf(b.role); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || String(a.created_at || "").localeCompare(String(b.created_at || "")); });
  if (key === "games") { const k = t => { const [h, m] = String(t || "99:00").split(":").map(Number); return (h < 6 ? h + 24 : h) * 60 + (m || 0); }, mi = m => { const i = MOMENTS_GAME.indexOf(m); return i < 0 ? 99 : i; }; return by((a, b) => (!!b.chosen - !!a.chosen) || mi(a.moment) - mi(b.moment) || k(a.start_time) - k(b.start_time) || String(a.name).localeCompare(String(b.name), "fr")); }
  if (key === "after") { const pi = r => AFTER_PHASES.findIndex(x => x.k === afterPhase(r)); return by((a, b) => pi(a) - pi(b) || (!!a.done - !!b.done) || String(a.due || "9999").localeCompare(String(b.due || "9999")) || (CATS_AFTER.indexOf(a.cat) < 0 ? 99 : CATS_AFTER.indexOf(a.cat)) - (CATS_AFTER.indexOf(b.cat) < 0 ? 99 : CATS_AFTER.indexOf(b.cat)) || String(a.title).localeCompare(String(b.title), "fr")); }
  if (key === "trip_book" || key === "trip_days") return by((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")) || String(a.time || "").localeCompare(String(b.time || "")) || String(a.title).localeCompare(String(b.title), "fr"));
  if (key === "trip_todo") return by((a, b) => (!!a.done - !!b.done) || TRIP_TODO.indexOf(a.kind) - TRIP_TODO.indexOf(b.kind) || String(a.due || "9999").localeCompare(String(b.due || "9999")) || String(a.title).localeCompare(String(b.title), "fr"));
  if (key === "deco") return by((a, b) => (decoBought(a) - decoBought(b)) || String(a.created_at || "").localeCompare(String(b.created_at || "")));
  if (key === "seating") return by((a, b) => (a.position || 0) - (b.position || 0) || String(a.name).localeCompare(String(b.name), "fr", { numeric: true }));
  if (key === "timeline") { const k = t => { const [h, m] = String(t || "99:00").split(":").map(Number); return (h < 6 ? h + 24 : h) * 60 + (m || 0); }; return by((a, b) => k(a.time) - k(b.time)); }
  return by((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")));
}

function guestEditor(value, cap) {
  let guests = String(value || "").split("\n").map(x => x.trim()).filter(Boolean);
  const box = el("div", { class: "guest-ed" }), slots = el("div", { class: "slots" });
  const input = el("input", { type: "text", maxlength: "60", placeholder: "Nom de l'invité, puis Entrée", "aria-label": "Ajouter un invité" });
  const emit = () => box.dispatchEvent(new Event("change", { bubbles: true }));
  const render = () => {
    slots.replaceChildren();
    guests.forEach((g, i) => slots.append(el("span", { class: "slot filled", title: g },
      el("i", { text: initials(g), style: "background:" + colorOf(g) }), el("span", { text: g }),
      el("button", { type: "button", "aria-label": "Retirer " + g, text: "×", onclick: () => { guests.splice(i, 1); render(); emit(); } }))));
    for (let k = guests.length; k < (Number(cap) || 10); k++) slots.append(el("button", { type: "button", class: "slot empty", "aria-label": "Place libre", text: "+", onclick: () => input.focus() }));
  };
  const add = () => { const names = input.value.split(/[,;]/).map(x => x.trim()).filter(Boolean); if (!names.length) return; guests.push(...names); input.value = ""; render(); emit(); input.focus(); };
  input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); add(); } });
  box.append(slots, el("div", { class: "add-guest" }, input, el("button", { type: "button", class: "btn small", text: "Ajouter", onclick: add })));
  Object.defineProperty(box, "value", { get: () => guests.join("\n"), set: v => { guests = String(v || "").split("\n").map(x => x.trim()).filter(Boolean); render(); } });
  render();
  return box;
}
const labelCls = f => (f.wide ? "wide" : "") + (f.t === "long" && f.k !== "guests" ? " full" : "") + (f.span ? " sp" + f.span : "");
function fieldInput(f, value, row) {
  let inp;
  if (f.t === "select") {
    const opts = ["", ...f.o]; if (value && !opts.includes(value)) opts.push(value);
    inp = el("select", {}, ...opts.map(o => el("option", { value: o, text: (f.labels && f.labels[o]) || (o === "" && f.blank) || o || "—" })));
    if (f.newable) inp.append(el("option", { value: "__new__", text: "Nouvelle catégorie…" }));
    inp.value = value || ""; inp.dataset.prev = inp.value;
    if (f.newable) inp.addEventListener("change", () => {
      if (inp.value !== "__new__") { inp.dataset.prev = inp.value; return; }
      const name = (window.prompt("Nom de la nouvelle catégorie :") || "").trim().slice(0, 60);
      if (!name) { inp.value = inp.dataset.prev; return; }
      if (![...inp.options].some(o => o.value === name)) inp.insertBefore(el("option", { value: name, text: name }), inp.querySelector('option[value="__new__"]'));
      inp.value = name; inp.dataset.prev = name;
      if (!f.o.includes(name)) f.o.push(name);
    });
  }
  else if (f.t === "check") { inp = el("input", { type: "checkbox" }); inp.checked = !!value; }
  else if (f.t === "long" && f.k === "guests") inp = guestEditor(value, row ? row.capacity : 10);
  else if (f.t === "long" || f.t === "text") {   // les textes passent à la ligne et grandissent : tout reste lisible
    inp = el("textarea", { rows: "1" }); inp.value = value == null ? "" : value;
    if (f.t === "text") inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } });
    const grow = () => { inp.style.height = "auto"; if (inp.scrollHeight) inp.style.height = (inp.scrollHeight + 2) + "px"; };
    inp.addEventListener("input", grow);
    new ResizeObserver(() => { if (inp._w !== inp.offsetWidth) { inp._w = inp.offsetWidth; grow(); } }).observe(inp);
  }
  else { inp = el("input", { type: f.t === "number" ? "number" : f.t === "date" ? "date" : f.t === "time" ? "time" : "text", step: f.t === "number" ? "any" : null }); inp.value = value == null ? "" : value; }
  inp.setAttribute("aria-label", f.l);
  if (f.ph && inp.tagName === "INPUT") inp.placeholder = f.ph;
  return inp;
}
const cleanUrl = v => { v = String(v || "").trim(); if (!v) return null; if (!/^https?:\/\//i.test(v)) v = "https://" + v; try { const u = new URL(v); return /^https?:$/.test(u.protocol) && u.hostname.includes(".") ? u.href : false; } catch { return false; } };
const isMail = v => typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
let sheetTimer = null, sheetStatusEl = null;
const setSheetStatus = t => { if (sheetStatusEl && sheetStatusEl.isConnected) sheetStatusEl.textContent = t; };
/* Recopie la liste d'invités dans le Google Sheet (présence, allergies, nouveaux invités) via le script Google */
async function syncSheet(silent) {
  const url = (typeof CONFIG !== "undefined" && CONFIG.APPS_SCRIPT_URL) || ""; if (!url) return;
  let key = ""; try { key = sessionStorage.getItem(INVITE_KEY_LS) || localStorage.getItem(INVITE_KEY_LS + ":keep") || ""; } catch {}
  if (!key) {
    if (silent) return;
    key = (window.prompt("Mot de passe d'envoi (le même que pour les invitations par e-mail) :") || "").trim(); if (!key) return;
    try { sessionStorage.setItem(INVITE_KEY_LS, key); } catch {}
    if (window.confirm("Mémoriser ce mot de passe sur cet appareil pour que le Google Sheet se mette à jour tout seul, à chaque modification et à chaque ouverture de l'onglet Invités ?\n\n(À faire seulement sur votre ordinateur personnel.)")) { try { localStorage.setItem(INVITE_KEY_LS + ":keep", key); } catch {} }
  }
  setSheetStatus("Synchronisation…");
  try {
    const guests = (await orgStore.list("org_guests")).map(r => ({ nom: r.nom || "", prenom: r.prenom || "", tel: r.tel || "", presence: r.presence || "ATT", allergie: r.allergie || "", adresse: r.adresse || "", age: r.age || "" }));
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "sync", key, guests }) });
    const j = await r.json();
    if (!j.ok) { setSheetStatus("Échec : " + (j.error || "refusé")); if (!silent) showToast(j.error || "Synchronisation refusée."); if (/incorrect/i.test(j.error || "")) { try { sessionStorage.removeItem(INVITE_KEY_LS); localStorage.removeItem(INVITE_KEY_LS + ":keep"); } catch {} } return; }
    const hm = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    setSheetStatus("Synchronisé à " + hm + (j.updated || j.added ? " (" + j.updated + " mise(s) à jour, " + j.added + " ajout(s))" : ""));
    if (!silent) showToast("Google Sheet synchronisé : " + j.updated + " mise(s) à jour, " + j.added + " ajout(s).");
  } catch (e) { setSheetStatus("Synchronisation impossible"); if (!silent) showToast("Synchronisation impossible : le script Google n'a pas répondu (a-t-il été redéployé avec la dernière version ?)."); }
}
const scheduleSheetSync = () => { clearTimeout(sheetTimer); sheetTimer = setTimeout(() => syncSheet(true), 4000); };
const SHEET_URL = "https://docs.google.com/spreadsheets/d/1SgGemnXjo-43lK3OXvgsrz1SolY3qrb3utOY1PdD11I/edit?gid=0#gid=0";   // tableur des invités (mis à jour par le script Google à chaque réponse)
const INVITE_KEY_LS = "mariage:invite-key";
/* Corps de l'e-mail (HTML compatible messageries : tableaux et styles en ligne) : même frise sobre que l'affiche */
function rmEmailHtml(rm, steps, prenom) {
  const e = t => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const sorted = steps.slice().sort((a, b) => { const k = t => { const [h, m] = String(t || "99:00").split(":").map(Number); return (h < 6 ? h + 24 : h) * 60 + (m || 0); }; return k(a.time) - k(b.time); });
  const isTrip = r => r.kind === "Trajet" || /trajet|navette/i.test(r.title || "");
  const F = "font-family:Georgia,'Times New Roman',serif";
  const rows = sorted.map((r, i) => {
    const c = KIND_COL[r.kind] || KIND_COL.Autre, tm = rmHm(r.time) + (r.end_time ? '<br><span style="font-size:12px;font-weight:normal;color:#9a947c">→ ' + rmHm(r.end_time) + "</span>" : ""), gs = gamesOf(r);
    const link = i && !isTrip(r) && !isTrip(sorted[i - 1]) ? '<tr><td width="70"></td><td width="30" align="center" style="height:18px;line-height:0;font-size:0"><div style="width:2px;height:18px;background:#d3cbb0;margin:0 auto"></div></td><td></td></tr>' : "";
    if (isTrip(r)) return link + '<tr><td width="70"></td><td width="30" align="center" style="line-height:0;font-size:0"><div style="width:0;height:64px;border-left:3px dotted #1f9e8e;margin:0 auto"></div></td><td valign="middle" style="padding:6px 0 6px 14px;' + F + ';color:#4a4a2c;font-size:14px"><b style="color:#1f9e8e">Trajet</b> · ' + e(r.title) + '<br><span style="color:#8a8470;font-size:13px">' + e(rmHm(r.time) + (r.end_time ? " → " + rmHm(r.end_time) : "")) + (r.place ? " · " + e(r.place) : "") + "</span></td></tr>";
    return link + '<tr><td width="70" align="right" valign="top" style="padding:3px 0 0 0;' + F + ';font-size:16px;font-weight:bold;color:#3a3c12">' + tm + '</td>' +
      '<td width="30" align="center" valign="top" style="padding-top:5px;line-height:0;font-size:0"><div style="width:18px;height:18px;border-radius:50%;border:3px solid ' + c + ';background:#fff;margin:0 auto;box-sizing:content-box"></div></td>' +
      '<td valign="top" style="padding:2px 0 6px 14px;' + F + '"><div style="font-size:17px;color:#2a2c0c"><b>' + e(r.title) + '</b></div>' +
      (r.kind ? '<div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:' + c + ';margin-top:2px">' + e(r.kind) + "</div>" : "") +
      (r.place ? '<div style="font-size:14px;color:#6d6a58;margin-top:2px">' + e(r.place) + "</div>" : "") +
      gs.map(g => '<div style="display:inline-block;margin:6px 6px 0 0;padding:5px 12px;border:1px solid #e3dcc4;border-radius:8px;background:#fff;font-size:14px;color:#4a4a2c">' + e(g) + "</div>").join("") +
      (r.notes ? '<div style="font-size:13px;font-style:italic;color:#8a6a2a;margin-top:4px">' + e(r.notes) + "</div>" : "") + "</td></tr>";
  }).join("");
  return '<div style="background:#f5f1e8;padding:24px 10px;' + F + '"><div style="max-width:600px;margin:0 auto;background:#fffdf8;border:1px solid #e3dcc4;border-radius:14px;padding:26px 22px;color:#3a3c12">' +
    '<div style="text-align:center;border-bottom:1px solid #d9d2bd;padding-bottom:14px"><div style="font-size:12px;letter-spacing:.3em;text-transform:uppercase;color:#8a8470">Notre mariage</div><div style="font-size:30px;font-style:italic;color:#4f5020;margin:6px 0">Cassiana &amp; Matthieu</div><div style="font-size:15px;color:#5e5a44">Samedi 9 octobre 2027</div></div>' +
    '<p style="font-size:17px;margin:18px 0 6px;color:#3a3c12">' + (prenom ? "Bonjour " + e(prenom) + "," : "Bonjour,") + '</p><p style="font-size:15px;line-height:1.55;color:#4a4a2c;margin:0 0 14px">Nous sommes si heureux de vous compter parmi nous ! Voici le déroulé de votre journée.</p>' +
    (rm.message ? '<div style="margin:0 0 16px;padding:12px 14px;border-left:3px solid #b9a77a;background:#f7f3e6;font-style:italic;font-size:15px;line-height:1.5;white-space:pre-wrap">' + e(rm.message) + "</div>" : "") +
    '<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;table-layout:fixed;margin:10px 0"><colgroup><col width="70"><col width="30"><col></colgroup>' + rows + "</table>" +
    '<p style="margin:18px 0 0;font-size:15px;line-height:1.55;color:#4a4a2c">Une question ? Répondez simplement à ce message.</p><p style="margin:10px 0 0;font-size:18px;font-style:italic;color:#8a3b2b">Avec toute notre affection,<br>Cassiana &amp; Matthieu</p></div></div>';
}
async function sendRoadmap(rm, steps, g, force) {
  const url = (typeof CONFIG !== "undefined" && CONFIG.APPS_SCRIPT_URL) || "";
  if (!url) throw new Error("L'envoi par e-mail n'est pas encore activé.");
  let key = ""; try { key = sessionStorage.getItem(INVITE_KEY_LS) || localStorage.getItem(INVITE_KEY_LS + ":keep") || ""; } catch {}
  if (!key) { key = (window.prompt("Mot de passe d'envoi :") || "").trim(); if (!key) throw new Error("Envoi annulé."); try { sessionStorage.setItem(INVITE_KEY_LS, key); } catch {} }
  const body = JSON.stringify({ action: "roadmap", key, force: true, to: String(g.email || "").trim(), prenom: g.prenom || "", message: rm.message || "", html: rmEmailHtml(rm, steps, g.prenom || ""),
    steps: steps.map(r => ({ time: r.time || "", end_time: r.end_time || "", title: r.title || "", kind: r.kind || "", place: r.place || "", notes: r.notes || "" })) });
  let txt = "";
  try { const r = await fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body }); txt = await r.text(); }
  catch (e) { throw new Error("Le script Google n'a pas répondu (connexion bloquée ou script non déployé pour « Tout le monde »). Rien n'est parti."); }
  let j = null; try { j = JSON.parse(txt); } catch {}
  if (!j) throw new Error("Le script Google n'est pas à jour : collez la dernière version de google-apps-script.gs puis « Déployer > Gérer les déploiements > Modifier > Nouvelle version ». Rien n'est parti.");
  if (!j.ok) { if (/incorrect/i.test(j.error || "")) { try { sessionStorage.removeItem(INVITE_KEY_LS); localStorage.removeItem(INVITE_KEY_LS + ":keep"); } catch {} } throw new Error(j.error || "Envoi refusé par le script."); }
  if (j.v !== 3) return "old";
  return "ok";
}
const isUrl = v => typeof v === "string" && /^https?:\/\//i.test(v);
const readInput = (f, inp) => f.t === "check" ? inp.checked : f.t === "number" ? (inp.value === "" ? null : Number(inp.value)) : (inp.value.trim() === "" ? null : inp.value.trim());

/* Barre de répartition colorée (une part par couleur, avec légende au survol) */
function visBar(parts) {
  const tot = parts.reduce((a, [v]) => a + (Number(v) || 0), 0); if (!tot) return "";
  return el("div", { class: "vbar", role: "img", "aria-label": parts.map(([v, , l]) => l + " " + v).join(", ") }, ...parts.filter(([v]) => v > 0).map(([v, c, l, txt]) => el("i", { style: "flex:" + v + ";background:" + c, title: l + " : " + (txt != null ? txt : Math.round(v * 100) / 100) })));
}
function orgSummary(key, rows, deco) {
  const box = el("div", { class: "org-sum" });
  const chip = (label, value, cls) => box.append(el("div", { class: "sum-chip " + (cls || "") }, el("b", { text: value }), el("span", { text: label })));
  if (key === "tasks") {
    const done = rows.filter(r => r.done).length, late = rows.filter(r => !r.done && r.due && r.due < todayISO()).length;
    chip("faites", done + " / " + rows.length, "c-ok"); chip("en cours", String(rows.filter(r => statusOf(r) === "En cours").length), "c-wait"); chip("en attente de retour", String(rows.filter(r => statusOf(r) === "En attente de retour").length), "c-alg"); chip("en retard", String(late), late ? "warn" : "good"); chip("avant le mariage", Math.max(0, daysBetween(todayISO(), WEDDING_ISO)) + " j", "c-kid");
  } else if (key === "after") {
    const done = rows.filter(r => r.done).length, late = rows.filter(r => !r.done && r.due && r.due < todayISO()).length;
    chip("faites", done + " / " + rows.length, rows.length && done === rows.length ? "good" : "c-ok"); chip("à faire", String(rows.length - done), "c-wait"); chip("en retard", String(late), late ? "warn" : "good");
    const w = (n) => rows.filter(r => !r.done && (r.who === n || r.who === "Les deux")).length; chip("pour Cassiana", String(w("Cassiana")), "c-hand"); chip("pour Matthieu", String(w("Matthieu")), "c-link");
    const cost = rows.reduce((a, r) => a + (Number(r.cost) || 0), 0), paidA = rows.reduce((a, r) => a + (Number(r.paid) || 0), 0);
    if (cost > 0) { chip("frais prévus", eur2(cost), "c-alg"); chip("reste à payer", eur2(Math.max(0, cost - paidA)), cost - paidA > 0.005 ? "warn" : "good"); }
  } else if (key === "deco") {
    const total = rows.reduce((a, r) => a + decoPlanned(r), 0), env = deco ? deco.env : 0, spent = rows.reduce((a, r) => a + decoSpent(r), 0), todo = rows.filter(r => !decoBought(r)), toBuy = todo.reduce((a, r) => a + decoPlanned(r), 0);
    if (env > 0) { chip("budget global", eur2(env), "c-link"); chip(env - total >= 0 ? "encore disponible" : "dépassement", eur2(Math.abs(env - total)), env - total >= 0 ? "good" : "warn"); }
    chip("à acheter", eur2(toBuy), "c-wait"); chip("déjà payé", eur2(spent), spent > 0 ? "good" : "c-all");
    const fs = rows.filter(r => r.for_sale && !r.sold), sd = rows.filter(r => r.sold);
    if (fs.length || sd.length) { chip("à revendre", fs.length + " · espéré " + eur2(fs.reduce((a, r) => a + (Number(r.sale_price) || 0), 0)), "c-hand"); if (sd.length) chip("déjà vendu", eur2(sd.reduce((a, r) => a + (Number(r.sold_price) || 0), 0)), "good"); }
  } else if (key === "budget") {
    const s = f => rows.reduce((a, r) => a + (Number(r[f]) || 0), 0), dT = deco ? deco.total : 0, dP = deco ? deco.paid : 0;
    const est = s("estimated") + dT, paid = s("paid") + dP, total = est, fam = s("family");   // le budget global inclut l'onglet « Décoration et papeterie »
    chip("prévu", eur(est), "c-link"); chip("payé", eur(paid), total > 0 && total - paid <= 0 ? "good" : "c-ok"); chip("reste à payer", eur(Math.max(0, total - paid)), total - paid > 0 ? "warn" : "good");
    if (fam > 0) chip("pris en charge par la famille", eur(fam), "c-hand");
  } else if (key === "vendors") {
    const c = st => rows.filter(r => st.includes(r.status)).length;
    chip("à contacter", String(c(["À contacter"]))); chip("en attente", String(c(["En attente de devis", "En attente de réponse", "Réponse finale à donner", "Réponse négative à donner"]))); chip("retenus", String(c(RETAINED))); chip("refusés", String(c(["Refusé (NON)"])));
    chip("prix des retenus", eur(rows.filter(r => RETAINED.includes(r.status)).reduce((a, r) => a + (Number(r.price) || 0), 0)));
  } else if (key === "guests") {
    const c = f => rows.filter(f).length;
    chip("invités", String(rows.length), "c-all"); if (c(r => r.a_verifier)) chip("à vérifier (réponses du site)", String(c(r => r.a_verifier)), "warn"); chip("présents", String(c(r => r.presence === "OUI")), "c-ok"); chip("absents", String(c(r => r.presence === "NON")), "c-no");
    chip("en attente", String(c(r => !r.presence || r.presence === "ATT")), "c-wait"); { const inv = c(r => r.presence_mairie); if (inv) chip("à la mairie", c(r => r.presence_mairie === "OUI") + " / " + inv, "c-link"); } chip("allergies", String(c(r => r.allergie && r.allergie.trim())), "c-alg");
    chip("enfants (0 à 12 ans)", String(c(r => { const n = parseInt(String(r.age || "").replace(/[^\d]/g, ""), 10); return !isNaN(n) && n <= 12; })), "c-kid"); const prog = e => c(r => r.envoi === e && r.invite_sent_at) + " / " + c(r => r.envoi === e);
    const envChip = (label, mode, cls) => { chip(label, prog(mode), cls + " clickable" + (orgState.filter.envoi === mode ? " on" : "")); const el0 = box.lastChild; el0.title = "Cliquer pour n'afficher que ces invités (re-cliquer pour tout voir)"; el0.addEventListener("click", () => { orgState.filter.envoi = orgState.filter.envoi === mode ? "" : mode; renderOrg("guests"); }); };
    envChip("courriers envoyés", "Courrier", "c-post"); envChip("remises en main effectuées", "Remise en main", "c-hand"); envChip("liens envoyés", "Lien", "c-link");
  } else if (key === "games") {
    const ch = rows.filter(r => r.chosen), mins = ch.reduce((a, r) => a + (Number(r.duration) || 0), 0), hmin = m => m >= 60 ? Math.floor(m / 60) + " h" + (m % 60 ? " " + String(m % 60).padStart(2, "0") : "") : m + " min";
    chip("idées", String(rows.length), "c-all"); chip("retenues", String(ch.length), "c-ok"); chip("matériel prêt", ch.filter(r => r.ready).length + " / " + ch.length, ch.length && ch.every(r => r.ready) ? "good" : "c-wait");
    chip("durée des jeux retenus", mins ? hmin(mins) : "—", "c-kid"); chip("coût des retenues", eur(ch.reduce((a, r) => a + (Number(r.price) || 0), 0)), "c-alg");
  } else if (key === "seating") {
    const placed = rows.reduce((a, r) => a + String(r.guests || "").split("\n").filter(x => x.trim()).length, 0), cap = rows.reduce((a, r) => a + (Number(r.capacity) || 0), 0);
    chip("tables", String(rows.length), "c-all"); chip("invités placés", String(placed), "c-ok"); chip("places", String(cap), cap && placed > cap ? "warn" : "c-link"); if (cap && placed <= cap) chip("places libres", String(cap - placed), "c-wait");
  } else if (key === "timeline") {
    chip("étapes", String(rows.length), "c-tl");
    { const dm = t => { const [h, m] = String(t).split(":").map(Number); return (h < 6 ? h + 24 : h) * 60 + (m || 0); };   // après minuit = fin de journée
      const ts = rows.map(r => r.time).filter(Boolean).sort((a, b) => dm(a) - dm(b)), te = rows.map(r => r.end_time || r.time).filter(Boolean).sort((a, b) => dm(a) - dm(b)); if (ts.length) { chip("début", rmHm(ts[0]), "c-hand"); chip("fin", rmHm(te[te.length - 1]), "c-alg"); } }
    { const ks = {}, hm = d => d >= 60 ? Math.floor(d / 60) + " h" + (d % 60 ? " " + String(d % 60).padStart(2, "0") : "") : d + " min";
      rows.forEach(r => { if (!r.kind) return; const a = tlMins(r.time), b = tlMins(r.end_time), d = (a != null && b != null && b > a) ? b - a : 0; ks[r.kind] = (ks[r.kind] || 0) + d; });
      const tot = Object.values(ks).reduce((a, b) => a + b, 0); if (tot) box.append(visBar(Object.entries(ks).map(([k, n]) => [n, KIND_COL[k] || "#8d8d80", k, hm(n)]))); } 
  }
  if (key === "tasks") box.append(visBar([[rows.filter(r => statusOf(r) === "Terminé").length, "#3f7d3a", "Terminées"], [rows.filter(r => statusOf(r) === "En cours").length, "#3d6a97", "En cours"], [rows.filter(r => statusOf(r) === "En attente de retour").length, "#c58a1a", "En attente"], [rows.filter(r => statusOf(r) === "À faire").length, "#b8b4a0", "À faire"]]));
  if (key === "budget") { const pdd = rows.reduce((a, r) => a + (Number(r.paid) || 0), 0) + (deco ? deco.paid : 0), est = rows.reduce((a, r) => a + (Number(r.estimated) || 0), 0) + (deco ? deco.total : 0); box.append(visBar([[Math.min(pdd, est), "#3f7d3a", "Payé"], [Math.max(0, est - pdd), "#d9a79e", "Reste à payer"]])); }
  if (key === "deco") { const sp = rows.reduce((a, r) => a + decoSpent(r), 0), todo = rows.filter(r => !decoBought(r)).reduce((a, r) => a + decoPlanned(r), 0); box.append(visBar([[sp, "#3f7d3a", "Déjà payé"], [todo, "#c58a1a", "À acheter"]])); }
  return box;
}


/* ---------------------------------------------------------------------------
   Plan de tables : schéma avec avatars (glisser-déposer, ou toucher puis toucher la table)
   --------------------------------------------------------------------------- */
const PALETTE = ["#8d8f45", "#a1624a", "#5f7f8c", "#9b7aa6", "#c08a3e", "#6e8f6a", "#b5586b", "#7b7355"];
const guestsOf = r => String(r.guests || "").split("\n").map(x => x.trim()).filter(Boolean);
const initials = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join("");
const colorOf = n => { let h = 0; for (const c of n) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; };
const rawSeats = r => { const a = String(r.guests || "").split("\n").map(x => x.trim()); while (a.length && !a[a.length - 1]) a.pop(); return a; };
async function seatPlan(rows) {
  const M = ORG.seating; let sel = null, selMany = [], multiMode = false;
  let rotMap = {}; try { rotMap = JSON.parse((await store.getSetting("seat_rot")) || "{}") || {}; } catch {}
  const saveRot = async () => { try { await store.setSetting("seat_rot", JSON.stringify(rotMap)); } catch (e) { showToast(orgErr(e)); } };
  const wrap = el("section", { class: "seat-plan-wrap" });
  const HINT = "Glissez un invité sur une place (libre ou occupée : ils échangent) ou sur une autre table. Touchez un « + » pour ajouter un ou plusieurs invités sans glisser, ou utilisez « Sélection multiple » (Ctrl/Maj + clic). Sur téléphone : touchez l'invité, puis la place. Déposez-le dans « À placer » pour le retirer.";
  const hint = el("p", { class: "hint", hidden: true }); const tip = infoTip(HINT);
  const plan = el("div", { class: "seat-plan" });
  const pool = el("div", { class: "seat-pool", "data-pool": "1" }, el("b", { text: "À placer" }));
  const save = async (r, list) => { const a = list.slice(); while (a.length && !a[a.length - 1]) a.pop(); const v = a.join("\n"); await orgStore.update(M.table, r.id, { guests: v }); r.guests = v; };
  const byId = id => id ? rows.find(r => r.id === id) : null;
  // déplacement : de (table, place) vers (table, place) ; place = null → à la suite de la table
  async function place(from, fromIdx, name, toId, toIdx) {
    const src = byId(from), dst = byId(toId);
    if (!src && !dst) return;
    try {
      if (src && dst && src.id === dst.id) {
        if (toIdx == null || toIdx === fromIdx) return;
        const a = rawSeats(src); while (a.length <= Math.max(fromIdx, toIdx)) a.push("");
        [a[fromIdx], a[toIdx]] = [a[toIdx], a[fromIdx]]; await save(src, a);
      } else {
        const a = src ? rawSeats(src) : null, b = dst ? rawSeats(dst) : null; let swapped = "";
        if (b) {
          let at = toIdx;
          if (at == null) { at = b.findIndex((x, k) => !x && k < (Number(dst.capacity) || 0)); if (at < 0) at = b.length; }
          while (b.length <= at) b.push("");
          swapped = b[at]; b[at] = name;
        }
        if (a) { a[fromIdx != null ? fromIdx : a.indexOf(name)] = swapped; }
        if (a) await save(src, a);
        if (b) await save(dst, b);
      }
      renderOrg("seating");
    } catch (e) { showToast(orgErr(e)); }
  }
  // placement de plusieurs invités d'un coup : à partir de la place indiquée, dans les places libres
  async function placeMany(items, toId, toIdx) {
    if (!items.length) return;
    try {
      const touched = new Map(), arr = r => { if (!touched.has(r.id)) touched.set(r.id, rawSeats(r)); return touched.get(r.id); };
      items.forEach(it => { const src = byId(it.from); if (src) { const a = arr(src); const i = (it.idx != null && a[it.idx] === it.name) ? it.idx : a.indexOf(it.name); if (i >= 0) a[i] = ""; } });
      const dst = byId(toId);
      if (dst) {
        const b = arr(dst), cap = Number(dst.capacity) || 0; let k = toIdx != null ? toIdx : 0;
        items.forEach(it => {
          let at = -1; const lim = Math.max(b.length, cap);
          for (let j = k; j < lim; j++) if (!b[j]) { at = j; break; }
          if (at < 0 && toIdx != null) for (let j = 0; j < lim; j++) if (!b[j]) { at = j; break; }
          if (at < 0) at = b.length;
          while (b.length <= at) b.push("");
          b[at] = it.name; k = at + 1;
        });
      }
      for (const [id, a] of touched) await save(byId(id), a);
      selMany = []; renderOrg("seating");
    } catch (e) { showToast(orgErr(e)); }
  }
  const multiBar = el("p", { class: "hint multi-bar", hidden: true });
  const refreshMulti = () => {
    document.querySelectorAll(".av").forEach(x => x.classList.toggle("sel", selMany.some(m => m.key === x.dataset.key)));
    multiBar.hidden = !selMany.length && !multiMode;
    multiBar.replaceChildren(selMany.length ? selMany.length + " invité" + (selMany.length > 1 ? "s" : "") + " sélectionné" + (selMany.length > 1 ? "s" : "") + " : touchez une table, un « + » ou une place libre pour les y placer. " : "Sélection multiple activée : touchez plusieurs invités. ",
      el("button", { type: "button", class: "link", text: "Tout désélectionner", onclick: () => { selMany = []; refreshMulti(); } }));
  };
  const avatar = (name, fromId, over, idx) => {
    const a = el("button", { type: "button", class: "av" + (over ? " over" : ""), draggable: "true", title: name, "aria-label": name + (fromId ? " (cliquer pour déplacer)" : " (à placer)") },
      el("i", { text: initials(name), style: "background:" + colorOf(name) }), el("span", { text: name.split(/\s+/)[0] }));
    a.dataset.key = (fromId || "pool") + "|" + name;
    a.addEventListener("dragstart", e => { const mine = selMany.some(m => m.key === a.dataset.key); e.dataTransfer.setData("text/plain", JSON.stringify(mine && selMany.length > 1 ? { multi: selMany } : { from: fromId, idx, name })); e.dataTransfer.effectAllowed = "move"; });
    a.addEventListener("click", e => {
      e.stopPropagation();
      if (multiMode || e.ctrlKey || e.metaKey || e.shiftKey) {                       // sélection multiple
        sel = null; const key = a.dataset.key, i = selMany.findIndex(m => m.key === key);
        if (i >= 0) selMany.splice(i, 1); else selMany.push({ key, from: fromId, idx, name });
        refreshMulti(); return;
      }
      if (selMany.length) { selMany = []; refreshMulti(); }
      if (sel && !(sel.name === name && sel.from === fromId)) { const s0 = sel; sel = null; if (fromId) place(s0.from, s0.idx, s0.name, fromId, idx); return; }   // 2e clic sur un invité : échange de places
      sel = sel && sel.name === name && sel.from === fromId ? null : { from: fromId, idx, name };
      document.querySelectorAll(".av.sel").forEach(x => x.classList.remove("sel")); if (sel) a.classList.add("sel");
      hint.textContent = sel ? name + " : touchez maintenant la place libre, un autre invité (pour échanger) ou une table." : ""; hint.hidden = !sel;
    });
    return a;
  };
  const zone = (node, toId, toIdx) => {
    node.addEventListener("dragover", e => { e.preventDefault(); e.stopPropagation(); node.classList.add("drop"); });
    node.addEventListener("dragleave", () => node.classList.remove("drop"));
    node.addEventListener("drop", e => { e.preventDefault(); e.stopPropagation(); node.classList.remove("drop"); try { const d = JSON.parse(e.dataTransfer.getData("text/plain")); if (d.multi) placeMany(d.multi, toId, toIdx); else place(d.from, d.idx, d.name, toId, toIdx); } catch {} });
    node.addEventListener("click", e => { e.stopPropagation(); if (selMany.length) { placeMany(selMany.slice(), toId, toIdx); return; } if (sel) { const s0 = sel; sel = null; place(s0.from, s0.idx, s0.name, toId, toIdx); } });
  };
  let left = [];
  const closePicker = () => { const o = $("#seat-picker"); if (o) o.remove(); document.removeEventListener("keydown", pickerKey); };
  const pickerKey = e => { if (e.key === "Escape") closePicker(); };
  function openPicker(tableId, idx) {
    closePicker(); const r = byId(tableId); if (!r) return;
    const chosen = new Set(), custom = [];
    const grid = el("div", { class: "pick-grid" }), q = el("input", { type: "search", placeholder: "Rechercher un invité…", "aria-label": "Rechercher un invité" });
    const free = el("input", { type: "text", maxlength: "120", placeholder: "ou saisissez d'autres noms (séparés par des virgules)", "aria-label": "Autres noms" });
    const go = el("button", { type: "button", class: "btn solid", text: "Placer" });
    const chip = n => el("button", { type: "button", class: "pick-chip" + (chosen.has(n) ? " on" : ""), "aria-pressed": String(chosen.has(n)), onclick: () => { chosen.has(n) ? chosen.delete(n) : chosen.add(n); draw(); } }, el("i", { text: chosen.has(n) ? "✓" : initials(n), style: "background:" + (chosen.has(n) ? "var(--olive)" : colorOf(n)) }), el("span", { text: n }));
    const draw = () => {
      const t = norm(q.value), pool2 = [...custom.filter(n => !left.includes(n)), ...left];
      grid.replaceChildren(...pool2.filter(n => !t || norm(n).includes(t) || chosen.has(n)).map(chip));
      if (!grid.children.length) grid.append(el("p", { class: "hint", text: left.length ? "Aucun invité ne correspond." : "Tous les invités sont déjà placés." }));
      go.textContent = chosen.size ? "Placer " + chosen.size + " invité" + (chosen.size > 1 ? "s" : "") : "Placer"; go.disabled = !chosen.size;
    };
    const run = () => { const names = [...chosen]; if (!names.length) return; closePicker(); placeMany(names.map(n => ({ from: null, name: n })), tableId, idx); };
    go.addEventListener("click", run);
    q.addEventListener("input", draw);
    q.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); if (!chosen.size) { const m = left.filter(n => !norm(q.value) || norm(n).includes(norm(q.value))); if (m.length === 1) chosen.add(m[0]); } run(); } });
    const addFree = () => { free.value.split(/[,;]/).map(x => x.trim()).filter(Boolean).forEach(n => { if (!left.includes(n) && !custom.includes(n)) custom.push(n); chosen.add(n); }); free.value = ""; draw(); };
    free.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); addFree(); } });
    draw();
    const tools = el("div", { class: "pick-tools" },
      el("button", { type: "button", class: "link", text: "Tout cocher (liste affichée)", onclick: () => { const t = norm(q.value); left.filter(n => !t || norm(n).includes(t)).forEach(n => chosen.add(n)); draw(); } }),
      el("button", { type: "button", class: "link", text: "Tout décocher", onclick: () => { chosen.clear(); draw(); } }));
    const ov = el("div", { id: "seat-picker", class: "picker-ov", role: "dialog", "aria-modal": "true", "aria-label": "Ajouter des invités à " + r.name, onclick: e => { if (e.target === ov) closePicker(); } },
      el("div", { class: "picker" },
        el("div", { class: "pick-head" }, el("h3", { text: "Ajouter à « " + r.name + " »" + (idx != null ? " · à partir de la place " + (idx + 1) : "") }), el("button", { type: "button", class: "pick-x", "aria-label": "Fermer", text: "×", onclick: closePicker })),
        el("div", { class: "pick-top" }, q, tools), grid,
        el("div", { class: "pick-free" }, free, el("button", { type: "button", class: "btn small", text: "Ajouter à la sélection", onclick: addFree })),
        el("div", { class: "pick-go" }, go)));
    document.body.append(ov); document.addEventListener("keydown", pickerKey); setTimeout(() => q.focus(), 30);
  }
  const addBadge = (r, honneur) => {
    const plus = el("button", { type: "button", class: "t-add", "aria-label": "Ajouter des invités à " + r.name, title: "Ajouter des invités", text: "+", onclick: e => { e.stopPropagation(); if (selMany.length) placeMany(selMany.slice(), r.id, null); else openPicker(r.id, null); } });
    if (honneur) return el("div", { class: "t-btns" }, plus, el("button", { type: "button", class: "t-add t-tool", "aria-label": "Faire pivoter la table " + r.name, title: "Faire pivoter de 90°", text: "⟳", onclick: async e => { e.stopPropagation(); histPush(); rotMap[r.id] = ((Number(rotMap[r.id]) || 0) + 90) % 360; await saveRot(); renderOrg("seating"); } }));
    const rect = r.shape === "Rectangulaire";
    const btns = [plus];
    if (rect) btns.push(el("button", { type: "button", class: "t-add t-tool", "aria-label": "Faire pivoter la table " + r.name, title: "Faire pivoter de 90°", text: "⟳", onclick: async e => { e.stopPropagation(); histPush(); rotMap[r.id] = ((Number(rotMap[r.id]) || 0) + 90) % 360; await saveRot(); renderOrg("seating"); } }));
    btns.push(el("button", { type: "button", class: "t-add t-tool", "aria-label": "Passer la table " + r.name + (rect ? " en ronde" : " en rectangulaire"), title: rect ? "Passer en table ronde (les invités sont conservés)" : "Passer en table rectangulaire (les invités sont conservés)", text: rect ? "◯" : "▭", onclick: async e => { e.stopPropagation(); try { await orgStore.update(M.table, r.id, { shape: rect ? "Ronde" : "Rectangulaire" }); r.shape = rect ? "Ronde" : "Rectangulaire"; renderOrg("seating"); } catch (er) { showToast(orgErr(er)); } } }));
    return el("div", { class: "t-btns" }, ...btns);
  };
  const emptySeat = (r, i) => el("button", { type: "button", class: "empty-seat", "aria-label": "Place libre " + (i + 1) + " : ajouter un invité", text: "+", onclick: e => { e.stopPropagation(); if (selMany.length) placeMany(selMany.slice(), r.id, i); else if (sel) { const s0 = sel; sel = null; place(s0.from, s0.idx, s0.name, r.id, i); } else openPicker(r.id, i); } });
  const tabs = [];
  const placed = new Set();
  rows.forEach(r => {
    if (/honneur/i.test(r.name || "")) {   // table d'honneur : les mariés au centre, côte à côte, invités de part et d'autre
      const g = rawSeats(r), count = g.filter(Boolean).length, cap = Math.max(Number(r.capacity) || 0, 2), slots = Math.max(cap - 2, g.length), m = slots + 2, sp = 62, W0 = Math.max(320, m * sp + 40), H0 = 180, hrot = ((Number(rotMap[r.id]) || 0) % 360 + 360) % 360, hv = hrot % 180 === 90, W = hv ? H0 : W0, H = hv ? W0 : H0, hth = hrot * Math.PI / 180;
      const hpos = (bx, by) => { const dx = bx - W0 / 2, dy = by - H0 / 2; return [W / 2 + dx * Math.cos(hth) - dy * Math.sin(hth), H / 2 + dx * Math.sin(hth) + dy * Math.cos(hth)]; };
      g.filter(Boolean).forEach(x => placed.add(norm(x)));
      const Lc = Math.ceil(slots / 2), x0 = W0 / 2 - (m - 1) * sp / 2, X = pos => x0 + pos * sp, posOfSlot = k => (k % 2 === 0 ? Lc - 1 - k / 2 : Lc + 2 + (k - 1) / 2);
      const t = el("div", { class: "seat-table honneur" + (hrot ? " rot" + hrot : "") + (count + 2 > cap ? " full" : ""), style: "width:" + W + "px;height:" + H + "px" }, el("div", { class: "t-disc" }, el("b", { text: r.name }), el("span", { text: (count + 2) + " / " + cap }), addBadge(r, true)));
      [["Cassiana", Lc], ["Matthieu", Lc + 1]].forEach(([nm, pos]) => t.append(el("div", { class: "seat marie", style: (([hx, hy]) => "left:" + hx + "px;top:" + hy + "px")(hpos(X(pos), 42)) }, el("div", { class: "av marie", title: nm }, el("i", { text: nm[0] }), el("span", { text: nm })))));
      for (let k = 0; k < slots; k++) {
        const seat = el("div", { class: "seat", style: (([hx, hy]) => "left:" + hx + "px;top:" + hy + "px")(hpos(X(posOfSlot(k)), 42)) });
        if (g[k]) seat.append(avatar(g[k], r.id, false, k)); else seat.append(emptySeat(r, k));
        zone(seat, r.id, k); t.append(seat);
      }
      t.dataset.tid = r.id; zone(t, r.id, null); plan.append(t); tabs.push({ r, t, W, H }); return;
    }
    const g = rawSeats(r), cap = Number(r.capacity) || 0, n = Math.max(cap, g.length), rect = r.shape === "Rectangulaire", ends = rect ? Math.min(2, n, Math.max(0, Math.round(Number(r.ends) || 0))) : 0,   /* 0 par défaut : aucune place en bout de table */ sidesN = n - ends, perSide = Math.ceil(sidesN / 2), R = Math.max(96, Math.ceil(n * 64 / (2 * Math.PI))), rot = rect ? ((Number(rotMap[r.id]) || 0) % 360 + 360) % 360 : 0, vert = rot % 180 === 90, E = ends ? 140 : 0, W0 = rect ? Math.max(336, perSide * 66 + 84) + E : Math.max(280, 2 * R + 100), H0 = rect ? 232 : Math.max(280, 2 * R + 100), W = vert ? H0 : W0, H = vert ? W0 : H0, count = g.filter(Boolean).length;
    g.filter(Boolean).forEach(x => placed.add(norm(x)));
    const t = el("div", { class: "seat-table" + (rect ? " rect" : "") + (ends ? " ends" : "") + (vert ? " vert" : "") + (count > cap && cap ? " full" : ""), style: "width:" + W + "px;height:" + H + "px" },
      el("div", { class: "t-disc" }, el("b", { text: r.name }), el("span", { text: count + " / " + (cap || "?") }), addBadge(r)));
    for (let i = 0; i < n; i++) {
      let x, y, topRow = false;
      if (rect) {
        const th = rot * Math.PI / 180;
        if (i >= sidesN) {   // place en bout de table : au milieu d'un des deux petits côtés (la 1re à droite, la 2e à gauche)
          const dx = (i - sidesN === 0 ? 1 : -1) * (W0 / 2 - 64), dy = 0;
          x = W / 2 + dx * Math.cos(th) - dy * Math.sin(th); y = H / 2 + dx * Math.sin(th) + dy * Math.cos(th);
        } else {
          const top = Math.ceil(sidesN / 2), bot = sidesN - top, onTop = i < top, k = onTop ? i : i - top, cnt = onTop ? top : bot, sp = Math.min(66, (W0 - E - 84) / Math.max(1, cnt));
          const dx = (onTop ? (k - (cnt - 1) / 2) : ((cnt - 1) / 2 - k)) * sp, dy = onTop ? -62 : 62;
          x = W / 2 + dx * Math.cos(th) - dy * Math.sin(th); y = H / 2 + dx * Math.sin(th) + dy * Math.cos(th); topRow = rot === 0 ? onTop : rot === 180 ? !onTop : false;
        }
      } else { const ang = -Math.PI / 2 + i * 2 * Math.PI / n; x = W / 2 + R * Math.cos(ang); y = H / 2 + R * Math.sin(ang); }
      const seat = el("div", { class: "seat" + (topRow ? " top" : ""), style: "left:" + x + "px;top:" + y + "px" });
      if (g[i]) seat.append(avatar(g[i], r.id, cap && i >= cap, i)); else seat.append(emptySeat(r, i));
      zone(seat, r.id, i); t.append(seat);
    }
    t.dataset.tid = r.id; zone(t, r.id, null); plan.append(t); tabs.push({ r, t, W, H });
  });
  // invités ayant répondu « oui » mais pas encore placés
  let names = [];
  try { const gl = await orgStore.list("org_guests"); names = [...new Set(sortRows("guests", gl).filter(x => x.presence !== "NON").map(x => ((x.prenom || "") + " " + (x.nom || "")).trim()).filter(Boolean))]; } catch {}
  if (!names.length) { let rep = []; try { rep = await store.listResponses(); } catch {} names = [...new Set(rep.filter(x => x.presence !== "non").map(x => ((x.prenom || "") + " " + (x.nom || "")).trim()).filter(Boolean))]; }
  left = names.filter(n => !placed.has(norm(n)));
  const chips = el("div", { class: "pool-chips" }, ...left.map(n => avatar(n, null)));
  pool.append(chips, left.length ? "" : el("small", { text: names.length ? "Tout le monde est placé" : "Les invités qui confirment leur présence apparaîtront ici." }));
  zone(pool, null);
  // --- disposition libre des tables : positions enregistrées dans le réglage « seat_layout »
  let layout = {}; try { layout = JSON.parse((await store.getSetting("seat_layout")) || "{}") || {}; } catch {}
  seatHist.live = { rows, rot: () => JSON.stringify(rotMap), layout: () => JSON.stringify(layout) };
  let editing = false, saveT = null;
  const saveLayout = () => { clearTimeout(saveT); saveT = setTimeout(async () => { try { await store.setSetting("seat_layout", JSON.stringify(layout)); } catch (e) { showToast(orgErr(e)); } }, 400); };
  const autoPos = () => {                       // flux automatique : tables rangées par lignes de 1000 px
    const out = {}; let x = 10, y = 10, rowH = 0; const maxW = 1000;
    tabs.forEach(({ r, W, H }) => { if (x + W > maxW && x > 10) { x = 10; y += rowH + 24; rowH = 0; } out[r.id] = { x, y }; x += W + 24; rowH = Math.max(rowH, H); });
    return out;
  };
  plan.style.setProperty("--cw", Math.max(300, ...tabs.filter(x => !/honneur/i.test(x.r.name || "")).map(x => x.W)) + "px");
  const scroller = el("div", { class: "seat-scroll" }, plan);
  // aucune table ne doit en recouvrir une autre : on pousse vers le bas ou la droite tant que ça se chevauche
  const resolveOverlaps = (fixedId) => {
    const GAP = 18; let changed = false;
    const box = (id) => { const t = tabs.find(x => x.r.id === id), p = layout[id]; return { id, x: p.x, y: p.y, w: t.W, h: t.H }; };
    const hit = (a, b) => a.x < b.x + b.w + GAP && b.x < a.x + a.w + GAP && a.y < b.y + b.h + GAP && b.y < a.y + a.h + GAP;
    const order = tabs.map(x => x.r.id).sort((a, b) => (a === fixedId ? -1 : b === fixedId ? 1 : (layout[a].y - layout[b].y) || (layout[a].x - layout[b].x)));
    const done = [];
    order.forEach(id => {
      for (let guard = 0; guard < 60; guard++) {
        const me = box(id), other = done.map(box).find(o => hit(me, o)); if (!other) break;
        const dx = (me.x + me.w / 2) - (other.x + other.w / 2), dy = (me.y + me.h / 2) - (other.y + other.h / 2);
        const pushX = other.x + other.w + GAP - me.x, pushXneg = me.x + me.w + GAP - other.x, pushY = other.y + other.h + GAP - me.y, pushYneg = me.y + me.h + GAP - other.y;
        if (Math.abs(dx) / (me.w + other.w) > Math.abs(dy) / (me.h + other.h)) layout[id].x = Math.max(0, dx >= 0 ? me.x + pushX : me.x - pushXneg); else layout[id].y = Math.max(0, dy >= 0 ? me.y + pushY : me.y - pushYneg);
        if (layout[id].x < 0) layout[id].x = 0; if (layout[id].y < 0) layout[id].y = 0; changed = true;
      }
      done.push(id);
    });
    return changed;
  };
  const applyLayout = (fixedId) => {
    const free = editing || Object.keys(layout).length > 0;
    plan.classList.toggle("free", free); plan.classList.toggle("editing", editing);
    if (!free) { plan.style.height = ""; plan.style.width = ""; tabs.forEach(({ t }) => { t.style.left = ""; t.style.top = ""; }); return; }
    const auto = autoPos(); tabs.forEach(({ r }) => { if (!layout[r.id]) layout[r.id] = { ...auto[r.id] }; });
    if (resolveOverlaps(typeof fixedId === "string" ? fixedId : null)) saveLayout();
    if (!editing && tabs.length) {   // recalage : aucune marge vide en haut ou à gauche du plan
      const mnx = Math.min(...tabs.map(({ r }) => layout[r.id].x)), mny = Math.min(...tabs.map(({ r }) => layout[r.id].y));
      if (mnx > 30 || mny > 30) { const dx = mnx > 30 ? mnx - 10 : 0, dy = mny > 30 ? mny - 10 : 0; tabs.forEach(({ r }) => { layout[r.id].x -= dx; layout[r.id].y -= dy; }); saveLayout(); }
    }
    let mw = 0, mh = 0;
    tabs.forEach(({ r, t, W, H }) => { const p = layout[r.id] || auto[r.id]; t.style.left = p.x + "px"; t.style.top = p.y + "px"; mw = Math.max(mw, p.x + W); mh = Math.max(mh, p.y + H); });
    plan.style.width = Math.max(mw + 10, 320) + "px"; plan.style.height = (mh + 20) + "px";
  };
  tabs.forEach(({ r, t, W, H }) => {
    t.addEventListener("pointerdown", e => {
      if (!editing || (e.button != null && e.button !== 0)) return;
      e.preventDefault(); histPush(); const auto = autoPos(), start = layout[r.id] || auto[r.id], sx = e.clientX, sy = e.clientY;
      t.setPointerCapture(e.pointerId); t.classList.add("moving");
      const move = ev => { const nx = Math.max(0, Math.round(start.x + ev.clientX - sx)), ny = Math.max(0, Math.round(start.y + ev.clientY - sy)); layout[r.id] = { x: nx, y: ny }; t.style.left = nx + "px"; t.style.top = ny + "px"; };
      const up = () => { t.removeEventListener("pointermove", move); t.removeEventListener("pointerup", up); t.removeEventListener("pointercancel", up); t.classList.remove("moving"); Object.keys(layout).length < tabs.length && tabs.forEach(x => { if (!layout[x.r.id]) layout[x.r.id] = autoPos()[x.r.id]; }); applyLayout(r.id); saveLayout(); };
      t.addEventListener("pointermove", move); t.addEventListener("pointerup", up); t.addEventListener("pointercancel", up);
    });
  });
  const multiBtn = el("button", { type: "button", class: "ibtn", title: "Sélection multiple : cochez plusieurs invités, puis touchez une table ou un « + » pour les placer d'un coup", "aria-label": "Sélection multiple", onclick: () => { multiMode = !multiMode; sel = null; if (!multiMode) selMany = []; multiBtn.classList.toggle("on", multiMode); multiBtn.title = multiMode ? "Terminer la sélection multiple" : "Sélection multiple : cochez plusieurs invités, puis touchez une table ou un « + » pour les placer d'un coup"; if (!multiMode) { seatHist.undo.length = 0; seatHist.redo.length = 0; histRefresh(); } refreshMulti(); } }, uic("famille", 18));
  const editBtn = el("button", { type: "button", class: "ibtn", title: "Modifier la disposition des tables : déplacez-les librement pour reproduire le plan de la salle", "aria-label": "Modifier la disposition des tables", onclick: () => {
    editing = !editing; if (editing && !Object.keys(layout).length) { histPush(); layout = autoPos(); saveLayout(); }
    editBtn.title = editing ? "Terminer la disposition" : "Modifier la disposition des tables : déplacez-les librement pour reproduire le plan de la salle"; if (!editing) { seatHist.undo.length = 0; seatHist.redo.length = 0; histRefresh(); showToast("Disposition enregistrée"); } editBtn.classList.toggle("on", editing);
    resetBtn.hidden = !editing && !Object.keys(layout).length; hint.textContent = editing ? "Glissez chaque table à l'endroit voulu. Les invités ne se déplacent pas pendant ce mode." : ""; hint.hidden = !editing; applyLayout();
  } }, uic("deplacer", 18));
  const resetBtn = el("button", { type: "button", class: "ibtn", title: "Remettre les tables en grille (annule la disposition libre ; les invités restent à leur table)", "aria-label": "Remettre les tables en grille (annule la disposition libre)", hidden: !Object.keys(layout).length, onclick: () => { histPush(); layout = {}; editing = false; editBtn.title = "Modifier la disposition des tables : déplacez-les librement pour reproduire le plan de la salle"; editBtn.classList.remove("on"); resetBtn.hidden = true; hint.textContent = ""; hint.hidden = true; applyLayout(); saveLayout(); } }, uic("grille", 18));
  applyLayout();
  wrap.append(el("div", { class: "seat-tools" }, multiBtn, editBtn, resetBtn, tip), hint, multiBar, pool, scroller);
  return wrap;
}


let orgTok = 0, lastOrgKey = null;
/* Redessine l'onglet en gardant la position de défilement (sinon la page remontait en haut à chaque modification) */
/* Redessine l'onglet seulement quand vous avez fini de saisir : une heure ou une date « valide » dès le premier chiffre tapé, un redessin immédiat vous ferait perdre la main au milieu de la saisie */
function renderWhenIdle(key) {
  const act = document.activeElement, inField = a => a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest("#org-body");
  if (!inField(act) || orgState.key !== key) { renderOrg(key); return; }
  if (act._idle) return; act._idle = true;
  act.addEventListener("blur", () => { act._idle = false; setTimeout(() => { if (orgState.key === key) renderWhenIdle(key); }, 250); }, { once: true });
}
let orgBusy = 0, orgY = 0;
/* Notes et longs textes : enregistrement automatique pendant la frappe (plus besoin de cliquer ailleurs),
   et dernier envoi si l'on quitte l'onglet ou la page avec du texte non encore enregistré */
(function () {
  const NOTE = /^(Notes|Règles|Comment faire|Pièces|Message)/i, timers = new WeakMap();
  const isNote = t => t && t.tagName === "TEXTAREA" && NOTE.test(t.getAttribute("aria-label") || "") && t.closest("#org-body");
  const flush = t => { const id = timers.get(t); if (id) { clearTimeout(id); timers.delete(t); } if (t.isConnected && t._saved !== t.value) { t._saved = t.value; t.dispatchEvent(new Event("change", { bubbles: true })); } };
  document.addEventListener("focusin", e => { if (isNote(e.target) && e.target._saved === undefined) e.target._saved = e.target.value; });
  document.addEventListener("input", e => { const t = e.target; if (!isNote(t)) return; clearTimeout(timers.get(t)); timers.set(t, setTimeout(() => flush(t), 900)); });
  document.addEventListener("focusout", e => { const t = e.target; if (isNote(t)) { const id = timers.get(t); if (id) { clearTimeout(id); timers.delete(t); } t._saved = t.value; } });
  const flushActive = () => { const t = document.activeElement; if (isNote(t)) flush(t); };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushActive(); });
  window.addEventListener("pagehide", flushActive);
})();
async function renderOrg(key) {
  const keep = key === lastOrgKey, host = $("#org-body"); lastOrgKey = key;
  if (!orgBusy) orgY = window.scrollY;            // position d'origine, mémorisée une seule fois même si plusieurs redessins se chevauchent
  orgBusy++;
  if (keep && host) { host.style.minHeight = Math.max(host.offsetHeight, parseInt(host.style.minHeight) || 0) + "px"; host.dataset.re = "1"; }   // la page garde sa hauteur pendant le redessin : aucun saut vers le haut
  let r;
  try { r = await renderOrgInner(key); } finally { orgBusy--; }
  if (keep && host && !orgBusy) {
    const y = orgY; window.scrollTo(0, y);
    requestAnimationFrame(() => { window.scrollTo(0, y); setTimeout(() => { if (!orgBusy) { window.scrollTo(0, y); host.style.minHeight = ""; delete host.dataset.re; } }, 60); });
  }
  gUndoRefresh();
  return r;
}
const getDecoBudget = async () => { try { return Number(String((await store.getSetting("deco_budget")) || "").replace(",", ".")) || 0; } catch { return 0; } };
const bdState = r => { const e = Number(r.estimated) || 0, p = Number(r.paid) || 0; return (e > 0 && p >= e - 0.5) || (e <= 0 && p > 0) ? "paid" : p > 0 ? "part" : "none"; };   // réglé en entier / en partie / rien payé
const decoPlanned = r => (Number(r.unit) || 0) * (Number(r.qty) || 0);
const decoBought = r => r.bought === true || (r.bought == null && Number(r.paid) > 0);   // anciennes lignes : un montant payé vaut « acheté »
const decoSpent = r => decoBought(r) ? (Number(r.paid) > 0 ? Number(r.paid) : decoPlanned(r)) : 0;   // le prix d'achat réel prime sur « prix à l'unité × nombre »
/* « Payé » coché : reprend prix à l'unité × nombre ; un prix d'achat saisi vaut achat, sans écart à combler (promo, remise…) */
function decoPatch(r, k, v) {
  if (k === "bought") return v ? { bought: true, paid: Number(r.paid) > 0 ? r.paid : (Math.round(decoPlanned(r) * 100) / 100 || null) } : { bought: false, paid: null };
  if (k === "paid") return Number(v) > 0 ? { paid: v, bought: true } : { paid: null };
  if ((k === "unit" || k === "qty") && decoBought(r) && Math.abs((Number(r.paid) || 0) - decoPlanned(r)) < 0.005) { const nr = { ...r, [k]: v }; return { [k]: v, paid: Math.round(decoPlanned(nr) * 100) / 100 || null }; }
  return { [k]: v };
}
async function decoStats() { try { const l = await orgStore.list("org_deco"), env = await getDecoBudget(), items = l.reduce((a, r) => a + decoPlanned(r), 0); return { items, env, total: env > 0 ? Math.max(env, items) : items, paid: l.reduce((a, r) => a + decoSpent(r), 0), count: l.length }; } catch { return null; } }
let saleOpen = false;
function saleFold(rows) {
  const nSale = rows.filter(r => r.for_sale && !r.sold).length, nSold = rows.filter(r => r.sold).length;
  const d = el("details", { class: "sale-fold" }, el("summary", {}, "À vendre après le mariage", el("small", { text: nSale || nSold ? nSale + " à vendre · " + nSold + " vendu" + (nSold > 1 ? "s" : "") : "pour plus tard" })), saleBoard(rows));
  d.open = saleOpen; d.addEventListener("toggle", () => { saleOpen = d.open; });
  return d;
}
function saleBoard(rows) {
  const spent = rows.reduce((a, r) => a + (Number(r.unit) || 0) * (Number(r.qty) || 0), 0);
  const sale = rows.filter(r => r.for_sale && !r.sold), sold = rows.filter(r => r.sold), rest = rows.filter(r => !r.for_sale && !r.sold);
  const expected = sale.reduce((a, r) => a + (Number(r.sale_price) || 0), 0), got = sold.reduce((a, r) => a + (Number(r.sold_price) || 0), 0);
  const upd = async (r, patch) => { try { await orgStore.update("org_deco", r.id, patch); renderOrg("deco"); } catch (e) { showToast(orgErr(e)); } };
  const box = el("section", { class: "sale-board" }, el("div", { class: "h-row" },
    infoTip("Choisissez ce que vous souhaitez revendre ensuite (décoration, papeterie…). Notez le prix espéré ; une fois vendu, le prix obtenu et l'acheteur. Vous voyez ainsi ce que vous récupérez, même si cela ne couvre pas la totalité.")));
  box.append(el("p", { class: "sale-sum" }, el("b", { text: eur2(got) }), " récupérés" + (spent > 0 ? " sur " + eur2(spent) + " dépensés (" + Math.round(got / spent * 100) + " %)" : ""), expected > 0 ? " · " : "", expected > 0 ? el("span", { text: eur2(expected) + " encore espérés" }) : ""));
  const num = (v, ph, fn) => { const i = el("input", { type: "number", min: "0", step: "any", inputmode: "decimal", placeholder: ph, "aria-label": ph }); i.value = v == null ? "" : v; i.addEventListener("change", () => fn(i.value === "" ? null : Number(i.value))); return i; };
  box.append(el("h4", { class: "gb-sub", text: "En vente (" + sale.length + ")" }));
  if (!sale.length) box.append(el("p", { class: "hint", text: "Rien en vente pour l'instant. Choisissez des articles ci-dessous." }));
  sale.forEach(r => {
    const f = el("form", { class: "sale-sold", hidden: true, novalidate: true }), pi = el("input", { type: "number", min: "0", step: "any", inputmode: "decimal", placeholder: "Vendu pour (€)", "aria-label": "Vendu pour (€)" }), bi = el("input", { type: "text", placeholder: "Vendu à / où (Leboncoin, Vinted…)", "aria-label": "Vendu à / où" });
    pi.value = r.sale_price == null ? "" : r.sale_price;
    f.append(pi, bi, el("button", { type: "submit", class: "btn small solid", text: "Enregistrer la vente" }), el("button", { type: "button", class: "btn small", text: "Annuler", onclick: () => { f.hidden = true; } }));
    f.addEventListener("submit", e => { e.preventDefault(); upd(r, { sold: true, sold_price: pi.value === "" ? 0 : Number(pi.value), sold_to: bi.value.trim() || null }); });
    box.append(el("div", { class: "sale-row" },
      el("b", { text: r.name }), el("small", { text: (r.qty || 1) + " × · acheté " + eur2((Number(r.unit) || 0) * (Number(r.qty) || 0)) }),
      el("label", { class: "sale-in" }, el("span", { text: "Prix espéré (€)" }), num(r.sale_price, "Prix espéré", v => upd(r, { sale_price: v }))),
      el("div", { class: "sale-act" }, el("button", { type: "button", class: "btn small solid", text: "✓ Vendu", onclick: () => { f.hidden = !f.hidden; if (!f.hidden) pi.focus(); } }), el("button", { type: "button", class: "btn small", text: "Retirer", title: "Ne plus revendre cet article", onclick: () => upd(r, { for_sale: false }) })), f));
  });
  if (sold.length) {
    box.append(el("h4", { class: "gb-sub", text: "Vendus (" + sold.length + ")" }));
    sold.forEach(r => box.append(el("div", { class: "sale-row sold" }, el("b", { text: r.name }), el("small", { text: [r.sold_to ? "à " + r.sold_to : "", "acheté " + eur2((Number(r.unit) || 0) * (Number(r.qty) || 0))].filter(Boolean).join(" · ") }), el("span", { class: "st-badge ok", text: "Vendu " + eur2(r.sold_price || 0) }), el("button", { type: "button", class: "btn small", text: "Annuler la vente", onclick: () => upd(r, { sold: false, sold_price: null, sold_to: null }) }))));
  }
  if (rest.length) {
    box.append(el("h4", { class: "gb-sub", text: "À décider (" + rest.length + ")" }), el("div", { class: "gb-ideas" }, ...rest.map(r => el("span", { class: "gb-idea" }, el("button", { type: "button", class: "gb-star", title: "Mettre à revendre", "aria-label": "Mettre " + r.name + " à revendre", text: "+", onclick: () => upd(r, { for_sale: true }) }), r.name))));
  }
  return box;
}
async function tripHeader(key, all) {
  const g = async k => { try { return ((await store.getSetting(k)) || "").trim(); } catch { return ""; } };
  let trips = []; try { trips = (await orgStore.list("org_trips")).sort((x, y) => (x.position || 0) - (y.position || 0) || String(x.created_at).localeCompare(String(y.created_at))); } catch {}
  if (orgState.tripId && !trips.some(t => t.id === orgState.tripId)) orgState.tripId = null;
  const cur = trips.find(t => t.id === orgState.tripId) || null;
  const mainName = (await g("trip_main_name")) || "Voyage de noces";
  const num = v => v == null ? "" : String(v);
  const [dest, start, end, bud, from] = cur ? [num(cur.dest), num(cur.start_date), num(cur.end_date), num(cur.budget), num(cur.from_city)]
    : await Promise.all([g("trip_dest"), g("trip_start"), g("trip_end"), g("trip_budget"), g("trip_from")]);
  tripSet = { from, dest, start, end };
  const budget = Number(String(bud).replace(",", ".")) || 0;
  const COL = { trip_from: "from_city", trip_dest: "dest", trip_start: "start_date", trip_end: "end_date", trip_budget: "budget", trip_name: "name" };
  const save = async (k, v) => { try {
    if (cur) { let val = v === "" ? null : v; if (k === "trip_budget") val = val == null ? null : Number(String(val).replace(",", ".")); if (k === "trip_name" && !val) return; await orgStore.update("org_trips", cur.id, { [COL[k]]: val }); }
    else if (k === "trip_name") { if (!v) return; await store.setSetting("trip_main_name", v); }
    else await store.setSetting(k, v);
    showToast("Enregistré"); renderOrg(orgState.key); } catch (e) { showToast(orgErr(e)); } };
  const fld = (label, type, val, k, ph) => { const i = el("input", { type, placeholder: ph || "", "aria-label": label, step: type === "number" ? "any" : null, min: type === "number" ? "0" : null }); i.value = val; i.addEventListener("change", () => save(k, i.value.trim())); return el("label", { class: "trip-f" }, el("span", { text: label }), i); };
  const sheet = (id, name) => el("button", { type: "button", role: "tab", class: "plan-tab" + ((cur ? cur.id : null) === id ? " on" : ""), "aria-selected": String((cur ? cur.id : null) === id), text: name, onclick: () => { orgState.tripId = id; orgState.tripEdit = false; renderOrg(orgState.key); } });
  const sheets = el("div", { class: "plan-tabs trip-sheets", role: "tablist", "aria-label": "Voyages" }, sheet(null, mainName), ...trips.map(t => sheet(t.id, t.name)),
    el("button", { type: "button", class: "plan-tab plan-add", title: "Ajouter un autre voyage", "aria-label": "Ajouter un autre voyage", onclick: async () => { try { const used = new Set([mainName, ...trips.map(t => t.name)]); let n = trips.length + 2; while (used.has("Voyage " + n)) n++; const [row] = await orgStore.insert("org_trips", { name: "Voyage " + n, position: trips.length + 1 }); orgState.tripId = row.id; orgState.tripEdit = true; renderOrg(orgState.key); } catch (e) { showToast(orgErr(e)); } } }, uic("plus", 16)));
  const fr = iso => new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const subtitle = [dest ? dest : "", start && end ? "du " + fr(start) + " au " + fr(end) : start ? "à partir du " + fr(start) : ""].filter(Boolean).join(" · ");
  const info = el("div", { class: "trip-info" }, fld("Ville de départ", "text", from, "trip_from", "ex. Paris…"), fld("Destination", "text", dest, "trip_dest", "ex. Lisbonne, Japon…"), fld("Départ", "date", start, "trip_start"), fld("Retour", "date", end, "trip_end"), fld("Budget (€)", "number", bud, "trip_budget"), fld("Nom de l'onglet", "text", cur ? cur.name : mainName, "trip_name", "ex. Lune de miel, Week-end Rome…"), cur ? el("button", { type: "button", class: "btn small", style: "align-self:end", text: "Supprimer ce voyage", onclick: async () => { const n = all.length; if (!window.confirm("Supprimer « " + cur.name + " » et ses " + n + " ligne(s) (réservations, étapes, valise, idées) ?")) return; try { const { error } = await remote.from("org_trips").delete().eq("id", cur.id); if (error) throw error; orgState.tripId = null; showToast("Voyage supprimé"); renderOrg(orgState.key); } catch (e) { showToast(orgErr(e)); } } }) : "");
  info.hidden = !orgState.tripEdit && !!(dest || start);
  const summary = el("div", { class: "trip-line" },
    el("b", { class: "trip-route", text: dest ? (from ? from + " → " : "") + dest : (cur ? cur.name : "Notre voyage de noces") }),
    start ? el("span", { class: "gl-b", text: "du " + fr(start) + (end ? " au " + fr(end) : "") }) : "",
    el("button", { type: "button", class: "ibtn sm", title: "Modifier destination, dates et budget", "aria-label": "Modifier le voyage", onclick: () => { orgState.tripEdit = !orgState.tripEdit; info.hidden = !orgState.tripEdit; } }, uic("crayon", 15)));
  const head = el("div", { class: "trip-head2" }, sheets, summary, info,
    el("div", { class: "plan-tabs trip-tabs", role: "tablist", "aria-label": "Voyage de noces" }, ...TRIP_VIEWS.map(([k, l]) => el("button", { type: "button", role: "tab", class: "plan-tab" + (k === key ? " on" : ""), "aria-selected": String(k === key), text: l, onclick: () => renderOrg(k) }))));
  const sum = el("div", { class: "org-sum" }), chip = (label, value, cls) => sum.append(el("div", { class: "sum-chip " + (cls || "") }, el("b", { text: value }), el("span", { text: label })));
  const books = all.filter(r => TRIP_BOOK.includes(r.kind)), days = all.filter(r => r.kind === "Étape"), todo = all.filter(r => TRIP_TODO.includes(r.kind));
  const sp = (a, f) => a.reduce((t, r) => t + (Number(r[f]) || 0), 0), booked = sp(books, "price"), paid = sp(books, "paid"), planned = sp(days, "price"), total = booked + planned;
  if (start) { const d = daysBetween(todayISO(), start); chip(d > 0 ? "avant le départ" : d === 0 ? "départ" : "voyage commencé", d > 0 ? d + " j" : d === 0 ? "aujourd'hui" : "✓", "c-kid"); }
  if (budget > 0) { chip("budget du voyage", eur(budget), "c-link"); chip(budget - total >= 0 ? "encore disponible" : "dépassement", eur(Math.abs(budget - total)), budget - total >= 0 ? "good" : "warn"); }
  if (booked) chip("réservé", eur(booked), "c-alg"); if (planned) chip("activités prévues", eur(planned), "c-hand");
  if (paid > 0) chip("payé", eur(paid), "c-ok"); if (paid > 0 && booked - paid > 0.005) chip("reste à payer", eur(booked - paid), "warn");
  if (todo.length) chip("à faire", todo.filter(r => r.done).length + " / " + todo.length, todo.every(r => r.done) ? "good" : "c-wait");
  return { head, sum, start };
}
let tripSet = { from: "", dest: "", start: "", end: "" };
const enc = encodeURIComponent;
const mapsQ = q => "https://www.google.com/maps/search/" + enc(q);
function bookingUrl(place, a, b) { return "https://www.booking.com/searchresults.fr.html?ss=" + enc(place) + (a ? "&checkin=" + a : "") + (b ? "&checkout=" + b : "") + "&group_adults=2&no_rooms=1"; }
function airbnbUrl(place, a, b) { return "https://www.airbnb.fr/s/" + enc(place) + "/homes?adults=2" + (a ? "&checkin=" + a : "") + (b ? "&checkout=" + b : ""); }
function flightsUrl(from, to, a, b) { return "https://www.google.com/travel/flights?q=" + enc("Vols de " + (from || "Paris") + " à " + to + (a ? " le " + a : "") + (b ? " retour le " + b : "")); }
function rome2rioUrl(from, to) { return "https://www.rome2rio.com/fr/map/" + enc(from || "Paris") + "/" + enc(to); }
function transitUrl(from, to) { return "https://www.google.com/maps/dir/?api=1&travelmode=transit&origin=" + enc(from || "Paris") + "&destination=" + enc(to); }
/* aide à la réservation : liens déjà remplis (destination, dates, 2 voyageurs) vers les sites de recherche ; la réservation se fait sur ces sites */
function helpGroups(o) {
  const place = o.near || o.dest, a = o.start, b = o.end;
  const mois = a ? new Date(a + "T12:00:00").toLocaleDateString("fr-FR", { month: "long" }) : "octobre";
  return [
    { t: "1. Y aller", d: "Comparer les vols et les autres moyens de transport.", l: [["Vols", flightsUrl(o.from, o.dest, a, b)], ["Tous les trajets", rome2rioUrl(o.from, o.dest)]] },
    { t: "2. Dormir", d: "Hébergements pour vos dates, 2 voyageurs.", l: [["Booking.com", bookingUrl(place, a, b)], ["Airbnb", airbnbUrl(place, a, b)]] },
    { t: "3. Se déplacer sur place", d: "Voiture, transports en commun.", l: [["Louer une voiture", "https://www.google.com/search?q=" + enc("location de voiture " + o.dest)], ["Transports (carte)", mapsQ("gare station près de " + place)]] },
    { t: "4. Visiter et manger", d: "Activités, excursions et restaurants.", l: [["Activités", "https://www.getyourguide.fr/s/?q=" + enc(o.dest)], ["Avis Tripadvisor", "https://www.tripadvisor.fr/Search?q=" + enc(o.dest)], ["Restaurants (carte)", mapsQ("restaurants près de " + place)]] },
    { t: "5. Avant de partir", d: "Sécurité, météo, connexion.", l: [["Conseils aux voyageurs", "https://www.diplomatie.gouv.fr/fr/conseils-aux-voyageurs/conseils-par-pays-destination/"], ["Météo en " + mois, "https://www.google.com/search?q=" + enc("météo " + o.dest + " en " + mois)], ["eSIM", "https://www.airalo.com/"]] }
  ];
}
function tripHelpPanel() {
  const o = { ...tripSet }, box = el("section", { class: "help" });
  const near = el("input", { type: "text", placeholder: "Facultatif : un quartier, une plage, une adresse…", "aria-label": "Autour de", id: "help-near" });
  const out = el("div", { class: "help-rows" });
  const draw = () => {
    out.replaceChildren();
    if (!o.dest) { out.append(el("p", { class: "hint", text: "Renseignez d'abord la destination en haut de la page (et les dates) : les liens se remplissent tout seuls." })); return; }
    helpGroups({ ...o, near: near.value.trim() }).forEach(g => out.append(el("div", { class: "help-row" }, el("div", { class: "help-t" }, el("b", { text: g.t }), el("small", { text: g.d })), el("div", { class: "help-btns" }, ...g.l.map(([t, u]) => el("a", { class: "help-btn", href: u, target: "_blank", rel: "noopener noreferrer", text: t }))))));
  };
  near.addEventListener("input", draw);
  box.append(el("label", { class: "help-near" }, el("span", { text: "Autour de" }), near), out);
  draw();
  return box;
}

/* ---------- recommandations selon la destination ---------- */
const TRIP_DB = [
  { n: "Lisbonne et le Portugal", k: ["lisbonne", "portugal", "lisboa", "porto", "sintra", "algarve"], info: ["Monnaie : euro", "Langue : portugais (l'anglais est très courant)", "Prises : mêmes que la France", "Idéal : avril à juin et septembre à octobre"],
    voir: ["Tour et monastère de Belém", "Quartier d'Alfama et château Saint-Georges", "Sintra : palais de la Pena (journée en train)", "Miradouros au coucher du soleil", "Cascais et la côte"], faire: ["Tramway 28", "Soirée de fado dans Alfama (à réserver)", "Excursion à la plage de Guincho", "Balade en bateau sur le Tage"], manger: ["Pastéis de nata", "Morue (bacalhau) et sardines grillées", "Ginjinha, la liqueur de cerise", "Poulpe grillé"], astuces: ["Ville vallonnée : chaussures confortables", "Réservez le fado et les restaurants du week-end à l'avance"] },
  { n: "Rome et l'Italie", k: ["rome", "italie", "roma", "italia", "milan", "naples"], info: ["Monnaie : euro", "Langue : italien", "Prises : type C/F, comme la France", "Idéal : avril à juin et septembre à octobre"],
    voir: ["Colisée, Forum et Palatin", "Vatican : basilique Saint-Pierre et musées", "Fontaine de Trevi et place d'Espagne", "Panthéon et place Navone", "Trastevere le soir"], faire: ["Réserver à l'avance les billets du Colisée et des musées du Vatican", "Cours de cuisine (pâtes fraîches)", "Balade à vélo sur la Via Appia"], manger: ["Carbonara, cacio e pepe, amatriciana", "Pizza al taglio", "Gelato", "Supplì"], astuces: ["Épaules et genoux couverts pour entrer dans les églises", "Évitez les restaurants juste devant les monuments"] },
  { n: "Toscane", k: ["toscane", "florence", "firenze", "sienne", "pise", "chianti"], info: ["Monnaie : euro", "Langue : italien", "Idéal : mai à juin et septembre à octobre"],
    voir: ["Florence : Duomo, Offices, Ponte Vecchio", "Sienne et la place du Campo", "San Gimignano et ses tours", "Val d'Orcia : cyprès et collines", "Pise"], faire: ["Dégustation de vins dans le Chianti", "Séjour en agriturismo (ferme-auberge)", "Coucher de soleil sur la place Michel-Ange"], manger: ["Bistecca alla fiorentina", "Ribollita", "Pecorino de Pienza", "Vin Chianti et Brunello"], astuces: ["Louez une voiture pour la campagne", "Réservez les Offices à l'avance"] },
  { n: "Venise", k: ["venise", "venezia"], info: ["Monnaie : euro", "Langue : italien", "Idéal : avril-mai et septembre-octobre"],
    voir: ["Place Saint-Marc et basilique", "Palais des Doges", "Pont du Rialto", "Îles de Murano et Burano", "Grand Canal"], faire: ["Tour en gondole", "Vaporetto sur le Grand Canal", "Se perdre dans les ruelles tôt le matin"], manger: ["Cicchetti (tapas vénitiens)", "Risotto aux fruits de mer", "Spritz"], astuces: ["Logez dans un quartier calme (Cannaregio, Dorsoduro)", "Prévoyez des chaussures étanches en cas d'acqua alta"] },
  { n: "Côte amalfitaine", k: ["amalfi", "positano", "capri", "sorrente", "ravello"], info: ["Monnaie : euro", "Langue : italien", "Idéal : mai-juin et septembre"],
    voir: ["Positano", "Amalfi et sa cathédrale", "Ravello : villa Rufolo et villa Cimbrone", "Capri : grotte d'Azur"], faire: ["Sentier des Dieux", "Excursion en bateau", "Pompéi (depuis Sorrente)"], manger: ["Citrons de la côte, limoncello", "Spaghetti aux palourdes", "Delizia al limone"], astuces: ["Routes étroites et embouteillées : préférez le bateau et le bus", "Réservez très tôt l'hébergement"] },
  { n: "Santorin et la Grèce", k: ["santorin", "grece", "mykonos", "athenes", "cyclades", "crete"], info: ["Monnaie : euro", "Langue : grec (anglais très courant)", "Idéal : mai à juin et septembre à octobre"],
    voir: ["Oia et son coucher de soleil", "Fira et le sentier vers Imerovigli", "Site d'Akrotiri", "Plages rouge et noire"], faire: ["Croisière en catamaran avec baignade", "Dégustation dans un domaine viticole", "Randonnée de Fira à Oia"], manger: ["Salade grecque, tomates cerises de Santorin", "Fava, souvlaki", "Vin Assyrtiko"], astuces: ["Haute saison très fréquentée : réservez tôt", "Prenez un hébergement avec vue caldeira côté ouest"] },
  { n: "Maldives", k: ["maldives"], info: ["Monnaie : rufiyaa (dollars largement acceptés dans les resorts)", "Langue : divehi (anglais dans les resorts)", "Idéal : novembre à avril (saison sèche)"],
    voir: ["Atolls et lagons", "Requins-baleines et raies manta (selon l'atoll et la saison)", "Île de Malé"], faire: ["Snorkeling et plongée", "Dîner les pieds dans le sable", "Excursion au coucher du soleil avec dauphins"], manger: ["Poisson frais et thon", "Garudhiya (bouillon de poisson)", "Mas huni (petit-déjeuner local)"], astuces: ["Hébergement sur l'île-hôtel = budget élevé : comparez les formules tout inclus", "Îles habitées (guesthouses) : option plus économique mais règles locales plus strictes"] },
  { n: "Bali", k: ["bali", "ubud", "indonesie", "seminyak", "uluwatu"], info: ["Monnaie : roupie indonésienne", "Langue : indonésien (anglais courant)", "Idéal : avril à octobre (saison sèche)", "Prises : type C/F"],
    voir: ["Ubud : rizières de Tegallalang, Monkey Forest", "Temples : Tanah Lot, Uluwatu, Besakih", "Nusa Penida et ses falaises", "Cascades du nord de l'île"], faire: ["Lever de soleil au mont Batur", "Cours de cuisine balinaise", "Massage et spa", "Surf à Uluwatu"], manger: ["Nasi goreng, mie goreng", "Babi guling", "Fruits tropicaux, jus frais"], astuces: ["Circulez avec un chauffeur privé (économique)", "Couvrez-vous les épaules et jambes dans les temples"] },
  { n: "Japon", k: ["japon", "tokyo", "kyoto", "osaka", "nara", "hiroshima", "hokkaido"], info: ["Monnaie : yen", "Langue : japonais", "Prises : type A (adaptateur nécessaire)", "Idéal : mars-avril (cerisiers) et octobre-novembre (érables)"],
    voir: ["Tokyo : Shibuya, Asakusa, Shinjuku", "Kyoto : Fushimi Inari, Kinkaku-ji, Arashiyama", "Nara et ses daims", "Mont Fuji et lac Kawaguchi", "Hiroshima et Miyajima"], faire: ["Nuit dans un ryokan avec onsen", "Cérémonie du thé", "Train à grande vitesse Shinkansen", "Marché de Tsukiji / Toyosu"], manger: ["Sushi et sashimi", "Ramen, udon, soba", "Okonomiyaki (Osaka)", "Wagyu"], astuces: ["Pas de pourboire", "Espèces utiles : tout n'accepte pas la carte", "Silence dans les transports, ne pas manger en marchant"] },
  { n: "Islande", k: ["islande", "reykjavik"], info: ["Monnaie : couronne islandaise", "Langue : islandais (anglais courant)", "Aurores boréales : septembre à mars ; soleil de minuit : juin-juillet"],
    voir: ["Cercle d'or : Geysir, Gullfoss, Thingvellir", "Côte sud : Skógafoss, Seljalandsfoss, plage de sable noir de Reynisfjara", "Jökulsárlón (lagune glaciaire)", "Péninsule de Snæfellsnes"], faire: ["Lagon bleu ou bains géothermiques (réserver)", "Chasse aux aurores boréales", "Randonnée sur glacier avec guide", "Observation des baleines"], manger: ["Soupe d'agneau", "Skyr", "Poisson frais", "Hot-dog islandais"], astuces: ["Météo très changeante : vêtements en couches", "Location de voiture recommandée, surveillez les alertes routières"] },
  { n: "Marrakech et le Maroc", k: ["marrakech", "maroc", "essaouira", "agadir", "fes", "casablanca"], info: ["Monnaie : dirham (change local)", "Langue : arabe et français très courant", "Idéal : mars à mai et octobre à novembre"],
    voir: ["Médina et place Jemaa el-Fna", "Jardin Majorelle", "Palais de la Bahia", "Souks", "Désert d'Agafay"], faire: ["Nuit en riad", "Hammam et massage", "Excursion dans l'Atlas", "Dîner dans le désert"], manger: ["Tajine, couscous", "Pastilla", "Thé à la menthe"], astuces: ["Marchandez dans les souks", "Prévoyez des espèces en petites coupures"] },
  { n: "Madère", k: ["madere", "funchal"], info: ["Monnaie : euro", "Langue : portugais", "Idéal : toute l'année, climat doux"],
    voir: ["Funchal et son marché", "Pico do Arieiro et Pico Ruivo", "Cabo Girão", "Porto Moniz et ses piscines naturelles"], faire: ["Randonnée le long des levadas", "Téléphérique du Monte", "Observation des cétacés"], manger: ["Espetada (brochette de bœuf)", "Poisson-sabre noir", "Bolo do caco", "Vin de Madère et poncha"], astuces: ["Louez une voiture, routes en montagne", "Emportez des chaussures de marche"] },
  { n: "Corse", k: ["corse", "bonifacio", "ajaccio", "calvi", "porto-vecchio"], info: ["Monnaie : euro", "Langue : français", "Idéal : mai à juin et septembre"],
    voir: ["Bonifacio et ses falaises", "Calanques de Piana", "Îles Lavezzi", "Désert des Agriates", "Vieille ville de Calvi"], faire: ["Randonnées (sentier de Cap Corse, GR20 en partie)", "Plages de Palombaggia et Santa Giulia", "Sortie en bateau"], manger: ["Charcuterie corse", "Brocciu", "Fiadone", "Vins de l'île"], astuces: ["Louez une voiture, les distances sont longues", "Réservez les logements tôt en été"] },
  { n: "Croatie", k: ["croatie", "dubrovnik", "split", "hvar", "zagreb"], info: ["Monnaie : euro", "Langue : croate", "Idéal : mai-juin et septembre"],
    voir: ["Remparts de Dubrovnik", "Palais de Dioclétien à Split", "Parc des lacs de Plitvice", "Île de Hvar"], faire: ["Navigation entre les îles", "Kayak à Dubrovnik", "Excursion à Mostar ou Kotor"], manger: ["Poissons grillés", "Peka", "Cevapi", "Vins dalmates"], astuces: ["Évitez juillet-août (affluence et chaleur)", "Réservez les ferries à l'avance"] },
  { n: "Thaïlande", k: ["thailande", "bangkok", "phuket", "krabi", "chiang mai", "koh samui"], info: ["Monnaie : baht", "Langue : thaï", "Idéal : novembre à février (saison sèche)", "Prises : types A/B/C"],
    voir: ["Bangkok : Grand Palais, Wat Pho", "Chiang Mai et ses temples", "Îles Phi Phi, Krabi, Koh Samui", "Baie de Phang Nga"], faire: ["Massage thaï", "Cours de cuisine", "Sanctuaire d'éléphants éthique", "Plongée et snorkeling"], manger: ["Pad thaï", "Tom yum, tom kha", "Curry vert", "Mangue et riz gluant"], astuces: ["Épaules et genoux couverts dans les temples", "Choisissez des sanctuaires d'éléphants éthiques (sans équitation)"] },
  { n: "Mexique", k: ["mexique", "cancun", "tulum", "playa del carmen", "riviera maya", "oaxaca"], info: ["Monnaie : peso mexicain", "Langue : espagnol", "Idéal : novembre à avril"],
    voir: ["Chichén Itzá et Tulum", "Cenotes du Yucatán", "Isla Mujeres et Holbox", "Mexico et Oaxaca"], faire: ["Nage avec les tortues", "Baignade dans les cenotes", "Excursion à Coba"], manger: ["Tacos al pastor, ceviche", "Cochinita pibil", "Guacamole", "Mezcal et margarita"], astuces: ["Écran total, protection solaire sans produit polluant dans les cenotes", "Vérifiez la saison des sargasses sur les plages"] },
  { n: "New York", k: ["new york", "new-york", "nyc", "etats-unis", "usa", "manhattan"], info: ["Monnaie : dollar américain", "Langue : anglais", "Prises : type A/B (adaptateur nécessaire)", "Formalité ESTA à faire avant le départ (site officiel)", "Pourboire d'environ 18 à 20 % au restaurant"],
    voir: ["Central Park", "Statue de la Liberté et Ellis Island", "Brooklyn Bridge", "Top of the Rock / Empire State", "High Line"], faire: ["Comédie musicale à Broadway", "Balade à Brooklyn", "Concert de jazz", "Ferry Staten Island"], manger: ["Pizza au slice", "Bagel et saumon fumé", "Cheesecake", "Brunch"], astuces: ["Achetez le pass de transport (OMNY / MetroCard)", "Réservez les restaurants et spectacles à l'avance"] },
  { n: "Seychelles", k: ["seychelles", "mahe", "praslin", "la digue"], info: ["Monnaie : roupie seychelloise (euro accepté dans certains lieux)", "Langue : créole, français, anglais", "Idéal : avril-mai et octobre-novembre"],
    voir: ["Anse Source d'Argent (La Digue)", "Vallée de Mai (Praslin)", "Anse Lazio", "Réserve naturelle de Curieuse"], faire: ["Excursion île à île", "Snorkeling", "Randonnée vers les belvédères"], manger: ["Poisson grillé à la créole", "Curry de poulpe", "Salade de palmiste"], astuces: ["Combinez Mahé, Praslin et La Digue en ferry", "Réservez les ferries à l'avance"] },
  { n: "Île Maurice", k: ["maurice", "ile maurice", "mauritius"], info: ["Monnaie : roupie mauricienne", "Langue : créole, français, anglais", "Idéal : mai à décembre"],
    voir: ["Le Morne et sa montagne", "Terre des sept couleurs de Chamarel", "Jardin de Pamplemousses", "Île aux Cerfs"], faire: ["Catamaran dans le lagon", "Nage avec les dauphins (responsable)", "Marché de Port-Louis"], manger: ["Dholl puri", "Gâteaux piments", "Rhum local", "Poisson grillé"], astuces: ["Louez une voiture pour sortir des hôtels", "Évitez la période cyclonique (janvier-mars)"] },
  { n: "Barcelone et l'Espagne", k: ["barcelone", "espagne", "madrid", "seville", "majorque", "andalousie", "valence"], info: ["Monnaie : euro", "Langue : espagnol, catalan à Barcelone", "Idéal : avril à juin et septembre à octobre"],
    voir: ["Sagrada Família (à réserver)", "Parc Güell et Casa Batlló", "Quartier gothique et marché de la Boqueria", "Alhambra de Grenade", "Alcazar de Séville"], faire: ["Tapas et balade nocturne", "Spectacle de flamenco", "Plage de la Barceloneta"], manger: ["Tapas, jamón ibérico", "Paella", "Churros chocolat", "Sangria, vermouth"], astuces: ["Les horaires décalés : dîner vers 21h-22h", "Réservez les monuments en ligne"] },
  { n: "Écosse", k: ["ecosse", "edimbourg", "highlands", "skye", "glasgow"], info: ["Monnaie : livre sterling", "Langue : anglais", "Idéal : mai à septembre"],
    voir: ["Édimbourg : château et Royal Mile", "Île de Skye", "Loch Ness et Glencoe", "Pont de Glenfinnan"], faire: ["Dégustation dans une distillerie de whisky", "Road trip dans les Highlands", "Randonnée à Arthur's Seat"], manger: ["Haggis", "Saumon fumé", "Cullen skink", "Whisky"], astuces: ["Conduite à gauche : prévoyez le temps d'adaptation", "Météo changeante : imperméable indispensable"] }
];
const nz2 = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const tripEntry = dest => { const d = " " + nz2(dest) + " "; return TRIP_DB.find(e => e.k.some(k => d.includes(" " + nz2(k) + " "))) || null; };
function tripRecoPanel(all) {
  const dest = tripSet.dest, box = el("section", { class: "reco" });
  if (!dest) { box.append(el("p", { class: "hint", text: "Renseignez d'abord la destination en haut de la page : les recommandations s'adaptent." })); return box; }
  const e = tripEntry(dest), have = new Set(all.filter(r => r.kind === "Idée").map(r => nz2(r.title)));
  box.append(el("h3", { class: "reco-title", text: "À découvrir : " + (e ? e.n : dest) }));
  // présentation en direct (Wikivoyage, repli sur Wikipédia)
  const live = el("div", { class: "card reco-live" }, el("p", { class: "hint", text: "Chargement de la présentation…" }));
  box.append(live);
  (async () => {
    const get = async (host, t) => { const r = await fetch("https://" + host + "/api/rest_v1/page/summary/" + enc(t.replace(/ /g, "_")) + "?redirect=true"); if (!r.ok) throw new Error(r.status); return r.json(); };
    let j = null, src = "Wikivoyage", site = "fr.wikivoyage.org";
    try { j = await get("fr.wikivoyage.org", dest); } catch { try { j = await get("fr.wikipedia.org", dest); src = "Wikipédia"; site = "fr.wikipedia.org"; } catch {} }
    live.replaceChildren();
    if (!j || !j.extract) { live.append(el("p", { class: "hint", text: "Présentation indisponible pour le moment. Les liens ci-dessous ouvrent des guides complets." })); }
    else live.append(...(j.thumbnail && j.thumbnail.source ? [el("img", { src: j.thumbnail.source, alt: "", loading: "lazy" })] : []), el("div", {}, el("p", { class: "reco-extract", text: j.extract }), el("p", { class: "hint", text: "Source : " + src + " (licence CC BY-SA). " }, el("a", { href: (j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page) || "https://" + site + "/wiki/" + enc(dest), target: "_blank", rel: "noopener noreferrer", text: "Lire le guide complet ↗" }))));
  })();
  const addIdea = async (t, btn) => { btn.disabled = true; try { await orgStore.insert("org_trip", { kind: "Idée", title: t, place: dest, done: false }); showToast("Ajouté aux idées"); btn.textContent = "✓"; have.add(nz2(t)); } catch (err) { showToast(orgErr(err)); btn.disabled = false; } };
  const section = (title, items, icon0) => { if (!items || !items.length) return; box.append(el("div", { class: "reco-sec" }, el("h4", { text: title }), el("div", { class: "reco-items" }, ...items.map(t => { const b = el("button", { type: "button", class: "reco-add", title: "Ajouter à vos idées de voyage", "aria-label": "Ajouter « " + t + " » aux idées", text: have.has(nz2(t)) ? "✓" : "+", onclick: () => addIdea(t, b) }); b.disabled = have.has(nz2(t)); return el("div", { class: "reco-item" }, b, el("span", { text: t }), el("a", { href: mapsQ(t + " " + dest), target: "_blank", rel: "noopener noreferrer", class: "reco-map", title: "Voir sur la carte", "aria-label": "Voir " + t + " sur la carte", text: "↗" })); })))); };
  if (e) {
    box.append(el("div", { class: "reco-info" }, ...e.info.map(t => el("span", { class: "reco-chip", text: t }))));
    section("À voir", e.voir); section("À faire", e.faire); section("À goûter", e.manger);
    if (e.astuces) box.append(el("div", { class: "reco-sec" }, el("h4", { text: "Bon à savoir" }), el("ul", { class: "reco-tips" }, ...e.astuces.map(t => el("li", { text: t })))));
    box.append(el("p", { class: "hint", text: "Repères généraux : vérifiez les formalités d'entrée, les prix et les horaires sur les sites officiels avant de partir." }));
  } else {
    box.append(el("p", { class: "hint", text: "Pas encore de fiche détaillée pour cette destination. Voici des guides pour la découvrir :" }), el("div", { class: "help-l" }, ...[["Guide Wikivoyage", "https://fr.wikivoyage.org/wiki/" + enc(dest.replace(/ /g, "_"))], ["Tripadvisor : à voir", "https://www.tripadvisor.fr/Search?q=" + enc(dest)], ["GetYourGuide", "https://www.getyourguide.fr/s/?q=" + enc(dest)], ["Lonely Planet", "https://www.lonelyplanet.fr/search?q=" + enc(dest)], ["Que faire (carte)", mapsQ("choses à faire à " + dest)]].map(([t, u]) => el("a", { class: "btn small", href: u, target: "_blank", rel: "noopener noreferrer", text: "↗ " + t }))));
  }
  box.append(el("div", { class: "reco-sec" }, el("h4", { text: "Pour un voyage de noces" }), el("ul", { class: "reco-tips" }, ...["Prévenez l'hôtel que c'est votre voyage de noces : surclassement ou petite attention possibles", "Réservez à l'avance les restaurants et activités romantiques en haute saison", "Laissez quelques jours sans programme pour profiter l'un de l'autre", "Gardez une assurance voyage et des copies numériques de vos papiers"].map(t => el("li", { text: t })))));
  return box;
}
/* aide contextuelle dans les fiches et la chronologie */
function helpFor(r) {
  const set = tripSet, place = r.place || set.dest || "", a = r.date || set.start, b = r.end_date || set.end, L = [];
  if (!place && r.kind !== "Vol") return [];
  if (r.kind === "Hébergement") L.push(["Booking.com", bookingUrl(place, r.date || set.start, r.end_date || set.end)], ["Airbnb", airbnbUrl(place, r.date || set.start, r.end_date || set.end)], ["Hôtels à proximité", mapsQ("hôtels près de " + place)]);
  else if (r.kind === "Vol") L.push(["Google Flights", flightsUrl(set.from, r.place || set.dest, r.date || set.start, r.end_date || set.end)], ["Skyscanner", "https://www.skyscanner.fr/"]);
  else if (r.kind === "Train / bus") L.push(["Rome2Rio", rome2rioUrl(set.from, place)], ["Trainline", "https://www.thetrainline.com/fr"], ["FlixBus", "https://www.flixbus.fr/"]);
  else if (r.kind === "Location de voiture") L.push(["Rechercher une location", "https://www.google.com/search?q=" + enc("location de voiture " + place)], ["Rentalcars", "https://www.rentalcars.com/fr/"]);
  else if (r.kind === "Activité") L.push(["GetYourGuide", "https://www.getyourguide.fr/s/?q=" + enc(place)], ["Tripadvisor", "https://www.tripadvisor.fr/Search?q=" + enc(r.title || place)]);
  else if (r.kind === "Restaurant") L.push(["Restaurants à proximité", mapsQ("restaurants près de " + place)], ["TheFork", "https://www.thefork.fr/"]);
  else if (r.kind === "Étape") L.push(["Hôtels autour", mapsQ("hôtels près de " + place)], ["Restaurants autour", mapsQ("restaurants près de " + place)], ["Itinéraire", transitUrl("", place)]);
  return L;
}
const helpRow = r => { const L = helpFor(r); return L.length ? el("div", { class: "help-row" }, el("span", { text: "Chercher :" }), ...L.map(([t, u]) => el("a", { href: u, target: "_blank", rel: "noopener noreferrer", text: t + " ↗" }))) : ""; };
const tripHeaderStart = async () => { try { return ((await store.getSetting("trip_start")) || "").trim(); } catch { return ""; } };
const TRIP_COL = { "Vol": "#4a78a8", "Train / bus": "#6f8fa8", "Hébergement": "#5a7a2a", "Location de voiture": "#8a8a70", "Activité": "#c58a4a", "Restaurant": "#a3392a", "Assurance": "#7d6a9a", "Autre réservation": "#8d8d80", "Étape": "#c0605a" };
/* Carte du road trip : étapes géocodées (OpenStreetMap / Nominatim), reliées dans l'ordre des dates (Leaflet chargé à la demande) */
const geoCache = (() => { try { return JSON.parse(localStorage.getItem("mariage:geo") || "{}"); } catch { return {}; } })();
async function geocode(q) {
  const k = norm(q); if (k in geoCache) return geoCache[k];
  try { const r = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + encodeURIComponent(q), { headers: { "Accept-Language": "fr" } }); const j = await r.json(); geoCache[k] = j[0] ? [Number(j[0].lat), Number(j[0].lon)] : null; try { localStorage.setItem("mariage:geo", JSON.stringify(geoCache)); } catch {} return geoCache[k]; } catch { return null; }
}
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  return new Promise((res, rej) => {
    const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"; document.head.append(css);
    const sc = document.createElement("script"); sc.src = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"; sc.onload = () => res(window.L); sc.onerror = () => rej(new Error("leaflet")); document.head.append(sc);
  });
}
function tripMapPanel(all) {
  const box = el("section", { class: "tmap" });
  const steps = []; const seen = new Set();
  const push = (label, place, date) => { const q = String(place || "").trim(); if (!q) return; const k = norm(q) + "|" + (date || ""); if (seen.has(k)) return; seen.add(k); steps.push({ label, q, date }); };
  if (tripSet.from) push("Départ", tripSet.from, "");
  all.filter(r => r.place && (TRIP_BOOK.includes(r.kind) || r.kind === "Étape")).sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")) || String(a.time || "").localeCompare(String(b.time || ""))).forEach(r => push(r.title, r.place, r.date));
  if (tripSet.dest && !steps.some(x => norm(x.q) === norm(tripSet.dest))) push("Destination", tripSet.dest, tripSet.start);
  if (!steps.length) { box.append(el("p", { class: "empty", text: "Renseignez la destination et ajoutez des étapes avec un lieu : le road trip s'affichera ici sur la carte." })); return box; }
  const mapEl = el("div", { class: "tmap-map" }, el("p", { class: "hint", text: "Chargement de la carte…" })), list = el("ol", { class: "tmap-list" });
  steps.forEach((x, i) => list.append(el("li", {}, el("span", { class: "tmap-n", text: String(i + 1) }), el("div", {}, el("b", { text: x.q }), el("small", { text: [x.date ? frDate(x.date) : "", x.label !== x.q ? x.label : ""].filter(Boolean).join(" · ") })))));
  const route = "https://www.google.com/maps/dir/" + steps.map(x => encodeURIComponent(x.q)).join("/");
  box.append(el("div", { class: "tmap-grid" }, mapEl, el("div", { class: "tmap-side" }, list, el("a", { class: "btn small solid", href: route, target: "_blank", rel: "noopener noreferrer", text: "Ouvrir l'itinéraire dans Google Maps" }))));
  (async () => {
    try {
      const L = await loadLeaflet(), pts = [];
      for (const x of steps) { const c = await geocode(x.q); if (c) pts.push({ ...x, c }); if (!(norm(x.q) in geoCacheDone)) { geoCacheDone[norm(x.q)] = 1; await new Promise(r => setTimeout(r, 120)); } }
      if (!mapEl.isConnected) return; mapEl.replaceChildren();
      if (!pts.length) { mapEl.append(el("p", { class: "hint", text: "Lieux introuvables sur la carte : précisez les noms (ville, pays)." })); return; }
      const map = L.map(mapEl, { scrollWheelZoom: false }); L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap" }).addTo(map);
      pts.forEach((p, i) => L.marker(p.c, { icon: L.divIcon({ className: "tmap-pin", html: "<span>" + (steps.indexOf(steps.find(s2 => s2.q === p.q)) + 1) + "</span>", iconSize: [30, 30] }) }).addTo(map).bindPopup("<b>" + p.q.replace(/</g, "&lt;") + "</b>"));
      if (pts.length > 1) L.polyline(pts.map(p => p.c), { color: "#b5586e", weight: 4, dashArray: "8 8" }).addTo(map);
      map.fitBounds(pts.map(p => p.c), { padding: [30, 30], maxZoom: 9 });
    } catch { if (mapEl.isConnected) mapEl.replaceChildren(el("p", { class: "hint", text: "Carte indisponible hors connexion. Utilisez le bouton Google Maps." })); }
  })();
  return box;
}
const geoCacheDone = {};
function tripChrono(all, start) {
  const ev = [];
  all.forEach(r => {
    if (TRIP_BOOK.includes(r.kind)) {
      const multi = r.end_date && r.date && r.end_date !== r.date;
      ev.push({ date: r.date || "", time: r.time || "", kind: r.kind, title: r.title, place: r.place, price: r.price, paid: r.paid, link: r.link, ref: r.ref, notes: r.notes, view: "trip_book", end: multi ? r.end_date : "" });
      if (multi) ev.push({ date: r.end_date, time: "99", kind: r.kind, title: r.title, link: r.link, view: "trip_book", fin: true });
    } else if (r.kind === "Étape") ev.push({ date: r.date || "", time: r.time || "", kind: "Étape", title: r.title, place: r.place, price: r.price, link: r.link, notes: r.notes, view: "trip_days" });
  });
  const box = el("section", { class: "chrono" });
  if (!ev.length) { box.append(el("p", { class: "empty", text: "Rien à afficher pour l'instant. Ajoutez vos réservations (vols, hôtels…) et les étapes de l'itinéraire : elles s'organisent ici, jour par jour." })); return box; }
  const days = {}; ev.forEach(e => (days[e.date || ""] = days[e.date || ""] || []).push(e));
  const order = Object.keys(days).sort((a, b) => (a || "9999").localeCompare(b || "9999"));
  const host = h => { try { return new URL(h).hostname.replace(/^www\./, ""); } catch { return "lien"; } };
  order.forEach(d => {
    const list = days[d].sort((a, b) => (a.time || "00").localeCompare(b.time || "00") || (a.fin ? 1 : 0) - (b.fin ? 1 : 0) || String(a.title).localeCompare(String(b.title), "fr"));
    const dt = d ? new Date(d + "T12:00:00") : null, n = d && start ? daysBetween(start, d) + 1 : null;
    const dayCost = list.filter(e => !e.fin).reduce((a, e) => a + (Number(e.price) || 0), 0);
    const left = el("div", { class: "cd-date" }, dt ? el("b", { text: String(dt.getDate()) }) : el("b", { text: "?" }), el("span", { text: dt ? dt.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "") : "sans date" }), dt ? el("small", { text: dt.toLocaleDateString("fr-FR", { weekday: "long" }) }) : "", n != null && n >= 1 ? el("em", { text: "Jour " + n }) : n != null ? el("em", { text: "J" + n }) : "");
    const ol = el("ol", { class: "cd-items" });
    list.forEach(e => {
      const meta = [e.fin ? "Fin du séjour" : e.kind, e.end ? "jusqu'au " + new Date(e.end + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "", e.place].filter(Boolean).join(" · ");
      ol.append(el("li", { class: "ci" + (e.fin ? " fin" : ""), style: "--c:" + (TRIP_COL[e.kind] || "#8d8d80") },
        el("div", { class: "ci-top" }, e.time && e.time !== "99" ? el("span", { class: "ci-time", text: String(e.time).slice(0, 5).replace(":", "h") }) : "", el("b", { text: (e.fin ? "Fin : " : "") + e.title }), el("span", { class: "ci-kind", text: e.kind }),
          e.price && !e.fin ? el("span", { class: "ci-price", text: eur2(e.price) + (e.paid && e.paid >= e.price - 0.005 ? " · payé" : "") }) : ""),
        el("div", { class: "ci-meta" }, meta, e.ref ? el("span", { class: "ci-ref", text: " · N° " + e.ref }) : ""),
        e.notes ? el("div", { class: "ci-note", text: e.notes }) : "",
        el("div", { class: "ci-act" }, isUrl(e.link) ? el("a", { class: "btn small", href: e.link, target: "_blank", rel: "noopener noreferrer", title: e.link, text: "↗ " + host(e.link) }) : "", el("button", { type: "button", class: "ci-edit", text: "Modifier", onclick: () => renderOrg(e.view) }), ...(e.kind === "Étape" && e.place ? [el("a", { class: "ci-edit", href: mapsQ("hôtels près de " + e.place), target: "_blank", rel: "noopener noreferrer", text: "Hôtels autour ↗" }), el("a", { class: "ci-edit", href: mapsQ("restaurants près de " + e.place), target: "_blank", rel: "noopener noreferrer", text: "Restos autour ↗" })] : []))));
    });
    box.append(el("div", { class: "cd" }, left, el("div", { class: "cd-body" }, ol, dayCost ? el("div", { class: "cd-cost", text: "Total du jour : " + eur2(dayCost) }) : "")));
  });
  return box;
}
const TRIP_TPL = [["Document", "Passeports ou cartes d'identité valides (6 mois après le retour)"], ["Document", "Visa ou autorisation de voyage (selon la destination)"], ["Document", "Assurance voyage et rapatriement"], ["Document", "Carte européenne d'assurance maladie / attestation"], ["Document", "Permis de conduire (international si besoin)"], ["Document", "Copies numériques de tous les documents"],
  ["À faire", "Réserver les vols"], ["À faire", "Réserver les hébergements"], ["À faire", "Réserver la voiture / les transports sur place"], ["À faire", "Poser les congés"], ["À faire", "Prévenir la banque et vérifier les frais à l'étranger"], ["À faire", "Vaccins et traitements à prévoir"], ["À faire", "Garde des animaux, plantes, courrier"], ["À faire", "Changer de l'argent / prendre de la monnaie"], ["À faire", "Forfait téléphone ou eSIM"], ["À faire", "Faire le plein de chargeurs et batteries externes"],
  ["Valise", "Adaptateurs de prises"], ["Valise", "Trousse à pharmacie et médicaments"], ["Valise", "Maillots, crème solaire, lunettes de soleil"], ["Valise", "Tenues pour les soirées"], ["Valise", "Chaussures de marche"], ["Valise", "Appareil photo et chargeurs"]];
const AFTER_TPL = [
  ["Papiers d'identité", "Récupérer le livret de famille remis par la mairie", "https://www.service-public.fr/particuliers/vosdroits/F930"],
  ["Papiers d'identité", "Demander des copies intégrales de l'acte de mariage (mairie)", "https://mdel.mon.service-public.fr/acte-etat-civil.html"],
  ["Papiers d'identité", "Carte d'identité : ajouter le nom d'usage si vous le souhaitez", "https://www.service-public.fr/particuliers/vosdroits/R19902"],
  ["Papiers d'identité", "Passeport : ajouter le nom d'usage si vous le souhaitez", "https://www.service-public.fr/particuliers/vosdroits/R19902"],
  ["Papiers d'identité", "Permis de conduire et carte grise : mettre à jour si besoin", "https://www.service-public.fr/particuliers/vosdroits/R19902"],
  ["Impôts et argent", "Signaler le mariage aux impôts (changement de situation familiale)", "https://www.impots.gouv.fr/particulier/jai-change-de-situation-de-famille-mariage-pacs-naissance"],
  ["Impôts et argent", "Choisir déclaration commune ou séparée pour l'année du mariage", "https://www.impots.gouv.fr/particulier/declarer-lannee-du-mariage"],
  ["Impôts et argent", "Vérifier le taux de prélèvement à la source", "https://www.impots.gouv.fr/particulier/je-me-marie-je-me-pacse"],
  ["Impôts et argent", "Informer la banque (nom d'usage, situation) et voir pour un compte joint", ""],
  ["Impôts et argent", "Mettre à jour les bénéficiaires de l'assurance-vie", ""],
  ["Santé et social", "Mettre à jour la carte Vitale et informer la CPAM (nom d'usage)", "https://www.ameli.fr/assure/adresses-et-contacts/un-changement-de-situation/declarer-un-changement-de-nom-d-usage-en-cas-de-mariage-divorce"],
  ["Santé et social", "Mutuelle : ajouter le conjoint ou mettre à jour les bénéficiaires", ""],
  ["Santé et social", "Informer la CAF du changement de situation", "https://www.caf.fr/allocataires/aides-et-demarches/ma-situation/vie-personnelle/je-vis-maintenant-en-couple"],
  ["Travail", "Informer l'employeur (situation familiale, mutuelle et prévoyance d'entreprise)", ""],
  ["Travail", "Mettre à jour France Travail et les caisses de retraite si besoin", ""],
  ["Assurances", "Assurance habitation : ajouter le conjoint", ""],
  ["Assurances", "Assurance auto : conducteurs désignés et nom d'usage", ""],
  ["Assurances", "Vérifier la protection juridique et la responsabilité civile", ""],
  ["Logement et contrats", "Bail, électricité, gaz, eau : ajouter le conjoint ou mettre à jour le nom", ""],
  ["Logement et contrats", "Internet, téléphone, transports, abonnements : mettre à jour le nom", ""],
  ["Logement et contrats", "Changement d'adresse si déménagement (poste, mairie, organismes)", "https://www.service-public.fr/particuliers/vosdroits/services-en-ligne-et-formulaires"],
  ["Souvenirs et remerciements", "Envoyer les remerciements aux invités", ""],
  ["Souvenirs et remerciements", "Récupérer les photos et vidéos du photographe et du vidéaste", ""],
  ["Souvenirs et remerciements", "Choisir et commander l'album photo", ""],
  ["Souvenirs et remerciements", "Faire nettoyer et conserver la robe et le costume", ""],
  ["Souvenirs et remerciements", "Partager l'album avec les invités (onglet Photos du site)", ""],
  ["Organisation", "Régler les soldes restants des prestataires", ""],
  ["Organisation", "Rendre le matériel loué (décoration, tenues, matériel)", ""],
  ["Organisation", "Revendre la décoration et la papeterie (onglet Décoration et papeterie)", ""],
  ["Organisation", "Laisser un avis aux prestataires", ""],
  ["Organisation", "Archiver les documents du mariage (contrats, factures, acte)", ""]];
const AFTER_STYLE = { j1: "#8a5a2b", m1: "#a8741a", m3: "#5c7a3a", an: "#3f6f78", tard: "#6d5a7a" };
function afterPhaseHead(k, rows) {
  const ph = AFTER_PHASES.find(x => x.k === k), inP = rows.filter(r => afterPhase(r) === k), done = inP.filter(r => r.done).length, cost = inP.reduce((a, r) => a + (Number(r.cost) || 0), 0);
  const until = ph.d ? new Date(new Date(WEDDING_ISO + "T12:00:00").getTime() + ph.d * 864e5).toISOString().slice(0, 10) : "";
  const left = ph.d ? daysBetween(todayISO(), until) : null;
  const when = !ph.d ? "à votre rythme" : left > 0 ? "d'ici le " + frDate(until) + " · dans " + left + " j" : "avant le " + frDate(until);
  const pct = inP.length ? Math.round(done * 100 / inP.length) : 0;
  return el("div", { class: "af-phase", style: "--c:" + AFTER_STYLE[k] },
    el("div", { class: "af-dot" }), el("div", { class: "af-ph-main" }, el("h3", { text: ph.l }), el("span", { class: "af-when", text: when })),
    el("div", { class: "af-ph-side" }, el("span", { text: done + " / " + inP.length + " faites" + (cost ? " · " + eur2(cost) : "") }), el("span", { class: "af-bar" }, el("i", { style: "width:" + pct + "%" }))));
}
/* Dans la fiche : contact cliquable, lien, pièces jointes (stockage privé « prive », réservé aux mariés) */
const afterEdit = new Set();
/* Affichage « lecture » d'une démarche : les infos s'affichent directement, le formulaire n'apparaît qu'avec le crayon */
function afterView(r) {
  const box = el("div", { class: "af-view" }), ph = AFTER_PHASES.find(x => x.k === afterPhase(r));
  const tags = el("div", { class: "af-tags" }, el("span", { class: "af-tag", text: ph.l }), r.cat ? el("span", { class: "af-tag", text: r.cat }) : "", r.who ? el("span", { class: "af-tag", text: r.who }) : "", r.due ? el("span", { class: "af-tag", text: "pour le " + frDate(r.due) }) : "", r.ref ? el("span", { class: "af-tag", text: "dossier " + r.ref }) : "");
  box.append(tags);
  const lines = t => String(t || "").split(/\n+/).map(x => x.trim()).filter(Boolean);
  const steps = lines(r.instructions);
  if (steps.length) box.append(el("section", { class: "af-sec" }, el("h5", { text: "Comment faire" }), el("ol", { class: "af-steps" }, ...steps.map(x => el("li", { text: x.replace(/^\s*(?:\d+\s*[.)]|[-•])\s*/, "") })))));
  const docs = String(r.docs || "").split(/[\n,;]+/).map(x => x.trim()).filter(Boolean);
  if (docs.length) box.append(el("section", { class: "af-sec" }, el("h5", { text: "Pièces à fournir" }), el("ul", { class: "af-docs" }, ...docs.map(x => el("li", { text: x })))));
  const links = afterExtras(r, true);
  if (r.contact || links.childNodes.length) box.append(el("section", { class: "af-sec" }, el("h5", { text: "Contact et liens" }), r.contact ? el("p", { class: "af-contact", text: r.contact + (r.address ? " · " + r.address : "") }) : "", links));
  const cs = Number(r.cost) || 0, pd = Number(r.paid) || 0;
  if (cs > 0) box.append(el("section", { class: "af-sec" }, el("h5", { text: "Frais" }), el("p", { class: "af-fee " + (pd >= cs - 0.005 ? "ok" : pd > 0 ? "part" : "no"), text: eur2(cs) + " prévus · payé " + eur2(pd) + (cs - pd > 0.005 ? " · reste " + eur2(cs - pd) : " · réglé") })));
  if (String(r.notes || "").trim()) box.append(el("section", { class: "af-sec" }, el("h5", { text: "Notes" }), el("p", { class: "af-notes", text: r.notes })));
  if (!box.querySelector(".af-sec")) box.append(el("p", { class: "hint", text: "Aucun détail." }));
  box.append(afterFiles(r));
  return box;
}
function afterExtras(r, linksOnly) {
  const box = el("div", { class: "af-extra" });
  const links = el("div", { class: "af-links" });
  if (isUrl(r.link)) links.append(el("a", { class: "btn small", href: r.link, target: "_blank", rel: "noopener noreferrer", text: "Ouvrir le site ↗" }));
  if (r.phone) links.append(el("a", { class: "btn small", href: "tel:" + String(r.phone).replace(/[^\d+]/g, "") }, withIc("telephone", r.phone, 16)));
  if (isMail(r.email)) links.append(el("a", { class: "btn small", href: "mailto:" + r.email.trim() }, withIc("courrier", r.email.trim(), 16)));
  if (r.address) links.append(el("a", { class: "btn small", href: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(r.address), target: "_blank", rel: "noopener noreferrer" }, withIc("lieu", "Voir sur la carte", 16)));
  if (linksOnly) return links;
  if (links.childNodes.length) box.append(links);
  const cs = Number(r.cost) || 0, pd = Number(r.paid) || 0;
  if (cs > 0) box.append(el("p", { class: "af-fee " + (pd >= cs - 0.005 ? "ok" : pd > 0 ? "part" : "no"), text: "Frais : " + eur2(cs) + " · payé " + eur2(pd) + (cs - pd > 0.005 ? " · reste " + eur2(cs - pd) : " · réglé") }));
  box.append(afterFiles(r));
  return box;
}
function afterFiles(r) {
  const box = el("div", { class: "af-files" }), list = el("ul", { class: "af-flist" });
  const status = el("span", { class: "hint", role: "status" });
  const save = async arr => { await orgStore.update("org_after", r.id, { files: arr }); r.files = arr; draw(); };
  const draw = () => {
    list.replaceChildren(...(Array.isArray(r.files) ? r.files : []).map((f, i) => el("li", {},
      el("button", { type: "button", class: "lnk-btn", title: "Ouvrir", onclick: async () => { try { const { data, error } = await remote.storage.from("prive").createSignedUrl(f.path, 300); if (error) throw error; window.open(data.signedUrl, "_blank", "noopener"); } catch (e) { showToast("Ouverture impossible : " + explainErr(e)); } } }, withIc("fichier", f.name)),
      el("span", { class: "sm", text: f.size ? Math.max(1, Math.round(f.size / 1024)) + " Ko" : "" }),
      el("button", { type: "button", class: "ibtn sm", text: "🗑️", title: "Retirer", "aria-label": "Retirer " + f.name, onclick: async () => { try { await save(r.files.filter((_, j) => j !== i)); } catch (e) { showToast(orgErr(e)); } } }))));
  };
  const input = el("input", { type: "file", multiple: true, hidden: true, accept: ".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.txt,.odt" });
  input.addEventListener("change", async () => {
    const picked = [...input.files]; input.value = ""; if (!picked.length) return;
    let arr = Array.isArray(r.files) ? [...r.files] : [], bad = [];
    for (const f of picked) {
      if (f.size > 10 * 1024 * 1024) { bad.push(f.name + " (plus de 10 Mo)"); continue; }
      status.textContent = "Envoi de " + f.name + "…";
      try {
        const path = "apres/" + r.id + "/" + Date.now() + "-" + f.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.\-]+/g, "_").slice(-80);
        const up = await remote.storage.from("prive").upload(path, f, { contentType: f.type || "application/octet-stream", upsert: false });
        if (up.error) throw up.error;
        arr = [...arr, { path, name: f.name, size: f.size }]; await save(arr);
      } catch (e) { bad.push(f.name + " (" + explainErr(e) + ")"); }
    }
    status.textContent = bad.length ? "Non envoyé : " + bad.join(" ; ") : "";
  });
  box.append(el("h5", { class: "fsec", text: "Documents joints" }), list, el("div", { class: "af-fadd" }, el("button", { type: "button", class: "btn small", onclick: () => input.click() }, withIc("plus", "Ajouter un fichier", 16)), el("span", { class: "hint", text: "PDF, photos, Word, Excel · 10 Mo max · stockés en privé (visibles seulement par vous)" }), input), status);
  draw(); return box;
}
/* Détails proposés avec la liste type : délai conseillé, étapes, pièces, contact (à adapter / vérifier sur service-public.fr) */
const AFTER_PHASE_BY_CAT = { "Papiers d'identité": "m1", "Impôts et argent": "m3", "Santé et social": "m3", "Travail": "m1", "Assurances": "m3", "Logement et contrats": "an", "Souvenirs et remerciements": "m3", "Organisation": "m1" };
const AFTER_DETAIL = [
  ["livret de famille", { phase: "j1", instructions: "1. Le livret est remis à la mairie à l'issue de la cérémonie civile.\n2. Vérifiez les noms, dates et lieux.\n3. Faites-en des photocopies, gardez l'original en lieu sûr.", docs: "Livret de famille", contact: "Mairie du lieu du mariage" }],
  ["copies intégrales", { phase: "j1", instructions: "1. Demandez 3 à 5 copies intégrales à la mairie (gratuit) ou en ligne.\n2. Elles servent pour la banque, l'employeur, la CAF, les assurances…", docs: "Pièce d'identité", contact: "Mairie du lieu du mariage" }],
  ["Carte d'identité", { phase: "m1", instructions: "1. Pré-demande en ligne sur l'ANTS (ou en mairie).\n2. Prendre rendez-vous en mairie équipée.\n3. Venir avec les pièces et la photo.\n4. Le nom d'usage est une option, pas une obligation.", docs: "Acte de mariage, ancienne carte, justificatif de domicile, photo d'identité, timbre fiscal si perte", cost: 0 }],
  ["Passeport", { phase: "m1", instructions: "1. Pré-demande en ligne (ANTS).\n2. Rendez-vous en mairie équipée.\n3. Paiement par timbre fiscal.", docs: "Acte de mariage, ancien passeport, justificatif de domicile, photo d'identité" }],
  ["Permis de conduire", { phase: "an", instructions: "Le nom d'usage se déclare sur le site de l'ANTS. Vérifiez aussi la carte grise (changement de titulaire si besoin)." }],
  ["Signaler le mariage aux impôts", { phase: "m3", instructions: "1. Espace particulier sur impots.gouv.fr → « Gérer mon prélèvement à la source » → signaler un changement de situation.\n2. À faire dans les 3 mois suivant le mariage.", docs: "Date du mariage", contact: "Impôts (impots.gouv.fr)" }],
  ["déclaration commune ou séparée", { phase: "an", instructions: "L'année du mariage, vous remplissez une déclaration commune pour l'ensemble de l'année, ou déclarez séparément. Comparez avec le simulateur de impots.gouv.fr." }],
  ["carte Vitale", { phase: "m3", instructions: "1. Mettre à jour sur ameli.fr (compte).\n2. Une nouvelle carte Vitale peut être demandée si le nom change.", docs: "Acte de mariage, pièce d'identité", contact: "Assurance maladie (CPAM)", phone: "3646" }],
  ["CAF", { phase: "m1", instructions: "Déclarez le changement de situation sur caf.fr (rubrique « Mes démarches »). Prévenir sous un mois évite les indus.", docs: "Acte de mariage ou livret de famille", contact: "CAF", phone: "3230" }],
  ["Informer l'employeur", { phase: "m1", instructions: "Remettre la copie de l'acte de mariage aux RH : nom d'usage, mutuelle, prévoyance, congé mariage si pas déjà pris.", docs: "Copie de l'acte de mariage", contact: "Service RH" }],
  ["Envoyer les remerciements", { phase: "m1", instructions: "1. Préparer un message ou une carte avec une photo.\n2. Utiliser la liste des invités (onglet Invités) et noter les cadeaux reçus.", contact: "" }],
  ["album photo", { phase: "an", instructions: "Comparez les imprimeurs, choisissez 30 à 60 photos, validez la maquette avant paiement." }],
  ["robe et le costume", { phase: "m1", instructions: "Confiez-les rapidement à un pressing spécialisé, puis conservez-les dans une housse respirante." }],
  ["soldes restants", { phase: "j1", instructions: "Listez les factures dans l'onglet Budget, réglez les soldes aux dates prévues par les contrats et gardez les justificatifs.", docs: "Devis et factures" }],
  ["Rendre le matériel", { phase: "j1", instructions: "Relevez la liste du matériel loué et les dates de retour dans les contrats, prenez des photos avant restitution." }],
  ["Service-Public", { phase: "m1" }]];
const afterDetail = (cat, title) => { const hit = AFTER_DETAIL.find(([k]) => norm(title).includes(norm(k))); return { phase: AFTER_PHASE_BY_CAT[cat] || "m1", ...(hit ? hit[1] : {}) }; };
function afterProposal(rows, bar) {
  const old = document.querySelector(".tl-prop.after-prop"); if (old) { old.remove(); return; }
  const have = new Set(rows.map(r => norm(r.title))), items = AFTER_TPL.filter(([, t]) => !have.has(norm(t)));
  const box = el("section", { class: "card tl-prop after-prop" }, el("h3", { text: "Liste type proposée" }));
  if (!items.length) { box.append(el("p", { class: "hint", text: "Votre liste contient déjà tout ce qui est proposé." }), el("button", { type: "button", class: "btn small", text: "Fermer", onclick: () => box.remove() })); bar.after(box); return; }
  const list = el("div", { class: "tl-prop-list" }), checks = [];
  items.forEach(([c, t]) => { const cb = el("input", { type: "checkbox" }); cb.checked = true; checks.push(cb); list.append(el("label", { class: "tl-prop-row" }, cb, el("span", { class: "tl-prop-t", text: c }), el("span", { class: "tl-prop-n" }, el("b", { text: t })))); });
  const go = el("button", { type: "button", class: "btn small solid", onclick: async () => { go.disabled = true; try { for (let i = 0; i < items.length; i++) if (checks[i].checked) { const [c, t, kw] = items[i]; await orgStore.insert("org_after", { cat: c, title: t, who: "Les deux", done: false, ...afterDetail(c, t), ...(kw ? { link: kw } : {}) }); } showToast("Liste mise à jour"); renderOrg("after"); } catch (e) { showToast(orgErr(e)); go.disabled = false; } } });
  const upd = () => { const n = checks.filter(c => c.checked).length; go.disabled = !n; go.textContent = "Ajouter la sélection (" + n + ")"; };
  list.addEventListener("change", upd); upd();
  box.append(list, el("div", { class: "tl-prop-act" }, go, el("button", { type: "button", class: "btn small", text: "Annuler", onclick: () => box.remove() })));
  bar.after(box);
}
function tripProposal(rows, bar) {
  const old = document.querySelector(".tl-prop.trip-prop"); if (old) { old.remove(); return; }
  const have = new Set(rows.map(r => norm(r.title))), items = TRIP_TPL.filter(([, t]) => !have.has(norm(t)));
  const box = el("section", { class: "card tl-prop trip-prop" }, el("h3", { text: "Liste type proposée" }));
  if (!items.length) { box.append(el("p", { class: "hint", text: "Votre liste contient déjà tout ce qui est proposé." }), el("button", { type: "button", class: "btn small", text: "Fermer", onclick: () => box.remove() })); bar.after(box); return; }
  const list = el("div", { class: "tl-prop-list" }), checks = [];
  items.forEach(([k, t]) => { const cb = el("input", { type: "checkbox" }); cb.checked = true; checks.push(cb); list.append(el("label", { class: "tl-prop-row" }, cb, el("span", { class: "tl-prop-t", text: k }), el("span", { class: "tl-prop-n" }, el("b", { text: t })))); });
  const go = el("button", { type: "button", class: "btn small solid", onclick: async () => { go.disabled = true; try { for (let i = 0; i < items.length; i++) if (checks[i].checked) await orgStore.insert("org_trip", { kind: items[i][0], title: items[i][1], done: false }); showToast("Liste mise à jour"); renderOrg("trip_todo"); } catch (e) { showToast(orgErr(e)); go.disabled = false; } } });
  const upd = () => { const n = checks.filter(c => c.checked).length; go.disabled = !n; go.textContent = "Ajouter la sélection (" + n + ")"; };
  list.addEventListener("change", upd); upd();
  box.append(list, el("div", { class: "tl-prop-act" }, go, el("button", { type: "button", class: "btn small", text: "Annuler", onclick: () => box.remove() })));
  bar.after(box);
}
function gamesBoard(rows, mode) {
  const hm = t => String(t || "").slice(0, 5).replace(":", "h"), ch = rows.filter(r => r.chosen), idea = rows.filter(r => !r.chosen);
  const box = el("section", { class: "card gb" }, el("h3", { text: mode === "ideas" ? "Idées à trancher" : "Programme des jeux" }));
  if (mode === "ideas" && !idea.length) return "";
  const toggle = async (r, v) => { try { await orgStore.update("org_games", r.id, { chosen: v }); renderOrg("games"); } catch (e) { showToast(orgErr(e)); } };
  const cols = el("div", { class: "gb-cols gb2" });
  const MOM_COL = { "Après la cérémonie": "#3d8fd1", "Cocktail": "#c58a4a", "Dîner": "#a3592f", "Soirée dansante": "#d08aa0", "Fin de soirée": "#7d6a9a", "": "#8d8d80" };
  const MOM_ICO = { "Après la cérémonie": "alliances", "Cocktail": "vase", "Dîner": "table", "Soirée dansante": "musique", "Fin de soirée": "soleil", "": "idee" };
  [...MOMENTS_GAME, ""].forEach(m => {
    const list = ch.filter(r => (r.moment || "") === m).sort((a, b) => String(a.start_time || "99").localeCompare(String(b.start_time || "99")));
    if (!list.length) return;
    const mins = list.reduce((a, r) => a + (Number(r.duration) || 0), 0), c = MOM_COL[m] || catCol(m);
    const col = el("div", { class: "gb-col2", style: "--c:" + c }, el("div", { class: "gb-head2" }, el("span", { class: "gb-mi" }, uic(MOM_ICO[m] || "idee", 20)), el("b", { text: m || "À placer dans la journée" }), el("span", { class: "gb-sum", text: list.length + " jeu" + (list.length > 1 ? "x" : "") + (mins ? " · " + mins + " min" : "") })));
    list.forEach(r => col.append(el("div", { class: "gb-card" + (r.ready ? " ready" : "") },
      (() => { const b = el("button", { type: "button", class: "gb-tile" + (r.start_time ? "" : " empty"), title: r.start_time ? "Changer l'heure" : "Choisir l'heure de ce jeu dans la journée" }, r.start_time ? hm(r.start_time) : [uic("calendrier", 14), " Choisir l'heure"]);
        b.addEventListener("click", () => { const i = el("input", { type: "time", class: "gb-time-in", "aria-label": "Heure de début" }); i.value = r.start_time ? String(r.start_time).slice(0, 5) : ""; b.replaceWith(i); i.focus(); let tm = null; const save = async () => { clearTimeout(tm); if (!i.value && !r.start_time) { renderOrg("games"); return; } try { await orgStore.update("org_games", r.id, { start_time: i.value || null }); if (i.value) { const tl0 = (await orgStore.list("org_timeline")).filter(x => !x.roadmap_id && gamesOf(x).includes(r.name)); if (tl0.length) { const stp = tl0[0], dur = gamesOf(stp).length === 1 && stp.end_time && stp.time ? null : null; await remote.from("org_timeline").update({ time: i.value, end_time: stp.end_time && stp.time ? addMin(i.value, (() => { const [h1, m1] = String(stp.time).split(":").map(Number), [h2, m2] = String(stp.end_time).split(":").map(Number); return Math.max(0, (h2 * 60 + m2) - (h1 * 60 + m1)); })()) : stp.end_time }).eq("id", stp.id); } else await syncGamesTimeline({ gameId: r.id }); } renderOrg("games"); } catch (e) { showToast(orgErr(e)); } }; i.addEventListener("change", () => { clearTimeout(tm); tm = setTimeout(save, 1200); }); i.addEventListener("blur", save); });
        return b; })(),
      el("div", { class: "gb-body" },
        el("b", { class: "gb-name", text: r.name }),
        el("div", { class: "gb-tags" },
          r.duration ? el("span", { class: "gl-b", title: "Durée" }, uic("calendrier", 12), " " + r.duration + " min") : "",
          r.place ? el("span", { class: "gl-b" }, uic("lieu", 12), " " + r.place) : "",
          r.people ? el("span", { class: "gl-b" }, uic("famille", 12), " " + r.people) : "",
          r.owner ? el("span", { class: "gl-b who-lesdeux" }, "avec " + r.owner) : "",
          r.material ? el("span", { class: "gl-b gb-mt " + (r.ready ? "ok" : "ko"), title: r.ready ? "Matériel prêt" : "Matériel à préparer" }, uic(r.ready ? "valider" : "liste", 12), " " + r.material) : "",
          r.prize ? el("span", { class: "gl-b gb-pz" }, "Lots : " + r.prize) : "")),
      el("button", { type: "button", class: "ibtn sm", title: "Retirer des jeux retenus", "aria-label": "Retirer " + r.name + " des jeux retenus", onclick: () => toggle(r, false) }, uic("fermer", 15)))));
    cols.append(col);
  });
  if (mode !== "ideas") box.append(ch.length ? cols : el("p", { class: "hint", text: "Aucun jeu retenu pour l'instant. Retenez des idées ci-dessous (★) pour composer le programme." }));
  if (mode !== "prog" && idea.length) box.append(el("h4", { class: "gb-sub", text: "Idées à trancher (" + idea.length + ")" }), el("div", { class: "gb-ideas" }, ...idea.map(r => el("span", { class: "gb-idea" }, el("button", { type: "button", class: "gb-add", title: "Retenir ce jeu", "aria-label": "Retenir " + r.name, onclick: () => toggle(r, true) }, uic("plus", 14), " " + r.name)))));
  return box;
}
function timelinePanel(rows, games) {
  const mins = t => { if (!t) return null; const [h, m] = String(t).split(":").map(Number); return (h < 6 ? h + 24 : h) * 60 + (m || 0); };
  const hm = t => { const [h, m] = String(t).split(":"); return Number(h) + "h" + (m && m !== "00" ? m : ""); };
  const dur = d => d <= 0 ? "" : (d >= 60 ? Math.floor(d / 60) + " h" + (d % 60 ? " " + String(d % 60).padStart(2, "0") : "") : d + " min");
  const box = el("section", { class: "card tl-panel" }, el("h3", { text: "Frise du jour" }));
  const ol = el("ol", { class: "tl" });
  rows.forEach((r, i) => {
    const a = mins(r.time), nxt = rows[i + 1] ? mins(rows[i + 1].time) : "", b = r.end_time ? mins(r.end_time) : "";
    const d = a != null ? (b != null ? b - a : "") : "", gap = d == null && a != null && nxt != null ? nxt - a : "";
    const col = KIND_COL[r.kind] || KIND_COL["Autre"];
    const li = el("li", { class: "tl-item", style: "--c:" + col },
      el("div", { class: "tl-time" }, el("b", { text: r.time ? hm(r.time) : "—" }), r.end_time ? el("span", { text: "→ " + hm(r.end_time) }) : ""),
      el("div", { class: "tl-body" },
        el("div", { class: "tl-title" }, el("b", { text: r.title }), r.kind ? el("span", { class: "tl-kind", text: r.kind }) : "", d > 0 ? el("span", { class: "tl-dur", text: dur(d) }) : gap > 0 ? el("span", { class: "tl-dur soft", text: "≈ " + dur(gap) }) : ""),
        r.place ? el("div", { class: "tl-meta", text: "Lieu : " + r.place }) : "",
        r.game ? el("div", { class: "tl-game", text: "Jeu / activité : " + r.game }) : "",
        r.who || r.notes ? el("div", { class: "tl-meta", text: [r.who ? "Qui : " + r.who : "", r.notes || ""].filter(Boolean).join(" · ") }) : ""));
    ol.append(li);
  });
  box.append(ol);
  const used = new Set(rows.flatMap(gamesOf)), left = games.filter(g => g.chosen && g.name && !used.has(g.name));
  return box;
}
/* --- Feuilles de route : le déroulé du jour J, décliné par invité ou par profil (famille, témoins…) --- */
const RM_STATUS = ["À faire", "En cours", "Terminée"];
const RM_PROFILES = ["Famille proche", "Témoins", "Famille élargie", "Amis", "Demoiselles / garçons d'honneur", "Enfants", "Collègues", "Autre"];
const rmCls = st => st === "Terminée" ? "ok" : st === "En cours" ? "wait" : "";
const isMairieStep = r => /mairie|civil/i.test(String(r.title || "") + " " + String(r.place || ""));
const rmHm = t => { if (!t) return ""; const [h, m] = String(t).split(":"); return Number(h) + "h" + (m && m !== "00" ? m : ""); };
async function rmCopySteps(src, toId, dropMairie) {
  const keep = src.filter(r => !(dropMairie && isMairieStep(r)));
  if (!keep.length) return 0;
  await orgStore.insert("org_timeline", keep.map(r => ({ time: r.time, end_time: r.end_time || null, title: r.title, kind: r.kind || null, place: r.place || null, who: r.who || null, notes: r.notes || null, game: r.game || null, roadmap_id: toId })));
  return keep.length;
}
/* icône la plus parlante pour une étape : d'abord selon les mots du titre, sinon selon le type */
function rmIconFor(r) {
  const t = norm((r.title || "") + " " + (r.place || ""));
  const rules = [[/entree des maries|arrivee des maries|entree des jeunes/, "alliances"], [/entree (dans )?(de )?la salle|installation (a|en) table|ouverture de la salle/, "table"], [/mairie|civil/, "mairie"], [/messe|eglise|religieu|benediction|ceremonie religieuse/, "croix"], [/photo|portrait/, "appareil"], [/gateau|dessert|piece montee/, "gateau"], [/cocktail|apero|champagne|vin d'honneur|verre/, "verre"], [/diner|repas|entree|plat|buffet|petit-dej|petit dej|brunch|dejeuner/, "couverts"], [/discours|toast|speech|temoignage/, "micro"], [/danse|bal|dj|soiree|musique|saxo|concert/, "disco"], [/trajet|route|voiture|depart|arrive|navette|transport/, "voiture"], [/jeu|animation|quiz|bouquet|course/, "de"], [/habillage|coiffure|maquillage|preparatif|preparation/, "cintre"], [/bonne nuit|fin de soiree|cloture/, "coeur"]];
  for (const [re, ic] of rules) if (re.test(t)) return ic;
  return ({ "Préparatifs": "cintre", "Photos": "appareil", "Cérémonie": "alliances", "Trajet": "voiture", "Cocktail": "verre", "Repas": "couverts", "Discours": "micro", "Jeu / animation": "de", "Danse": "disco", "Logistique": "liste" })[r.kind] || "idee";
}
function rmPoster(rm, steps, who) {
  const key = t => { const [h, m] = String(t || "99:00").split(":").map(Number); return (h < 6 ? h + 24 : h) * 60 + (m || 0); };
  const sorted = steps.slice().sort((a, b) => key(a.time) - key(b.time));
  const isTrip = r => r.kind === "Trajet" || /trajet|navette/i.test(r.title || "");
  const nodeIcon = r => { const t = norm((r.title || "") + " " + (r.place || "")); if (/mairie|civil/.test(t)) return "mairie"; if (/messe|eglise|religieu|benediction/.test(t)) return "eglise"; return rmIconFor(r); };
  const dur = r => tlDur(r);
  const arrow = () => el("div", { class: "rt-link" }, el("span", { class: "rt-ar" }));
  const trip = r => el("div", { class: "rt-trip" }, el("span", { class: "rt-dots" }), el("div", { class: "rt-trip-body" }, uic("voiture", 24), el("div", {}, el("b", { text: r.title }), el("small", { text: [rmHm(r.time) + (r.end_time ? " → " + rmHm(r.end_time) : ""), dur(r), r.place].filter(Boolean).join(" · ") }))), el("span", { class: "rt-dots" }));
  const step = r => {
    const c = KIND_COL[r.kind] || KIND_COL.Autre, gs = gamesOf(r), isGame = r.kind === "Jeu / animation" || gs.length;
    return el("div", { class: "rt-step", style: "--c:" + c },
      el("div", { class: "rt-time" }, el("b", { text: rmHm(r.time) }), r.end_time ? el("small", { text: "→ " + rmHm(r.end_time) }) : ""),
      el("div", { class: "rt-node" }, uic(nodeIcon(r), 26)),
      el("div", { class: "rt-body" }, el("b", { class: "rt-title", text: r.title }),
        r.place ? el("div", { class: "rt-place" }, uic("lieu", 13), " " + r.place) : "",
        isGame && gs.length ? el("div", { class: "rt-games" }, ...gs.map(g => el("div", { class: "rt-game" }, uic("de", 18), el("span", { text: g })))) : "",
        r.notes ? el("div", { class: "rt-note", text: r.notes }) : "",
        dur(r) ? el("small", { class: "rt-dur", text: dur(r) }) : ""));
  };
  const flow = el("div", { class: "rt-flow" });
  sorted.forEach((r, i) => { if (i && !isTrip(r) && !isTrip(sorted[i - 1])) flow.append(arrow()); flow.append(isTrip(r) ? trip(r) : step(r)); });
  return el("div", { class: "rmposter" },
    el("div", { class: "rmp-head" }, el("p", { class: "rmp-kick", text: "Notre mariage" }), el("h1", { text: "Cassiana & Matthieu" }), el("p", { class: "rmp-date", text: "Samedi 9 octobre 2027" })),
    el("p", { class: "rmp-for", text: who ? "La journée de " + who : rm.name }),
    rm.message ? el("p", { class: "rmp-msg", text: rm.message }) : "",
    sorted.length ? flow : el("p", { text: "Aucune étape pour l'instant." }),
    el("p", { class: "rmp-end", text: "Nous avons hâte de partager cette belle journée avec vous" }));
}
function rmPrint(rm, steps, who) {
  const old = document.getElementById("rm-print"); if (old) old.remove();
  const box = rmPoster(rm, steps, who); box.id = "rm-print";
  document.body.append(box); document.body.classList.add("print-rm");
  const done = () => { document.body.classList.remove("print-rm"); box.remove(); window.removeEventListener("afterprint", done); };
  window.addEventListener("afterprint", done); setTimeout(() => window.print(), 60);
}

function roadmapPanel(ctx) {
  const { list, rm, all, steps, guests, ready } = ctx;
  const wrap = el("section", { class: "rm-panel" });
  if (!ready) return el("section", { class: "card rm-panel" }, el("h3", { text: "Feuilles de route par invité" }), el("p", { class: "hint", text: "Pour activer les feuilles de route, exécutez une fois supabase-tout-en-un.sql dans Supabase, puis rechargez la page." }));
  const go = id => { orgState.rmId = id; renderOrg("timeline"); };
  const stepsOf = id => all.filter(r => (r.roadmap_id || null) === id);
  const gOf = r => guests.find(g => g.id === r.guest_id);
  const nm = r => (r.kind === "guest" && gOf(r)) ? guestDisplay(gOf(r)) : r.name;
  const upd = async (r, patch, idle) => { try { await orgStore.update("org_roadmaps", r.id, patch); Object.assign(r, patch); if (idle) renderWhenIdle("timeline"); else renderOrg("timeline"); } catch (e) { showToast(orgErr(e)); } };
  const opt = (v, t) => el("option", { value: v, text: t });
  const profs = list.filter(r => r.kind === "profile"), gsheets = list.filter(r => r.kind !== "profile");

  // onglets façon feuilles Excel : déroulé général, modèles, puis une feuille par invité
  const openCreate = preset => { orgState.rmCreate = preset || {}; renderOrg("timeline"); };
  const tabBtn = (id, label, r) => {
    const on = (rm ? rm.id : null) === id;
    const b = el("button", { type: "button", role: "tab", class: "plan-tab rm-tab" + (on ? " on" : "") + (r && r.kind === "profile" ? " model" : ""), "aria-selected": String(on), title: r ? nm(r) + " · " + (r.status || "À faire") + (r.sent ? " · envoyée" : "") : "Déroulé de tout le monde", onclick: () => { orgState.rmList = false; go(id); } });
    if (r) b.append(el("span", { class: "rm-dot " + (r.status === "Terminée" ? "ok" : r.status === "En cours" ? "wait" : "") }));
    b.append(label); if (r && r.sent) b.append(uic("valider", 13));
    return b;
  };
  const tabs = el("div", { class: "plan-tabs rm-tabs", role: "tablist", "aria-label": "Feuilles de route" }, tabBtn(null, "Déroulé général"), ...profs.map(r => tabBtn(r.id, r.name, r)), ...gsheets.map(r => tabBtn(r.id, nm(r), r)),
    el("button", { type: "button", class: "plan-tab plan-add", title: "Nouvelle feuille de route", "aria-label": "Nouvelle feuille de route", onclick: async () => { try { const used = new Set(list.map(x => x.name)); let n = list.length + 1; while (used.has("Feuille " + n)) n++; const [row] = await orgStore.insert("org_roadmaps", { name: "Feuille " + n, kind: "guest", status: "À faire", sent: false }); await rmCopySteps(stepsOf(null), row.id, false); orgState.rmList = false; showToast("Nouvelle feuille créée : choisissez l'invité en haut."); go(row.id); } catch (e) { showToast(orgErr(e)); } } }, uic("plus", 16)));
  const listBtn = list.length ? el("button", { type: "button", class: "ibtn" + (orgState.rmList ? " on" : ""), title: "Vue d'ensemble : avancement et envoi de toutes les feuilles", "aria-label": "Vue d'ensemble des feuilles de route", onclick: () => { orgState.rmList = !orgState.rmList; if (orgState.rmList) orgState.rmId = null; renderOrg("timeline"); } }, uic("liste", 18)) : "";
  const posterBtn = el("button", { type: "button", class: "ibtn" + (orgState.rmPoster ? " on" : ""), title: orgState.rmPoster ? "Revenir à la liste des étapes" : "Voir en affiche (aperçu visuel, comme sur papier)", "aria-label": "Aperçu en affiche", onclick: () => { orgState.rmPoster = !orgState.rmPoster; renderOrg("timeline"); } }, uic("photo", 18));
  const curId = rm ? rm.id : null, curSteps = stepsOf(curId).slice().sort((x, y) => String(x.time || "").localeCompare(String(y.time || "")));
  const copyBtn = el("button", { type: "button", class: "ibtn" + (orgState.rmCopy ? " on" : ""), title: "Copier des étapes vers d'autres feuilles (ou vers le déroulé général)", "aria-label": "Copier des étapes", onclick: () => { orgState.rmCopy = orgState.rmCopy ? null : { sel: null, dest: [] }; renderOrg("timeline"); } }, uic("copie", 18));
  wrap.append(el("div", { class: "rm-bar" }, tabs, posterBtn, copyBtn, listBtn));
  if (orgState.rmCopy) {   // copier / coller des étapes d'une feuille vers une ou plusieurs autres
    const cp = orgState.rmCopy; if (!cp.sel) cp.sel = curSteps.map(r => r.id); if (cp.from !== curId) { cp.from = curId; cp.sel = curSteps.map(r => r.id); cp.dest = []; }
    const dests = [{ id: null, label: "Déroulé général" }, ...profs.map(r => ({ id: r.id, label: r.name + " (modèle)" })), ...gsheets.map(r => ({ id: r.id, label: nm(r) }))].filter(d => d.id !== curId);
    const box = el("div", { class: "card rm-copy" }, el("h4", { text: "Copier des étapes de « " + (rm ? nm(rm) : "Déroulé général") + " »" }));
    const lst = el("div", { class: "rm-copy-l" });
    if (!curSteps.length) lst.append(el("p", { class: "hint", text: "Cette feuille n'a encore aucune étape." }));
    const chk = (checked, fn, label) => { const i = el("input", { type: "checkbox" }); i.checked = checked; i.addEventListener("change", () => fn(i.checked)); return el("label", { class: "rm-copy-i" }, i, el("span", { text: label })); };
    const upBtn = () => go2.textContent = "Copier " + cp.sel.length + " étape" + (cp.sel.length > 1 ? "s" : "") + " vers " + cp.dest.length + " feuille" + (cp.dest.length > 1 ? "s" : "");
    const allBox = curSteps.length > 1 ? chk(cp.sel.length === curSteps.length, v => { cp.sel = v ? curSteps.map(r => r.id) : []; lst.querySelectorAll("input").forEach(i => { i.checked = v; }); upBtn(); }, "Tout sélectionner") : "";
    const sCol = el("div", {}, el("p", { class: "rm-copy-t", text: "Étapes à copier" }), allBox, lst);
    curSteps.forEach(r => lst.append(chk(cp.sel.includes(r.id), v => { cp.sel = v ? [...cp.sel, r.id] : cp.sel.filter(x => x !== r.id); upBtn(); }, (r.time ? String(r.time).slice(0, 5) + "  " : "") + (r.title || ""))));
    const dCol = el("div", {}, el("p", { class: "rm-copy-t", text: "Copier vers" }), ...dests.map(d => chk(cp.dest.includes(d.id || "__gen"), v => { const k = d.id || "__gen"; cp.dest = v ? [...cp.dest, k] : cp.dest.filter(x => x !== k); upBtn(); }, d.label)));
    const go2 = el("button", { type: "button", class: "btn solid", onclick: async () => {
      if (!cp.sel.length || !cp.dest.length) { showToast("Choisissez au moins une étape et une feuille de destination."); return; }
      go2.disabled = true; let added = 0, skipped = 0;
      try {
        const src = curSteps.filter(r => cp.sel.includes(r.id));
        for (const k of cp.dest) {
          const toId = k === "__gen" ? null : k, have = new Set(stepsOf(toId).map(r => String(r.time || "").slice(0, 5) + "|" + String(r.title || "").trim().toLowerCase()));
          const fresh = src.filter(r => !have.has(String(r.time || "").slice(0, 5) + "|" + String(r.title || "").trim().toLowerCase()));
          skipped += src.length - fresh.length;
          if (fresh.length) await orgStore.insert("org_timeline", fresh.map(r => ({ time: r.time, end_time: r.end_time || null, title: r.title, kind: r.kind || null, place: r.place || null, who: r.who || null, notes: r.notes || null, game: r.game || null, roadmap_id: toId })));
          added += fresh.length;
        }
        orgState.rmCopy = null; showToast(added + " étape" + (added > 1 ? "s" : "") + " copiée" + (added > 1 ? "s" : "") + (skipped ? " (" + skipped + " déjà présente" + (skipped > 1 ? "s" : "") + ", ignorée" + (skipped > 1 ? "s" : "") + ")" : "") + "."); renderOrg("timeline");
      } catch (e) { go2.disabled = false; showToast(orgErr(e)); }
    } }, "");
    upBtn();
    box.append(el("div", { class: "rm-copy-g" }, sCol, dCol), el("div", { class: "rm-act" }, go2, el("button", { type: "button", class: "btn small", text: "Annuler", onclick: () => { orgState.rmCopy = null; renderOrg("timeline"); } })));
    wrap.append(box);
  }

  // création
  if (orgState.rmCreate) {
    const pre = orgState.rmCreate, box = el("div", { class: "rm-create" }, el("h4", { text: "Nouvelle feuille de route" }));
    const kindSel = el("select", { "aria-label": "Type" }, opt("guest", "Pour un ou plusieurs invités"), opt("profile", "Modèle pour un profil (famille, témoins…)")); kindSel.value = pre.kind || "guest";
    const prof = el("input", { type: "text", list: "rm-profiles", "aria-label": "Profil", placeholder: "ex. Témoins, Famille proche…" }); prof.value = pre.profile || "";
    const dl = el("datalist", { id: "rm-profiles" }, ...RM_PROFILES.map(p => el("option", { value: p })));
    const nameIn = el("input", { type: "text", "aria-label": "Nom du modèle", placeholder: "ex. Témoins" }); nameIn.value = pre.name || "";
    const src = el("select", { "aria-label": "Partir de" }, opt("", "Du déroulé général (copie)"), opt("__none__", "D'une feuille vide"), ...list.map(r => opt(r.id, (r.kind === "profile" ? "Modèle · " : "Feuille · ") + nm(r)))); src.value = pre.src || "";
    const dropM = el("input", { type: "checkbox" }); dropM.checked = true;
    const picker = el("div", { class: "rm-guests" }), q = el("input", { type: "search", placeholder: "Rechercher un invité…", "aria-label": "Rechercher un invité" });
    const have = new Set(gsheets.map(r => r.guest_id)), gl = sortRows("guests", [...guests]).filter(g => g.presence !== "NON"), checks = new Map();
    gl.forEach(g => { const cb = el("input", { type: "checkbox" }); checks.set(g, cb); picker.append(el("label", { class: "rm-g", "data-q": norm(guestDisplay(g)) }, cb, el("span", { text: guestDisplay(g) }), g.presence_mairie ? el("small", { class: "tag", title: "Invité à la mairie", text: "M" }) : "", have.has(g.id) ? el("small", { class: "tag has", title: "A déjà une feuille de route", text: "✓" }) : "")); });
    const vis = () => [...picker.querySelectorAll(".rm-g:not([hidden])")];
    q.addEventListener("input", () => { const t = norm(q.value); picker.querySelectorAll(".rm-g").forEach(l => { l.hidden = !!t && !l.dataset.q.includes(t); }); });
    const guestPart = el("div", { class: "rm-gpart" }, el("div", { class: "rm-gtools" }, q,
      el("button", { type: "button", class: "btn small", text: "Cocher les affichés", onclick: () => vis().forEach(l => { l.querySelector("input").checked = true; }) }),
      el("button", { type: "button", class: "btn small", text: "Tout décocher", onclick: () => picker.querySelectorAll("input").forEach(c => { c.checked = false; }) })), picker,
      el("label", { class: "rm-chk" }, dropM, el("span", { text: "Retirer les étapes de la mairie pour les invités non conviés à la mairie" })));
    const nameRow = el("label", {}, el("span", { text: "Nom du modèle" }), nameIn);
    const sync = () => { const g = kindSel.value === "guest"; guestPart.hidden = !g; nameRow.hidden = g; };
    kindSel.addEventListener("change", sync); sync();
    const msg = el("p", { class: "msg", role: "status", hidden: true });
    const create = el("button", { type: "button", class: "btn solid small", text: "Créer", onclick: async () => {
      create.disabled = true;
      try {
        const srcSteps = src.value === "__none__" ? [] : stepsOf(src.value || null); let made = [];
        if (kindSel.value === "profile") {
          const name = nameIn.value.trim() || prof.value.trim(); if (!name) { showMsg(msg, "Donnez un nom au modèle.", "err"); create.disabled = false; return; }
          const [row] = await orgStore.insert("org_roadmaps", { name, kind: "profile", profile: prof.value.trim() || name, status: "À faire", sent: false });
          await rmCopySteps(srcSteps, row.id, false); made = [row];
        } else {
          const picked = [...checks].filter(([, cb]) => cb.checked).map(([g]) => g); if (!picked.length) { showMsg(msg, "Cochez au moins un invité.", "err"); create.disabled = false; return; }
          for (const g of picked) { const [row] = await orgStore.insert("org_roadmaps", { name: guestDisplay(g), kind: "guest", guest_id: g.id, profile: prof.value.trim() || null, status: "À faire", sent: false }); await rmCopySteps(srcSteps, row.id, dropM.checked && !g.presence_mairie); made.push(row); }
        }
        orgState.rmCreate = null; showToast(made.length + " feuille" + (made.length > 1 ? "s" : "") + " de route créée" + (made.length > 1 ? "s" : "")); go(made.length === 1 ? made[0].id : null);
      } catch (e) { showMsg(msg, orgErr(e), "err"); create.disabled = false; }
    } });
    box.append(el("div", { class: "rm-grid" }, el("label", {}, el("span", { text: "Type" }), kindSel), el("label", {}, el("span", { text: "Profil" }), prof, dl), nameRow, el("label", {}, el("span", { text: "Partir de" }), src)), guestPart, msg,
      el("div", { class: "rm-act" }, create, el("button", { type: "button", class: "btn small", text: "Annuler", onclick: () => { orgState.rmCreate = null; renderOrg("timeline"); } })));
    wrap.append(box);
  }

  if (rm) {   // fiche de la feuille affichée
    const g = rm.kind === "guest" ? gOf(rm) : null, who = rm.kind === "guest" ? nm(rm) : "";
    const inp = (label, val, fn, extra) => { const i = el("input", { type: "text", "aria-label": label, ...(extra || {}) }); i.value = val || ""; i.addEventListener("change", () => fn(i.value.trim() || null)); return i; };
    const stSel = el("select", { "aria-label": "Avancement" }, ...RM_STATUS.map(x => opt(x, x))); stSel.value = rm.status || "À faire"; stSel.addEventListener("change", () => upd(rm, { status: stSel.value }));
    const sent = el("input", { type: "checkbox", "aria-label": "Envoyée" }); sent.checked = !!rm.sent; sent.addEventListener("change", () => upd(rm, { sent: sent.checked, sent_at: sent.checked ? todayISO() : null }));
    const msgI = el("textarea", { rows: "2", "aria-label": "Message pour l'invité", placeholder: "Un petit mot imprimé en haut de la feuille (facultatif)" }); msgI.value = rm.message || ""; msgI.addEventListener("change", () => upd(rm, { message: msgI.value.trim() || null }, true));
    const guestSel = rm.kind === "guest" ? el("select", { "aria-label": "Invité" }, opt("", "— choisir —"), ...sortRows("guests", [...guests]).map(x => opt(x.id, guestDisplay(x)))) : null;
    if (guestSel) { guestSel.value = rm.guest_id || ""; guestSel.addEventListener("change", () => { const x = guests.find(y => y.id === guestSel.value); upd(rm, { guest_id: guestSel.value || null, name: x ? guestDisplay(x) : rm.name }); }); }
    const stSeg = el("div", { class: "gl-seg" }, ...RM_STATUS.map(x => el("button", { type: "button", class: "gl-sb" + ((rm.status || "À faire") === x ? " on" : ""), style: "--c:" + ({ "À faire": "#8a8a7a", "En cours": "#3d6a97", "Terminée": "#3f7d3a" }[x]), text: x, onclick: () => upd(rm, { status: x }) })));
    const sentBtn = rm.kind === "guest" ? el("button", { type: "button", class: "gl-sb" + (rm.sent ? " on" : ""), style: "--c:#3f7d3a", "aria-pressed": String(!!rm.sent), title: "Marquer comme envoyée à l'invité", onclick: () => upd(rm, { sent: !rm.sent, sent_at: rm.sent ? null : todayISO() }) }, uic("courrier", 15), " " + (rm.sent ? "Envoyée" + (rm.sent_at ? " le " + frDate(rm.sent_at) : "") : "Pas encore envoyée")) : "";
    const nameEl = guestSel ? el("div", { class: "rmh-name" }, guestSel) : el("div", { class: "rmh-name" }, inp("Nom du modèle", rm.name, v => v && upd(rm, { name: v }, true)));
    const prof = inp("Profil", rm.profile, v => upd(rm, { profile: v }, true), { list: "rm-profiles", placeholder: "Profil (témoins, famille…)" });
    msgI.rows = 1; msgI.placeholder = "Petit mot personnel imprimé en haut de la feuille (facultatif)";
    wrap.append(el("div", { class: "rm-head2" },
      el("div", { class: "rmh-top" }, nameEl, el("div", { class: "rmh-prof" }, uic("famille", 15), prof, el("datalist", { id: "rm-profiles" }, ...RM_PROFILES.map(pp => el("option", { value: pp }))))),
      el("div", { class: "rmh-mid" }, stSeg, sentBtn), msgI),
      el("div", { class: "rm-act" },
        (orgState.rmPrint = () => rmPrint(rm, steps, who), ""),
        rm.kind === "guest" ? el("button", { type: "button", class: "ibtn", "aria-label": "Envoyer par e-mail", disabled: !g || !steps.length, title: (rm.sent ? "Renvoyer" : "Envoyer") + " le planning à l'invité par e-mail", onclick: async e => {
          let addr = String(g.email || "").trim();
          if (!isMail(addr)) { addr = (window.prompt("Adresse e-mail de " + nm(rm) + " :") || "").trim(); if (!addr) return; if (!isMail(addr)) { showToast("Cette adresse e-mail n'est pas valide."); return; } }
          if (!window.confirm((rm.sent ? "Cette feuille a déjà été envoyée. La renvoyer à " : "Envoyer la feuille de route à ") + addr + " ?")) return;
          const b = e.currentTarget; b.disabled = true; b.style.opacity = ".4";
          try { const res = await sendRoadmap(rm, steps, { ...g, email: addr }, rm.sent); if (addr !== String(g.email || "").trim()) { try { await remote.from("org_guests").update({ email: addr }).eq("id", g.id); g.email = addr; } catch {} } await upd(rm, { sent: true, sent_at: todayISO() }); showToast(res === "old" ? "E-mail envoyé, mais avec l'ANCIEN design : collez la dernière version de google-apps-script.gs dans Apps Script puis « Déployer > Gérer les déploiements > Modifier > Nouvelle version »." : "✓ E-mail envoyé à " + addr + " (vérifiez aussi les spams)."); }
          catch (err) { showToast(err.message || String(err)); b.disabled = false; b.style.opacity = ""; }
        } }, uic("courrier", 18)) : "",
        el("button", { type: "button", class: "ibtn", title: rm.kind === "profile" ? "Appliquer ce modèle à des invités" : "Dupliquer pour d'autres invités", "aria-label": "Dupliquer pour d'autres invités", onclick: () => openCreate({ kind: "guest", src: rm.id, profile: rm.profile || "" }) }, uic("copie", 18)),
        rm.kind === "guest" ? el("button", { type: "button", class: "ibtn", title: "En faire un modèle de profil (famille, témoins…)", "aria-label": "En faire un modèle de profil", onclick: () => openCreate({ kind: "profile", src: rm.id, profile: rm.profile || "", name: rm.profile || "" }) }, uic("famille", 18)) : "",
        el("button", { type: "button", class: "ibtn", text: "🗑️", title: "Supprimer cette feuille", "aria-label": "Supprimer cette feuille", onclick: async () => {
          if (!window.confirm("Supprimer cette feuille de route et ses " + steps.length + " étape(s) ?")) return;
          try { await remote.from("org_timeline").delete().eq("roadmap_id", rm.id); const { error } = await remote.from("org_roadmaps").delete().eq("id", rm.id); if (error) throw error; showToast("Feuille supprimée"); go(null); } catch (e) { showToast(orgErr(e)); }
        } })));
  } else if (list.length && orgState.rmList) {   // vue d'ensemble : retrouver, filtrer, suivre
    const f = orgState.rmFilter || (orgState.rmFilter = { kind: "", status: "", sent: "" });
    const fsel = (label, key, opts) => { const s = el("select", { "aria-label": label }, ...opts.map(([v, t]) => opt(v, t))); s.value = f[key]; s.addEventListener("change", () => { f[key] = s.value; renderOrg("timeline"); }); return s; };
    const shown = list.filter(r => (!f.kind || (f.kind === "profile") === (r.kind === "profile")) && (!f.status || r.status === f.status) && (!f.sent || (f.sent === "yes") === !!r.sent));
    const nSent = gsheets.filter(r => r.sent).length, nDone = list.filter(r => r.status === "Terminée").length;
    wrap.append(el("div", { class: "rm-stats" }, el("span", { class: "sum-chip c-all" }, el("b", { text: String(gsheets.length) }), "feuilles d'invités"), el("span", { class: "sum-chip c-link" }, el("b", { text: String(profs.length) }), "modèles"), el("span", { class: "sum-chip c-ok" }, el("b", { text: String(nDone) }), "terminées"), el("span", { class: "sum-chip c-wait" }, el("b", { text: nSent + " / " + gsheets.length }), "envoyées")),
      el("div", { class: "rm-filters" }, fsel("Type", "kind", [["", "Tous les types"], ["guest", "Feuilles d'invités"], ["profile", "Modèles"]]), fsel("Avancement", "status", [["", "Tous les états"], ...RM_STATUS.map(x => [x, x])]), fsel("Envoi", "sent", [["", "Envoyées ou non"], ["yes", "Envoyées"], ["no", "Pas encore envoyées"]])));
    const t = el("table", { class: "org-table rm-tbl" }, el("thead", {}, el("tr", {}, ...["Feuille", "Profil", "Avancement", "Envoyée", "Étapes", ""].map(h => el("th", { text: h })))));
    const tb = el("tbody");
    shown.forEach(r => {
      const st = el("select", { "aria-label": "Avancement" }, ...RM_STATUS.map(x => opt(x, x))); st.value = r.status || "À faire"; st.addEventListener("change", () => upd(r, { status: st.value }));
      const sn = el("input", { type: "checkbox", "aria-label": "Envoyée" }); sn.checked = !!r.sent; sn.disabled = r.kind === "profile"; sn.addEventListener("change", () => upd(r, { sent: sn.checked, sent_at: sn.checked ? todayISO() : null }));
      tb.append(el("tr", { class: "rm-" + rmCls(r.status) }, el("td", {}, el("b", { text: nm(r) }), r.kind === "profile" ? el("small", { class: "tag", text: "modèle" }) : ""), el("td", { text: r.profile || "" }), el("td", {}, st),
        el("td", {}, r.kind === "profile" ? "" : el("label", { class: "rm-chk" }, sn, el("small", { text: r.sent && r.sent_at ? frDate(r.sent_at) : "" }))), el("td", { text: String(stepsOf(r.id).length) }),
        el("td", {}, el("button", { type: "button", class: "btn small", text: "Ouvrir", onclick: () => go(r.id) }))));
    });
    t.append(tb); wrap.append(shown.length ? el("div", { class: "tbl org-wrap" }, t) : el("p", { class: "hint", text: "Aucune feuille avec ce filtre." }));
  }
  return wrap;
}
/* --- Plusieurs plans de tables, comme des feuilles Excel : un onglet par plan --- */
async function seatCopyTables(src, planId) {
  if (!src.length) return [];
  const made = await orgStore.insert("org_tables", src.map(r => { const c = { ...r }; delete c.id; delete c.created_at; c.plan_id = planId; return c; }));
  try {   // positions libres et rotations : recopiées pour les nouvelles tables
    for (const k of ["seat_layout", "seat_rot"]) {
      let m = {}; try { m = JSON.parse((await store.getSetting(k)) || "{}") || {}; } catch {}
      let ch = false; src.forEach((r, i) => { if (m[r.id] !== undefined && made[i]) { m[made[i].id] = JSON.parse(JSON.stringify(m[r.id])); ch = true; } });
      if (ch) await store.setSetting(k, JSON.stringify(m));
    }
  } catch {}
  return made;
}
function planTabs(ctx) {
  const { plans, planId, all, mainName, ready } = ctx;
  const wrap = el("div", { class: "plan-wrap" });
  if (!ready) return el("p", { class: "hint", text: "Pour créer plusieurs plans de tables, exécutez une fois supabase-tout-en-un.sql dans Supabase, puis rechargez la page." });
  const go = id => { orgState.planId = id; orgState.planCreate = null; seatHist.undo.length = 0; seatHist.redo.length = 0; renderOrg("seating"); };
  const tabs = el("div", { class: "plan-tabs", role: "tablist", "aria-label": "Plans de tables" });
  const tab = (id, name) => el("button", { type: "button", role: "tab", class: "plan-tab" + (id === planId ? " on" : ""), "aria-selected": String(id === planId), text: name, onclick: () => go(id) });
  tabs.append(tab(null, mainName), ...plans.map(p => tab(p.id, p.name)),
    el("button", { type: "button", class: "plan-tab plan-add", text: "＋", title: "Nouveau plan de tables", "aria-label": "Nouveau plan de tables", onclick: async () => { try { const used = new Set([mainName, ...plans.map(x => x.name)]); let n = plans.length + 2; while (used.has("Plan " + n)) n++; const [row] = await orgStore.insert("org_plans", { name: "Plan " + n, position: plans.length + 1 }); go(row.id); } catch (e) { showToast(orgErr(e)); } } }));
  const cur = plans.find(p => p.id === planId), curName = cur ? cur.name : mainName;
  const tools = el("div", { class: "plan-tools" },
    el("button", { type: "button", class: "ibtn", text: "✏️", title: "Renommer ce plan", "aria-label": "Renommer ce plan", onclick: async () => {
      const v = (window.prompt("Nom du plan :", curName) || "").trim().slice(0, 60); if (!v || v === curName) return;
      try { if (cur) await orgStore.update("org_plans", cur.id, { name: v }); else await store.setSetting("seat_main_name", v); renderOrg("seating"); } catch (e) { showToast(orgErr(e)); } } }),
    el("button", { type: "button", class: "ibtn", text: "⧉", "aria-label": "Dupliquer ce plan", title: "Dupliquer ce plan (tables, invités, disposition)", onclick: () => { orgState.planCreate = { name: curName + " (copie)", src: planId || "__main__" }; renderOrg("seating"); } }),
    cur ? el("button", { type: "button", class: "ibtn", text: "🗑️", title: "Supprimer ce plan", "aria-label": "Supprimer ce plan", onclick: async () => {
      const n = all.filter(r => r.plan_id === cur.id).length;
      if (!window.confirm("Supprimer le plan « " + cur.name + " » et ses " + n + " table(s) ? Les autres plans ne sont pas touchés.")) return;
      try { await remote.from("org_tables").delete().eq("plan_id", cur.id); const { error } = await remote.from("org_plans").delete().eq("id", cur.id); if (error) throw error; showToast("Plan supprimé"); go(null); } catch (e) { showToast(orgErr(e)); } } }) : "");
  wrap.append(tabs, tools);
  if (orgState.planCreate) {
    const pre = orgState.planCreate, nameIn = el("input", { type: "text", "aria-label": "Nom du plan", placeholder: "ex. Plan B, Version mamie, Brouillon…", maxlength: "60" }); nameIn.value = pre.name || "";
    const src = el("select", { "aria-label": "Partir de" }, el("option", { value: "", text: "D'un plan vide" }), el("option", { value: "__main__", text: "D'une copie de « " + mainName + " »" }), ...plans.map(p => el("option", { value: p.id, text: "D'une copie de « " + p.name + " »" }))); src.value = pre.src || "";
    const msg = el("p", { class: "msg", role: "status", hidden: true });
    const ok = el("button", { type: "button", class: "btn small solid", text: "Créer le plan", onclick: async () => {
      const name = nameIn.value.trim(); if (!name) { showMsg(msg, "Donnez un nom au plan.", "err"); return; }
      ok.disabled = true;
      try {
        const [row] = await orgStore.insert("org_plans", { name, position: plans.length + 1 });
        if (src.value) { const sid = src.value === "__main__" ? null : src.value; await seatCopyTables(all.filter(r => (r.plan_id || null) === sid), row.id); }
        showToast("Plan « " + name + " » créé"); go(row.id);
      } catch (e) { showMsg(msg, orgErr(e), "err"); ok.disabled = false; }
    } });
    wrap.append(el("div", { class: "plan-create" }, el("label", {}, el("span", { text: "Nom" }), nameIn), el("label", {}, el("span", { text: "Départ" }), src), ok, el("button", { type: "button", class: "btn small", text: "Annuler", onclick: () => { orgState.planCreate = null; renderOrg("seating"); } }), msg));
  }
  return wrap;
}
/* --- Invités : liste visuelle et synthétique ; la fiche s'ouvre au clic, le crayon permet de modifier --- */
const G_COL = { OUI: "#3f7d3a", NON: "#b3402f", ATT: "#c58a1a" }, G_LAB = { OUI: "Présent(e)", NON: "Absent(e)", ATT: "En attente" };
const G_ENVOI = { "Courrier": "courrier", "Lien": "lien", "Remise en main": "main" };
const guestEdit = new Set();
const guestKid = r => { const n = parseInt(String(r.age || "").replace(/[^\d]/g, ""), 10); return !isNaN(n) && n <= 12; };
async function saveGuest(r, patch, rows) {
  const old = guestDisplay(r);
  await orgStore.update("org_guests", r.id, patch); Object.assign(r, patch);
  if (patch.nom !== undefined || patch.prenom !== undefined) { const nb = await renameSeated(old, guestDisplay(r), rows.filter(x => x.id !== r.id && guestDisplay(x) === old).length); if (nb) showToast("Nom mis à jour aussi dans le plan de tables"); }
  if (patch.presence === "NON") { const n = await purgeAbsentSeated(); orgState.needPurge = false; orgState.purgeAt = Date.now(); if (n) showToast(guestDisplay(r) + " retiré(e) du plan de tables"); }
}
function guestsView(rows) {
  const F = orgState.filter; F.gflags = F.gflags || {};
  const wrap = el("div", { class: "gl" });
  const c = f => rows.filter(f).length;
  const cnt = { all: rows.length, OUI: c(r => r.presence === "OUI"), ATT: c(r => !r.presence || r.presence === "ATT"), NON: c(r => r.presence === "NON") };
  const flagDefs = [["mairie", "mairie", "Mairie", r => !!r.presence_mairie], ["alg", "allergie", "Allergies", r => !!(r.allergie && r.allergie.trim())], ["kid", "enfant", "Enfants", guestKid], ["unsent", "courrier", "Invitation à envoyer", r => !!r.envoi && !r.invite_sent_at], ["chk", "question", "À vérifier", r => !!r.a_verifier]];
  // ---- barre d'outils
  const q = el("input", { type: "search", class: "gl-q", placeholder: "Rechercher…", "aria-label": "Rechercher un invité" }); q.value = F.gq || "";
  const stat = el("div", { class: "gl-chips", role: "group", "aria-label": "Présence" });
  const sChip = (v, label, n) => { const b = el("button", { type: "button", class: "gl-chip s-" + (v || "all") + ((F.gp || "") === v ? " on" : ""), "aria-pressed": String((F.gp || "") === v) }, el("b", { text: String(n) }), " " + label); b.addEventListener("click", () => { F.gp = (F.gp || "") === v ? "" : v; paintFilters(); apply(); }); return b; };
  const fl = el("div", { class: "gl-chips gl-flags", role: "group", "aria-label": "Critères" });
  const sheetSt = (sheetStatusEl = el("small", { class: "sheet-status", text: "" }));
  let kept = false; try { kept = !!localStorage.getItem(INVITE_KEY_LS + ":keep"); } catch {}
  if (kept) { sheetSt.textContent = "Synchronisation automatique activée"; if (!window.__sheetOpenSynced) { window.__sheetOpenSynced = true; setTimeout(() => syncSheet(true), 800); } }
  const addBox = el("form", { class: "gl-add", hidden: true, novalidate: true });
  const aPre = el("input", { type: "text", placeholder: "Prénom *", "aria-label": "Prénom", required: true }), aNom = el("input", { type: "text", placeholder: "Nom de famille", "aria-label": "Nom de famille" });
  const aTel = el("input", { type: "text", placeholder: "Téléphone", "aria-label": "Téléphone" }), aAge = el("input", { type: "text", placeholder: "Âge (ex. 8 ans)", "aria-label": "Âge" });
  const aAlg = el("input", { type: "text", placeholder: "Allergie", "aria-label": "Allergie" }), aAdr = el("input", { type: "text", placeholder: "Adresse", "aria-label": "Adresse" });
  const sel2 = (label, opts, def) => { const x = el("select", { "aria-label": label }, ...opts.map(([v, t]) => el("option", { value: v, text: t }))); x.value = def; return x; };
  const aPres = sel2("Présence cérémonie", [["ATT", "Cérémonie : en attente"], ["OUI", "Cérémonie : présent(e)"], ["NON", "Cérémonie : absent(e)"]], "ATT");
  const aMai = sel2("Mairie", [["", "Mairie : non invité(e)"], ["ATT", "Mairie : en attente"], ["OUI", "Mairie : présent(e)"], ["NON", "Mairie : absent(e)"]], "");
  const aEnv = sel2("Mode d'invitation", [["", "Invitation : aucune"], ...ORG.guests.fields.find(f => f.k === "envoi").o.map(o => [o, "Invitation : " + o])], "");
  const aNote = el("input", { type: "text", placeholder: "Notes", "aria-label": "Notes" });
  addBox.append(el("h4", { text: "Nouvel invité" }), el("div", { class: "gl-add-grid" }, aPre, aNom, aTel, aAge, aAlg, aAdr, aPres, aMai, aEnv, aNote), el("button", { type: "submit", class: "btn solid small", text: "Ajouter" }));
  addBox.addEventListener("submit", async ev => {
    ev.preventDefault(); const p = aPre.value.trim(); if (!p) { aPre.focus(); return; }
    const v = x => x.value.trim() || null;
    try { await orgStore.insert("org_guests", { prenom: p, nom: v(aNom), tel: v(aTel), age: v(aAge), allergie: v(aAlg), adresse: v(aAdr), notes: v(aNote), presence: aPres.value, presence_mairie: aMai.value || null, envoi: aEnv.value || null, position: rows.reduce((m, r) => Math.max(m, r.position || 0), 0) + 1 }); renderOrg("guests"); } catch (e) { showToast(orgErr(e)); }
  });
  orgState.fab = () => { addBox.hidden = !addBox.hidden; if (!addBox.hidden) aPre.focus(); };
  const tools = el("div", { class: "gl-tools" }, q, stat, fl, el("span", { class: "gl-sp" }),
    el("button", { type: "button", class: "ibtn", title: (F.gsort || "list") === "az" ? "Revenir à l'ordre de ma liste" : "Trier de A à Z", "aria-label": "Changer l'ordre", text: (F.gsort || "list") === "az" ? "A→Z" : "↕", onclick: () => { F.gsort = (F.gsort || "list") === "az" ? "list" : "az"; renderOrg("guests"); } }),
    el("a", { class: "ibtn", href: SHEET_URL, target: "_blank", rel: "noopener noreferrer", title: "Ouvrir le Google Sheet", "aria-label": "Ouvrir le Google Sheet", text: "📄" }),
    el("button", { type: "button", class: "ibtn", title: "Synchroniser le Google Sheet (le site fait foi : présences, allergies, téléphones, adresses, âges ; rien n'est supprimé dans le tableur)", "aria-label": "Synchroniser le Google Sheet", text: "🔄", onclick: () => syncSheet(false) }), sheetSt);
  const paintFilters = () => {
    stat.replaceChildren(sChip("", "Tous", cnt.all), sChip("OUI", "Présents", cnt.OUI), sChip("ATT", "En attente", cnt.ATT), sChip("NON", "Absents", cnt.NON));
    fl.replaceChildren(...flagDefs.filter(([k, , , f]) => k !== "chk" || c(f)).map(([k, ico, label, f]) => { const b = el("button", { type: "button", class: "gl-chip fl" + (F.gflags[k] ? " on" : ""), title: label, "aria-pressed": String(!!F.gflags[k]) }, uic(ico, 15), " " + c(f)); b.addEventListener("click", () => { F.gflags[k] = !F.gflags[k]; paintFilters(); apply(); }); return b; }));
  };
  // ---- liste
  const list = el("div", { class: "gl-list" });
  const itemFor = r => {
    const open = orgOpen.has(r.id), ed = guestEdit.has(r.id), st = r.presence || "ATT";
    const it = el("div", { class: "gl-item st-" + st + (open ? " open" : "") + (NEWS.prev.guests && r.responded_at && r.responded_at > NEWS.prev.guests ? " is-new" : ""), "data-rid": r.id, style: "--c:" + G_COL[st] });
    const nameEl = el("div", { class: "gl-name" }, el("b", { text: r.prenom || "—" }), " ", el("span", { text: (r.nom || "").toUpperCase() }));
    const badges = el("div", { class: "gl-badges" });
    // emplacements fixes (toujours dans le même ordre) : invitation, allergie, enfant, mairie, à vérifier
    const slot = n => el("span", { class: "gl-slot" }, n || "");
    const alg = r.allergie && r.allergie.trim();
    badges.append(
      slot(r.envoi ? el("span", { class: "gl-b env" + (r.invite_sent_at ? " sent" : ""), title: r.envoi + (r.invite_sent_at ? (r.envoi === "Remise en main" ? " : effectuée le " : " : envoyé le ") + frDate(String(r.invite_sent_at).slice(0, 10)) : (r.envoi === "Remise en main" ? " : pas encore effectuée" : " : pas encore envoyé")) }, uic(G_ENVOI[r.envoi] || "courrier", 17)) : null),
      slot(alg ? el("span", { class: "gl-b alg", title: "Allergie : " + r.allergie.trim() }, uic("allergie", 17)) : null),
      slot(guestKid(r) ? el("span", { class: "gl-b kid", title: "Enfant" + (r.age ? " (" + r.age + ")" : "") }, uic("enfant", 18)) : null),
      slot(r.presence_mairie ? el("span", { class: "gl-b mai", style: "--c:" + G_COL[r.presence_mairie], title: "Mairie : " + (G_LAB[r.presence_mairie] || "") }, uic("mairie", 17)) : null),
      slot(r.a_verifier ? el("span", { class: "gl-b chk", title: "Réponse reçue du site, à vérifier" }, uic("question", 17)) : null));
    if (alg) badges.append(el("small", { class: "gl-alg-txt", text: r.allergie.trim() }));
    const head = el("div", { class: "gl-head", role: "button", tabindex: "0", "aria-expanded": String(open) }, el("span", { class: "gl-dot", title: G_LAB[st] }), nameEl, badges, el("span", { class: "gl-pill", text: G_LAB[st] }),
      el("button", { type: "button", class: "ibtn sm", title: "Modifier", "aria-label": "Modifier " + guestDisplay(r), text: "✏️", onclick: e => { e.stopPropagation(); orgOpen.add(r.id); if (guestEdit.has(r.id)) guestEdit.delete(r.id); else guestEdit.add(r.id); redraw(r); } }),
      el("button", { type: "button", class: "ibtn sm", title: "Supprimer", "aria-label": "Supprimer " + guestDisplay(r), text: "🗑️", onclick: async e => { e.stopPropagation(); if (!window.confirm("Supprimer " + guestDisplay(r) + " de la liste ?")) return; try { await orgStore.remove("org_guests", r.id); orgOpen.delete(r.id); guestEdit.delete(r.id); renderOrg("guests"); } catch (er) { showToast(orgErr(er)); } } }));
    const toggle = () => { if (orgOpen.has(r.id)) orgOpen.delete(r.id); else orgOpen.add(r.id); redraw(r); };
    head.addEventListener("click", toggle); head.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target === head) { e.preventDefault(); toggle(); } });
    it.append(head);
    if (open) it.append(ed ? guestForm(r) : guestCard(r));
    it.dataset.q = norm(guestDisplay(r) + " " + (r.nom || "")); return it;
  };
  const upd = async (r, patch) => { try { await saveGuest(r, patch, rows); redraw(r); paintFilters(); } catch (e) { showToast(orgErr(e)); } };
  const seg = (r, key, opts, cur) => el("div", { class: "gl-seg", role: "group" }, ...opts.map(([v, label, col]) => el("button", { type: "button", class: "gl-sb" + (cur === v ? " on" : ""), style: "--c:" + col, "aria-pressed": String(cur === v), text: label, onclick: () => upd(r, { [key]: v }) })));
  const guestCard = r => {
    const box = el("div", { class: "gl-card" });
    const row = (label, val) => val ? el("div", { class: "gl-kv" }, el("span", { text: label }), el("b", { text: val })) : "";
    const quick = el("div", { class: "gl-quick" },
      el("div", {}, el("span", { class: "gl-ql", text: "Cérémonie" }), seg(r, "presence", [["OUI", "Présent", G_COL.OUI], ["ATT", "En attente", G_COL.ATT], ["NON", "Absent", G_COL.NON]], r.presence || "ATT")),
      el("div", {}, el("span", { class: "gl-ql", text: "Mairie" }), seg(r, "presence_mairie", [["", "Non invité", "#8a8a7a"], ["OUI", "Présent", G_COL.OUI], ["ATT", "En attente", G_COL.ATT], ["NON", "Absent", G_COL.NON]], r.presence_mairie || "")),
      r.envoi ? el("div", {}, el("span", { class: "gl-ql", text: "Invitation" }), el("button", { type: "button", class: "gl-sb wide" + (r.invite_sent_at ? " on" : ""), style: "--c:" + G_COL.OUI, "aria-pressed": String(!!r.invite_sent_at), onclick: () => upd(r, { invite_sent_at: r.invite_sent_at ? null : new Date().toISOString() }) }, uic(G_ENVOI[r.envoi] || "courrier", 15), " " + (r.invite_sent_at ? (r.envoi === "Remise en main" ? "Remise le " : "Envoyé le ") + frDate(String(r.invite_sent_at).slice(0, 10)) : (r.envoi === "Remise en main" ? "Marquer comme remise" : "Marquer comme envoyé")))) : "");
    box.append(quick, el("div", { class: "gl-kvs" }, row("Téléphone", r.tel), row("Adresse", r.adresse), row("Âge", r.age), row("Mode d'invitation", r.envoi), row("Allergie", r.allergie), row("Notes", r.notes)));
    if (!box.querySelector(".gl-kv")) box.append(el("p", { class: "hint", text: "Aucun autre détail." }));
    return box;
  };
  const guestForm = r => {
    const g = el("div", { class: "gl-form" });
    ORG.guests.fields.filter(f => f.k !== "email" && f.k !== "presence" && f.k !== "presence_mairie" && f.k !== "a_verifier" && f.k !== "envoi").forEach(f => {
      const inp = fieldInput(f, r[f.k], r);
      inp.addEventListener("change", async () => { try { const v = readInput(f, inp); await saveGuest(r, { [f.k]: v }, rows); paintFilters(); const it = list.querySelector('[data-rid="' + r.id + '"]'); if (it) { const h = it.querySelector(".gl-head"); const nu = itemFor(r); h.replaceWith(nu.querySelector(".gl-head")); } } catch (e) { showToast(orgErr(e)); } });
      g.append(el("label", { class: "gl-f " + (f.k === "notes" || f.k === "allergie" || f.k === "adresse" ? "wide" : "") }, el("span", { text: f.l }), inp));
    });
    const envSel = fieldInput(ORG.guests.fields.find(f => f.k === "envoi"), r.envoi, r); envSel.addEventListener("change", async () => { try { await saveGuest(r, { envoi: readInput({ t: "select" }, envSel) }, rows); redraw(r); } catch (e) { showToast(orgErr(e)); } });
    g.append(el("label", { class: "gl-f" }, el("span", { text: "Mode d'invitation" }), envSel));
    const chk = el("label", { class: "gl-f chkrow" }, el("input", { type: "checkbox" }), el("span", { text: "À vérifier" })); chk.querySelector("input").checked = !!r.a_verifier; chk.querySelector("input").addEventListener("change", e => upd(r, { a_verifier: e.target.checked }));
    g.append(chk, el("div", { class: "gl-done" }, el("button", { type: "button", class: "btn small solid", text: "✓ Terminé", onclick: () => { guestEdit.delete(r.id); redraw(r); } })));
    return g;
  };
  const redraw = r => { const old = list.querySelector('[data-rid="' + r.id + '"]'); const nu = itemFor(r); if (old) old.replaceWith(nu); apply(); };
  const apply = () => {
    F.gq = q.value; const t = norm(q.value); let n = 0;
    rows.forEach(r => {
      const it = list.querySelector('[data-rid="' + r.id + '"]'); if (!it) return;
      const okS = !F.gp || (F.gp === "ATT" ? (!r.presence || r.presence === "ATT") : r.presence === F.gp), okQ = !t || it.dataset.q.includes(t), okF = flagDefs.every(([k, , , f]) => !F.gflags[k] || f(r));
      it.hidden = !(okS && okQ && okF); if (!it.hidden) n++;
    });
    empty.hidden = n > 0; count.textContent = n === rows.length ? "" : n + " / " + rows.length;
  };
  const count = el("small", { class: "gl-count" }), empty = el("p", { class: "empty", hidden: true, text: "Aucun invité avec ces critères." });
  rows.forEach(r => list.append(itemFor(r)));
  q.addEventListener("input", apply);
  paintFilters(); wrap.append(tools, visBar([[cnt.OUI, G_COL.OUI, "Présents"], [cnt.ATT, G_COL.ATT, "En attente"], [cnt.NON, G_COL.NON, "Absents"]]), addBox, count, list, empty); apply();
  if (!rows.length) wrap.append(el("div", { class: "empty-ico" }, icon("Agneau couché", 44)), el("p", { class: "empty", text: "Aucun invité. Ajoutez le premier avec ＋." }));
  return wrap;
}
/* --- Listes en lignes (Jour J, Tâches) : lignes synthétiques colorées ; la fiche s'ouvre au clic, le crayon permet de modifier --- */
function linesView(cfg) {
  const { M, rows, key } = cfg, list = el("div", { class: "gl-list ln-list" + (cfg.listClass ? " " + cfg.listClass : "") });
  const upd = async (r, patch) => { try { const p2 = cfg.patch ? cfg.patch(r, patch) : patch; await orgStore.update(M.table, r.id, p2); Object.assign(r, p2); redraw(r); } catch (e) { showToast(orgErr(e)); } };
  const redraw = r => { const old = list.querySelector('[data-rid="' + r.id + '"]'); if (old) old.replaceWith(item(r)); };
  const headOf = (r, open) => {
    const lead = cfg.lead ? cfg.lead(r, upd) : "", pill = cfg.pill ? cfg.pill(r) : null;
    const head = el("div", { class: "gl-head", role: "button", tabindex: "0", "aria-expanded": String(open) }, lead, cfg.title(r), el("div", { class: "gl-badges" }, ...cfg.badges(r)),
      pill ? el("span", { class: "gl-pill", style: pill.color ? "background:" + pill.color : "", text: pill.text }) : "",
      ...(cfg.actions ? cfg.actions(r) : []),
      el("button", { type: "button", class: "ibtn sm", title: "Modifier", "aria-label": "Modifier", text: "✏️", onclick: e => { e.stopPropagation(); orgOpen.add(r.id); if (guestEdit.has(r.id)) guestEdit.delete(r.id); else guestEdit.add(r.id); redraw(r); } }),
      el("button", { type: "button", class: "ibtn sm", title: "Supprimer", "aria-label": "Supprimer", text: "🗑️", onclick: async e => { e.stopPropagation(); if (!window.confirm("Supprimer « " + (r[cfg.titleKey] || "cette ligne") + " » ?")) return; try { await orgStore.remove(M.table, r.id); orgOpen.delete(r.id); guestEdit.delete(r.id); renderOrg(key); } catch (er) { showToast(orgErr(er)); } } }));
    const hasMore = () => !!cfg.quick || cfg.kv(r).some(([, v]) => v);
    const toggle = () => { if (!hasMore()) { orgOpen.add(r.id); if (guestEdit.has(r.id)) { guestEdit.delete(r.id); orgOpen.delete(r.id); } else guestEdit.add(r.id); redraw(r); return; } if (orgOpen.has(r.id)) orgOpen.delete(r.id); else orgOpen.add(r.id); redraw(r); };   // rien de plus à montrer : un clic ouvre directement la modification
    head.addEventListener("click", toggle); head.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target === head) { e.preventDefault(); toggle(); } });
    return head;
  };
  const card = r => {
    const box = el("div", { class: "gl-card" });
    if (cfg.quick) { const q = cfg.quick(r, upd); if (q) box.append(el("div", { class: "gl-quick" }, q)); }
    const kvs = cfg.kv(r).filter(([, v]) => v);
    box.append(kvs.length ? el("div", { class: "gl-kvs" }, ...kvs.map(([l, v]) => el("div", { class: "gl-kv" }, el("span", { text: l }), el("b", { text: v })))) : el("p", { class: "hint", text: "Aucun autre détail." }));
    return box;
  };
  const form = r => {
    const g = el("div", { class: "gl-form" });
    M.fields.filter(f => f.t !== "check" && !f.noform && !(cfg.skip || []).includes(f.k)).forEach(f => {
      if (f.k === "game") {   // plusieurs jeux sur une même étape : on coche ceux qu'on veut
        const chosen = new Set(gamesOf(r)), all = [...new Set([...f.o, ...chosen])];
        const box = el("div", { class: "gm-pick" });
        const save = async () => { try { const v = [...chosen].join(GSEP) || null; await orgStore.update(M.table, r.id, { game: v }); r.game = v; const it = list.querySelector('[data-rid="' + r.id + '"]'); if (it) it.querySelector(".gl-head").replaceWith(headOf(r, true)); } catch (e) { showToast(orgErr(e)); } };
        all.forEach(n => { const b = el("button", { type: "button", class: "gm-chip" + (chosen.has(n) ? " on" : ""), "aria-pressed": String(chosen.has(n)), text: n, onclick: () => { if (chosen.has(n)) chosen.delete(n); else chosen.add(n); b.classList.toggle("on", chosen.has(n)); b.setAttribute("aria-pressed", String(chosen.has(n))); save(); } }); box.append(b); });
        if (!all.length) box.append(el("small", { class: "hint", text: "Ajoutez des jeux dans l'onglet Jeux" }));
        g.append(el("div", { class: "gl-f wide" }, el("span", { text: "Jeux / activités prévus (cliquez pour en ajouter plusieurs)" }), box)); return;
      }
      const inp = fieldInput(f, r[f.k], r);
      const commit = async () => { try { const v = readInput(f, inp); await orgStore.update(M.table, r.id, cfg.patch ? cfg.patch(r, { [f.k]: v }) : { [f.k]: v }); Object.assign(r, cfg.patch ? cfg.patch(r, { [f.k]: v }) : { [f.k]: v }); const it = list.querySelector('[data-rid="' + r.id + '"]'); if (it) { it.style.setProperty("--c", cfg.color(r)); it.className = "gl-item ln-item " + (cfg.cls ? cfg.cls(r) : "") + (orgOpen.has(r.id) ? " open" : ""); it.querySelector(".gl-head").replaceWith(headOf(r, true)); } } catch (e) { showToast(orgErr(e)); } };
      if (f.t === "time" || f.t === "date" || f.t === "number") { let tm = null; const flush = () => { if (tm) { clearTimeout(tm); tm = null; commit(); } }; inp.addEventListener("change", () => { clearTimeout(tm); tm = setTimeout(flush, 1400); }); inp.addEventListener("blur", flush); }
      else inp.addEventListener("change", commit);
      g.append(el("label", { class: "gl-f" + (f.t === "long" || f.wide ? " wide" : "") }, el("span", { text: f.l }), inp));
    });
    g.append(el("div", { class: "gl-done" }, el("button", { type: "button", class: "btn small solid", text: "Terminé", onclick: () => { guestEdit.delete(r.id); renderOrg(key); } })));
    return g;
  };
  const item = r => {
    const open = orgOpen.has(r.id), ed = guestEdit.has(r.id);
    const it = el("div", { class: "gl-item ln-item " + (cfg.cls ? cfg.cls(r) : "") + (open ? " open" : ""), "data-rid": r.id, style: "--c:" + cfg.color(r) });
    it.append(headOf(r, open)); if (open) it.append(ed ? form(r) : card(r));
    return it;
  };
  let lastG = null; const gc = {}; if (cfg.group) rows.forEach(r => { const g = cfg.group(r); gc[g] = (gc[g] || 0) + 1; });
  rows.forEach(r => { if (cfg.group) { const g = cfg.group(r); if (g !== lastG) { lastG = g; if (g) list.append(el("h3", { class: "org-grp", text: g + " · " + gc[g] })); } } list.append(item(r)); });
  return list;
}
const tlMins = t => { if (!t) return null; const [h, m] = String(t).split(":").map(Number); return h * 60 + (m || 0); };
const GSEP = " | ", gamesOf = r => String(r.game || "").split(GSEP).map(x => x.trim()).filter(Boolean);
const tlDur = r => { const a = tlMins(r.time), b = tlMins(r.end_time); if (a == null || b == null || b <= a) return ""; const d = b - a; return d >= 60 ? Math.floor(d / 60) + " h" + (d % 60 ? " " + String(d % 60).padStart(2, "0") : "") : d + " min"; };
const slotW = (node, w) => el("span", { class: "slotw" + (w ? "" : " flex"), style: w ? "width:" + w + "px" : "" }, node || "");
function lineCfg(key, M, rows) {
  if (key === "timeline") return { key, M, rows, titleKey: "title", color: r => KIND_COL[r.kind] || KIND_COL["Autre"],
    lead: r => el("span", { class: "ln-time" }, el("b", { text: rmHm(r.time) }), r.end_time ? el("b", { class: "ln-end", text: "→ " + rmHm(r.end_time) }) : el("small", { text: "fin ?" })),
    title: r => el("b", { class: "ln-title", text: r.title || "—" }),
    badges: r => [slotW(r.kind ? el("span", { class: "gl-b ln-kind", text: r.kind }) : "", 170), slotW(tlDur(r) ? el("span", { class: "gl-b ln-dur", text: tlDur(r) }) : "", 90), slotW(r.place ? el("span", { class: "gl-b place", title: r.place }, uic("lieu", 13), " " + r.place) : "", 0), slotW(gamesOf(r).length ? el("span", { class: "gl-games" }, ...gamesOf(r).map(g => el("span", { class: "gl-b", title: g }, uic("fete", 14), " " + g))) : "", 0)],
    kv: r => [["Qui", r.who], ["Notes", r.notes]] };
  const late = r => !r.done && r.due && r.due < todayISO();
  const monthOf = r => { if (statusOf(r) === "Terminé") return "Terminées"; if (!r.due) return "Sans échéance"; const d = new Date(r.due + "T12:00:00"); const m = d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }); return m.charAt(0).toUpperCase() + m.slice(1); };
  const rel = r => { const n = daysBetween(todayISO(), r.due); return n === 0 ? "aujourd'hui" : n === 1 ? "demain" : n > 1 ? (n <= 60 ? "dans " + n + " j" : "dans " + Math.round(n / 30) + " mois") : n === -1 ? "hier" : "il y a " + Math.abs(n) + " j"; };
  return { key, M, rows, titleKey: "title", skip: ["status"], group: monthOf, color: r => late(r) ? "#b3402f" : statusOf(r) === "Terminé" ? "#3f7d3a" : statusOf(r) === "En cours" ? "#3d6a97" : statusOf(r) === "En attente de retour" ? "#c58a1a" : "#8a8a7a",
    cls: r => "tk-" + (late(r) ? "late" : statusOf(r) === "Terminé" ? "done" : statusOf(r) === "En cours" ? "run" : statusOf(r) === "En attente de retour" ? "wait" : "todo"),
    patch: (r, p) => { const q = { ...p }; if ("done" in q) q.status = q.done ? "Terminé" : (statusOf(r) === "Terminé" ? "À faire" : statusOf(r)); if ("status" in q) q.done = q.status === "Terminé"; return q; },
    lead: (r, upd) => {
      const cb = el("input", { type: "checkbox", "aria-label": "Fait" }); cb.checked = statusOf(r) === "Terminé"; cb.addEventListener("click", e => e.stopPropagation()); cb.addEventListener("change", () => upd(r, { done: cb.checked }));
      const d = r.due ? new Date(r.due + "T12:00:00") : null, n = r.due ? daysBetween(todayISO(), r.due) : null, done = statusOf(r) === "Terminé";
      const tone = done ? "done" : !d ? "none" : n < 0 ? "late" : n <= 14 ? "soon" : "far";
      const tile = el("span", { class: "tk-tile " + tone, title: d ? frDate(r.due) : "Sans échéance" }, d ? el("small", { text: d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "") }) : el("small", { text: "date" }), el("b", { text: d ? String(d.getDate()) : "—" }), d ? el("em", { text: String(d.getFullYear()) }) : "");
      return el("span", { class: "ln-check" }, cb, tile);
    },
    title: r => el("b", { class: "ln-title" + (statusOf(r) === "Terminé" ? " done" : ""), text: r.title || "—" }),
    badges: r => [slotW(r.cat ? el("span", { class: "gl-b catb", style: "--c2:" + catCol(r.cat), text: r.cat }) : "", 215), slotW(r.due && statusOf(r) !== "Terminé" ? el("span", { class: "gl-b" + (late(r) ? " ln-late" : "") }, rel(r)) : "", 110), slotW(r.who && r.who !== "Les deux" ? el("span", { class: "gl-b", text: r.who }) : "", 100)],
    pill: r => ({ text: late(r) ? "En retard" : statusOf(r), color: late(r) ? "#b3402f" : null }),
    quick: (r, upd) => el("div", { class: "tk-quick" }, el("div", {}, el("span", { class: "gl-ql", text: "Échéance" }), (() => { const d = el("input", { type: "date", "aria-label": "Échéance", class: "tk-date" }); d.value = r.due || ""; d.addEventListener("change", async () => { try { await orgStore.update(M.table, r.id, { due: d.value || null }); r.due = d.value || null; renderOrg("tasks"); } catch (e) { showToast(orgErr(e)); } }); return d; })()), el("div", {}, el("span", { class: "gl-ql", text: "Avancement" }), el("div", { class: "gl-seg" }, ...STATUS_TASK.map(st => el("button", { type: "button", class: "gl-sb" + (statusOf(r) === st ? " on" : ""), style: "--c:" + ({ "À faire": "#8a8a7a", "En cours": "#3d6a97", "En attente de retour": "#c58a1a", "Terminé": "#3f7d3a" }[st]), text: st, onclick: () => upd(r, { status: st }) }))))),
    kv: r => [["Qui", r.who], ["Catégorie", r.cat], ["Notes", r.notes]] };
}
/* Petite image du produit quand un lien est renseigné (image de la page, via le service d'aperçu Microlink ; masquée si indisponible) */
const thumbCache = (() => { try { return JSON.parse(localStorage.getItem("mariage:thumbs") || "{}"); } catch { return {}; } })();
const thumbSave = () => { try { localStorage.setItem("mariage:thumbs", JSON.stringify(thumbCache)); } catch {} };
function decoThumb() { return ""; }   // miniatures retirées (affichage instable)
/* Tables : une ligne par table avec toutes les infos (forme, remplissage, liste des invités) ; « cible » = la montrer sur le plan */
async function seatLocate(id) {
  orgState.seatView = "plan"; await renderOrg("seating");
  const t = document.querySelector('[data-tid="' + id + '"]'); if (!t) return;
  t.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" }); t.classList.add("flash"); setTimeout(() => t.classList.remove("flash"), 2400);
}
function tablesCfg(M, rows) {
  const cap = r => Number(r.capacity) || 0, hon = r => /honneur/i.test(r.name || ""), used = r => guestsOf(r).length + (hon(r) ? 2 : 0);
  const state = r => { const c = cap(r), u = used(r); return c && u > c ? "over" : c && u >= c ? "full" : u ? "part" : "empty"; };
  const COL = { over: "#b3402f", full: "#3f7d3a", part: "#c58a1a", empty: "#8a8a7a" };
  const swap = async (r, d) => { const o = rows[rows.indexOf(r) + d]; if (!o) return; try { await orgStore.update(M.table, r.id, { position: o.position }); await orgStore.update(M.table, o.id, { position: r.position }); renderOrg("seating"); } catch (e) { showToast(orgErr(e)); } };
  return { key: "seating", M, rows, titleKey: "name", listClass: "tb-list", color: r => COL[state(r)], cls: r => "tb-" + state(r),
    lead: r => el("span", { class: "tb-move" },
      el("button", { type: "button", class: "ibtn sm", title: "Monter", "aria-label": "Monter la table", disabled: rows.indexOf(r) === 0, onclick: e => { e.stopPropagation(); swap(r, -1); } }, uic("haut", 14)),
      el("button", { type: "button", class: "ibtn sm", title: "Descendre", "aria-label": "Descendre la table", disabled: rows.indexOf(r) === rows.length - 1, onclick: e => { e.stopPropagation(); swap(r, 1); } }, uic("bas", 14))),
    title: r => el("b", { class: "ln-title tb-name", text: r.name || "—" }),
    badges: r => [el("span", { class: "gl-b", text: r.shape || "Ronde" }), el("span", { class: "gl-b tb-count " + state(r), title: "Places occupées / places", text: used(r) + " / " + (cap(r) || "?") }), ...guestsOf(r).map(g => el("span", { class: "tb-g", text: g }))],
    actions: r => [el("button", { type: "button", class: "ibtn sm", title: "Voir cette table sur le plan", "aria-label": "Voir cette table sur le plan", onclick: e => { e.stopPropagation(); seatLocate(r.id); } }, uic("cible", 15))],
    kv: r => [["Notes", r.notes], ["Places en bout de table", Number(r.ends) ? String(r.ends) : ""]] };
}
/* Onglets façon feuilles (Jeux : programme retenu / gestion) */
function sheetTabs(items, cur, set) {
  return el("div", { class: "plan-wrap" }, el("div", { class: "plan-tabs", role: "tablist" }, ...items.map(([k, l]) => el("button", { type: "button", role: "tab", class: "plan-tab" + (cur === k ? " on" : ""), "aria-selected": String(cur === k), text: l, onclick: () => { set(k); renderOrg(orgState.key); } }))));
}
const gamesTabs = () => sheetTabs([["prog", "Programme retenu"], ["all", "Gestion des jeux"]], orgState.gamesView || "prog", v => { orgState.gamesView = v; });
/* teinte de la ligne selon l'état (déco, jeux, prestataires) */
const cardTone = (key, r) => {
  if (key === "deco") return r.sold ? "dc-sold" : r.for_sale ? "dc-sale" : decoBought(r) ? "dc-done" : "dc-todo";
  if (key === "games") return r.chosen ? (r.ready ? "gm-ready" : "gm-chosen") : "gm-idea";
  if (key === "vendors") return RETAINED.includes(r.status) ? "vd-ok" : r.status === "Refusé (NON)" ? "vd-no" : /attente|donner/i.test(r.status || "") ? "vd-wait" : "vd-none";
  return "";
};
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "lien"; } };
/* Vue calendrier des tâches : un mois à la fois, chaque tâche sur son jour d'échéance */
function tasksCalendar(rows, M) {
  const now = new Date(), st = orgState.cal || (orgState.cal = { y: now.getFullYear(), m: now.getMonth() });
  const first = new Date(st.y, st.m, 1), startOff = (first.getDay() + 6) % 7, days = new Date(st.y, st.m + 1, 0).getDate();
  const iso = d => st.y + "-" + String(st.m + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  const by = {}; rows.forEach(r => { if (r.due) (by[r.due] = by[r.due] || []).push(r); });
  const tone = r => { const late = statusOf(r) !== "Terminé" && r.due < todayISO(); return late ? "#b3402f" : statusOf(r) === "Terminé" ? "#3f7d3a" : statusOf(r) === "En cours" ? "#3d6a97" : statusOf(r) === "En attente de retour" ? "#c58a1a" : "#8a8a7a"; };
  const quickAdd = (cell, key) => {
    document.querySelectorAll(".tcal-quick").forEach(x => x.remove());
    const inp = el("input", { type: "text", placeholder: "Nouvelle tâche…", "aria-label": "Nouvelle tâche", maxlength: "200" });
    const box = el("div", { class: "tcal-quick" }, inp, el("button", { type: "button", class: "ibtn sm", title: "Ajouter", "aria-label": "Ajouter", onclick: () => save() }, uic("valider", 14)));
    const save = async () => { const v = inp.value.trim(); if (!v) { box.remove(); return; } try { await orgStore.insert("org_tasks", { title: v, due: key, status: "À faire", done: false, cat: CATS_TASK[0], who: "Les deux" }); renderOrg("tasks"); } catch (e) { showToast(orgErr(e)); } };
    inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); save(); } else if (e.key === "Escape") box.remove(); });
    cell.append(box); inp.focus();
  };
  const go = d => { const n = new Date(st.y, st.m + d, 1); st.y = n.getFullYear(); st.m = n.getMonth(); renderOrg("tasks"); };
  const title = first.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  const box = el("div", { class: "tcal" }, el("div", { class: "tcal-head" },
    el("button", { type: "button", class: "ibtn", title: "Mois précédent", "aria-label": "Mois précédent", onclick: () => go(-1) }, el("span", { class: "rot-l" }, uic("haut", 18))),
    (() => {
      const mo = el("select", { "aria-label": "Mois" }, ...Array.from({ length: 12 }, (_, i) => { const n = new Date(2000, i, 1).toLocaleDateString("fr-FR", { month: "long" }); return el("option", { value: String(i), text: n.charAt(0).toUpperCase() + n.slice(1) }); }));
      const ys = []; for (let y = now.getFullYear() - 1; y <= 2029; y++) ys.push(y); if (!ys.includes(st.y)) ys.push(st.y);
      const yr = el("select", { "aria-label": "Année" }, ...ys.sort().map(y => el("option", { value: String(y), text: String(y) })));
      mo.value = String(st.m); yr.value = String(st.y);
      const jump = () => { st.y = Number(yr.value); st.m = Number(mo.value); renderOrg("tasks"); };
      mo.addEventListener("change", jump); yr.addEventListener("change", jump);
      return el("div", { class: "tcal-pick" }, mo, yr);
    })(),
    el("button", { type: "button", class: "ibtn", title: "Mois suivant", "aria-label": "Mois suivant", onclick: () => go(1) }, el("span", { class: "rot-r" }, uic("haut", 18))),
    el("button", { type: "button", class: "btn small", text: "Aujourd'hui", onclick: () => { st.y = now.getFullYear(); st.m = now.getMonth(); renderOrg("tasks"); } }),
    el("button", { type: "button", class: "btn small", text: "Mariage", title: "Aller au mois du mariage (octobre 2027)", onclick: () => { st.y = 2027; st.m = 9; renderOrg("tasks"); } })));
  const grid = el("div", { class: "tcal-grid" }, ...["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map(d => el("div", { class: "tcal-dow", text: d })));
  for (let i = 0; i < startOff; i++) grid.append(el("div", { class: "tcal-day off" }));
  for (let d = 1; d <= days; d++) {
    const key = iso(d), list = by[key] || [], cell = el("div", { class: "tcal-day" + (key === todayISO() ? " today" : "") + (key === WEDDING_ISO ? " wed" : ""), title: "Cliquer pour ajouter une tâche le " + frDate(key), tabindex: "0" }, el("b", { text: String(d) }));
    cell.addEventListener("click", e => { if (e.target.closest(".tcal-t,.tcal-quick")) return; quickAdd(cell, key); });
    if (key === WEDDING_ISO) cell.append(el("span", { class: "tcal-w", text: "Mariage" }));
    list.slice(0, 4).forEach(r => cell.append(el("button", { type: "button", class: "tcal-t", style: "--c:" + tone(r), title: r.title + " · " + statusOf(r), text: r.title, onclick: () => { orgOpen.add(r.id); orgState.taskView = "list"; renderOrg("tasks"); } })));
    if (list.length > 4) cell.append(el("small", { class: "tcal-more", text: "+ " + (list.length - 4) + " autres" }));
    grid.append(cell);
  }
  box.append(grid);
  if (!window.__calKeys) { window.__calKeys = true; document.addEventListener("keydown", e => { if (orgState.key !== "tasks" || orgState.taskView !== "cal" || !(e.key === "ArrowLeft" || e.key === "ArrowRight") || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || "")) return; const n = new Date(orgState.cal.y, orgState.cal.m + (e.key === "ArrowRight" ? 1 : -1), 1); orgState.cal.y = n.getFullYear(); orgState.cal.m = n.getMonth(); renderOrg("tasks"); }); }
  const none = rows.filter(r => !r.due).length; if (none) box.append(el("p", { class: "hint", text: none + " tâche" + (none > 1 ? "s" : "") + " sans échéance (visibles dans la vue liste)." }));
  return box;
}
/* Synchronisation Jeux <-> Jour J : l'heure d'un jeu placé dans une étape est reprise dans l'onglet Jeux ; un jeu avec une heure est ajouté au Jour J */
const addMin = (t, m) => { const [h, mi] = String(t).split(":").map(Number); const x = ((h * 60 + (mi || 0) + m) % 1440 + 1440) % 1440; return String(Math.floor(x / 60)).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0"); };
async function syncGamesTimeline(opts) {
  opts = opts || {}; let games, tl;
  try { games = await orgStore.list("org_games"); tl = (await orgStore.list("org_timeline")).filter(r => !r.roadmap_id); } catch { return 0; }
  const migrate = opts.migrate; let n = 0;
  for (const g of games.filter(x => x.chosen && x.name)) {
    const placed = tl.filter(r => gamesOf(r).includes(g.name)).sort((a, b) => String(a.time || "99").localeCompare(String(b.time || "99")));
    if (placed.length) {   // Jour J -> Jeux
      const st = placed[0], patch = {};
      if (st.time && String(g.start_time || "").slice(0, 5) !== String(st.time).slice(0, 5)) patch.start_time = st.time;
      if (!g.duration && st.time && st.end_time) { const d = (a, b) => { const [h1, m1] = a.split(":").map(Number), [h2, m2] = b.split(":").map(Number); return (h2 * 60 + m2) - (h1 * 60 + m1); }; const dd = d(String(st.time).slice(0, 5), String(st.end_time).slice(0, 5)); if (dd > 0 && placed.length === 1 && gamesOf(st).length === 1) patch.duration = dd; }
      if (Object.keys(patch).length) { try { await remote.from("org_games").update(patch).eq("id", g.id); Object.assign(g, patch); n++; } catch {} }
    } else if (g.start_time && (migrate || opts.gameId === g.id)) {   // Jeux -> Jour J
      const t = String(g.start_time).slice(0, 5), same = tl.find(r => String(r.time || "").slice(0, 5) === t);
      try {
        if (same) { const list = [...gamesOf(same), g.name]; await remote.from("org_timeline").update({ game: list.join(GSEP) }).eq("id", same.id); same.game = list.join(GSEP); }
        else { const [row] = await orgStore.insert("org_timeline", { time: t, end_time: g.duration ? addMin(t, Number(g.duration)) : null, title: g.name, kind: "Jeu / animation", place: g.place || null, game: g.name }); tl.push(row); }
        n++;
      } catch {}
    }
  }
  return n;
}
async function renderOrgInner(key) {
  if (key === "trip") key = orgState.tripView || "trip_map";   // l'onglet « Voyage de noces » a ses propres sous-onglets
  if (key.startsWith("trip_")) orgState.tripView = key;
  const tok = ++orgTok;
  orgState.key = key;
  document.querySelectorAll("[data-org]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.org === (key.startsWith("trip_") ? "trip" : key))));
  syncSide(); orgState.fab = null;
  if (key === "guests" && orgState.newsKey !== "guests") NEWS.visit("guests");
  orgState.newsKey = key;
  const host = $("#org-body");
  let cleared = false; const clearHost = () => { if (!cleared) { cleared = true; host.dataset.key = key; host.style.setProperty("--ac", TAB_COL[key.startsWith("trip_") ? "trip" : key] || "#4f5020"); host.replaceChildren(); } };   // l'ancien contenu reste affiché jusqu'à ce que le nouveau soit prêt : plus de page blanche entre deux rafraîchissements
  if (key === "notes") { clearHost(); return renderNotes(host, () => tok === orgTok); }
  const M = ORG[key]; let rows = [], tripAll = [];
  if (key === "seating" && (orgState.needPurge !== false || Date.now() - (orgState.purgeAt || 0) > 60000)) {   // absents confirmés : retirés des plans avant l'affichage
    orgState.needPurge = false; orgState.purgeAt = Date.now();
    const n = await purgeAbsentSeated(); if (tok !== orgTok) return; if (n) showToast(n + " invité" + (n > 1 ? "s" : "") + " absent" + (n > 1 ? "s" : "") + " retiré" + (n > 1 ? "s" : "") + " du plan de tables");
  }
  try { rows = await orgStore.list(M.table); if (key.startsWith("trip_")) { tripAll = rows.filter(r => (r.trip_id || null) === (orgState.tripId || null)); rows = tripAll.filter(M.accept); } } catch (e) { clearHost(); host.append(el("p", { class: "msg err", text: "Impossible de charger : " + explainErr(e) + " Exécutez supabase-tout-en-un.sql dans Supabase." })); return; }
  if (tok !== orgTok) return;
  if (key === "after") {   // anciennes lignes : le lien de recherche est remplacé par la page exacte de la démarche
    for (const r of rows) {
      if (!/service-public\.fr\/particuliers\/recherche\?keyword=/.test(r.link || "")) continue;
      const hit = AFTER_TPL.find(t => norm(t[1]) === norm(r.title) && /^https:/.test(t[2])); if (!hit) continue;
      try { const { error } = await remote.from(M.table).update({ link: hit[2] }).eq("id", r.id); if (!error) r.link = hit[2]; } catch {}
    }
  }
  if (key === "games" || key === "timeline") {
    let mig = false; try { mig = (await store.getSetting("games_tl_v1")) !== "1"; } catch {}
    const n = await syncGamesTimeline({ migrate: mig }); if (mig) { try { await store.setSetting("games_tl_v1", "1"); } catch {} }
    if (tok !== orgTok) return;
    if (n && key === "games") { try { rows = sortRows(key, await orgStore.list(M.table)); } catch {} } else if (n && key === "timeline") { try { rows = await orgStore.list(M.table); } catch {} }
  }
  let planCtx = null;
  if (key === "seating") {   // plusieurs plans de tables : on n'affiche que les tables du plan choisi
    const all = rows; let plans = [], ready = true, mainName = "Plan principal";
    try { plans = await orgStore.list("org_plans"); } catch { ready = false; }
    try { mainName = (await store.getSetting("seat_main_name")) || mainName; } catch {}
    if (tok !== orgTok) return;
    plans.sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")));
    const id = ready && orgState.planId && plans.some(x => x.id === orgState.planId) ? orgState.planId : null; orgState.planId = id;
    rows = all.filter(r => (r.plan_id || null) === id);
    if (id) M.defaults.plan_id = id; else delete M.defaults.plan_id;
    planCtx = { plans, planId: id, all, mainName, ready };
  }
  let rmCtx = null;
  if (key === "timeline") {   // le déroulé général, ou la feuille de route d'un invité / d'un profil
    const all = rows; let list = [], ready = true, guests = [];
    try { list = await orgStore.list("org_roadmaps"); } catch { ready = false; }
    try { guests = await orgStore.list("org_guests"); } catch {}
    if (tok !== orgTok) return;
    list.sort((a, b) => (a.kind === "profile" ? 0 : 1) - (b.kind === "profile" ? 0 : 1) || String(a.name || "").localeCompare(String(b.name || ""), "fr"));
    const id = ready && orgState.rmId && list.some(x => x.id === orgState.rmId) ? orgState.rmId : null; orgState.rmId = id;
    rows = all.filter(r => (r.roadmap_id || null) === id);
    if (id) M.defaults.roadmap_id = id; else delete M.defaults.roadmap_id;
    rmCtx = { list, rm: list.find(x => x.id === id) || null, all, steps: null, guests, ready };
  }
  rows = sortRows(key, rows);
  if (rmCtx) rmCtx.steps = rows;
  setExport($("#org-body"), () => buildOrgExport(key, M, rows));
  if (key === "guests") rows.filter(r => r.envoi === "QR code").forEach(r => { r.envoi = "Lien"; orgStore.update(M.table, r.id, { envoi: "Lien" }).catch(() => {}); });   // ancien libellé
  M.fields.filter(f => f.t === "select").forEach(f => rows.forEach(r => { if (r[f.k] && !f.o.includes(r[f.k])) f.o.push(r[f.k]); }));
  let tlGames = [];
  if (key === "timeline") { try { tlGames = await orgStore.list("org_games"); } catch {} if (tok !== orgTok) return; const gf = M.fields.find(f => f.k === "game"); gf.o.length = 0; tlGames.forEach(g => { if (g.name && !gf.o.includes(g.name)) gf.o.push(g.name); }); }
  const decoS = key === "budget" ? await decoStats() : key === "deco" ? { env: await getDecoBudget() } : null; if (tok !== orgTok) return;
  let sumBox;
  if (key.startsWith("trip_")) { const th = await tripHeader(key, tripAll); if (tok !== orgTok) return; clearHost(); host.append(th.head); sumBox = th.sum; host.append(sumBox); }
  else if (key === "guests") { clearHost(); host.append(guestsView(rows)); return; }
  else if (key === "games" && (orgState.gamesView || "prog") === "prog") { clearHost(); host.append(gamesTabs(), orgSummary(key, rows, null), rows.length ? gamesBoard(rows, "prog") : el("p", { class: "empty", text: "Aucun jeu retenu. Ouvrez « Gestion des jeux »." })); return; }
  else { sumBox = orgSummary(key, rows, decoS); clearHost(); if (planCtx) host.append(planTabs(planCtx)); if (key === "games") host.append(gamesTabs()); host.append(sumBox); }
  if (rmCtx) host.append(roadmapPanel(rmCtx));
  if (key === "trip_map") { host.append(tripMapPanel(tripAll)); return; }
  if (key === "trip_help") { host.append(tripHelpPanel()); return; }
  if (key === "trip_reco") { host.append(tripRecoPanel(tripAll)); return; }
  if (key === "trip_chrono") {
    host.append(tripChrono(tripAll, tripSet.start || ""));
    setExport(host, () => ({ name: "voyage-chronologie", title: "Chronologie du voyage", headers: ["Date", "Heure", "Type", "Titre", "Lieu", "Prix (€)", "Lien"], rows: tripAll.filter(r => r.date).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.time || "").localeCompare(String(b.time || ""))).map(r => [frDate(r.date), r.time || "", r.kind, r.title, r.place || "", r.price == null ? "" : Number(r.price), r.link || ""]) }));
    return;
  }
  if (key === "deco") {
    const bi = el("input", { type: "number", min: "0", step: "any", inputmode: "decimal", "aria-label": "Budget global décoration et papeterie (€)", placeholder: "ex. 700" }); bi.value = decoS.env || "";
    const bm = el("span", { class: "hint" });
    bi.addEventListener("change", async () => { const v = Number(String(bi.value).replace(",", ".")) || 0; try { await store.setSetting("deco_budget", v > 0 ? String(v) : ""); showToast("Budget global enregistré"); renderOrg("deco"); } catch (e) { showToast(orgErr(e)); } });
    sumBox.after(el("div", { class: "card deco-env" }, el("div", { class: "h-row" }, el("b", { text: "Budget global", title: "Enveloppe prévue pour toute la décoration et la papeterie" }), infoTip("C'est l'enveloppe que vous prévoyez pour toute la décoration et la papeterie, sans détailler. Elle est comptée dans le budget global. Les articles ci-dessous servent à suivre ce que vous dépensez réellement dessus (si vous dépassez l'enveloppe, c'est le total des articles qui est compté).")), el("label", { class: "deco-env-in" }, bi, el("span", { text: "€" })), bm));
  }

  // barre d'outils : filtres (tâches) et modèle
  const bar = el("div", { class: "org-tools" });
  if (key === "tasks") {
    const st = el("select", { "aria-label": "Afficher" }, el("option", { value: "all", text: "Toutes" }), el("option", { value: "todo", text: "Non terminées" }), ...STATUS_TASK.map(x => el("option", { value: "s:" + x, text: x }))); st.value = orgState.filter.status;
    const ct = el("select", { "aria-label": "Catégorie" }, el("option", { value: "", text: "Toutes les catégories" }), ...ORG.tasks.fields.find(f => f.k === "cat").o.map(c => el("option", { value: c, text: c }))); ct.value = orgState.filter.cat;
    st.addEventListener("change", () => { orgState.filter.status = st.value; renderOrg(key); }); ct.addEventListener("change", () => { orgState.filter.cat = ct.value; renderOrg(key); });
    const vb = (v, ic, t) => el("button", { type: "button", class: "ibtn" + ((orgState.taskView || "list") === v ? " on" : ""), title: t, "aria-label": t, onclick: () => { orgState.taskView = v; renderOrg("tasks"); } }, uic(ic, 18));
    bar.append(st, ct, el("span", { class: "ibtn-grp" }, vb("list", "liste", "Vue liste"), vb("cal", "agenda", "Vue calendrier")));
  }
  if (key === "after") {
    const st = el("select", { "aria-label": "Afficher" }, ...[["all", "Toutes"], ["todo", "À faire"], ["done", "Faites"]].map(([v, t]) => el("option", { value: v, text: t }))); st.value = orgState.filter.astat || "all";
    const ct = el("select", { "aria-label": "Rubrique" }, el("option", { value: "", text: "Toutes les rubriques" }), ...ORG.after.fields.find(f => f.k === "cat").o.map(c => el("option", { value: c, text: c }))); ct.value = orgState.filter.acat || "";
    st.addEventListener("change", () => { orgState.filter.astat = st.value; renderOrg(key); }); ct.addEventListener("change", () => { orgState.filter.acat = ct.value; renderOrg(key); });
    bar.append(st, ct); if (!rows.length) bar.append(el("button", { type: "button", class: "btn small", text: "Proposer la liste type", title: "Papiers, impôts, santé, assurances, remerciements… vous choisissez ce que vous ajoutez", onclick: () => afterProposal(rows, bar) }));
  }
  let guestFilter = () => {};
  if (key === "guests") {
    const gp = el("select", { "aria-label": "Présence" }, ...[["", "Tous les invités"], ["ATT", "Cérémonie : en attente"], ["OUI", "Cérémonie : présents"], ["NON", "Cérémonie : absents"], ["MAI", "Invités à la mairie"], ["M:OUI", "Mairie : présents"], ["M:ATT", "Mairie : en attente"], ["M:NON", "Mairie : absents"], ["ALL", "Avec allergie"], ["CHK", "À vérifier (réponses du site)"]].map(([v, t]) => el("option", { value: v, text: t }))); gp.value = orgState.filter.gp;
    const gs = el("select", { "aria-label": "Ordre de la liste", title: "Ordre d'affichage des invités" }, el("option", { value: "list", text: "Ordre de ma liste (Excel)" }), el("option", { value: "az", text: "Ordre alphabétique" })); gs.value = orgState.filter.gsort || "list";
    gs.addEventListener("change", () => { orgState.filter.gsort = gs.value; renderOrg("guests"); });
    const gq = el("input", { type: "search", placeholder: "Rechercher un invité…", "aria-label": "Rechercher un invité", style: "max-width:260px;min-height:38px;padding:4px 10px;font-size:var(--fs-small)" }); gq.value = orgState.filter.gq;
    guestFilter = () => { orgState.filter.gp = gp.value; orgState.filter.gq = gq.value; const q = norm(gq.value); document.querySelectorAll("#org-body tr[data-q]").forEach(tr => { const okP = !gp.value || (gp.value === "ALL" ? tr.dataset.a === "1" : gp.value === "CHK" ? tr.dataset.c === "1" : gp.value === "MAI" ? !!tr.dataset.m : gp.value.startsWith("M:") ? tr.dataset.m === gp.value.slice(2) : tr.dataset.p === gp.value), okQ = !q || tr.dataset.q.includes(q), okE = !orgState.filter.envoi || tr.dataset.e === orgState.filter.envoi; tr.hidden = !(okP && okQ && okE); }); };
    gp.addEventListener("change", guestFilter); gq.addEventListener("input", guestFilter);
    bar.append(gs, gp, gq);
  }
  if (key === "seating") {
    const vw = (v, ic, t) => el("button", { type: "button", class: "ibtn" + ((orgState.seatView || "plan") === v ? " on" : ""), title: t, "aria-label": t, "aria-pressed": String((orgState.seatView || "plan") === v), onclick: () => { orgState.seatView = v; renderOrg("seating"); } }, uic(ic, 18));
    bar.append(el("span", { class: "ibtn-grp" }, vw("plan", "table", "Vue plan"), vw("list", "liste", "Vue liste détaillée")));
    const un = el("button", { type: "button", class: "ibtn", "aria-label": "Annuler", onclick: histUndo }, uic("annuler", 18)), re = el("button", { type: "button", class: "ibtn", "aria-label": "Rétablir", onclick: histRedo }, uic("retablir", 18)), sv = el("button", { type: "button", class: "ibtn", "aria-label": "Enregistrer", onclick: () => { seatHist.undo.length = 0; seatHist.redo.length = 0; histRefresh(); showToast("Plan de tables enregistré."); } }, uic("valider", 18));
    seatHist.ui = () => { un.title = "Annuler la dernière modification (Ctrl+Z)" + (seatHist.undo.length ? " · " + seatHist.undo.length : ""); re.title = "Rétablir (Ctrl+Y)"; sv.title = "Valider : vide l'historique d'annulation (tout est déjà enregistré automatiquement)"; un.disabled = !seatHist.undo.length; re.disabled = !seatHist.redo.length; sv.disabled = !seatHist.undo.length && !seatHist.redo.length; };
    seatHist.ui(); if (orgState.seatView !== "list") bar.append(un, re, sv);
    if (!rows.length) seatHist.live = { rows, rot: () => "{}", layout: () => "{}" };
  }
  let tlProp = null;
  if (key === "timeline" && !rows.length) bar.append(el("button", { type: "button", class: "btn small", text: "Proposer un déroulé type", title: "Vous choisissez les étapes à ajouter ; rien n'est imposé", onclick: () => {
    if (tlProp) { tlProp.remove(); tlProp = null; return; }
    const byTime = new Map(rows.map(r => [r.time, r])), items = [];
    TPL.timeline().forEach(t => {
      const ex = byTime.get(t.time);
      if (!ex) items.push({ t, kind: "new" });
      else { const patch = {}; ["end_time", "kind", "place"].forEach(k => { if (!ex[k] && t[k]) patch[k] = t[k]; }); if (Object.keys(patch).length) items.push({ t, ex, patch, kind: "fill" }); }
    });
    const box = el("section", { class: "card tl-prop" }, el("h3", { text: "Déroulé proposé" }));
    if (!items.length) { box.append(el("p", { class: "hint", text: "Votre déroulé contient déjà toutes les étapes proposées." }), el("button", { type: "button", class: "btn small", text: "Fermer", onclick: () => { box.remove(); tlProp = null; } })); }
    else {
      const list = el("div", { class: "tl-prop-list" }), checks = [];
      items.forEach(it => {
        const cb = el("input", { type: "checkbox" }); cb.checked = true; checks.push(cb);
        list.append(el("label", { class: "tl-prop-row" }, cb, el("span", { class: "tl-prop-t", text: it.t.time + (it.t.end_time ? " → " + it.t.end_time : "") }), el("span", { class: "tl-prop-n" }, el("b", { text: it.kind === "fill" ? it.ex.title : it.t.title }), el("small", { text: it.kind === "fill" ? "Compléter votre étape : " + Object.keys(it.patch).map(k => ({ end_time: "heure de fin", kind: "type", place: "lieu" }[k])).join(", ") : (it.t.place ? "Lieu : " + it.t.place : "Nouvelle étape") }))));
      });
      const cnt = el("span", {}), upd = () => { const n = checks.filter(c => c.checked).length; go.disabled = !n; go.textContent = "Ajouter la sélection (" + n + ")"; };
      const go = el("button", { type: "button", class: "btn small solid", onclick: async () => {
        go.disabled = true;
        try {
          let added = 0, filled = 0;
          for (let k = 0; k < items.length; k++) { if (!checks[k].checked) continue; const it = items[k]; if (it.kind === "new") { await orgStore.insert("org_timeline", { ...it.t, ...(orgState.rmId ? { roadmap_id: orgState.rmId } : {}) }); added++; } else { await orgStore.update("org_timeline", it.ex.id, it.patch); filled++; } }
          showToast(added + " étape(s) ajoutée(s), " + filled + " complétée(s)."); renderOrg("timeline");
        } catch (e) { showToast(orgErr(e)); go.disabled = false; }
      } });
      list.addEventListener("change", upd);
      box.append(list, el("div", { class: "tl-prop-act" }, go,
        el("button", { type: "button", class: "btn small", text: "Tout décocher", onclick: () => { const all = checks.some(c => c.checked); checks.forEach(c => c.checked = !all); upd(); } }),
        el("button", { type: "button", class: "btn small", text: "Annuler", onclick: () => { box.remove(); tlProp = null; } })));
      upd();
    }
    tlProp = box; bar.after(box);
  } }));
  if (key === "trip_todo" && !rows.length) bar.append(el("button", { type: "button", class: "btn small", text: "Proposer une liste type", title: "Documents, démarches et valise à ne pas oublier : vous choisissez ce que vous ajoutez", onclick: () => tripProposal(rows, bar) }));
  let sheetForm = null;
  if (key === "guests") {
    sheetStatusEl = el("small", { class: "sheet-status", text: "" });
    let kept = false; try { kept = !!localStorage.getItem(INVITE_KEY_LS + ":keep"); } catch {}
    if (kept) { sheetStatusEl.textContent = "Synchronisation automatique activée"; if (!window.__sheetOpenSynced) { window.__sheetOpenSynced = true; setTimeout(() => syncSheet(true), 800); } }
    bar.append(el("a", { class: "btn small", href: SHEET_URL, target: "_blank", rel: "noopener noreferrer", title: "Ouvre votre tableur Google.", text: "↗ Ouvrir le Google Sheet" }),
      el("button", { type: "button", class: "btn small", title: "Sens unique, du site vers le tableur : le site fait foi. Recopie présences, allergies (et téléphone, adresse, âge s'ils sont renseignés) et ajoute les invités manquants. Le tableur ne modifie jamais le site, et aucune ligne n'est supprimée. Se fait aussi automatiquement après chaque modification (une fois le mot de passe d'envoi saisi).", text: "↻ Synchroniser le Google Sheet", onclick: () => syncSheet(false) }), sheetStatusEl, kept ? el("button", { type: "button", class: "link", text: "Désactiver l'automatique", title: "Oublier le mot de passe sur cet appareil", onclick: () => { try { localStorage.removeItem(INVITE_KEY_LS + ":keep"); sessionStorage.removeItem(INVITE_KEY_LS); } catch {} showToast("Synchronisation automatique désactivée sur cet appareil."); renderOrg("guests"); } }) : "");
  }
  if (rows.length) {
    let selMode = false, selBar = null;
    const delBtn = el("button", { type: "button", class: "ibtn sel-toggle", text: "☑", title: "Sélectionner plusieurs lignes à supprimer", "aria-label": "Sélectionner pour supprimer" });
    const rowsEls = () => [...host.querySelectorAll("[data-rid]")];
    const picked = () => rowsEls().filter(x => !x.hidden && x.querySelector(".sel-box:checked")).map(x => x.dataset.rid);
    const refresh = () => { if (!selBar) return; const n = picked().length; selBar.go.disabled = !n; selBar.go.title = n ? "Supprimer la sélection (" + n + ")" : "Supprimer la sélection"; const c = selBar.go.querySelector(".sel-n"); if (c) c.textContent = String(n); };
    const stop = () => { selMode = false; delBtn.classList.remove("solid"); delBtn.setAttribute("aria-pressed", "false"); delBtn.textContent = "☑"; host.classList.remove("sel-mode"); host.querySelectorAll(".sel-box,.sel-td,.sel-th").forEach(x => x.remove()); if (selBar) { selBar.box.remove(); selBar = null; } };
    delBtn.addEventListener("click", () => {
      if (selMode) return stop();
      selMode = true; delBtn.classList.add("solid"); delBtn.setAttribute("aria-pressed", "true"); delBtn.textContent = "✓"; host.classList.add("sel-mode");
      host.querySelectorAll("table.org-table thead tr").forEach(tr => tr.prepend(el("th", { class: "sel-th" })));
      rowsEls().forEach(x => {
        const cb = el("input", { type: "checkbox", class: "sel-box", "aria-label": "Sélectionner cette ligne" });
        cb.addEventListener("click", e => e.stopPropagation()); cb.addEventListener("change", refresh);
        if (x.tagName === "TR") x.prepend(el("td", { class: "sel-td" }, cb)); else { const sm = x.querySelector("summary") || x.querySelector(".gl-head"); if (sm) sm.prepend(cb); }
      });
      const go = el("button", { type: "button", class: "ibtn danger", disabled: true, "aria-label": "Supprimer la sélection", onclick: async () => {
        const ids = picked(); if (!ids.length) return;
        if (!window.confirm("Supprimer " + ids.length + " ligne" + (ids.length > 1 ? "s" : "") + " ? Cette action est définitive.")) return;
        go.disabled = true;
        try { for (const id of ids) { await orgStore.remove(M.table, id); orgOpen.delete(id); } showToast(ids.length + " ligne" + (ids.length > 1 ? "s supprimées" : " supprimée") + "."); renderOrg(key); }
        catch (e) { showToast(orgErr(e)); renderOrg(key); }
      } }, uic("corbeille", 18), el("small", { class: "sel-n", text: "0" }));
      const all = el("button", { type: "button", class: "ibtn", title: "Tout sélectionner / tout décocher", "aria-label": "Tout sélectionner", onclick: () => { const els = rowsEls().filter(x => !x.hidden); const every = els.every(x => x.querySelector(".sel-box")?.checked); els.forEach(x => { const c = x.querySelector(".sel-box"); if (c) c.checked = !every; }); refresh(); } }, uic("selection", 18));
      selBar = { go, box: el("div", { class: "sel-bar" }, go, all, el("button", { type: "button", class: "ibtn", title: "Annuler la sélection", "aria-label": "Annuler la sélection", onclick: stop }, uic("fermer", 18))) };
      bar.after(selBar.box); refresh();
    });
    bar.append(delBtn);
  }
  host.append(bar);
  if (key === "timeline") {   // le bouton de sélection rejoint les autres actions de la feuille ; la barre vide disparaît
    const act = host.querySelector(".rm-act"), sel = bar.querySelector(".sel-toggle");
    if (act && sel) act.append(sel);
    if (!bar.children.length) bar.style.display = "none";
  }
  if (sheetForm) host.append(sheetForm);
  if (key === "games" && rows.length) host.append(gamesBoard(rows, "ideas"));

  if (key === "seating" && orgState.seatView === "list") { seatHist.live = null; seatHist.undo.length = 0; seatHist.redo.length = 0; }
  if (key === "seating" && rows.length && orgState.seatView !== "list") { const sp = await seatPlan(rows); if (tok !== orgTok) return; host.append(sp); }

  // formulaire d'ajout
  const form = el("form", { class: "card org-add", "data-key": key, novalidate: true });
  const inputs = {};
  const grid = el("div", { class: "org-grid" });
  M.fields.filter(f => f.t !== "check" && !f.det && !f.noform).forEach(f => { const inp = fieldInput(f, M.defaults[f.k]); inputs[f.k] = inp; grid.append(el("label", { class: labelCls(f) }, el("span", { text: f.l }), inp)); });
  const msg = el("p", { class: "msg", role: "status", hidden: true });
  form.append(el("h3", { text: "Ajouter" }), grid, el("button", { class: "btn solid small", type: "submit", text: "Ajouter" }), msg);
  form.addEventListener("submit", async ev => {
    ev.preventDefault();
    const row = { ...M.defaults };
    for (const f of M.fields) if (inputs[f.k]) row[f.k] = readInput(f, inputs[f.k]);
    if (key === "deco" && row.link) { const u = cleanUrl(row.link); if (u === false) return showMsg(msg, "Ce lien n'est pas valide : collez l'adresse complète de la page.", "err"); row.link = u; }
    const miss = M.fields.find(f => f.req && (row[f.k] == null || row[f.k] === ""));
    if (miss) return showMsg(msg, "Renseignez : " + miss.l + ".", "err");
    if (key === "seating") row.position = rows.length;
    if (key === "guests") row.position = rows.reduce((m, r) => Math.max(m, r.position || 0), 0) + 1;
    try { await orgStore.insert(M.table, row); renderOrg(key); } catch (e) { showMsg(msg, orgErr(e), "err"); }
  });
  const addBox = el("details", { class: "org-addbox" }, el("summary", { title: "Ajouter" + (key === "seating" ? " une table" : ""), "aria-label": "Ajouter" }, withIc("plus", "", 18)), form);
  host.append(addBox);
  orgState.fab = () => { addBox.open = !addBox.open; if (addBox.open) { const f = addBox.querySelector("input,textarea,select"); if (f) setTimeout(() => f.focus({ preventScroll: true }), 50); } };
  if (key === "seating") { const spw = host.querySelector(".seat-plan-wrap"); if (spw) spw.before(addBox); }   // le formulaire d'ajout passe au-dessus du plan

  // tableau modifiable
  let shown = rows;
  if (key === "after") shown = rows.filter(r => ((orgState.filter.astat || "all") === "all" || ((orgState.filter.astat || "all") === "done" ? r.done : !r.done)) && (!orgState.filter.acat || r.cat === orgState.filter.acat));
  if (key === "tasks") shown = rows.filter(r => (orgState.filter.status === "all" || (orgState.filter.status.startsWith("s:") ? statusOf(r) === orgState.filter.status.slice(2) : orgState.filter.status === "done" ? r.done : !r.done)) && (!orgState.filter.cat || r.cat === orgState.filter.cat));
  if (!shown.length) { host.append(el("div", { class: "empty-ico" }, icon("Agneau couché", 44)), el("p", { class: "empty", text: rows.length ? "Aucune ligne avec ce filtre." : "Rien pour l'instant." })); return; }
  if (key === "vendors" || key === "seating" || key === "budget" || key === "deco" || key === "games" || key === "after" || key === "trip_book" || key === "trip_days" || key === "trip_ideas") {
    if (key === "seating") { if (orgState.seatView === "list") host.append(linesView(tablesCfg(M, shown))); return; }
    const list = el("div", { class: "org-cards" }), hist = el("div", { class: "org-cards" });   // « hist » : achats déjà payés (déco), rangés en bas comme un historique
    const bar2 = el("div", { class: "org-fold" },
      el("button", { class: "ibtn", type: "button", text: "⊞", title: "Tout déplier", "aria-label": "Tout déplier", onclick: () => list.querySelectorAll("details.org-card").forEach(d => { d.open = true; }) }),
      el("button", { class: "ibtn", type: "button", text: "⊟", title: "Tout replier", "aria-label": "Tout replier", onclick: () => list.querySelectorAll("details.org-card").forEach(d => { d.open = false; }) }));
    host.append(bar2);
    let lastCat = null; const lastBd = { l: null, h: null };
    const payCls = (est, paid) => { est = Number(est) || 0; paid = Number(paid) || 0; return est <= 0 && paid <= 0 ? "" : paid >= est - 0.005 ? "pay-ok" : paid > 0 ? "pay-part" : "pay-no"; };
    const badge = st => { const c = RETAINED.includes(st) ? "ok" : st === "Refusé (NON)" ? "no" : /attente|donner/i.test(st || "") ? "wait" : ""; return el("span", { class: "st-badge " + c, text: st || "—" }); };
    const sumFor = r => {
      if (key === "games") { const when = [r.moment, r.start_time ? String(r.start_time).slice(0, 5).replace(":", "h") : ""].filter(Boolean).join(" · "); return [el("b", { text: (r.chosen ? "★ " : "") + r.name }), el("span", { class: "sm", text: when || "à placer" }), el("span", { class: "num", text: r.duration ? r.duration + " min" : "" }), el("span", { class: "st-badge " + (r.chosen ? (r.ready ? "ok" : "wait") : ""), text: r.chosen ? (r.ready ? "Prêt" : "À préparer") : "Idée" })]; }
      const linkA = () => isUrl(r.link) ? el("a", { class: "lnk", href: r.link, target: "_blank", rel: "noopener noreferrer", title: r.link, text: "Voir le lien ↗", onclick: e => e.stopPropagation() }) : "";
      if (key === "after") {
        const cb = el("input", { type: "checkbox", "aria-label": "Fait" }); cb.checked = !!r.done;
        cb.addEventListener("click", e => e.stopPropagation());
        cb.addEventListener("change", async () => { try { await orgStore.update(M.table, r.id, { done: cb.checked }); r.done = cb.checked; renderOrg(key); } catch (e) { cb.checked = !cb.checked; showToast(orgErr(e)); } });
        const late = !r.done && r.due && r.due < todayISO(), cs = Number(r.cost) || 0, pd = Number(r.paid) || 0, files = Array.isArray(r.files) ? r.files.length : 0;
        const tags = el("span", { class: "af-tags" },
          el("span", { class: "af-tagw w1" }, r.cat ? el("span", { class: "gl-b catb", style: "--c2:" + catCol(r.cat), text: r.cat }) : ""),
          el("span", { class: "af-tagw w2" }, r.who && r.who !== "Les deux" ? el("span", { class: "gl-b who-" + norm(r.who).replace(/\s+/g, ""), text: r.who }) : ""),
          el("span", { class: "af-tagw w3" }, r.due ? el("span", { class: "gl-b" + (late ? " ln-late" : "") }, uic("calendrier", 12), " " + frDate(r.due)) : ""),
          el("span", { class: "af-tagw w4" }, cs > 0 ? el("span", { class: "gl-b fee " + (pd >= cs - 0.005 ? "ok" : pd > 0 ? "part" : "no"), title: "Frais prévus", text: eur2(cs) }) : ""),
          el("span", { class: "af-tagw w5" }, isUrl(r.link) ? el("a", { class: "gl-b dc-l", href: r.link, target: "_blank", rel: "noopener noreferrer", title: "Ouvrir : " + r.link, onclick: e => e.stopPropagation() }, uic("lien", 12), " " + hostOf(r.link)) : "", files ? el("span", { class: "gl-b", title: files + " pièce(s) jointe(s)" }, uic("fichier", 12), " " + files) : "", r.phone ? el("span", { class: "gl-b", title: (r.contact ? r.contact + " : " : "") + r.phone }, uic("telephone", 12), " " + r.phone) : ""));
        return [el("span", { class: "af-t" + (r.done ? " done" : late ? " late" : "") }, cb, el("b", { text: r.title })), tags, el("span", {}), el("span", { class: "st-badge " + (r.done ? "ok" : late ? "no" : "wait"), text: r.done ? "Fait" : late ? "En retard" : cs > 0 && pd >= cs - 0.005 ? "Payé" : "À faire" })];
      }
      if (key === "trip_book") { const pr = Number(r.price) || 0, pd = Number(r.paid) || 0, st = pr > 0 && pd >= pr - 0.005 ? "Payé" : pd > 0 ? "Partiel" : pr > 0 ? "À payer" : "", dts = [r.date ? frDate(r.date) : "", r.end_date ? "→ " + frDate(r.end_date) : ""].filter(Boolean).join(" ");
        return [el("b", { text: r.title }), el("span", { class: "sm" }, [r.kind, dts, r.place].filter(Boolean).join(" · ") + (isUrl(r.link) ? "  " : ""), linkA()), el("span", { class: "num", text: pr ? eur2(pr) : "" }), el("span", { class: "st-badge " + (st === "Payé" ? "ok" : st === "Partiel" ? "wait" : st ? "no" : ""), text: st || "—" })]; }
      if (key === "trip_days") return [el("b", { text: (r.time ? String(r.time).slice(0, 5).replace(":", "h") + " · " : "") + r.title }), el("span", { class: "sm" }, (r.place || "") + (isUrl(r.link) ? "  " : ""), linkA()), el("span", { class: "num", text: r.price ? eur2(r.price) : "" }), el("span", {})];
      if (key === "trip_ideas") return [el("b", { text: (r.done ? "★ " : "") + r.title }), el("span", { class: "sm" }, (r.place || "") + (isUrl(r.link) ? "  " : ""), linkA()), el("span", { class: "num", text: r.price ? eur2(r.price) : "" }), el("span", { class: "st-badge " + (r.done ? "ok" : ""), text: r.done ? "Retenu" : "Idée" })];
      if (key === "vendors") return [el("b", { text: r.name }), badge(r.status), el("span", { class: "num", text: r.price != null ? eur(r.price) : "" }), el("span", { class: "sm", text: r.phone || r.email || r.contact || r.location || "" })];
      if (key === "deco") {
        const tot = decoPlanned(r), done = decoBought(r), real = decoSpent(r), sm = el("span", { class: "sm" });
        if (isUrl(r.link)) sm.append(el("a", { class: "lnk", href: r.link, target: "_blank", rel: "noopener noreferrer", title: r.link, text: "Voir le lien ↗", onclick: e => e.stopPropagation() }));
        const cb = el("input", { type: "checkbox", "aria-label": "Payé", title: done ? "Payé : décocher pour remettre dans les achats à faire" : "Cocher quand c'est payé (reprend prix à l'unité × nombre)" }); cb.checked = done;
        cb.addEventListener("click", e => e.stopPropagation());
        cb.addEventListener("change", async () => { try { const patch = decoPatch(r, "bought", cb.checked); await orgStore.update(M.table, r.id, patch); Object.assign(r, patch); renderOrg(key); } catch (e) { cb.checked = !cb.checked; showToast(orgErr(e)); } });
        const chips = el("span", { class: "dc-chips" }, el("span", { class: "gl-b dc-q", title: "Nombre d'articles", text: "× " + (r.qty || 0) }), r.unit ? el("span", { class: "gl-b dc-u", title: "Prix à l'unité", text: eur2(r.unit) + " / u" }) : el("span", {}), isUrl(r.link) ? el("a", { class: "gl-b dc-l", href: r.link, target: "_blank", rel: "noopener noreferrer", title: r.link, onclick: e => e.stopPropagation() }, uic("lien", 13), " " + hostOf(r.link)) : el("span", {}));
        return [el("span", { class: "af-t" + (done ? " done" : "") }, cb, decoThumb(r), el("b", { text: r.name })), chips, el("span", { class: "num dc-tot" + (done ? " paid" : ""), text: eur2(done ? real : tot) }), el("span", { class: "st-badge " + (r.sold ? "ok" : r.for_sale ? "sale" : done ? "ok" : "todo"), text: r.sold ? "Vendu" + (r.sold_price ? " " + eur2(r.sold_price) : "") : r.for_sale ? "À revendre" : done ? "Payé" : "À acheter" })];
      }
      if (key === "budget") { const est = Number(r.estimated) || 0, pd = Number(r.paid) || 0, left = est - pd; return [el("span", { class: "bd-name" }, el("b", { text: r.item }), Number(r.family) > 0 ? el("small", { class: "gl-b", title: "Pris en charge par la famille" }, uic("famille", 14), " " + eur(r.family)) : ""), el("span", { class: "num", text: est ? eur(est) : "—" }), el("span", { class: "num pay " + payCls(est, pd), text: pd ? eur(pd) : "—" }), el("span", { class: "num bd-left" + (left > 0.5 ? " due" : left < -0.5 ? " over" : " ok"), text: est || pd ? (Math.abs(left) < 0.5 ? "✓" : eur(left)) : "" })]; }
      const g = guestsOf(r).length; return [el("b", { text: r.name }), el("span", { class: "sm", text: r.shape || "Ronde" }), el("span", { class: "num", text: g + " / " + (r.capacity || "?") }), el("span", { class: "sm", text: "" })];
    };
    shown.forEach((r, i) => {
      if (key === "trip_days" && (r.date || "") !== lastCat) { lastCat = r.date || ""; list.append(el("h3", { class: "org-grp", text: r.date ? new Date(r.date + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) : "Sans date" })); }
      if (key === "after" && afterPhase(r) !== lastCat) { lastCat = afterPhase(r); list.append(afterPhaseHead(lastCat, rows)); }
      if (key === "budget") { const tgt = bdState(r) === "paid" ? hist : list, k = tgt === hist ? "h" : "l"; if (lastBd[k] !== r.cat) { lastBd[k] = r.cat; const inCat = rows.filter(x => x.cat === r.cat && (bdState(x) === "paid") === (tgt === hist)), sub = inCat.reduce((a, x) => a + (Number(x.estimated) || 0), 0), pdc = inCat.reduce((a, x) => a + (Number(x.paid) || 0), 0); tgt.append(el("div", { class: "org-grp bd-grp", style: "--c2:" + catCol(r.cat) }, el("span", { text: r.cat || "Sans poste" }), el("span", { class: "num", text: eur(sub) }), el("span", { class: "num", text: pdc ? eur(pdc) : "" }), el("span", { class: "num", text: "" }))); } }
      if (key === "vendors" && r.role !== lastCat) { lastCat = r.role; list.append(el("h3", { class: "org-grp", style: "color:" + catCol(r.role || "Autre") + ";border-color:" + catCol(r.role || "Autre"), text: (r.role || "Autre") + " · " + rows.filter(x => x.role === r.role).length })); }
      const card = el("details", { class: "card org-card" + (key === "budget" ? " bd-" + bdState(r) : "") + " " + cardTone(key, r) + (key === "after" ? " af-" + (r.done ? "done" : (r.due && r.due < todayISO()) ? "late" : afterPhase(r)) : ""), style: key === "games" ? "--c2:" + catCol(r.moment || "x") : key === "vendors" ? "--c2:" + catCol(r.role || "Autre") : "", "data-rid": r.id });
      if (orgOpen.has(r.id)) card.open = true;
      card.addEventListener("toggle", () => { if (card.open) orgOpen.add(r.id); else orgOpen.delete(r.id); });
      const head = el("summary", { class: "org-sum-row" }); const fill = () => head.replaceChildren(...sumFor(r)); fill();
      const g = el("div", { class: "org-grid" });
      let lastSec = null;
      M.fields.forEach(f => {
        if ((key === "after" && f.k === "done") || f.noform) return;
        const inp = fieldInput(f, r[f.k], r);
        inp.addEventListener("change", async () => {
          let v = readInput(f, inp);
          if (f.k === "link") { const u = cleanUrl(v); if (u === false) { showToast("Ce lien n'est pas valide : collez l'adresse complète de la page."); inp.value = r.link || ""; return; } v = u; inp.value = u || ""; }
          try { const was = key === "deco" ? decoBought(r) : null, patch = key === "deco" ? decoPatch(r, f.k, v) : { [f.k]: v }; await orgStore.update(M.table, r.id, patch); Object.assign(r, patch); fill(); if (key === "deco" && decoBought(r) !== was) { renderWhenIdle(key); return; } setTimeout(() => { if (!card.contains(document.activeElement)) renderOrg(key); }, 200); } catch (e) { showToast(orgErr(e)); }
        });
        if (f.sec && f.sec !== lastSec) { g.append(el("h5", { class: "fsec", text: f.sec })); lastSec = f.sec; }
        g.append(el("label", { class: labelCls(f) }, el("span", { text: f.l }), inp));
      });
      const acts = el("div", { class: "org-card-actions" });
      if (key === "seating") {
        const swap = async d => { const o = shown[i + d]; if (!o) return; try { await orgStore.update(M.table, r.id, { position: o.position }); await orgStore.update(M.table, o.id, { position: r.position }); renderOrg(key); } catch (e) { showToast(orgErr(e)); } };
        acts.append(el("button", { class: "ibtn", type: "button", text: "▲", "aria-label": "Monter la table", disabled: i === 0, onclick: () => swap(-1) }), el("button", { class: "ibtn", type: "button", text: "▼", "aria-label": "Descendre la table", disabled: i === shown.length - 1, onclick: () => swap(1) }));
      }
      acts.append(el("button", { class: "ibtn", type: "button", text: "🗑️", title: "Supprimer", "aria-label": "Supprimer", onclick: async () => { try { await orgStore.remove(M.table, r.id); orgOpen.delete(r.id); renderOrg(key); } catch (e) { showToast(orgErr(e)); } } }));
      if (key === "after") {
        const ed = afterEdit.has(r.id);
        acts.prepend(el("button", { class: "ibtn" + (ed ? " on" : ""), type: "button", text: ed ? "✓" : "✏️", title: ed ? "Terminer la modification" : "Modifier", "aria-label": ed ? "Terminer la modification" : "Modifier cette démarche", onclick: () => { if (ed) afterEdit.delete(r.id); else afterEdit.add(r.id); renderOrg(key); } }));
        card.append(head, el("div", { class: "org-card-body" }, ed ? g : afterView(r), ed ? afterFiles(r) : "", acts));
      } else
      card.append(head, el("div", { class: "org-card-body" }, g, (key === "trip_book" || key === "trip_days") ? helpRow(r) : key === "after" ? afterExtras(r) : "", acts));
      (key === "deco" ? decoBought(r) : key === "budget" ? bdState(r) === "paid" : false) ? hist.append(card) : list.append(card);
    });
    if (key === "budget" && decoS && (decoS.count || decoS.env)) {
      const dec = (Number(decoS.total) || 0) - (Number(decoS.paid) || 0);
      const dc = el("div", { class: "deco-link", role: "button", tabindex: "0", title: "Ouvrir l'onglet Décoration et papeterie", onclick: () => renderOrg("deco") }, el("span", { class: "bd-name" }, el("b", { text: "Décoration et papeterie" }), el("small", { class: "gl-b", text: decoS.env > 0 ? "budget global" : "onglet séparé" })), el("span", { class: "num", text: eur(decoS.total) }), el("span", { class: "num pay " + payCls(decoS.total, decoS.paid), text: decoS.paid ? eur(decoS.paid) : "—" }), el("span", { class: "num bd-left" + (dec > 0.5 ? " due" : " ok"), text: Math.abs(dec) < 0.5 ? "✓" : eur(dec) }));
      list.prepend(dc);
    }
    if (key === "budget") list.prepend(el("div", { class: "bd-head" }, el("span", { text: "Dépense" }), el("span", { text: "Prévu" }), el("span", { text: "Payé" }), el("span", { text: "Reste" })));
    host.append(list);
    if (key === "budget" && hist.children.length) { const done = rows.filter(r => bdState(r) === "paid"); hist.prepend(el("div", { class: "bd-head" }, el("span", { text: "Dépense" }), el("span", { text: "Prévu" }), el("span", { text: "Payé" }), el("span", { text: "Reste" }))); host.append(el("details", { class: "deco-hist" }, el("summary", {}, "Historique · " + done.length + " dépense" + (done.length > 1 ? "s" : "") + " réglée" + (done.length > 1 ? "s" : "") + " · " + eur(done.reduce((a, r) => a + (Number(r.paid) || 0), 0))), hist)); }
    if (key === "deco" && hist.children.length) { const done = rows.filter(decoBought); host.append(el("details", { class: "deco-hist" }, el("summary", {}, "Historique · " + done.length + " achat" + (done.length > 1 ? "s" : "") + " payé" + (done.length > 1 ? "s" : "") + " · " + eur2(done.reduce((a, r) => a + decoSpent(r), 0))), hist)); }
    if (key === "deco" && rows.length) host.append(saleFold(rows));   // revente : section repliée en bas de page, pour plus tard
    return;
  }
  if (key === "tasks" && orgState.taskView === "cal") { host.append(tasksCalendar(rows.filter(r => (orgState.filter.status === "all" || (orgState.filter.status.startsWith("s:") ? statusOf(r) === orgState.filter.status.slice(2) : orgState.filter.status === "done" ? r.done : !r.done)) && (!orgState.filter.cat || r.cat === orgState.filter.cat)), M)); return; }
  if (key === "timeline" && orgState.rmPoster) {   // aperçu en affiche
    const rmx = rmCtx && rmCtx.rm, g = rmx && rmx.kind === "guest" ? rmCtx.guests.find(x => x.id === rmx.guest_id) : null;
    host.append(rmPoster(rmx || { name: "Déroulé général", message: "" }, shown, g ? guestDisplay(g) : (rmx ? rmx.name : "")));
    return;
  }
  if (key === "timeline" || key === "tasks") { host.append(linesView(lineCfg(key, M, shown))); return; }
  const table = el("table", { class: "org-table" + (key === "guests" ? " guests" : "") });
  table.append(el("thead", {}, el("tr", {}, ...M.fields.map(f => el("th", { text: f.l })), ...(key === "seating" ? [el("th", { text: "Ordre" })] : []), ...(key === "after" ? [el("th", { text: "Ouvrir" })] : []), ...(key === "guests" ? [el("th", { text: "Envoi de l'invitation" })] : []), el("th", {}))));
  const tb = el("tbody");
  let lastCat = null;
  shown.forEach(r => {
    if (key === "after" && r.cat !== lastCat) { lastCat = r.cat; const inCat = rows.filter(x => x.cat === r.cat); tb.append(el("tr", { class: "grp" }, el("td", { colspan: String(M.fields.length + 2), text: (r.cat || "Sans rubrique") + " · " + inCat.filter(x => x.done).length + " / " + inCat.length }))); }
    if ((key === "budget" || key === "tasks") && (key === "budget" ? r.cat : null) !== null && r.cat !== lastCat) {
      lastCat = r.cat; const sub = rows.filter(x => x.cat === r.cat).reduce((a, x) => a + (Number(x.estimated) || 0), 0);
      tb.append(el("tr", { class: "grp" }, el("td", { colspan: String(M.fields.length + 1), text: r.cat + " · " + eur(sub) })));
    }
    const late = (key === "tasks" || key === "after") && !r.done && r.due && r.due < todayISO();
    const tr = el("tr", { "data-rid": r.id, class: (late ? "late " : "") + ((key === "tasks" || key === "trip_todo" || key === "after") && r.done ? "done" : "") + (key === "guests" ? " p-" + (r.presence || "ATT") + (r.a_verifier ? " to-check" : "") : "") });
    if (key === "guests") { tr.dataset.q = norm((r.nom || "") + " " + (r.prenom || "")); tr.dataset.p = r.presence || "ATT"; tr.dataset.m = r.presence_mairie || ""; tr.dataset.a = r.allergie && r.allergie.trim() ? "1" : "0"; tr.dataset.c = r.a_verifier ? "1" : "0"; tr.dataset.e = r.envoi || ""; }
    M.fields.forEach(f => {
      const inp = fieldInput(f, f.k === "status" && key === "tasks" ? statusOf(r) : r[f.k]);
      if (key === "tasks" && f.k === "status") inp.dataset.st = statusOf(r);
      if (key === "guests" && f.k === "envoi") inp.dataset.envoi = r.envoi || "";
      if (key === "guests" && (f.k === "nom" || f.k === "prenom")) inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } });
      if (key === "guests" && f.k === "allergie") { const mark = () => inp.classList.toggle("has-alg", !!inp.value.trim()); mark(); inp.addEventListener("input", mark); }
      const commit = async () => {
        const v = readInput(f, inp);
        try { const patch = { [f.k]: v }; if (key === "tasks" && f.k === "done") patch.status = v ? "Terminé" : (statusOf(r) === "Terminé" ? "À faire" : statusOf(r)); if (key === "tasks" && f.k === "status") patch.done = v === "Terminé"; const oldGuestName = key === "guests" ? guestDisplay(r) : "";
          await orgStore.update(M.table, r.id, patch); Object.assign(r, patch);
          if (key === "guests" && f.k === "presence" && v === "NON") { const n = await purgeAbsentSeated(); orgState.needPurge = false; orgState.purgeAt = Date.now(); if (n) showToast(guestDisplay(r) + " retiré(e) du plan de tables"); }
          if (key === "guests" && (f.k === "nom" || f.k === "prenom")) { const nb = await renameSeated(oldGuestName, guestDisplay(r), rows.filter(x => x.id !== r.id && guestDisplay(x) === oldGuestName).length); if (nb) showToast("Nom mis à jour aussi dans le plan de tables"); } if (key === "tasks" || key === "budget" || key === "seating" || key === "timeline" || (key === "guests" && (f.k === "presence" || f.k === "allergie" || f.k === "envoi" || f.k === "age"))) renderWhenIdle(key); else showToast("Enregistré"); }
        catch (e) { showToast(orgErr(e)); }
      };
      if (f.t === "time" || f.t === "date" || f.t === "number") {   // une heure est « valide » dès le premier chiffre : on n'enregistre qu'une fois la saisie terminée (pause ou sortie du champ)
        let tm = null; const flush = () => { if (tm) { clearTimeout(tm); tm = null; commit(); } };
        inp.addEventListener("change", () => { clearTimeout(tm); tm = setTimeout(flush, 1400); });
        inp.addEventListener("blur", flush);
      } else inp.addEventListener("change", commit);
      tr.append(el("td", { "data-label": f.l }, inp));
    });
    if (key === "seating") {
      const i = shown.indexOf(r), swap = async d => { const o = shown[i + d]; if (!o) return; try { await orgStore.update(M.table, r.id, { position: o.position }); await orgStore.update(M.table, o.id, { position: r.position }); renderOrg(key); } catch (e) { showToast(orgErr(e)); } };
      tr.append(el("td", {}, el("button", { class: "ibtn", type: "button", text: "▲", "aria-label": "Monter la table", disabled: i === 0, onclick: () => swap(-1) }), " ", el("button", { class: "ibtn", type: "button", text: "▼", "aria-label": "Descendre la table", disabled: i === shown.length - 1, onclick: () => swap(1) })));
    }
    if (key === "guests") {
      const send = el("button", { class: "btn small", type: "button", text: r.invite_sent_at ? "Renvoyer" : "Envoyer le lien", title: r.invite_sent_at ? "Envoyé le " + frDate(String(r.invite_sent_at).slice(0, 10)) : "Envoyer le lien d'invitation par e-mail", disabled: !isMail(r.email),
        onclick: async () => {
          if (r.invite_sent_at && !window.confirm("Le lien a déjà été envoyé à " + (r.prenom || "cette personne") + ". Le renvoyer ?")) return;
          send.disabled = true; send.textContent = "Envoi…";
          try { const res = await sendInvite(r); const when = new Date().toISOString(); await orgStore.update("org_guests", r.id, { invite_sent_at: when }); r.invite_sent_at = when; showToast("Lien envoyé à " + (r.prenom || "") + (res === "ok" ? "" : " (vérifiez dans Gmail > Envoyés)")); renderOrg("guests"); }
          catch (e) { showToast(e.message || String(e)); send.disabled = false; send.textContent = "Envoyer le lien"; }
        } });
      const manual = r.envoi === "Courrier" || r.envoi === "Remise en main", doneTxt = r.envoi === "Courrier" ? "Courrier envoyé" : "Remise en main effectuée", todoTxt = r.envoi === "Courrier" ? "Marquer le courrier envoyé" : "Marquer la remise effectuée";
      const mark = el("button", { class: "btn small" + (r.invite_sent_at ? " sent-ok" : ""), type: "button", text: r.invite_sent_at ? "✓ " + doneTxt : todoTxt, title: r.invite_sent_at ? "Cliquer pour annuler" : "Garder une trace", onclick: async () => {
        try { const when = r.invite_sent_at ? null : new Date().toISOString(); await orgStore.update("org_guests", r.id, { invite_sent_at: when }); r.invite_sent_at = when; renderOrg("guests"); } catch (e) { showToast(orgErr(e)); } } });
      mark.dataset.envoi = send.dataset.envoi = r.envoi || "";
      tr.append(el("td", { class: "sendcell" }, manual ? mark : send, el("small", { class: "sentat", text: r.invite_sent_at ? "✓ " + frDate(String(r.invite_sent_at).slice(0, 10)) : "" })));
    }
    if (key === "after") tr.append(el("td", {}, isUrl(r.link) ? el("a", { class: "btn small", href: r.link, target: "_blank", rel: "noopener noreferrer", title: r.link, text: "↗ Ouvrir" }) : ""));
    tr.append(el("td", {}, el("button", { class: "ibtn", type: "button", text: "🗑️", title: "Supprimer", "aria-label": "Supprimer la ligne", onclick: async () => {
      try { await orgStore.remove(M.table, r.id); renderOrg(key); } catch (e) { showToast(orgErr(e)); }
    } })));
    tb.append(tr);
  });
  table.append(tb);
  host.append(el("div", { class: "tbl org-wrap" }, table));
  guestFilter();   // après l'ajout dans la page : les filtres (présence, recherche, mode d'envoi) s'appliquent dès l'affichage
}


/* ============ JOURNAL DE MARIAGE ============
   Un espace par marié, protégé par un code vérifié côté serveur (fonctions journal_* de Supabase).
   Tout est révélé automatiquement le 9 octobre 2027. */
const JOURNAL = { who: { cassiana: "Cassiana", matthieu: "Matthieu" }, kinds: ["Pensée", "À faire", "Surprise", "Souvenir", "Lettre", "Mémo"],
  hint: { "Pensée": "ce que je ressens", "À faire": "ma liste, à cocher", "Surprise": "pour l'autre, à révéler", "Souvenir": "ce qui s'est passé", "Lettre": "un mot pour le grand jour", "Mémo": "à ne pas oublier" } };
const JKIND_COL = { "Pensée": "#7d6a9a", "À faire": "#c58a4a", "Surprise": "#c0605a", "Souvenir": "#4f5020", "Lettre": "#a3592f", "Mémo": "#8a9bb0" };
const jState = { tab: "cassiana", codes: { cassiana: null, matthieu: null }, status: null, filter: "", old: false };
const jUnlocked = () => todayISO() >= WEDDING_ISO;
const jRpc = async (fn, args) => { const { data, error } = await remote.rpc(fn, args); if (error) throw error; return data; };
const J_ERR = { code: "Code incorrect.", nocode: "Aucun code n'est encore défini.", court: "Le code doit contenir au moins 4 caractères.", vide: "Écrivez quelque chose avant d'enregistrer.", introuvable: "Cette entrée n'existe plus." };

async function renderNotes(host, current) {
  const alive = () => !current || current();
  const tabs = el("div", { class: "admin-tabs j-tabs", role: "group", "aria-label": "Journal" });
  const body = el("div", { class: "j-body" });
  const draw = () => {
    tabs.replaceChildren(...[["cassiana", "Cassiana"], ["matthieu", "Matthieu"], ["commun", "Notes communes"]].map(([k, l]) => el("button", { type: "button", "aria-pressed": String(jState.tab === k), text: l, onclick: () => { jState.tab = k; jState.filter = ""; draw(); } })));
    body.replaceChildren();
    if (jState.tab === "commun") journalSpace(body, "commun", alive); else journalSpace(body, jState.tab, alive);
  };
  const days = Math.max(0, daysBetween(todayISO(), WEDDING_ISO));
  host.append(tabs, body);
  draw();
}

async function journalSpace(host, author, alive) {
  const name = JOURNAL.who[author] || "Notes communes", shared = author === "commun";
  host.replaceChildren(el("p", { class: "hint", text: "Chargement…" }));
  try { jState.status = await jRpc("journal_status", {}); } catch (e) { host.replaceChildren(el("p", { class: "msg err", text: "Le journal n'est pas encore installé dans Supabase. Exécutez supabase-tout-en-un.sql (ou supabase-migration-journal.sql) dans le SQL Editor." })); return; }
  if (!alive()) return;
  const unlocked = shared || jState.status.unlocked || jUnlocked();
  const code = () => jState.codes[author] || null;   // null (et non undefined) : sinon le paramètre disparaît de l'appel
  host.replaceChildren();
  // 1. pas encore de code : on le crée
  if (!shared && !jState.status[author]) {
    const c1 = el("input", { type: "password", autocomplete: "new-password", minlength: "4", maxlength: "60", "aria-label": "Votre code" }), c2 = el("input", { type: "password", autocomplete: "new-password", maxlength: "60", "aria-label": "Confirmez votre code" }), msg = el("p", { class: "msg", hidden: true, role: "status" });
    const f = el("form", { class: "card j-lock", novalidate: true }, el("h3", { text: "Espace de " + name }), el("p", { class: "hint", text: "Choisissez un code personnel (4 caractères minimum). Il protège votre espace : l'autre ne pourra rien lire avant le 9 octobre 2027. Notez-le bien, il ne peut pas être retrouvé (après la date, tout s'ouvre de toute façon)." }),
      el("label", {}, el("span", { text: "Votre code" }), c1), el("label", {}, el("span", { text: "Confirmez le code" }), c2), el("button", { class: "btn solid", type: "submit", text: "Créer mon espace" }), msg);
    f.addEventListener("submit", async e => { e.preventDefault(); if (c1.value !== c2.value) { msg.hidden = false; msg.className = "msg err"; msg.textContent = "Les deux codes ne sont pas identiques."; return; }
      try { const r = await jRpc("journal_set_code", { p_author: author, p_new: c1.value, p_old: null }); if (!r.ok) { msg.hidden = false; msg.className = "msg err"; msg.textContent = J_ERR[r.error] || "Impossible de créer le code."; return; } jState.codes[author] = c1.value; showToast("Espace de " + name + " créé."); journalSpace(host, author, alive); } catch (err) { showToast(orgErr(err)); } });
    host.append(f); return;
  }
  // 2. code demandé
  if (!unlocked && !code()) {
    const c = el("input", { type: "password", autocomplete: "current-password", maxlength: "60", "aria-label": "Code de " + name }), msg = el("p", { class: "msg", hidden: true, role: "status" });
    const f = el("form", { class: "card j-lock", novalidate: true }, el("h3", { text: "Espace de " + name }), el("p", { class: "hint", text: "Entrez votre code pour ouvrir votre journal." }), el("label", {}, el("span", { text: "Code" }), c), el("button", { class: "btn solid", type: "submit", text: "Ouvrir" }), msg);
    f.addEventListener("submit", async e => { e.preventDefault();
      try { const r = await jRpc("journal_list", { p_author: author, p_code: c.value }); if (!r.ok) { msg.hidden = false; msg.className = "msg err"; msg.textContent = J_ERR[r.error] || "Accès refusé."; c.value = ""; return; } jState.codes[author] = c.value; journalSpace(host, author, alive); } catch (err) { showToast(orgErr(err)); } });
    host.append(f); c.focus({ preventScroll: true }); return;
  }
  // 3. espace ouvert
  let entries = [];
  try { const r = await jRpc("journal_list", { p_author: author, p_code: code() }); if (!r.ok) { jState.codes[author] = null; return journalSpace(host, author, alive); } entries = r.entries || []; } catch (e) { host.append(el("p", { class: "msg err", text: orgErr(e) })); return; }
  if (!alive()) return;
  setExport(host, () => ({ name: "journal-" + author, title: shared ? "Notes communes" : "Journal de " + name, headers: ["Date", "Type", "Titre", "Texte", "Fait", "Enregistré le"], rows: entries.slice().sort((a, b) => String(a.entry_date).localeCompare(String(b.entry_date)) || String(a.created_at).localeCompare(String(b.created_at))).map(e => [frDate(e.entry_date), e.kind, e.title || "", e.body, e.kind === "À faire" ? (e.done ? "Oui" : "Non") : "", new Date(e.created_at).toLocaleString("fr-FR")]) }));
  let editing = null;
  const top = el("div", { class: "j-top" }, el("h3", { text: shared ? "Notes communes" : "Journal de " + name }),
    el("div", { class: "j-top-btns" }, shared ? "" : unlocked ? "" : el("button", { type: "button", class: "btn small", text: "Verrouiller", onclick: () => { jState.codes[author] = null; journalSpace(host, author, alive); } }), shared ? "" : el("button", { type: "button", class: "btn small", text: "Changer le code", onclick: () => changeCode() })));
  const cc = el("div", {});
  const changeCode = () => {
    const o = el("input", { type: "password", maxlength: "60", "aria-label": "Code actuel" }), n = el("input", { type: "password", maxlength: "60", "aria-label": "Nouveau code" }), m = el("p", { class: "msg", hidden: true });
    const f = el("form", { class: "card j-lock", novalidate: true }, el("label", {}, el("span", { text: "Code actuel" }), o), el("label", {}, el("span", { text: "Nouveau code (4 caractères minimum)" }), n), el("div", { class: "j-act" }, el("button", { class: "btn solid small", type: "submit", text: "Changer le code" }), el("button", { class: "btn small", type: "button", text: "Annuler", onclick: () => cc.replaceChildren() })), m);
    f.addEventListener("submit", async e => { e.preventDefault(); try { const r = await jRpc("journal_set_code", { p_author: author, p_new: n.value, p_old: o.value }); if (!r.ok) { m.hidden = false; m.className = "msg err"; m.textContent = J_ERR[r.error] || "Impossible."; return; } jState.codes[author] = n.value; cc.replaceChildren(); showToast("Code modifié."); } catch (err) { showToast(orgErr(err)); } });
    cc.replaceChildren(f); o.focus();
  };
  // formulaire d'entrée
  const dIn = el("input", { type: "date", "aria-label": "Date" }), kIn = el("select", { "aria-label": "Type" }, ...JOURNAL.kinds.map(k => el("option", { value: k, text: k + " — " + JOURNAL.hint[k] }))), tIn = el("input", { type: "text", maxlength: "120", placeholder: "Titre (facultatif)", "aria-label": "Titre" }), bIn = el("textarea", { rows: "5", maxlength: "8000", placeholder: "Écrivez ici : ce que vous pensez, ce que vous avez à faire, une surprise pour l'autre, ce qu'il s'est passé aujourd'hui…", "aria-label": "Texte" });
  let byLs = ""; try { byLs = localStorage.getItem("mariage:by") || ""; } catch {}
  const byIn = el("div", { class: "gl-seg jb-by", role: "group", "aria-label": "Écrit par" }, ...[["cassiana", "Cassiana"], ["matthieu", "Matthieu"]].map(([v, l]) => el("button", { type: "button", class: "gl-sb", "data-by": v, style: "--c:" + (v === "cassiana" ? "#8a2f4f" : "#245a94"), text: l, onclick: e => { byIn.dataset.v = v; byIn.querySelectorAll(".gl-sb").forEach(x => x.classList.toggle("on", x.dataset.by === v)); try { localStorage.setItem("mariage:by", v); } catch {} } })));
  byIn.dataset.v = byLs; byIn.querySelectorAll(".gl-sb").forEach(x => x.classList.toggle("on", x.dataset.by === byLs));
  const goBtn = el("button", { class: "btn solid", type: "submit", text: "Ajouter au journal" }), cancelBtn = el("button", { class: "btn small", type: "button", text: "Annuler la modification", hidden: true });
  const reset = () => { editing = null; dIn.value = todayISO(); kIn.value = shared ? "Mémo" : "Pensée"; tIn.value = ""; bIn.value = ""; goBtn.textContent = "Ajouter au journal"; cancelBtn.hidden = true; };
  reset(); cancelBtn.addEventListener("click", reset);
  const form = el("form", { class: "card j-form", novalidate: true }, shared ? el("div", { class: "jb-bywrap" }, el("span", { class: "gl-ql", text: "Écrit par" }), byIn) : "", el("div", { class: "j-row" }, el("label", {}, el("span", { text: "Date" }), dIn), el("label", { class: "grow" }, el("span", { text: "Type" }), kIn)), tIn, bIn, el("div", { class: "j-act" }, goBtn, cancelBtn));
  form.addEventListener("submit", async e => { e.preventDefault(); if (!bIn.value.trim()) return showToast(J_ERR.vide);
    goBtn.disabled = true;
    try { const r = await jRpc("journal_save", { p_author: author, p_code: code(), p_id: editing ? editing.id : null, p_date: dIn.value || todayISO(), p_kind: kIn.value, p_title: tIn.value, p_body: bIn.value, p_done: editing ? !!editing.done : false });
      if (!r.ok) { showToast(J_ERR[r.error] || "Non enregistré."); goBtn.disabled = false; return; } if (shared && byIn.dataset.v) { try { await jRpc("journal_set_by", { p_id: r.id || (editing && editing.id), p_by: byIn.dataset.v }); } catch (e) { showToast("Auteur non enregistré : relancez supabase-tout-en-un.sql dans Supabase."); } } showToast(editing ? "Page modifiée." : "Page ajoutée au journal."); jState.page = editing ? editing.id : "last"; jState.compose = false; journalSpace(host, author, alive);
    } catch (err) { showToast(orgErr(err)); goBtn.disabled = false; } });
  // liste
  const list = el("div", { class: "j-list" });
  const kindsUsed = JOURNAL.kinds.filter(k => entries.some(e => e.kind === k));
  const pills = el("div", { class: "j-filter" }, ...[["", "Tout (" + entries.length + ")"], ...kindsUsed.map(k => [k, k + " (" + entries.filter(e => e.kind === k).length + ")"])].map(([k, l]) => el("button", { type: "button", "aria-pressed": String(jState.filter === k), text: l, onclick: () => { jState.filter = k; drawList(); pills.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.textContent === l))); } })),
    entries.length > 1 ? el("button", { type: "button", class: "j-sort", text: jState.old ? "↑ Plus anciennes d'abord" : "↓ Plus récentes d'abord", onclick: e => { jState.old = !jState.old; e.target.textContent = jState.old ? "↑ Plus anciennes d'abord" : "↓ Plus récentes d'abord"; drawList(); } }) : "");
  const save = async (en, patch) => { const r = await jRpc("journal_save", { p_author: author, p_code: code(), p_id: en.id, p_date: en.entry_date, p_kind: en.kind, p_title: en.title || "", p_body: en.body, p_done: en.done, ...patch }); if (!r.ok) throw { message: J_ERR[r.error] || "refusé" }; };
  const drawList = () => {
    list.replaceChildren();
    let shown = entries.filter(e => !jState.filter || e.kind === jState.filter);
    shown = shown.slice().sort((a, b) => (a.entry_date === b.entry_date ? String(a.created_at).localeCompare(String(b.created_at)) : String(a.entry_date).localeCompare(String(b.entry_date))) * (jState.old ? 1 : -1));
    if (!shown.length) { list.append(el("p", { class: "empty", text: entries.length ? "Aucune entrée de ce type." : "Le journal est vide pour l'instant. Écrivez la première entrée ci-dessus." })); return; }
    let day = null, ol = null;
    shown.forEach(en => {
      if (en.entry_date !== day) { day = en.entry_date; list.append(el("h4", { class: "j-day", text: new Date(day + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) })); }
      const done = en.kind === "À faire" && en.done;
      const cb = en.kind === "À faire" ? el("input", { type: "checkbox", class: "j-cb", "aria-label": "Fait", checked: !!en.done, onchange: async e => { try { await save(en, { p_done: e.target.checked }); en.done = e.target.checked; drawList(); } catch (err) { showToast(orgErr(err)); e.target.checked = !!en.done; } } }) : "";
      list.append(el("article", { class: "j-entry" + (done ? " done" : ""), style: "--c:" + (JKIND_COL[en.kind] || "#8d8d80") },
        el("div", { class: "j-eh" }, cb, el("span", { class: "j-kind", text: en.kind }), en.title ? el("b", { text: en.title }) : "", el("span", { class: "j-time", title: "Enregistré le " + new Date(en.created_at).toLocaleString("fr-FR"), text: "enregistré à " + new Date(en.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) })),
        el("p", { class: "j-text", text: en.body }),
        el("div", { class: "j-act" }, el("button", { type: "button", class: "btn small", text: "Modifier", onclick: () => { editing = en; dIn.value = en.entry_date; kIn.value = en.kind; tIn.value = en.title || ""; bIn.value = en.body; goBtn.textContent = "Enregistrer la modification"; cancelBtn.hidden = false; form.scrollIntoView({ behavior: "smooth", block: "center" }); bIn.focus({ preventScroll: true }); } }),
          el("button", { type: "button", class: "btn small danger", text: "Supprimer", onclick: async () => { if (!window.confirm("Supprimer cette entrée ? Cette action est définitive.")) return; try { const r = await jRpc("journal_delete", { p_author: author, p_code: code(), p_id: en.id }); if (!r.ok) throw { message: J_ERR[r.error] || "refusé" }; showToast("Entrée supprimée."); journalSpace(host, author, alive); } catch (err) { showToast(orgErr(err)); } } }))));
    });
  };
  drawList();
  const legacy = el("div", {});
  if (shared) {
    try {
      const old = ((await store.getSetting("org_notes")) || "").trim(), done = await store.getSetting("org_notes_imported");
      if (old && done !== "1") legacy.append(el("div", { class: "card j-legacy" }, el("b", { text: "Vos anciennes notes" }), el("p", { class: "j-text", text: old }),
        el("div", { class: "j-act" }, el("button", { type: "button", class: "btn small solid", text: "Les ajouter au journal comme première entrée", onclick: async e => {
          e.target.disabled = true;
          try { const r = await jRpc("journal_save", { p_author: "commun", p_code: null, p_id: null, p_date: todayISO(), p_kind: "Mémo", p_title: "Anciennes notes", p_body: old, p_done: false }); if (!r.ok) throw { message: J_ERR[r.error] || "refusé" }; await store.setSetting("org_notes_imported", "1"); showToast("Anciennes notes ajoutées au journal."); journalSpace(host, author, alive); } catch (err) { showToast(orgErr(err)); e.target.disabled = false; } } }))));
    } catch {}
  }
  // ---- le journal présenté comme un livre ouvert : sommaire à gauche, page écrite à droite
  const book = el("div", { class: "jbook" });
  const pageOf = () => { const all = bookList(); if (!all.length) return -1; if (jState.page === "last" || jState.page == null) return all.length - 1; const i = all.findIndex(e => e.id === jState.page); return i < 0 ? all.length - 1 : i; };
  const bookList = () => entries.filter(e => !jState.filter || e.kind === jState.filter).sort((a, b) => (a.entry_date === b.entry_date ? String(a.created_at).localeCompare(String(b.created_at)) : String(a.entry_date).localeCompare(String(b.entry_date))));
  const longDate = d => { const t = new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); return t.charAt(0).toUpperCase() + t.slice(1); };
  const drawBook = dir => {
    const all = bookList(), i = pageOf(), cur = i >= 0 ? all[i] : null, composing = !!jState.compose || !all.length;
    const left = el("div", { class: "jb-page jb-left" }, el("div", { class: "jb-top" }, el("h4", { text: "Sommaire" }),
      el("button", { type: "button", class: "ibtn", title: "Écrire une nouvelle page", "aria-label": "Nouvelle page", onclick: () => { reset(); jState.compose = true; drawBook(); } }, uic("plus", 18))));
    const kinds = JOURNAL.kinds.filter(k => entries.some(e => e.kind === k));
    if (kinds.length > 1) left.append(el("div", { class: "jb-kinds" }, ...[["", "Tout"], ...kinds.map(k => [k, k])].map(([k, l]) => el("button", { type: "button", class: "jb-k" + ((jState.filter || "") === k ? " on" : ""), style: "--c:" + (JKIND_COL[k] || "#6d6a58"), text: l, onclick: () => { jState.filter = k; jState.page = "last"; jState.compose = false; drawBook(); } }))));
    const toc = el("ol", { class: "jb-toc" });
    all.forEach((en, n) => toc.append(el("li", { class: n === i && !composing ? "on" : "", style: "--c:" + (JKIND_COL[en.kind] || "#8d8d80") },
      el("button", { type: "button", onclick: () => { jState.page = en.id; jState.compose = false; drawBook(n > i ? "next" : "prev"); } }, el("span", { class: "jb-n", text: String(n + 1) }), el("span", { class: "jb-d", text: new Date(en.entry_date + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) }), el("span", { class: "jb-t" }, en.title || en.body.slice(0, 40)), shared && en.written_by ? el("span", { class: "jb-by " + en.written_by, text: en.written_by === "cassiana" ? "C" : "M", title: "Écrit par " + (en.written_by === "cassiana" ? "Cassiana" : "Matthieu") }) : "", en.kind === "À faire" ? el("span", { class: "jb-chk", text: en.done ? "fait" : "" }) : ""))));
    left.append(all.length ? toc : el("p", { class: "jb-empty", text: "Aucune page pour l'instant." }));
    const right = el("div", { class: "jb-page jb-right" + (dir ? " flip-" + dir : "") });
    if (composing) {
      right.append(el("div", { class: "jb-top" }, el("h4", { text: editing ? "Modifier cette page" : "Nouvelle page" }), all.length ? el("button", { type: "button", class: "ibtn", title: "Fermer sans enregistrer", "aria-label": "Fermer", onclick: () => { reset(); jState.compose = false; drawBook(); } }, uic("fermer", 18)) : ""), form);
      cancelBtn.hidden = true;
    } else if (cur) {
      const en = cur, done = en.kind === "À faire" && en.done;
      const cb = en.kind === "À faire" ? el("input", { type: "checkbox", class: "j-cb", "aria-label": "Fait", checked: !!en.done, onchange: async e => { try { await save(en, { p_done: e.target.checked }); en.done = e.target.checked; drawBook(); } catch (er) { showToast(orgErr(er)); e.target.checked = !!en.done; } } }) : "";
      right.append(el("div", { class: "jb-top" }, el("span", { class: "jb-kind", style: "--c:" + (JKIND_COL[en.kind] || "#8d8d80"), text: en.kind }), shared && en.written_by ? el("span", { class: "jb-wby " + en.written_by, text: "par " + (en.written_by === "cassiana" ? "Cassiana" : "Matthieu") }) : (shared ? el("span", { class: "jb-who" }, el("small", { text: "Écrit par ?" }), ...["cassiana", "matthieu"].map(v => el("button", { type: "button", class: "jb-wby " + v, text: v === "cassiana" ? "Cassiana" : "Matthieu", onclick: async () => { try { await jRpc("journal_set_by", { p_id: en.id, p_by: v }); showToast("Auteur enregistré."); journalSpace(host, author, alive); } catch (e) { showToast("Auteur non enregistré : relancez supabase-tout-en-un.sql dans Supabase."); } } }))) : ""), el("span", { class: "jb-pg", text: "page " + (i + 1) + " / " + all.length }),
          el("button", { type: "button", class: "ibtn sm", title: "Modifier cette page", "aria-label": "Modifier", onclick: () => { editing = en; dIn.value = en.entry_date; kIn.value = en.kind; tIn.value = en.title || ""; bIn.value = en.body; goBtn.textContent = "Enregistrer la page"; if (shared && en.written_by) { byIn.dataset.v = en.written_by; byIn.querySelectorAll(".gl-sb").forEach(x => x.classList.toggle("on", x.dataset.by === en.written_by)); } jState.compose = true; drawBook(); } }, uic("crayon", 15)),
          el("button", { type: "button", class: "ibtn sm", title: "Supprimer cette page", "aria-label": "Supprimer", onclick: async () => { if (!window.confirm("Supprimer cette page ? Cette action est définitive.")) return; try { const r = await jRpc("journal_delete", { p_author: author, p_code: code(), p_id: en.id }); if (!r.ok) { showToast(J_ERR[r.error] || "Non supprimée."); return; } jState.page = "last"; journalSpace(host, author, alive); } catch (er) { showToast(orgErr(er)); } } }, uic("corbeille", 15))),
        el("h3", { class: "jb-date", text: longDate(en.entry_date) }), en.title ? el("h4", { class: "jb-title" + (done ? " done" : ""), text: en.title }) : "", cb ? el("div", { class: "jb-cbrow" }, cb, el("span", { text: done ? "Fait" : "À faire" })) : "",
        el("p", { class: "jb-body", text: en.body }), el("small", { class: "jb-foot", text: (shared && en.written_by ? "écrit par " + (en.written_by === "cassiana" ? "Cassiana" : "Matthieu") + " le " : "écrit le ") + new Date(en.created_at).toLocaleDateString("fr-FR") + " à " + new Date(en.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) }),
        el("div", { class: "jb-nav" }, el("button", { type: "button", class: "ibtn", disabled: i <= 0, title: "Page précédente", "aria-label": "Page précédente", onclick: () => { jState.page = all[i - 1].id; drawBook("prev"); } }, el("span", { class: "rot-l" }, uic("haut", 18))), el("button", { type: "button", class: "ibtn", disabled: i >= all.length - 1, title: "Page suivante", "aria-label": "Page suivante", onclick: () => { jState.page = all[i + 1].id; drawBook("next"); } }, el("span", { class: "rot-r" }, uic("haut", 18)))));
    }
    book.replaceChildren(left, el("div", { class: "jb-spine" }), right);
  };
  drawBook();
  host.append(top, cc, legacy, book);
}

/* ---------------------------------------------------------------------------
   3. Photos : dépôt par les mariés, galerie publique après le mariage
   --------------------------------------------------------------------------- */
const photoUrl = path => remote.storage.from("photos").getPublicUrl(path).data.publicUrl;
async function listPhotos() { const { data, error } = await remote.from("photos").select("*"); if (error) throw error; return (data || []).slice().sort((a, b) => (a.position || 0) - (b.position || 0) || String(a.created_at || "").localeCompare(String(b.created_at || ""))); }

async function resizeImage(file, max = 1800, q = .82) {
  let bmp = null;
  try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { return null; }
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise(res => c.toBlob(b => res(b), "image/jpeg", q));
}

async function uploadPhotos(files, bucket, onProgress) {
  let ok = 0, fail = [];
  const existing = bucket === "photos" ? (await listPhotos().catch(() => [])) : [];
  let pos = existing.reduce((m, p) => Math.max(m, p.position || 0), 0);
  for (const [i, f] of [...files].entries()) {
    onProgress && onProgress(i + 1, files.length, f.name);
    try {
      const blob = await resizeImage(f);
      if (!blob) { fail.push(f.name + " (format non lisible par ce navigateur, enregistrez-la en JPEG)"); continue; }
      const path = Date.now() + "-" + Math.random().toString(36).slice(2, 8) + ".jpg";
      const up = await remote.storage.from(bucket).upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
      if (up.error) throw up.error;
      if (bucket === "photos") { const { error } = await remote.from("photos").insert({ path, caption: null, position: ++pos }); if (error) throw error; }
      ok++;
    } catch (e) { fail.push(f.name + " (" + explainErr(e) + ")"); }
  }
  return { ok, fail };
}

async function renderPhotoAdmin() {
  const host = $("#photos-admin"); host.replaceChildren();
  let pub = "0"; try { pub = await store.getSetting("photos_public"); } catch {}
  let photos = []; try { photos = await listPhotos(); } catch (e) { host.append(el("p", { class: "msg err", text: "Photos indisponibles : " + explainErr(e) + " Exécutez supabase-tout-en-un.sql dans Supabase." })); return; }
  const isPub = pub === "1";
  host.append(
    el("div", { class: "card pub-card" + (isPub ? " on" : "") },
      el("div", {}, el("h3", { text: isPub ? "La galerie est visible sur le site" : "La galerie n'est pas encore publiée" }),
        el("p", { class: "hint", text: isPub ? "Visible par les invités (onglet « Photos »)." : "Déposez vos photos, puis publiez quand vous êtes prêts." })),
      el("button", { class: "btn " + (isPub ? "" : "solid"), type: "button", text: isPub ? "Retirer du site" : "Publier la galerie", onclick: async () => {
        try { await store.setSetting("photos_public", isPub ? "0" : "1"); showToast(isPub ? "Galerie retirée du site" : "Galerie publiée"); renderPhotoAdmin(); applyPostWedding(); } catch (e) { showToast(orgErr(e)); } } })));
  let curLink = ""; try { curLink = await store.getSetting("photos_link"); } catch {}
  const lin = el("input", { type: "url", placeholder: "https://photos.app.goo.gl/… (Google Photos, Drive, Dropbox…)", "aria-label": "Lien de l'album photo", style: "min-width:0;flex:1 1 220px;max-width:420px" }); lin.value = curLink || "";
  const linMsg = el("p", { class: "hint", role: "status" });
  const linSave = el("button", { class: "ibtn", type: "button", title: "Enregistrer le lien", "aria-label": "Enregistrer le lien", onclick: async () => {
    const raw = lin.value.trim(), u = raw ? cleanUrl(raw) : "";
    if (u === false) { linMsg.textContent = "Ce lien n'est pas valide : collez l'adresse complète de l'album."; return; }
    try { await store.setSetting("photos_link", u || ""); lin.value = u || ""; linMsg.textContent = u ? "✓ Lien enregistré : les invités verront un bouton dans l'onglet Photos." : "✓ Lien retiré."; applyPostWedding(); } catch (e) { linMsg.textContent = "Attention : " + orgErr(e); }
  } }, uic("valider", 18));
  host.append(el("div", { class: "card ph-link", style: "margin-bottom:10px;padding:8px 12px" }, el("div", { class: "h-row" }, el("h3", { text: "Lien de l'album", style: "margin:0;font-size:.95rem" }), infoTip("Collez le lien partagé d'un album (Google Photos, Drive…). Les invités l'ouvrent depuis l'onglet Photos pour voir toutes les photos et y ajouter les leurs. Il s'affiche dès que la galerie est publiée.")),
    el("div", { style: "display:flex;gap:8px;align-items:center;margin-top:6px" }, lin, linSave), linMsg));
  const drop = el("label", { class: "drop", for: "photo-input" }, el("b", { text: "Ajouter des photos" }), el("span", { text: "Cliquez ou glissez-les ici (plusieurs à la fois)" }));
  const input = el("input", { id: "photo-input", type: "file", accept: "image/*", multiple: true, hidden: true });
  const status = el("p", { class: "hint", role: "status" });
  const go = async files => {
    if (!files.length) return;
    const r = await uploadPhotos(files, "photos", (i, n, name) => { status.textContent = "Envoi " + i + " / " + n + " : " + name; });
    status.textContent = r.ok + " photo(s) ajoutée(s)." + (r.fail.length ? " Échecs : " + r.fail.join(" ; ") : "");
    renderPhotoAdmin().then(() => { const s = $("#photos-admin .hint[role=status]"); if (s) s.textContent = status.textContent; }); applyPostWedding();
  };
  input.addEventListener("change", () => go(input.files));
  drop.addEventListener("dragover", e => { e.preventDefault(); drop.classList.add("over"); }); drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", e => { e.preventDefault(); drop.classList.remove("over"); go([...e.dataTransfer.files].filter(f => f.type.startsWith("image/"))); });
  host.append(drop, input, status);
  if (!photos.length) { host.append(el("p", { class: "empty", text: "Aucune photo pour l'instant." })); return; }
  host.append(el("div", { class: "h-row" }, el("p", { class: "hint", text: photos.length + " photo(s)." }), infoTip("Les flèches changent l'ordre d'affichage.")));
  const grid = el("div", { class: "pg-admin" });
  photos.forEach((p, i) => {
    const cap = el("input", { type: "text", maxlength: "120", placeholder: "Légende (facultatif)", "aria-label": "Légende" }); cap.value = p.caption || "";
    cap.addEventListener("change", async () => { try { await orgStore.update("photos", p.id, { caption: cap.value.trim() || null }); showToast("Enregistré"); } catch (e) { showToast(orgErr(e)); } });
    const move = async d => { const q = photos[i + d]; if (!q) return; try { await orgStore.update("photos", p.id, { position: q.position }); await orgStore.update("photos", q.id, { position: p.position }); renderPhotoAdmin(); } catch (e) { showToast(orgErr(e)); } };
    grid.append(el("figure", { class: "pg-item" },
      el("img", { src: photoUrl(p.path), alt: p.caption || "Photo du mariage", loading: "lazy" }), cap,
      el("div", { class: "pg-actions" },
        el("button", { class: "btn small", type: "button", text: "◀", "aria-label": "Avancer", disabled: i === 0, onclick: () => move(-1) }),
        el("button", { class: "btn small", type: "button", text: "▶", "aria-label": "Reculer", disabled: i === photos.length - 1, onclick: () => move(1) }),
        el("button", { class: "btn small danger", type: "button", text: "Supprimer", onclick: async () => {
          try { await remote.storage.from("photos").remove([p.path]); await orgStore.remove("photos", p.id); renderPhotoAdmin(); applyPostWedding(); } catch (e) { showToast(orgErr(e)); } } }))));
  });
  host.append(grid);
}

/* Galerie publique + visionneuse */
let galleryPhotos = [], lbIndex = 0;
function renderGallery() {
  const g = $("#gallery"); if (!g) return; g.replaceChildren();
  galleryPhotos.forEach((p, i) => g.append(el("button", { class: "gal-item", type: "button", "aria-label": "Agrandir la photo " + (i + 1), onclick: () => openLightbox(i) },
    el("img", { src: photoUrl(p.path), alt: p.caption || "Photo du mariage de Cassiana et Matthieu", loading: "lazy", decoding: "async" }))));
}
function openLightbox(i) {
  lbIndex = i; let lb = $("#lightbox");
  if (!lb) {
    lb = el("div", { id: "lightbox", role: "dialog", "aria-modal": "true", "aria-label": "Photo agrandie" },
      el("button", { class: "lb-close", type: "button", "aria-label": "Fermer", text: "×", onclick: closeLightbox }),
      el("button", { class: "lb-nav prev", type: "button", "aria-label": "Photo précédente", text: "‹", onclick: () => stepLightbox(-1) }),
      el("figure", {}, el("img", { alt: "" }), el("figcaption", {})),
      el("button", { class: "lb-nav next", type: "button", "aria-label": "Photo suivante", text: "›", onclick: () => stepLightbox(1) }));
    lb.addEventListener("click", e => { if (e.target === lb) closeLightbox(); });
    document.body.append(lb);
  }
  const p = galleryPhotos[lbIndex]; $("img", lb).src = photoUrl(p.path); $("img", lb).alt = p.caption || "Photo du mariage"; $("figcaption", lb).textContent = p.caption || "";
  lb.classList.add("open"); document.body.classList.add("lb-open"); $(".lb-close", lb).focus();
}
function stepLightbox(d) { if (!galleryPhotos.length) return; openLightbox((lbIndex + d + galleryPhotos.length) % galleryPhotos.length); }
function closeLightbox() { const lb = $("#lightbox"); if (lb) lb.classList.remove("open"); document.body.classList.remove("lb-open"); }
document.addEventListener("keydown", e => { const lb = $("#lightbox"); if (!lb || !lb.classList.contains("open")) return; if (e.key === "Escape") closeLightbox(); if (e.key === "ArrowLeft") stepLightbox(-1); if (e.key === "ArrowRight") stepLightbox(1); });

/* Chants : masqués aux invités tant que les mariés ne les ont pas publiés (visibles pour eux dans tous les cas) */
async function applySongsGate() {
  if (!remote) return;
  let pub = "0", code = "";
  try { pub = (await store.getSetting("songs_public")) || "0"; } catch {}
  try { code = (await store.getSetting("songs_code")) || ""; } catch {}
  // lien privé : ?chorale=CODE (retenu sur l'appareil pour que l'onglet reste visible ensuite)
  let have = false;
  if (pub === "link" && code) {
    let given = ""; try { given = new URLSearchParams(location.search).get("chorale") || ""; } catch {}
    try { if (given && given === code) localStorage.setItem("songs_ok", code); have = localStorage.getItem("songs_ok") === code; } catch { have = given === code; }
  }
  const show = pub === "1" || have;   // les mariés gèrent les chants dans « Le site > Chants » ; l'onglet public suit les mêmes règles pour tout le monde
  document.body.classList.toggle("no-songs", !show);
  if (!show && location.hash === "#chants") location.hash = "#accueil";
  if (show && have && /[?&]chorale=/.test(location.search) && !location.hash) location.hash = "#chants";
  const box = $("#songs-pub");
  if (box) {
    const mk = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), x => "abcdefghijkmnpqrstuvwxyz23456789"[x % 32]).join("");
    const set = async (mode, newCode) => { try { await store.setSetting("songs_public", mode); if (newCode) await store.setSetting("songs_code", newCode); showToast("Enregistré"); applySongsGate(); } catch (e) { showToast(orgErr(e)); } };
    const link = code ? location.origin + location.pathname + "?chorale=" + code + "#chants" : "";
    box.classList.toggle("on", pub === "1");
    const seg = el("div", { class: "gl-seg" }, ...[["0", "Masqués"], ["link", "Seulement avec un lien privé"], ["1", "Tout le monde"]].map(([m, l]) => el("button", { type: "button", class: "gl-sb" + (pub === m ? " on" : ""), style: "--c:#76773f", text: l, onclick: () => { if (pub === m) return; set(m, m === "link" && !code ? mk() : null); } })));
    const info = pub === "1" ? "Les chants sont visibles par tous les invités (onglet « Chants »)."
      : pub === "link" ? "Seules les personnes qui ont le lien privé voient l'onglet « Chants » (ex. la chorale). Envoyez-leur ce lien :"
      : "Les chants sont masqués aux invités. Vous seuls les gérez ici.";
    const kids = [el("div", {}, el("h3", { text: "Qui voit les chants sur le site ?" }), el("p", { class: "hint", text: info }), seg)];
    if (pub === "link" && link) {
      const inp = el("input", { type: "text", readonly: true, value: link, "aria-label": "Lien privé des chants", style: "flex:1;min-width:220px", onfocus: e => e.target.select() });
      kids.push(el("div", { class: "songs-link" }, inp,
        el("button", { type: "button", class: "btn small solid", text: "Copier le lien", onclick: async () => { try { await navigator.clipboard.writeText(link); showToast("Lien copié"); } catch { inp.select(); showToast("Sélectionné : faites Ctrl+C"); } } }),
        el("button", { type: "button", class: "btn small", text: "Nouveau lien", title: "Les anciens liens ne marcheront plus", onclick: () => { if (window.confirm("Créer un nouveau lien ? L'ancien ne donnera plus accès aux chants.")) { try { localStorage.removeItem("songs_ok"); } catch {} set("link", mk()); } } })));
      kids.push(el("p", { class: "hint", text: "Ce n'est pas un mot de passe : toute personne à qui le lien est transmis peut voir les chants. Pour les cacher de nouveau, passez sur « Masqués »." }));
    }
    box.replaceChildren(...kids);
  }
}

/* Après le mariage : l'onglet Photos remplace les onglets pratiques */
async function applyPostWedding() {
  if (!remote) return;
  let pub = "0", photos = [], link = "";
  try { pub = await store.getSetting("photos_public"); } catch {}
  if (pub === "1") { try { photos = await listPhotos(); } catch {} try { link = await store.getSetting("photos_link"); } catch {} }
  link = (typeof cleanUrl === "function" && cleanUrl(link)) || "";
  const pl = $("#photos-link"), pa = $("#photos-link-a"); if (pl && pa) { pl.hidden = !link; if (link) pa.href = link; }
  const on = pub === "1" && (photos.length > 0 || !!link);
  const ps = $("#photos-sub"); if (ps) ps.textContent = photos.length ? "Merci d'avoir partagé cette journée avec nous. Cliquez sur une photo pour l'agrandir." : "Merci d'avoir partagé cette journée avec nous.";
  galleryPhotos = photos;
  document.body.classList.toggle("post", on);
  const li = $("#nav-photos"); if (li) li.hidden = !on;
  const cta = document.querySelector(".hero .cta a");
  if (cta) { cta.textContent = on ? "Voir les photos du mariage" : "Confirmer ma présence"; cta.setAttribute("href", on ? "#photos" : "#presence"); }
  if (on) { renderGallery(); if (location.hash === "#photos" && typeof route === "function") route(); }
  if (!on && location.hash === "#photos") location.hash = "#accueil";
}

/* ---------------------------------------------------------------------------
   4. Prière : Évangile du jour et images (espace privé)
   --------------------------------------------------------------------------- */

/* ---------------------------------------------------------------------------
   Icônes dessinées (traits, sans fichier externe) : agneaux, colombe, croix, calice…
   --------------------------------------------------------------------------- */
const WOOL = (cs) => '<g class="wool">' + cs.map(([x, y, r]) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '"/>').join("") + '</g><g class="woolfill">' + cs.map(([x, y, r]) => '<circle cx="' + x + '" cy="' + y + '" r="' + (r - 1.1) + '"/>').join("") + "</g>";
const LAMB_BODY = [[15, 37, 7], [23, 30, 8], [33, 28, 9], [43, 32, 8], [44, 41, 7], [32, 41, 9], [21, 43, 7]];
const LEGS = '<path d="M22 49V59M32 50V59M40 49V59M47 46V59" class="ln"/>';
const HEAD = '<ellipse cx="55" cy="31" rx="5.5" ry="7" class="ln"/><path d="M52 26c-5-2-7 2-6 5" class="ln"/><circle cx="57" cy="29" r="1.1" class="dot"/>';
const ICONS = {
  "Agneau": WOOL(LAMB_BODY) + LEGS + HEAD,
  "Agneau pascal": WOOL(LAMB_BODY.map(([x, y, r]) => [x, y + 4, r])) + '<path d="M22 53V61M32 54V61M40 53V61M47 50V61" class="ln"/><ellipse cx="55" cy="35" rx="5.5" ry="7" class="ln"/><circle cx="57" cy="33" r="1.1" class="dot"/><path d="M46 8V32" class="ln"/><path d="M46 9l14 3-14 5z" class="ln"/><path d="M53 11v4M51 13h4" class="ln thin"/>',
  "Agneau couché": WOOL([[14, 44, 7], [22, 38, 8], [32, 36, 9], [43, 40, 8], [43, 48, 6], [32, 49, 8], [21, 50, 6]]) + '<path d="M16 56h34M44 54c3 1 5 2 8 2" class="ln"/><ellipse cx="54" cy="40" rx="5.5" ry="6.5" class="ln"/><path d="M51 35c-5-2-7 2-6 5" class="ln"/><circle cx="56" cy="38" r="1.1" class="dot"/>',
  "Cartes": '<rect x="9" y="14" width="30" height="42" rx="4" transform="rotate(-12 24 35)" class="ln"/><rect x="25" y="9" width="30" height="42" rx="4" transform="rotate(9 40 30)" class="ln"/><path d="M40 37c-6-4-9-7-9-10a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 3-3 6-9 10z" class="ln thin" transform="rotate(9 40 30)"/>',
  "Alliances": '<circle cx="24" cy="40" r="15" class="ln"/><circle cx="40" cy="40" r="15" class="ln"/><circle cx="24" cy="40" r="11.5" class="ln thin"/><circle cx="40" cy="40" r="11.5" class="ln thin"/><path d="M32 14l5 6-5 6-5-6z" class="ln"/><path d="M27 20h10" class="ln thin"/>',
  "Musique": '<path d="M24 46V16l26-6v30" class="ln"/><path d="M24 24l26-6" class="ln"/><ellipse cx="18" cy="47" rx="7" ry="5.5" transform="rotate(-18 18 47)" class="ln"/><ellipse cx="44" cy="41" rx="7" ry="5.5" transform="rotate(-18 44 41)" class="ln"/>',
  "Soleil": '<circle cx="32" cy="32" r="9" class="ln"/><circle cx="32" cy="32" r="5.5" class="ln thin"/><path d="M32 6v10M32 48v10M6 32h10M48 32h10M13.6 13.6l7 7M43.4 43.4l7 7M50.4 13.6l-7 7M20.6 43.4l-7 7" class="ln"/><path d="M19 10.5l3.5 6M45 10.5l-3.5 6M19 53.5l3.5-6M45 53.5l-3.5-6M10.5 19l6 3.5M53.5 19l-6 3.5M10.5 45l6-3.5M53.5 45l-6-3.5" class="ln thin"/>',  "Croix": '<path d="M27 6h10v18h18v10H37v26H27V34H9V24h18z" class="ln"/><path d="M32 12v40M16 29h32" class="ln thin"/>',
  "Calice": '<path d="M16 14h32c0 14-5 22-16 22S16 28 16 14z" class="ln"/><path d="M32 36v12M22 56h20c0-5-4-8-10-8s-10 3-10 8z" class="ln"/><circle cx="32" cy="7" r="4.5" class="ln"/><path d="M32 4.5v5M29.5 7h5" class="ln thin"/>',
  "Poisson": '<path d="M6 32C20 12 38 14 46 32 38 50 20 52 6 32z" class="ln"/><path d="M46 32l14-12v24z" class="ln"/><circle cx="18" cy="29" r="1.6" class="dot"/><path d="M26 22c4 6 4 14 0 20M33 24c3 5 3 11 0 16" class="ln thin"/>',
  "Épi de blé": '<path d="M32 60V22" class="ln"/><g class="ln"><ellipse cx="25" cy="42" rx="4" ry="8" transform="rotate(-25 25 42)"/><ellipse cx="39" cy="42" rx="4" ry="8" transform="rotate(25 39 42)"/><ellipse cx="25" cy="29" rx="4" ry="8" transform="rotate(-25 25 29)"/><ellipse cx="39" cy="29" rx="4" ry="8" transform="rotate(25 39 29)"/><ellipse cx="32" cy="14" rx="4" ry="8"/></g>',
  "Rameau d'olivier": '<path d="M8 54C20 44 38 32 56 10" class="ln"/><g class="ln"><ellipse cx="20" cy="40" rx="3.5" ry="8" transform="rotate(50 20 40)"/><ellipse cx="30" cy="49" rx="3.5" ry="8" transform="rotate(-10 30 49)"/><ellipse cx="32" cy="31" rx="3.5" ry="8" transform="rotate(50 32 31)"/><ellipse cx="43" cy="39" rx="3.5" ry="8" transform="rotate(-5 43 39)"/><ellipse cx="45" cy="21" rx="3.5" ry="8" transform="rotate(50 45 21)"/><ellipse cx="55" cy="29" rx="3.5" ry="8" transform="rotate(5 55 29)"/></g>',
  "Plus": '<circle cx="32" cy="32" r="24" class="ln"/><path d="M32 20v24M20 32h24" class="ln"/>',
  "Valider": '<circle cx="32" cy="32" r="24" class="ln"/><path d="M20 33l9 9 16-19" class="ln"/>',
  "Imprimer": '<path d="M18 24V8h28v16" class="ln"/><rect x="7" y="24" width="50" height="24" rx="5" class="ln"/><path d="M18 40h28v17H18z" class="ln"/><path d="M45 32h4" class="ln thin"/>',
  "Bougie": '<path d="M23 26h18v32H23z" class="ln"/><path d="M32 26v-5" class="ln thin"/><path d="M32 4c6 6 8 10 8 13a8 8 0 0 1-16 0c0-3 2-7 8-13z" class="ln"/>'
};
/* Icônes d'interface (traits fins, couleur du texte) : remplacent tous les emojis */
Object.assign(ICONS, {
  "ui-crayon": '<path d="M12 52l4-15L43 10l11 11L27 48z" class="ln"/><path d="M38 15l11 11" class="ln"/>',
  "ui-corbeille": '<path d="M14 20h36M25 20v-7h14v7" class="ln"/><path d="M18 20l3 34h22l3-34" class="ln"/><path d="M27 30v16M37 30v16" class="ln"/>',
  "ui-plus": '<path d="M32 13v38M13 32h38" class="ln"/>',
  "ui-synchro": '<path d="M51 30A19 19 0 1 1 44 16" class="ln"/><path d="M47 6v12H35" class="ln"/>',
  "ui-tri": '<path d="M20 48V16M11 25l9-9 9 9" class="ln"/><path d="M44 16v32M35 39l9 9 9-9" class="ln"/>',
  "ui-annuler": '<path d="M18 26h24a13 13 0 0 1 0 26H24" class="ln"/><path d="M28 14L16 26l12 12" class="ln"/>',
  "ui-sortie": '<path d="M28 12H14v40h14" class="ln"/><path d="M38 22l12 10-12 10M50 32H24" class="ln"/>',
  "ui-enfant": '<path d="M28 15v-4a4 4 0 0 1 8 0v4" class="ln"/><path d="M23 15h18v7H23z" class="ln"/><path d="M26 22h12v31a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4z" class="ln"/><path d="M26 31h6M26 39h6M26 47h6" class="ln"/>',
  "ui-allergie": '<path d="M32 10L57 52H7z" class="ln"/><path d="M32 26v13" class="ln"/><circle cx="32" cy="46" r="1.8" class="dot"/>',
  "ui-mairie": '<path d="M7 25L32 10l25 15z" class="ln"/><path d="M14 25v22M26 25v22M38 25v22M50 25v22M9 52h46" class="ln"/>',
  "ui-courrier": '<rect x="8" y="15" width="48" height="34" rx="4" class="ln"/><path d="M8 19l24 18 24-18" class="ln"/>',
  "ui-lien": '<path d="M27 37l10-10" class="ln"/><path d="M24 30l-6 6a10 10 0 0 0 14 14l6-6" class="ln"/><path d="M40 34l6-6a10 10 0 0 0-14-14l-6 6" class="ln"/>',
  "ui-main": '<path d="M20 36V22a3.5 3.5 0 0 1 7 0v9M27 29V17a3.5 3.5 0 0 1 7 0v12M34 29V19a3.5 3.5 0 0 1 7 0v13M41 31v-5a3.5 3.5 0 0 1 7 0v16c0 10-7 15-15 15s-12-4-16-12l-5-9a3.5 3.5 0 0 1 6-3l3 4" class="ln"/>',
  "ui-question": '<circle cx="32" cy="32" r="22" class="ln"/><path d="M25 26a7 7 0 1 1 9 6c-2 1-2 3-2 5" class="ln"/><circle cx="32" cy="45" r="1.8" class="dot"/>',
  "ui-tableur": '<rect x="11" y="10" width="42" height="44" rx="4" class="ln"/><path d="M11 24h42M11 39h42M28 24v30" class="ln"/>',
  "ui-deplier": '<rect x="10" y="10" width="44" height="44" rx="7" class="ln"/><path d="M32 22v20M22 32h20" class="ln"/>',
  "ui-replier": '<rect x="10" y="10" width="44" height="44" rx="7" class="ln"/><path d="M22 32h20" class="ln"/>',
  "ui-selection": '<rect x="11" y="11" width="42" height="42" rx="7" class="ln"/><path d="M21 33l8 8 14-17" class="ln"/>',
  "ui-copie": '<rect x="20" y="20" width="32" height="34" rx="5" class="ln"/><path d="M14 44V16a4 4 0 0 1 4-4h24" class="ln"/>',
  "ui-haut": '<path d="M16 40l16-17 16 17" class="ln"/>',
  "ui-bas": '<path d="M16 24l16 17 16-17" class="ln"/>',
  "ui-valider": '<path d="M14 34l12 12 24-27" class="ln"/>',
  "ui-recherche": '<circle cx="27" cy="27" r="14" class="ln"/><path d="M38 38l14 14" class="ln"/>',
  "ui-imprimer": '<path d="M18 24V10h28v14" class="ln"/><rect x="8" y="24" width="48" height="22" rx="5" class="ln"/><path d="M18 38h28v16H18z" class="ln"/>',
  "ui-telephone": '<path d="M16 12h10l4 12-6 4a28 28 0 0 0 12 12l4-6 12 4v10a6 6 0 0 1-6 6C30 54 10 34 10 18a6 6 0 0 1 6-6z" class="ln"/>',
  "ui-lieu": '<path d="M32 56S14 38 14 26a18 18 0 0 1 36 0c0 12-18 30-18 30z" class="ln"/><circle cx="32" cy="26" r="6" class="ln"/>',
  "ui-fichier": '<path d="M36 10H16v44h32V22z" class="ln"/><path d="M36 10v12h12" class="ln"/>',
  "ui-famille": '<circle cx="24" cy="22" r="7" class="ln"/><circle cx="44" cy="26" r="5.5" class="ln"/><path d="M10 52c0-11 6-18 14-18s14 7 14 18M38 36c8-2 16 3 16 14" class="ln"/>',
  "ui-fete": '<path d="M14 52l8-26 20 20z" class="ln"/><path d="M34 14v6M46 20l-4 4M52 32h-6" class="ln"/>',
  "ui-soleil": '<circle cx="32" cy="32" r="10" class="ln"/><path d="M32 8v8M32 48v8M8 32h8M48 32h8M15 15l6 6M43 43l6 6M49 15l-6 6M21 43l-6 6" class="ln"/>',
  "ui-globe": '<circle cx="32" cy="32" r="22" class="ln"/><ellipse cx="32" cy="32" rx="10" ry="22" class="ln"/><path d="M10 32h44" class="ln"/>',
  "ui-photo": '<rect x="8" y="14" width="48" height="36" rx="5" class="ln"/><circle cx="23" cy="27" r="4" class="ln"/><path d="M8 44l14-12 12 10 8-6 14 12" class="ln"/>',
  "ui-livre": '<path d="M10 14h18a5 5 0 0 1 4 2 5 5 0 0 1 4-2h18v36H36a5 5 0 0 0-4 2 5 5 0 0 0-4-2H10z" class="ln"/><path d="M32 16v36" class="ln"/>',
  "ui-organisation": '<rect x="16" y="12" width="32" height="42" rx="4" class="ln"/><path d="M26 8h12v8H26z" class="ln"/><path d="M24 29h16M24 39h16" class="ln"/>',
  "ui-table": '<circle cx="32" cy="32" r="12" class="ln"/><circle cx="32" cy="11" r="4.5" class="ln"/><circle cx="32" cy="53" r="4.5" class="ln"/><circle cx="11" cy="32" r="4.5" class="ln"/><circle cx="53" cy="32" r="4.5" class="ln"/>',
  "ui-euro": '<circle cx="32" cy="32" r="22" class="ln"/><path d="M41 22a12 12 0 1 0 0 20M19 29h18M19 36h16" class="ln"/>',
  "ui-vase": '<path d="M24 10h16M27 10v9c-9 6-13 15-9 26a6 6 0 0 0 6 6h16a6 6 0 0 0 6-6c4-11 0-20-9-26v-9" class="ln"/>',
  "ui-liste": '<path d="M13 19l4 4 8-9M13 37l4 4 8-9" class="ln"/><path d="M33 20h20M33 38h20M13 54h40" class="ln"/>',
  "ui-calendrier": '<rect x="10" y="14" width="44" height="40" rx="5" class="ln"/><path d="M10 26h44M22 8v10M42 8v10" class="ln"/>',
  "ui-de": '<rect x="12" y="12" width="40" height="40" rx="8" class="ln"/><circle cx="23" cy="23" r="2.2" class="dot"/><circle cx="41" cy="23" r="2.2" class="dot"/><circle cx="32" cy="32" r="2.2" class="dot"/><circle cx="23" cy="41" r="2.2" class="dot"/><circle cx="41" cy="41" r="2.2" class="dot"/>',
  "ui-carnet": '<rect x="14" y="8" width="36" height="48" rx="4" class="ln"/><path d="M23 8v48M31 22h13M31 31h13" class="ln"/>',
  "ui-avion": '<path d="M55 10L9 29l17 8 8 17z" class="ln"/><path d="M26 37L55 10" class="ln"/>',
  "ui-alliances": '<circle cx="24" cy="38" r="14" class="ln"/><circle cx="41" cy="38" r="14" class="ln"/><path d="M32 8l4 5-4 5-4-5z" class="ln"/>',
  "ui-musique": '<circle cx="18" cy="47" r="7" class="ln"/><circle cx="44" cy="41" r="7" class="ln"/><path d="M25 47V16l26-6v31" class="ln"/>',
  "ui-cadeau": '<rect x="10" y="26" width="44" height="12" rx="2" class="ln"/><path d="M14 38v16h36V38M32 26v28M32 26c-9-1-15-8-11-13s11 3 11 13c0-10 7-18 11-13s-2 12-11 13" class="ln"/>',
  "ui-retablir": '<path d="M46 26H22a13 13 0 0 0 0 26h18" class="ln"/><path d="M36 14l12 12-12 12" class="ln"/>',
  "ui-deplacer": '<path d="M32 8v48M8 32h48" class="ln"/><path d="M25 15l7-7 7 7M25 49l7 7 7-7M15 25l-7 7 7 7M49 25l7 7-7 7" class="ln"/>',
  "ui-grille": '<rect x="10" y="10" width="19" height="19" rx="3" class="ln"/><rect x="35" y="10" width="19" height="19" rx="3" class="ln"/><rect x="10" y="35" width="19" height="19" rx="3" class="ln"/><rect x="35" y="35" width="19" height="19" rx="3" class="ln"/>',
  "ui-cible": '<circle cx="32" cy="32" r="14" class="ln"/><path d="M32 8v12M32 44v12M8 32h12M44 32h12" class="ln"/><circle cx="32" cy="32" r="2.4" class="dot"/>',
  "ui-fermer": '<path d="M17 17l30 30M47 17L17 47" class="ln"/>',
  "ui-idee": '<path d="M23 40c-6-4-9-9-9-15a18 18 0 0 1 36 0c0 6-3 11-9 15v6H23z" class="ln"/><path d="M26 53h12M29 59h6" class="ln"/>',
  "ui-agenda": '<rect x="9" y="12" width="46" height="42" rx="5" class="ln"/><path d="M9 25h46M23 8v8M41 8v8M20 34h6M30 34h6M40 34h6M20 44h6M30 44h6" class="ln"/>',
  "ui-voiture": '<path d="M10 40v-8l6-12h32l6 12v8z" class="ln"/><path d="M10 40h44v6H10z" class="ln"/><path d="M18 31h28" class="ln"/><circle cx="20" cy="46" r="4" class="ln"/><circle cx="44" cy="46" r="4" class="ln"/>',
  "ui-verre": '<path d="M16 10h32L32 34z" class="ln"/><path d="M32 34v18M22 54h20" class="ln"/><path d="M20 18h24" class="ln"/>',
  "ui-couverts": '<path d="M20 8v18a5 5 0 0 0 10 0V8M25 8v46" class="ln"/><path d="M44 8c-6 4-8 14-8 22h8v24" class="ln"/>',
  "ui-micro": '<rect x="24" y="8" width="16" height="28" rx="8" class="ln"/><path d="M16 28a16 16 0 0 0 32 0M32 44v10M24 54h16" class="ln"/>',
  "ui-appareil": '<path d="M8 22h12l4-7h16l4 7h12v30H8z" class="ln"/><circle cx="32" cy="36" r="9" class="ln"/>',
  "ui-croix": '<path d="M32 8v48M16 24h32" class="ln"/>',
  "ui-cintre": '<path d="M32 22v-4a6 6 0 1 1 6 6" class="ln"/><path d="M32 22 8 44a3 3 0 0 0 2 5h44a3 3 0 0 0 2-5L32 22z" class="ln"/>',
  "ui-miroir": '<ellipse cx="32" cy="26" rx="15" ry="18" class="ln"/><path d="M32 44v12M22 56h20" class="ln"/><path d="M24 20a10 10 0 0 1 6-5" class="ln"/>',
  "ui-gateau": '<path d="M12 36h40v18H12z" class="ln"/><path d="M12 44c6 4 8-4 14 0s8-4 14 0 8-4 12 0" class="ln"/><path d="M32 36V24M32 14c-3 4 0 8 0 8s3-4 0-8z" class="ln"/>',
  "ui-disco": '<circle cx="32" cy="34" r="18" class="ln"/><path d="M14 34h36M32 16v36M20 22c8 4 16 4 24 0M20 46c8-4 16-4 24 0" class="ln"/><path d="M32 6v10" class="ln"/>',
  "ui-coeur": '<path d="M32 54S10 40 10 25a12 12 0 0 1 22-6 12 12 0 0 1 22 6c0 15-22 29-22 29z" class="ln"/>',
  "ui-eglise": '<path d="M32 6v10M27 11h10" class="ln"/><path d="M32 16L16 28v26h32V28z" class="ln"/><path d="M26 54V40a6 6 0 0 1 12 0v14" class="ln"/><path d="M8 54h48" class="ln"/>',
  "ui-fleche": '<path d="M32 8v40M18 36l14 14 14-14" class="ln"/>',
  "ui-cadenas": '<rect x="14" y="28" width="36" height="26" rx="5" class="ln"/><path d="M22 28v-8a10 10 0 0 1 20 0v8" class="ln"/>',
});
const uic = (name, size) => { const s = el("span", { class: "ico", "aria-hidden": "true" }); s.innerHTML = '<svg viewBox="0 0 64 64" width="' + (size || 18) + '" height="' + (size || 18) + '" aria-hidden="true">' + ICONS["ui-" + name] + "</svg>"; return s; };
/* bouton / étiquette avec icône + texte éventuel */
const withIc = (name, text, size) => { const f = document.createDocumentFragment(); f.append(uic(name, size)); if (text) f.append(document.createTextNode(" " + text)); return f; };
/* Les anciens libellés « glyphes » des boutons-icônes sont remplacés par de vraies icônes, y compris pour les boutons créés plus tard */
const GLYPH_ICON = { "✏️": "crayon", "🗑️": "corbeille", "＋": "plus", "🔄": "synchro", "↕": "tri", "↶": "annuler", "🚪": "sortie", "📄": "tableur", "⊞": "deplier", "⊟": "replier", "☑": "selection", "⧉": "copie", "▲": "haut", "▼": "bas", "✓": "valider" };
function decorateIcons(root) {
  (root || document).querySelectorAll(".ibtn,.plan-add,.side-more").forEach(b => {
    if (b.querySelector(":scope > .ico")) return;
    const g = GLYPH_ICON[b.textContent.trim()]; if (!g) return;
    b.replaceChildren(uic(g, b.classList.contains("sm") ? 15 : 18));
  });
  (root || document).querySelectorAll("button.btn.small").forEach(b => {   // « Proposer … » : bouton-icône (le texte reste en infobulle)
    const t = b.textContent.trim(); if (!/^Proposer /.test(t) || b.querySelector(":scope > .ico")) return;
    b.className = "ibtn"; b.title = t; b.setAttribute("aria-label", t); b.replaceChildren(uic("idee", 18));
  });
}
new MutationObserver(() => { clearTimeout(window.__dicT); window.__dicT = setTimeout(() => decorateIcons(), 0); }).observe(document.documentElement, { childList: true, subtree: true });
const icon = (name, size) => { const s = el("span", { class: "ico", role: "img", "aria-label": name, title: name }); s.innerHTML = '<svg viewBox="0 0 64 64" width="' + (size || 56) + '" height="' + (size || 56) + '" aria-hidden="true">' + ICONS[name] + "</svg>"; return s; };
const titled = (tag, cls, name, text, size) => el(tag, { class: cls }, icon(name, size || 24), " ", text);
const iconRow = (names, size) => el("div", { class: "ico-row", "aria-hidden": "true" }, ...names.map(n => icon(n, size)));

async function renderPrayer() {
  const host = $("#pray-body"); host.replaceChildren();
  const verse = el("div", { class: "verse-card" }); host.append(verse);
  renderVerse(verse);
}

/* ---------------------------------------------------------------------------
   5. Aujourd'hui : accueil de l'espace mariés
   --------------------------------------------------------------------------- */
async function renderToday() {
  const host = $("#today-body"); host.replaceChildren();
  const days = daysBetween(todayISO(), WEDDING_ISO);
  host.append(el("div", { class: "today-head" },
    el("div", { class: "count" }, iconRow(["Agneau", "Soleil", "Croix"], 34), el("b", { text: days > 0 ? "J-" + days : days === 0 ? "C'est aujourd'hui !" : "Jour " + Math.abs(days) + " de vie à deux" }), el("span", { text: days > 0 ? "avant le mariage, le samedi 9 octobre 2027" : days === 0 ? "Que cette journée soit belle" : "depuis le mariage" })),
    el("div", { class: "verse-card" })));
  renderVerse($(".verse-card", host));
  const cols = el("div", { class: "today-cols" }); host.append(cols);
  try {
    const tasks = sortRows("tasks", await orgStore.list("org_tasks")).filter(t => statusOf(t) !== "Terminé").slice(0, 4);
    const gl = await orgStore.list("org_guests").catch(() => []);
    const rep = gl.length ? [] : await store.listResponses().catch(() => []);
    const oui = gl.length ? gl.filter(r => r.presence === "OUI").length : rep.filter(r => r.presence !== "non").length, non = gl.length ? gl.filter(r => r.presence === "NON").length : rep.filter(r => r.presence === "non").length, att = gl.filter(r => !r.presence || r.presence === "ATT").length;
    const rel = r => { if (!r.due) return ["sans date", "none"]; const n = daysBetween(todayISO(), r.due); return [n < 0 ? "en retard · " + frDate(r.due) : n === 0 ? "aujourd'hui" : n === 1 ? "demain" : n <= 31 ? "dans " + n + " j" : frDate(r.due), n < 0 ? "late" : n <= 14 ? "soon" : "far"]; };
    const allT = await orgStore.list("org_tasks"), nDone = allT.filter(t => statusOf(t) === "Terminé").length;
    const gt = gl.length || rep.length, tot = gl.length || (oui + non);
    cols.append(
      el("div", { class: "card td-card td-tasks" }, el("div", { class: "td-h" }, uic("liste", 20), el("h3", { text: "À faire bientôt" }), el("small", { class: "td-sub", text: nDone + " / " + allT.length + " faites" })),
        visBar([[nDone, "#3f7d3a", "Terminées"], [allT.length - nDone, "#d8d2bd", "Restantes"]]),
        tasks.length ? el("ul", { class: "td-list" }, ...tasks.map(t => { const [txt, tone] = rel(t); return el("li", { class: "td-" + tone }, el("span", { class: "td-t", text: t.title }), el("span", { class: "td-d " + tone, text: txt })); })) : el("p", { class: "hint", text: "Aucune tâche en attente." }),
        el("button", { class: "btn small", type: "button", onclick: () => { showMain("org"); renderOrg("tasks"); } }, "Ouvrir les tâches")),
      el("div", { class: "card td-card td-guests" }, el("div", { class: "td-h" }, uic("famille", 20), el("h3", { text: "Réponses des invités" })),
        el("div", { class: "td-big" }, el("div", { class: "td-st ok" }, el("b", { text: String(oui) }), el("span", { text: "présent" + (oui > 1 ? "s" : "") })), el("div", { class: "td-st wait" }, el("b", { text: String(att) }), el("span", { text: "en attente" })), el("div", { class: "td-st no" }, el("b", { text: String(non) }), el("span", { text: "absent" + (non > 1 ? "s" : "") }))),
        visBar([[oui, "#3f7d3a", "Présents"], [att, "#c58a1a", "En attente"], [non, "#b3402f", "Absents"]]),
        el("button", { class: "btn small", type: "button", onclick: () => { showMain("org"); renderOrg("guests"); } }, "Voir les invités")));
  } catch {}
}

/* ---------------------------------------------------------------------------
   Nouveautés envoyées par les invités : petite pastille « n » sur l'onglet concerné
   (réponses de présence, nouveaux invités ajoutés par eux, annonces de covoiturage).
   « Vu » est mémorisé sur chaque appareil : la pastille disparaît quand on ouvre l'onglet.
   --------------------------------------------------------------------------- */
const NEWS = {
  prev: {},
  key: k => "mariage:seen:" + k,
  seen(k) { try { let v = localStorage.getItem(NEWS.key(k)); if (!v) { v = new Date().toISOString(); localStorage.setItem(NEWS.key(k), v); } return v; } catch { return "9999"; } },
  visit(k) { NEWS.prev[k] = NEWS.seen(k); try { localStorage.setItem(NEWS.key(k), new Date().toISOString()); } catch {} NEWS.paint(k, 0); },
  counts: {},
  async load() {
    if (typeof remote === "undefined" || !remote) return;
    const since = k => NEWS.seen(k), c = {};
    try { const { data } = await remote.from("org_guests").select("responded_at"); const s = since("guests"); c.guests = (data || []).filter(x => x.responded_at && x.responded_at > s).length; } catch {}
    try { const { data } = await remote.from("reponses").select("created_at"); const s = since("al"); c.al = (data || []).filter(x => x.created_at && x.created_at > s).length; } catch {}
    try { const { data } = await remote.from("covoiturage").select("id,created_at,type"); const s = since("covoit"); let mine = {}; try { mine = JSON.parse(localStorage.getItem("mariage:covoit-mine") || "{}"); } catch {} c.covoit = (data || []).filter(x => x.created_at && x.created_at > s && !mine[x.id]).length; } catch {}
    NEWS.counts = { ...NEWS.counts, ...c };
    Object.keys(c).forEach(k => NEWS.paint(k, c[k]));
  },
  paint(k, n) {
    NEWS.counts[k] = n;
    const sel = { guests: ['[data-org="guests"]'], al: ['[data-tab="al"]'], covoit: ['.tabs a[href="#covoiturage"]', '#public a[href="#covoiturage"]'] }[k] || [];
    const set = (node, v) => { if (!node) return; let b = node.querySelector(":scope > .nb"); if (!v) { if (b) b.remove(); return; } if (!b) { b = document.createElement("span"); b.className = "nb"; node.append(b); } b.textContent = v > 9 ? "9+" : String(v); b.title = v + " nouveauté" + (v > 1 ? "s" : "") + " depuis votre dernière visite"; };
    sel.forEach(s => document.querySelectorAll(s).forEach(n => set(n, NEWS.counts[k] || 0)));
    const sum = ks => ks.reduce((a, x) => a + (NEWS.counts[x] || 0), 0);
    set(document.querySelector('[data-main="org"]'), sum(["guests"]));
    set(document.querySelector('[data-main="site"]'), sum(["al"]));
  },
  start() { NEWS.load(); clearInterval(NEWS.timer); NEWS.timer = setInterval(() => { if (document.visibilityState === "visible") NEWS.load(); }, 60000); document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") NEWS.load(); }); }
};

/* ---------------------------------------------------------------------------
   6. Navigation de l'espace mariés
   --------------------------------------------------------------------------- */
const MAINS = ["today", "site", "org", "photos", "pray"], LATER_KEYS = ["trip", "after"];
const isLaterKey = k => LATER_KEYS.includes(k) || String(k).startsWith("trip_");
function showMain(k) {
  const sec = k === "later" ? "org" : k;
  MAINS.forEach(m => { const x = document.querySelector('[data-main-sec="' + m + '"]'); if (x) x.hidden = m !== sec; });
  document.querySelectorAll("[data-main]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.main === k)));
  try { sessionStorage.setItem("mariage:main", k); } catch {}
  if (k === "org" && isLaterKey(orgState.key)) orgState.key = "guests";
  if (k === "later" && !isLaterKey(orgState.key)) orgState.key = "trip";
  syncSide();
  if (k === "today") renderToday();
  if (k === "org" || k === "later") renderOrg(orgState.key);
  if (k === "photos") renderPhotoAdmin();
  if (k === "pray") renderPrayer();
  if (k === "site" && document.querySelector('[data-tab="al"][aria-pressed="true"]')) NEWS.visit("al");
}
function buildAdminShell() {
  const panel = $("#admin-panel"); if (!panel || panel.dataset.shell) return; panel.dataset.shell = "1";
  const editCard = panel.querySelector(".edit-card"), logout = $("#logout"), rest = [...panel.children].filter(n => !n.classList.contains("admin-top"));
  panel.querySelector(".admin-top").remove();
  const site = el("section", { "data-main-sec": "site", hidden: true });
  site.append(editCard, ...rest);
  const MAIN_DEF = [["today", "Aujourd'hui"], ["org", "Organisation"], ["later", "Après le mariage"], ["site", "Le site"], ["photos", "Photos"], ["pray", "Prière"]];
  const mainBtn = ([k, l]) => el("button", { type: "button", class: "side-main", "data-main": k, "aria-pressed": "false", text: l, onclick: () => showMain(k) });
  const siteTabs = rest.find(n => n.classList && n.classList.contains("admin-tabs")); if (siteTabs) siteTabs.remove();
  const siteRest = rest.filter(n => n !== siteTabs);
  site.append(editCard, ...siteRest.filter(n => n !== editCard));
  const ORG_TABS = [["guests", "Invités"], ["seating", "Plan de tables"], ["budget", "Budget"], ["deco", "Déco & papeterie"], ["tasks", "Tâches"], ["timeline", "Jour J"], ["games", "Jeux"], ["notes", "Journal"]];
  const LATER_TABS = [["trip", "Voyage de noces"], ["after", "Démarches"]];
  const orgTabs = el("div", { class: "admin-tabs", role: "group", "aria-label": "Organisation" }, ...ORG_TABS.map(([k, l]) => el("button", { type: "button", "data-org": k, "aria-pressed": "false", text: l, onclick: () => renderOrg(k) })));
  const laterTabs = el("div", { class: "admin-tabs", role: "group", "aria-label": "Après" }, ...LATER_TABS.map(([k, l]) => el("button", { type: "button", "data-org": k, "aria-pressed": "false", text: l, onclick: () => renderOrg(k) })));
  const group = (k, ...subs) => el("div", { class: "side-group", "data-g": k }, mainBtn(MAIN_DEF.find(x => x[0] === k)), ...subs);
  const nav = el("nav", { class: "side-nav", "aria-label": "Espaces" }, group("today"), group("org", el("div", { class: "side-sub" }, orgTabs)), group("later", el("div", { class: "side-sub" }, laterTabs)), group("site", el("div", { class: "side-sub" }, siteTabs || "")), group("photos"), group("pray"));
  const sortBtn = el("button", { type: "button", class: "ibtn", id: "tab-sort", "aria-pressed": "false", title: "Réorganiser les onglets", "aria-label": "Réorganiser les onglets", text: "↕", onclick: () => { const on = !document.body.classList.contains("sorting"); document.body.classList.toggle("sorting", on); sortBtn.setAttribute("aria-pressed", String(on)); sortBtn.title = on ? "Terminer la réorganisation" : "Réorganiser les onglets"; sortBtn.textContent = on ? "✓" : "↕"; if (on) syncSide(true); } });
  logout.className = "ibtn"; logout.textContent = "🚪"; logout.title = "Se déconnecter"; logout.setAttribute("aria-label", "Se déconnecter");
  gUndo.top = el("button", { type: "button", class: "ibtn undo-top", hidden: true, "aria-label": "Annuler la dernière modification", text: "↶", onclick: () => gUndoRun() });
  const tools = el("div", { class: "side-tools" }, makePrintMenu(), gUndo.top, sortBtn, logout, BUILD_LABEL ? el("small", { class: "build-label", title: "Si ce numéro ne change pas après une mise à jour, faites Ctrl+F5", text: BUILD_LABEL.replace(/^Version du /, "v. ") }) : "");
  const today = el("section", { "data-main-sec": "today" }, el("div", { id: "today-body" }));
  const org = el("section", { "data-main-sec": "org", hidden: true }, el("div", { id: "org-body" }));
  const photos = el("section", { "data-main-sec": "photos", hidden: true }, titled("h3", "cat", "Rameau d'olivier", "Photos du mariage", 28), el("div", { id: "photos-admin" }));
  const pray = el("section", { "data-main-sec": "pray", hidden: true }, titled("h3", "cat", "Calice", "Prière du jour", 28), el("div", { id: "pray-body" }));
  const ICO = { today: "soleil", org: "organisation", later: "alliances", site: "globe", photos: "photo", pray: "livre" };
  nav.querySelectorAll("[data-main]").forEach(b => b.prepend(uic(ICO[b.dataset.main], 19)));
  const OICO = { guests: "famille", seating: "table", budget: "euro", deco: "vase", tasks: "liste", timeline: "calendrier", games: "de", notes: "carnet", trip: "avion", after: "fichier" };
  [orgTabs, laterTabs].forEach(c => c.querySelectorAll("[data-org]").forEach(b => b.prepend(uic(OICO[b.dataset.org], 17))));
  const SICO = { al: "courrier", so: "musique", fq: "question", gi: "cadeau" };
  if (siteTabs) siteTabs.querySelectorAll("[data-tab]").forEach(b => { if (SICO[b.dataset.tab]) b.prepend(uic(SICO[b.dataset.tab], 17)); });
  nav.querySelectorAll("[data-main]").forEach(b => b.style.setProperty("--tc", TAB_COL[b.dataset.main] || "#4f5020"));
  nav.querySelectorAll("[data-org]").forEach(b => b.style.setProperty("--tc", TAB_COL[b.dataset.org] || "#4f5020"));
  if (siteTabs) siteTabs.querySelectorAll("[data-tab]").forEach(b => b.style.setProperty("--tc", TAB_COL[b.dataset.tab] || "#4f5020"));
  const side = el("aside", { class: "admin-side" }, nav, tools);
  panel.replaceChildren(el("div", { class: "admin-layout" }, side, el("div", { class: "admin-work" }, today, site, org, photos, pray)));
  setupTabSorting(panel);
  syncSide();
  NEWS.start();
  document.addEventListener("click", e => { if (e.target.closest('[data-tab="al"]')) NEWS.visit("al"); });
}
/* Barre latérale : seuls les onglets du groupe affiché sont visibles */
function syncSide() {
  const cur = (() => { try { return sessionStorage.getItem("mariage:main") || "today"; } catch { return "today"; } })();
  document.querySelectorAll(".side-group").forEach(g => g.classList.toggle("open", g.dataset.g === cur));
}

/* --- Onglets déplaçables (glisser-déposer ou flèches), ordre enregistré --- */
const TAB_GROUPS = [["org", '.admin-side .admin-tabs[aria-label="Organisation"]', "data-org"], ["later", '.admin-side .admin-tabs[aria-label="Après"]', "data-org"], ["site", '.admin-side .admin-tabs[aria-label="Catégories"]', "data-tab"]];
function readTabOrder(panel) { const o = {}; TAB_GROUPS.forEach(([g, sel, attr]) => { const box = panel.querySelector(sel); if (box) o[g] = [...box.children].map(b => b.getAttribute(attr)); }); return o; }
let tabSaveTimer = null;
function saveTabOrder(panel) {
  const json = JSON.stringify(readTabOrder(panel));
  try { localStorage.setItem("mariage:tab-order-v2", json); } catch {}
  clearTimeout(tabSaveTimer);
  tabSaveTimer = setTimeout(async () => { try { await store.setSetting("admin_tab_order_v2", json); showToast("Ordre des onglets enregistré"); } catch {} }, 500);
}
async function setupTabSorting(panel) {
  // 1) applique l'ordre enregistré
  let saved = null;
  try { saved = JSON.parse((await store.getSetting("admin_tab_order_v2")) || localStorage.getItem("mariage:tab-order-v2") || "null"); } catch {}
  TAB_GROUPS.forEach(([g, sel, attr]) => {
    const box = panel.querySelector(sel); if (!box) return;
    if (saved && Array.isArray(saved[g])) { const rank = k => { const i = saved[g].indexOf(k); return i < 0 ? 999 : i; }; box.append(...[...box.children].map((b, i) => [b, i]).sort((a, c) => rank(a[0].getAttribute(attr)) - rank(c[0].getAttribute(attr)) || a[1] - c[1]).map(a => a[0])); }
  });
  // 2) rend les onglets déplaçables
  TAB_GROUPS.forEach(([g, sel, attr]) => {
    const box = panel.querySelector(sel); if (!box || box.dataset.sortable) return; box.dataset.sortable = "1";
    let drag = null; const clear = () => box.querySelectorAll(".drop-before,.drop-after").forEach(x => x.classList.remove("drop-before", "drop-after"));
    [...box.children].forEach(b => {
      b.draggable = true;
      [["▲", -1, "Monter"], ["▼", 1, "Descendre"]].forEach(([t, d, lab]) => b.append(el("span", { class: "mv", role: "button", tabindex: "0", "aria-label": lab, text: t, onclick: e => {
        e.preventDefault(); e.stopPropagation();
        if (d < 0 && b.previousElementSibling) box.insertBefore(b, b.previousElementSibling); else if (d > 0 && b.nextElementSibling) box.insertBefore(b.nextElementSibling, b);
        saveTabOrder(panel);
      } })));
      b.addEventListener("dragstart", e => { drag = b; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", b.getAttribute(attr) || ""); b.classList.add("dragging"); });
      b.addEventListener("dragend", () => { b.classList.remove("dragging"); clear(); drag = null; });
      b.addEventListener("dragover", e => { if (!drag || drag === b) return; e.preventDefault(); const r = b.getBoundingClientRect(), before = e.clientY < r.top + r.height / 2; clear(); b.classList.add(before ? "drop-before" : "drop-after"); });
      b.addEventListener("drop", e => { e.preventDefault(); if (!drag || drag === b) return; const before = b.classList.contains("drop-before"); clear(); box.insertBefore(drag, before ? b : b.nextSibling); saveTabOrder(panel); });
    });
  });
}

/* Reprise automatique (une seule fois) du tableur Prestataires des mariés : prestataires, jeux et budget prévisionnel. */

/* Nettoyage unique : supprime les doublons créés par une double exécution et l'ancienne ligne générique du Clos du Colombier. */
async function dedupeOnce() {
  if ((await store.getSetting("dedupe_v1")) === "1") return;
  const clean = async (table, keyFn, extra) => {
    const rows = (await orgStore.list(table)).sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")));
    const seen = new Set();
    for (const r of rows) { if ((extra && extra(r)) || seen.has(keyFn(r))) await orgStore.remove(table, r.id); else seen.add(keyFn(r)); }
  };
  await clean("org_budget", r => norm(r.cat) + "|" + norm(r.item) + "|" + (r.estimated || 0));
  await clean("org_games", r => norm(r.name));
  await store.setSetting("dedupe_v1", "1");
}
/* Les lignes du budget classées en « Décoration » ou « Papeterie » sont reportées dans l'onglet « Décoration et papeterie » (une seule fois),
   pour ne plus compter ces postes deux fois. Elles sont retirées du budget seulement après avoir été copiées. */
async function moveDecoBudgetOnce() {
  if ((await store.getSetting("deco_moved_v1")) === "1") return 0;
  const rows = (await orgStore.list("org_budget")).filter(r => /^(deco|decoration|papeterie)\b/.test(norm(r.cat)));
  const sum = rows.reduce((a, r) => a + (Number(r.estimated) || 0), 0), cur = await getDecoBudget();
  if (sum > 0) await store.setSetting("deco_budget", String(cur + sum));   // leurs montants deviennent le budget global de l'onglet « Décoration et papeterie »
  for (const r of rows) await orgStore.remove("org_budget", r.id);
  await store.setSetting("deco_moved_v1", "1"); await store.setSetting("deco_envelope_v1", "1");
  return rows.length;
}
/* Corrige la première version du report : les lignes « Repris du budget » avaient été ajoutées comme de vrais articles ;
   ce sont en fait des budgets globaux. On les transforme en budget global et on les retire des articles. */
async function fixDecoEnvelopeOnce() {
  if ((await store.getSetting("deco_envelope_v1")) === "1") return 0;
  const items = (await orgStore.list("org_deco")).filter(r => /^Repris du budget/.test(String(r.notes || "")));
  const sum = items.reduce((a, r) => a + (Number(r.unit) || 0) * (Number(r.qty) || 0), 0), cur = await getDecoBudget();
  if (sum > 0) await store.setSetting("deco_budget", String(cur + sum));
  for (const r of items) await orgStore.remove("org_deco", r.id);
  await store.setSetting("deco_envelope_v1", "1");
  return items.length;
}
/* Vide le budget une seule fois : les mariés le saisissent eux-mêmes. */
async function clearBudgetOnce() {
  if ((await store.getSetting("budget_cleared_v1")) === "1") return;
  const rows = await orgStore.list("org_budget");
  for (const r of rows) await orgStore.remove("org_budget", r.id);
  await store.setSetting("budget_cleared_v1", "1");
  if (rows.length && typeof orgState !== "undefined" && orgState.key === "budget" && !$("#org-body").closest("[hidden]")) renderOrg("budget");
}
let seeding = null;
function seedFromSheet() { return seeding || (seeding = seedInner().finally(() => { seeding = null; })); }
async function seedInner() {
  try {
    await clearBudgetOnce();
    try { await fixDecoEnvelopeOnce(); const moved = await moveDecoBudgetOnce(); if (moved) { showToast(moved + " ligne" + (moved > 1 ? "s" : "") + " du budget reportée" + (moved > 1 ? "s" : "") + " dans « Décoration et papeterie » (plus de double comptage)."); if (typeof orgState !== "undefined" && $("#org-body") && !$("#org-body").closest("[hidden]")) renderOrg(orgState.key); } } catch (e) { console.warn("Report déco :", e); }
    if ((await store.getSetting("seed_sheet_v1")) === "1") { await dedupeOnce(); return; }
    const games = await orgStore.list("org_games"), gn = new Set(games.map(g => norm(g.name)));
    const addG = TPL.games().filter(g => !gn.has(norm(g.name)));
    if (addG.length) await orgStore.insert("org_games", addG);
    await store.setSetting("seed_sheet_v1", "1");
    await dedupeOnce();
    showToast("Vos prestataires, jeux et budget prévisionnel ont été repris de votre tableur.");
    if (typeof orgState !== "undefined" && !$("#org-body").closest("[hidden]")) renderOrg(orgState.key);
  } catch (e) { console.warn("Reprise du tableur :", e); }
}
function adminExtraRefresh() { seedFromSheet(); buildAdminShell(); const pc = $("#panel-connexion"); if (pc) pc.classList.add("wide"); let k = "today"; try { k = sessionStorage.getItem("mariage:main") || "today"; } catch {} showMain(MAINS.includes(k) ? k : "today"); }

buildAdminShell();
applyPostWedding();
applySongsGate();
if (!$("#admin-panel").hidden) adminExtraRefresh(); // l'espace s'est ouvert avant le chargement de ce fichier


/* ============ IMPRESSION ET EXPORTS (petite icône en haut à droite de chaque page) ============ */
let exportSource = null;
window.setExport = (host, build) => { exportSource = { host, build }; };
const currentExport = () => { if (!exportSource || !exportSource.host.isConnected || !exportSource.host.getClientRects().length) return null; try { return exportSource.build(); } catch { return null; } };
const fmtCell = (f, v, r) => {
  if (v == null || v === "") return "";
  if (f.t === "check") return v ? "Oui" : "Non";
  if (f.t === "select") return (f.labels && f.labels[v]) || v;
  if (f.t === "date") return frDate(v);
  if (f.t === "number") return Number(v);
  return String(v);
};
function buildOrgExport(key, M, rows) {
  if (key === "seating") return { name: "plan-de-tables", title: "Plan de tables", headers: ["Table", "Forme", "Places", "Invités placés", "Invités"], rows: rows.map(r => [r.name, r.shape || "Ronde", Number(r.capacity) || "", guestsOf(r).length, guestsOf(r).join("; ")]) };
  const headers = M.fields.map(f => f.l), out = rows.map(r => M.fields.map(f => fmtCell(f, f.k === "status" && key === "tasks" ? statusOf(r) : r[f.k], r)));
  if (key === "guests") { headers.push("Invitation envoyée le"); rows.forEach((r, i) => out[i].push(r.invite_sent_at ? frDate(String(r.invite_sent_at).slice(0, 10)) : "")); }
  if (key === "deco") { headers.push("Total (€)"); rows.forEach((r, i) => out[i].push((Number(r.unit) || 0) * (Number(r.qty) || 0))); }
  if (key === "budget") { headers.push("Reste à payer (€)"); rows.forEach((r, i) => out[i].push((Number(r.estimated) || 0) - (Number(r.paid) || 0))); }
  return { name: { tasks: "taches", guests: "invites", budget: "budget", deco: "decoration-papeterie", games: "jeux", timeline: "jour-j", after: "apres-le-mariage", trip_book: "voyage-reservations", trip_days: "voyage-itineraire", trip_todo: "voyage-a-faire", trip_ideas: "voyage-idees" }[key] || key, title: M.label, headers, rows: out };
}
const csvCell = v => { const t = String(v == null ? "" : v).replace(/"/g, '""'); return /[";\r\n]/.test(t) ? '"' + t + '"' : t; };
const stamp = () => todayISO();
function saveBlob(blob, filename) { const a = el("a", { href: URL.createObjectURL(blob), download: filename }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
const exportCSV = d => saveBlob(new Blob(["﻿" + [d.headers, ...d.rows].map(r => r.map(csvCell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }), "mariage-" + d.name + "-" + stamp() + ".csv");
let xlsxLoading = null;
const loadXLSX = () => window.XLSX ? Promise.resolve() : (xlsxLoading = xlsxLoading || new Promise((ok, ko) => { const s = el("script", { src: "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js" }); s.onload = ok; s.onerror = () => { xlsxLoading = null; ko(new Error("xlsx")); }; document.head.append(s); }));
async function exportXLSX(d) {
  try {
    await loadXLSX();
    const ws = XLSX.utils.aoa_to_sheet([d.headers, ...d.rows]);
    ws["!cols"] = d.headers.map((h, i) => ({ wch: Math.min(60, Math.max(String(h).length, ...d.rows.map(r => String(r[i] == null ? "" : r[i]).split("\n")[0].length)) + 2) }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, String(d.title || d.name).slice(0, 31).replace(/[\\\/\?\*\[\]:]/g, " "));
    XLSX.writeFile(wb, "mariage-" + d.name + "-" + stamp() + ".xlsx");
  } catch { showToast("Export Excel indisponible (connexion ?). Fichier CSV téléchargé à la place, il s'ouvre aussi dans Excel."); exportCSV(d); }
}
function makePrintMenu() {
  const menu = el("div", { class: "print-menu", role: "menu", hidden: true });
  const btn = el("button", { type: "button", class: "print-btn", "aria-label": "Imprimer ou exporter cette page", title: "Imprimer ou exporter", "aria-haspopup": "true" }, icon("Imprimer", 18));
  const item = (text, fn) => el("button", { type: "button", role: "menuitem", text, onclick: () => { menu.hidden = true; fn(); } });
  btn.addEventListener("click", e => {
    e.stopPropagation(); const open = menu.hidden; document.querySelectorAll(".print-menu").forEach(m => m.hidden = true); if (!open) return;
    const d = currentExport();
    menu.replaceChildren(...(orgState.key === "timeline" && orgState.rmId && orgState.rmPrint ? [item("Imprimer la feuille de route (mise en page invité)", () => orgState.rmPrint())] : []), item("Imprimer ou enregistrer en PDF", () => setTimeout(() => window.print(), 50)), ...(d && d.rows.length ? [el("hr"), item("Exporter en Excel (.xlsx)", () => exportXLSX(d)), item("Exporter en CSV", () => exportCSV(d))] : []));
    menu.hidden = false;
    const r = btn.getBoundingClientRect();   // le menu flotte au-dessus de la barre latérale (sinon il est coupé)
    Object.assign(menu.style, { position: "fixed", left: Math.max(8, r.left) + "px", right: "auto", top: "auto", bottom: Math.max(8, window.innerHeight - r.top + 6) + "px", zIndex: "300", minWidth: "250px" });
  });
  return el("div", { class: "print-wrap" }, btn, menu);
}
document.addEventListener("click", e => { if (!e.target.closest(".print-wrap")) document.querySelectorAll(".print-menu").forEach(m => m.hidden = true); });

/* avant impression : ouvrir les blocs repliables de la page et remplacer les champs des tableaux par leur texte (tout reste lisible, rien n'est coupé) */
let _opened = [], _pv = [];
window.preparePrint = () => {
  if (_pv.length) return;
  const plan = document.querySelector("#org-body .seat-plan");   // plan de tables
  if (plan && plan.offsetParent !== null) {
    let z = 0.6;   // disposition en grille : les tables passent à la ligne, sur plusieurs pages si besoin (aucune table coupée)
    if (plan.classList.contains("free")) {   // disposition libre (positions fixes) : tout le plan tient sur une page paysage
      const w = Math.max(plan.scrollWidth, plan.offsetWidth), h = Math.max(plan.scrollHeight, plan.offsetHeight) + 200;   // + titre, zone « À placer » et débordement des places
      z = Math.max(0.2, Math.min(1, 1020 / Math.max(w, 1), 600 / Math.max(h, 1)));
    }
    document.documentElement.style.setProperty("--print-zoom", z.toFixed(3));
  }
   // déjà préparé (beforeprint peut être déclenché en plus de l'appel direct)
  _opened = [...document.querySelectorAll(".panel.active details:not([open])")].filter(d => !d.classList.contains("org-card") && !d.classList.contains("org-addbox") && !d.classList.contains("org-invite"));
  _opened.forEach(d => d.open = true);
  document.querySelectorAll(".panel.active .org-table input:not(.sel-box), .panel.active .org-table select, .panel.active .org-table textarea").forEach(c => {
    const txt = c.type === "checkbox" ? (c.checked ? "✓" : "") : c.tagName === "SELECT" ? ((c.selectedOptions[0] && c.selectedOptions[0].textContent) || "") : c.type === "date" && c.value ? frDate(c.value) : c.value;
    const v = el("span", { class: "print-val" + (c.classList.contains("has-alg") ? " alg" : ""), text: txt === "—" ? "" : txt });
    c.after(v); c.classList.add("pv-hid"); _pv.push([c, v]);
  });
};
window.restorePrint = () => {
  document.documentElement.style.removeProperty("--print-zoom"); _pv.forEach(([c, v]) => { c.classList.remove("pv-hid"); v.remove(); }); _pv = []; _opened.forEach(d => d.open = false); _opened = []; };
window.addEventListener("beforeprint", window.preparePrint);
window.addEventListener("afterprint", window.restorePrint);
