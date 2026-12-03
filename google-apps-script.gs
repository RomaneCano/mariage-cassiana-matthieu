/**
 * Reporte chaque réponse du site dans la liste d'invités :
 *   colonne D « Présence » : OUI ou NON
 *   colonne E « Allergie »  : allergies déclarées
 *
 * Installation : ouvrir le Google Sheet > Extensions > Apps Script > coller ce code
 * > Déployer > Nouveau déploiement > Application Web
 * (Exécuter en tant que : moi / Accès : tout le monde)
 * puis donner l'URL obtenue (elle se termine par /exec).
 *
 * Règle de sécurité : on n'écrit dans une ligne que si la correspondance est certaine
 * (une seule personne possible). Sinon la réponse est notée dans l'onglet « Réponses à rattacher ».
 */
const SHEET_NAME = "Feuille 1";
const HEADER_ROW = 2;                 // ligne « Nom | Prénom | Tél | Présence | Allergie ... »
const COL_NOM = 1, COL_PRENOM = 2, COL_PRESENCE = 4, COL_ALLERGIE = 5;

function norm(s) {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}
// Empêche qu'un texte saisi par un invité soit interprété comme une formule.
function safe(s) {
  s = String(s || "").slice(0, 300);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function doGet() { return ContentService.createTextOutput("ok"); }

// La feuille des invités : l'onglet nommé SHEET_NAME s'il existe, sinon le premier onglet du classeur.
function guestSheet(ss) { return ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0]; }

function doPost(e) {
  const rec = JSON.parse(e.postData.contents);
  if (rec && rec.action === "invite") return handleInvite(rec);
  if (rec && rec.action === "roadmap") return handleRoadmap(rec);
  if (rec && rec.action === "sync") return handleSync(rec);
  if (rec && rec.action === "covoit") return handleCovoit(rec);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = guestSheet(ss);
  const last = sh.getLastRow();
  const values = sh.getRange(HEADER_ROW + 1, 1, Math.max(1, last - HEADER_ROW), COL_ALLERGIE).getValues();
  const nom = norm(rec.nom), prenom = norm(rec.prenom);
  const presence = rec.presence === "non" ? "NON" : "OUI";

  // Candidats : même prénom (exact, ou contenu dans « Tata Lydie », « Papy Robert »...)
  let cands = [];
  values.forEach((r, i) => {
    const rp = norm(r[COL_PRENOM - 1]), rn = norm(r[COL_NOM - 1]);
    if (!prenom || !rp) return;
    const exact = rp === prenom, contains = rp.split(" ").indexOf(prenom) !== -1 || rp.indexOf(prenom) !== -1;
    if (exact || contains) cands.push({ i: i, exact: exact, rn: rn });
  });
  // On affine : d'abord le nom de famille, puis le prénom exact.
  let pick = cands.filter(c => c.rn && c.rn === nom);
  if (!pick.length) pick = cands.filter(c => !c.rn);          // lignes sans nom de famille
  if (pick.length > 1) { const ex = pick.filter(c => c.exact); if (ex.length) pick = ex; }

  if (pick.length === 1) {
    const row = HEADER_ROW + 1 + pick[0].i;
    sh.getRange(row, COL_PRESENCE).setValue(presence);
    if (presence === "OUI" && rec.allergies) {
      const cell = sh.getRange(row, COL_ALLERGIE);
      const existing = String(cell.getValue() || "").trim(), add = safe(rec.allergies);
      if (!existing || existing.indexOf(add) === -1) cell.setValue(existing ? existing + ", " + add : add);
    }
    return ContentService.createTextOutput("ok");
  }
  // Aucune ligne, ou plusieurs possibles : on ne devine pas.
  let aux = ss.getSheetByName("Réponses à rattacher");
  if (!aux) { aux = ss.insertSheet("Réponses à rattacher"); aux.appendRow(["Date", "Nom", "Prénom", "Présence", "Allergies", "Pourquoi"]); }
  aux.appendRow([new Date(), safe(rec.nom), safe(rec.prenom), presence, safe(rec.allergies), pick.length > 1 ? "Plusieurs personnes possibles" : "Aucune ligne correspondante"]);
  return ContentService.createTextOutput("a-rattacher");
}


/* ---------------------------------------------------------------------------
   ENVOI DU LIEN D'INVITATION PAR E-MAIL (depuis votre compte Gmail)
   Installation : Paramètres du projet (roue dentée) > Propriétés du script > Ajouter une propriété
      nom : INVITE_KEY      valeur : un mot de passe de votre choix (c'est le « mot de passe d'envoi » à saisir sur le site)
   Puis Déployer > Gérer les déploiements > modifier > Nouvelle version, et accepter l'autorisation d'envoyer des e-mails.
   --------------------------------------------------------------------------- */
const SITE_URL_PAR_DEFAUT = "https://romanecano.github.io/mariage-cassiana-matthieu/";
const REPLY_TO = "cassmattas@gmail.com";
function senderProblem() { return ""; }   // l'e-mail part du compte Google qui a déployé le script ; les réponses vont à REPLY_TO
function esc(t) { return String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

function jsonOut(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* Nouvelle annonce de covoiturage (proposée ou recherchée) : un e-mail part toujours vers REPLY_TO (adresse fixe, jamais choisie par le site) */
function handleCovoit(rec) {
  try {
    const c = CacheService.getScriptCache(), hk = "cv:h:" + Utilities.formatDate(new Date(), "UTC", "yyyyMMddHH"), n = Number(c.get(hk) || 0);
    if (n >= 30 || MailApp.getRemainingDailyQuota() < 1) return jsonOut({ ok: false, error: "limite" });   // garde-fou anti-abus
    c.put(hk, String(n + 1), 4000);
    const t = x => String(x == null ? "" : x).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 160);
    const offre = rec.type === "offre", sens = ({ aller: "De l'église au domaine", retour: "Du domaine à l'hébergement", venir: "Pour venir au mariage", rentrer: "Pour rentrer chez soi", both: "Aller et retour" })[rec.sens] || t(rec.sens);
    const lignes = [["Qui", t(rec.prenom)], ["Téléphone", t(rec.contact)], ["Trajet", t(rec.lieu)], ["Catégorie", sens], ["Heure", t(rec.heure) || "—"], [offre ? "Places proposées" : "Personnes à transporter", t(rec.places)], ["Note", t(rec.note) || "—"]];
    const matches = (Array.isArray(rec.matches) ? rec.matches : []).slice(0, 6).map(m => ({ prenom: t(m.prenom), contact: t(m.contact), lieu: t(m.lieu), heure: t(m.heure), places: t(m.places) }));
    const retrait = rec.event === "retrait";
    const sujet = retrait ? "Covoiturage : " + t(rec.prenom) + " a retiré son annonce" : (matches.length ? "Match ! " : "") + (offre ? "Covoiturage : " + t(rec.prenom) + " propose un trajet" : "Covoiturage : " + t(rec.prenom) + " cherche une place");
    const texteM = retrait ? "\n\nCette annonce est retirée : les correspondances signalées avant ne sont plus valables." + (matches.length ? "\nPersonnes qui étaient concernées (à prévenir si besoin) :\n" + matches.map(m => "- " + m.prenom + ", " + m.contact + " (" + m.lieu + ")").join("\n") : "") : matches.length ? "\n\nCORRESPONDANCES (" + (offre ? "personnes qui cherchent" : "places proposées") + ") :\n" + matches.map(m => "- " + m.prenom + ", " + m.contact + " (" + m.lieu + (m.heure ? ", " + m.heure : "") + ")").join("\n") : "\n\nPas encore de correspondance pour ce trajet.";
    const texte = sujet + "\n\n" + lignes.map(l => l[0] + " : " + l[1]).join("\n") + texteM + "\n\nÀ voir sur le site, onglet Covoiturage.";
    const tel = t(rec.contact).replace(/[^\d+]/g, "");
    const pts = t(rec.lieu).split(" → "), route = pts.length === 2 ? pts : [t(rec.lieu), ""];
    const couleur = retrait ? "#8a8470" : offre ? "#4f5020" : "#a8873a", badge = retrait ? "ANNONCE RETIRÉE" : offre ? "PROPOSE DES PLACES" : "CHERCHE UNE PLACE";
    const fait = (l, v) => '<td style="width:50%;padding:10px 14px;border-top:1px solid #ece6d2;vertical-align:top"><div style="font:11px Arial,sans-serif;letter-spacing:1.5px;text-transform:uppercase;color:#9a947c">' + esc(l) + '</div><div style="font:600 16px Georgia,serif;color:#3a3c12;margin-top:3px">' + esc(v) + '</div></td>';
    const html = '<div style="background:#f4f1e8;padding:24px 12px"><table role="presentation" align="center" width="100%" style="max-width:480px;border-collapse:collapse;background:#fffdf8;border:1px solid #e3dcc4;border-radius:14px;overflow:hidden">' +
      '<tr><td colspan="2" style="background:' + couleur + ';padding:18px 20px;text-align:center"><div style="font:11px Arial,sans-serif;letter-spacing:2px;color:#f4efd9">' + (retrait ? "COVOITURAGE" : "NOUVEAU COVOITURAGE") + '</div><div style="font:600 22px Georgia,serif;color:#fff;margin-top:6px">' + esc(t(rec.prenom)) + '</div><div style="font:12px Arial,sans-serif;letter-spacing:1.5px;color:#f4efd9;margin-top:4px">' + badge + '</div></td></tr>' +
      '<tr><td colspan="2" style="padding:18px 20px;text-align:center;font:600 17px Georgia,serif;color:#3a3c12">' + esc(route[0]) + (route[1] ? ' <span style="color:' + couleur + '">&nbsp;&rarr;&nbsp;</span> ' + esc(route[1]) : '') + '<div style="font:13px Georgia,serif;color:#8a8470;margin-top:4px;font-weight:normal">' + esc(sens) + '</div></td></tr>' +
      '<tr>' + fait(offre ? "Places" : "Personnes", t(rec.places)) + fait("Horaire", t(rec.heure) || "Non précisé") + '</tr>' +
      (t(rec.note) ? '<tr><td colspan="2" style="padding:10px 14px;border-top:1px solid #ece6d2;font:italic 15px Georgia,serif;color:#5a5c30">&laquo; ' + esc(t(rec.note)) + ' &raquo;</td></tr>' : '') +
      (retrait ? '<tr><td colspan="2" style="padding:14px 16px;background:#f6ecd9;border-top:1px solid #e6d29a"><div style="font:700 12px Arial,sans-serif;letter-spacing:1.5px;color:#8a6a1d">CETTE ANNONCE N\'EST PLUS VALABLE</div><div style="font:14px Georgia,serif;color:#5a4a20;margin-top:6px">Les correspondances signalées auparavant pour cette annonce ne le sont plus.</div>' + (matches.length ? '<div style="font:700 12px Arial,sans-serif;letter-spacing:1.5px;color:#8a6a1d;margin-top:12px">PERSONNES QUI ÉTAIENT CONCERNÉES</div>' + matches.map(m => '<div style="margin-top:6px;font:15px Georgia,serif;color:#3a3c12"><b>' + esc(m.prenom) + '</b> &middot; ' + esc(m.contact) + '<div style="font:13px Georgia,serif;color:#6b6a50">' + esc(m.lieu) + '</div></div>').join('') : '') + '</td></tr>' : matches.length ? '<tr><td colspan="2" style="padding:14px 16px;background:#eef3e1;border-top:1px solid #d5e0b8"><div style="font:700 12px Arial,sans-serif;letter-spacing:1.5px;color:#4f6a1d">MATCH TROUVÉ : ' + (offre ? 'PERSONNES QUI CHERCHENT CE TRAJET' : 'PLACES PROPOSÉES SUR CE TRAJET') + '</div>' + matches.map(m => '<div style="margin-top:8px;font:15px Georgia,serif;color:#3a3c12"><b>' + esc(m.prenom) + '</b> &middot; ' + esc(m.contact) + '<div style="font:13px Georgia,serif;color:#6b6a50">' + esc(m.lieu) + (m.heure ? ' &middot; ' + esc(m.heure) : '') + '</div></div>').join('') + '<div style="font:13px Georgia,serif;color:#4f6a1d;margin-top:10px">À vous de les mettre en relation.</div></td></tr>' : '<tr><td colspan="2" style="padding:10px 16px;border-top:1px solid #ece6d2;font:13px Georgia,serif;color:#9a947c;text-align:center">Pas encore de correspondance pour ce trajet.</td></tr>') +
      '<tr><td colspan="2" style="padding:6px 20px 22px;text-align:center;border-top:1px solid #ece6d2"><div style="font:600 18px Georgia,serif;color:#3a3c12;margin:14px 0 12px">' + esc(t(rec.contact)) + '</div>' +
      (tel ? '<a href="tel:' + esc(tel) + '" style="display:inline-block;background:' + couleur + ';color:#fff;text-decoration:none;font:600 14px Arial,sans-serif;padding:11px 22px;border-radius:999px">Appeler</a>' : '') +
      '</td></tr></table><p style="text-align:center;font:12px Arial,sans-serif;color:#9a947c;margin:14px 0 0">' + (retrait ? 'Annonce supprimée du site par son auteur.' : 'Annonce visible dans l\'onglet Covoiturage du site.') + '</p></div>';
    MailApp.sendEmail({ to: REPLY_TO, subject: sujet, body: texte, htmlBody: html, name: "Site du mariage" });
    return jsonOut({ ok: true });
  } catch (err) { return jsonOut({ ok: false, error: String(err) }); }
}

function handleInvite(rec) {
  const key = PropertiesService.getScriptProperties().getProperty("INVITE_KEY");
  if (!key) return jsonOut({ ok: false, error: "Mot de passe d'envoi non configuré (propriété INVITE_KEY du script)." });
  if (String(rec.key || "") !== key) return jsonOut({ ok: false, error: "Mot de passe d'envoi incorrect." });
  const to = String(rec.to || "").trim(), prenom = String(rec.prenom || "").replace(/[<>]/g, "").trim().slice(0, 60);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || to.length > 120) return jsonOut({ ok: false, error: "Adresse e-mail invalide." });
  const sp = senderProblem(); if (sp) return jsonOut({ ok: false, error: sp });
  if (MailApp.getRemainingDailyQuota() < 1) return jsonOut({ ok: false, error: "Quota quotidien d'e-mails atteint : réessayez demain." });
  // pas deux fois le même message à la même adresse en 6 h (sécurité anti-doublon)
  const cache = CacheService.getScriptCache(), ck = "inv:" + to.toLowerCase();
  if (cache.get(ck) && !rec.force) return jsonOut({ ok: false, error: "Un message vient déjà d'être envoyé à cette adresse." });
  let site = String(rec.site || "");
  if (!/^https:\/\/[a-z0-9-]+\.github\.io\//i.test(site)) site = SITE_URL_PAR_DEFAUT;
  site = site.split("#")[0];
  const lien = site + "#presence";
  const bonjour = prenom ? "Bonjour " + prenom + "," : "Bonjour,";
  const texte = bonjour + "\n\n" +
    "Cassiana et Matthieu ont la joie de vous inviter à leur mariage, le samedi 9 octobre 2027 à 13h30, en l'église Notre-Dame des Ardents à Lagny-sur-Marne, puis au Clos du Colombier à Fontenay-Trésigny.\n\n" +
    "Toutes les informations pratiques (programme, itinéraire et parkings, logements, dress code, chants, covoiturage) sont sur notre site :\n" + site + "\n\n" +
    "Merci de nous confirmer votre présence avant le 9 juillet 2027, en indiquant vos éventuelles allergies :\n" + lien + "\n\n" +
    "Nous avons hâte de partager ce jour avec vous.\nCassiana & Matthieu";
  const html = '<div style="font-family:Georgia,serif;font-size:16px;line-height:1.6;color:#4f5020;max-width:560px">' +
    "<p>" + bonjour + "</p>" +
    "<p>Cassiana et Matthieu ont la joie de vous inviter à leur mariage, <b>le samedi 9 octobre 2027 à 13h30</b>, en l'église Notre-Dame des Ardents à Lagny-sur-Marne, puis au Clos du Colombier à Fontenay-Trésigny.</p>" +
    "<p>Toutes les informations pratiques (programme, itinéraire et parkings, logements, dress code, chants, covoiturage) sont sur notre site :<br><a href=\"" + site + "\">" + site + "</a></p>" +
    "<p>Merci de nous confirmer votre présence <b>avant le 9 juillet 2027</b>, en indiquant vos éventuelles allergies :</p>" +
    '<p style="margin:22px 0"><a href="' + lien + '" style="background:#4f5020;color:#f5f1e8;text-decoration:none;padding:12px 26px;border-radius:999px">Confirmer ma présence</a></p>' +
    "<p>Nous avons hâte de partager ce jour avec vous.<br><i>Cassiana &amp; Matthieu</i></p></div>";
  try {
    MailApp.sendEmail({ to: to, subject: "Cassiana & Matthieu vous invitent à leur mariage, le 9 octobre 2027", body: texte, htmlBody: htmlFinal, name: "Cassiana & Matthieu", replyTo: REPLY_TO });
  } catch (err) { return jsonOut({ ok: false, error: "Envoi impossible : " + err }); }
  cache.put(ck, "1", 21600);
  return jsonOut({ ok: true });
}


/* ---------------------------------------------------------------------------
   ENVOI DE LA FEUILLE DE ROUTE (planning du jour) À UN INVITÉ — même mot de passe d'envoi (INVITE_KEY)
   Le site envoie : to, prenom, message, steps = [{ time, end_time, title, kind, place, notes }]
   --------------------------------------------------------------------------- */
function handleRoadmap(rec) {
  const key = PropertiesService.getScriptProperties().getProperty("INVITE_KEY");
  if (!key) return jsonOut({ ok: false, error: "Mot de passe d'envoi non configuré (propriété INVITE_KEY du script)." });
  if (String(rec.key || "") !== key) return jsonOut({ ok: false, error: "Mot de passe d'envoi incorrect." });
  const to = String(rec.to || "").trim(), prenom = String(rec.prenom || "").replace(/[<>]/g, "").trim().slice(0, 60);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || to.length > 120) return jsonOut({ ok: false, error: "Adresse e-mail invalide." });
  const sp = senderProblem(); if (sp) return jsonOut({ ok: false, error: sp });
  if (MailApp.getRemainingDailyQuota() < 1) return jsonOut({ ok: false, error: "Quota quotidien d'e-mails atteint : réessayez demain." });
  const cache = CacheService.getScriptCache(), ck = "rm:" + to.toLowerCase();
  if (cache.get(ck) && !rec.force) return jsonOut({ ok: false, error: "Une feuille de route vient déjà d'être envoyée à cette adresse." });
  const steps = (Array.isArray(rec.steps) ? rec.steps : []).slice(0, 80);
  if (!steps.length) return jsonOut({ ok: false, error: "La feuille de route ne contient aucune étape." });
  const hm = function (t) { if (!t) return ""; const a = String(t).split(":"); return Number(a[0]) + "h" + (a[1] && a[1] !== "00" ? a[1] : ""); };
  const message = String(rec.message || "").slice(0, 1500);
  const bonjour = prenom ? "Bonjour " + prenom + "," : "Bonjour,";
  const lignes = steps.map(function (r) { return hm(r.time) + (r.end_time ? " → " + hm(r.end_time) : "") + "  " + String(r.title || "") + (r.place ? " — " + r.place : "") + (r.notes ? "\n      " + r.notes : ""); }).join("\n");
  const texte = bonjour + "\n\nVoici votre feuille de route pour le mariage de Cassiana et Matthieu, le samedi 9 octobre 2027.\n\n" + (message ? message + "\n\n" : "") + lignes + "\n\nNous avons hâte de partager cette journée avec vous.\nCassiana & Matthieu";
  const COL = { "Préparatifs": "#e0a100", "Photos": "#3d8fd1", "Cérémonie": "#4f5020", "Trajet": "#1f9e8e", "Cocktail": "#c58a4a", "Repas": "#a3592f", "Discours": "#7d6a9a", "Jeu / animation": "#c0605a", "Danse": "#d08aa0", "Logistique": "#6c8f2f" };
  const rows = steps.map(function (r) {
    const c = COL[r.kind] || "#8d8d80";
    return '<tr><td style="padding:0;width:6px;background:' + c + '"></td>' +
      '<td style="padding:12px 14px;white-space:nowrap;vertical-align:top;font-weight:bold;font-size:17px;color:' + c + '">' + esc(hm(r.time)) + (r.end_time ? '<br><span style="font-weight:normal;font-size:13px;color:#8a8470">jusqu\'à ' + esc(hm(r.end_time)) + "</span>" : "") + "</td>" +
      '<td style="padding:12px 10px;vertical-align:top"><b style="font-size:16px;color:#2f3012">' + esc(r.title) + "</b>" +
      (r.kind ? '<br><span style="display:inline-block;margin-top:4px;padding:1px 10px;border-radius:999px;background:' + c + ';color:#fff;font-size:11px;letter-spacing:.06em;text-transform:uppercase">' + esc(r.kind) + "</span>" : "") +
      (r.place ? '<br><span style="font-size:14px;color:#5e5a44"><b style="color:' + c + '">Lieu</b> · ' + esc(r.place) + "</span>" : "") +
      (r.notes ? '<br><span style="font-style:italic;font-size:13px;color:#8a6a2a">« ' + esc(r.notes) + " »</span>" : "") + "</td></tr>" +
      '<tr><td colspan="3" style="height:6px;line-height:6px;font-size:0">&nbsp;</td></tr>';
  }).join("");
  const html = '<div style="background:#f5f1e8;padding:24px 12px;font-family:Georgia,serif;color:#4f5020">' +
    '<div style="max-width:620px;margin:0 auto;background:#fffdf7;border-radius:18px;overflow:hidden;border:1px solid #e3dcc4">' +
    '<div style="background:linear-gradient(135deg,#4f5020,#76773f);padding:28px 24px;text-align:center;color:#fffdf3">' +
    '<div style="font-size:12px;letter-spacing:.3em;text-transform:uppercase;opacity:.85">Notre mariage</div>' +
    '<div style="font-size:30px;margin:6px 0;font-style:italic">Cassiana &amp; Matthieu</div>' +
    '<div style="font-size:15px;opacity:.95">Samedi 9 octobre 2027</div></div>' +
    '<div style="padding:24px 22px">' +
    '<p style="font-size:18px;margin:0 0 6px;color:#4f5020"><b>' + esc(bonjour) + '</b></p>' +
    '<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:#4a4a2c">Nous sommes si heureux de vous compter parmi nous ! Voici <b>votre feuille de route</b> pour cette belle journée, pour que vous puissiez en profiter pleinement, sans stress.</p>' +
    (message ? '<div style="margin:0 0 18px;padding:14px 16px;border-radius:12px;background:#f7ebc9;border-left:5px solid #c58a1a;font-style:italic;font-size:16px;line-height:1.5;white-space:pre-wrap;color:#5a4410">' + esc(message) + "</div>" : "") +
    '<table style="border-collapse:collapse;width:100%;margin:6px 0 10px">' + rows + "</table>" +
    '<p style="margin:18px 0 0;font-size:16px;line-height:1.55;color:#4a4a2c">Si vous avez la moindre question, répondez simplement à ce message.<br>Nous avons hâte de partager cette journée avec vous !</p>' +
    '<p style="margin:14px 0 0;font-size:20px;font-style:italic;color:#8a3b2b">Avec toute notre affection,<br>Cassiana &amp; Matthieu</p></div></div></div>';
  // le site peut fournir la mise en page complète de l'e-mail (HTML nettoyé ici : pas de script, pas de gestionnaire d'événement)
  let htmlFinal = html;
  if (typeof rec.html === "string" && rec.html.length > 50 && rec.html.length < 120000) htmlFinal = rec.html.replace(/<\s*(script|iframe|object|embed|link|meta|form)[\s\S]*?(<\/\s*\1\s*>|>)/gi, "").replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, "").replace(/javascript:/gi, "");
  try {
    MailApp.sendEmail({ to: to, subject: "Votre feuille de route pour le mariage de Cassiana & Matthieu, le 9 octobre 2027", body: texte, htmlBody: htmlFinal, name: "Cassiana & Matthieu", replyTo: REPLY_TO });
  } catch (err) { return jsonOut({ ok: false, error: "Envoi impossible : " + err }); }
  cache.put(ck, "1", 21600);
  return jsonOut({ ok: true, v: 3 });
}


/* ---------------------------------------------------------------------------
   SYNCHRONISATION DEPUIS LE SITE  (sens unique : site -> tableur, jamais l'inverse)
   Le site fait foi. Pour chaque invité du site déjà présent dans le tableur (même nom + prénom) :
     - Présence (D) et Allergie (E) sont recopiées telles qu'elles sont sur le site ;
     - Téléphone (C), Adresse (F) et Âge (G) sont mis à jour seulement si le site a une valeur.
   Les invités du site absents du tableur sont ajoutés à la fin. Aucune ligne n'est jamais supprimée.
   Même mot de passe que l'envoi d'e-mails (propriété INVITE_KEY).
   --------------------------------------------------------------------------- */
function handleSync(rec) {
  const key = PropertiesService.getScriptProperties().getProperty("INVITE_KEY");
  if (!key) return jsonOut({ ok: false, error: "Mot de passe non configuré (propriété INVITE_KEY du script)." });
  if (String(rec.key || "") !== key) return jsonOut({ ok: false, error: "Mot de passe incorrect." });
  const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = guestSheet(ss);
  const last = sh.getLastRow();
  const values = last > HEADER_ROW ? sh.getRange(HEADER_ROW + 1, 1, last - HEADER_ROW, 7).getValues() : [];
  const index = {};
  values.forEach(function (r, i) { const k = norm(r[0]) + "|" + norm(r[1]); if (!(k in index)) index[k] = i; });
  let updated = 0; const toAdd = [];
  (rec.guests || []).slice(0, 1500).forEach(function (g) {
    const k = norm(g.nom) + "|" + norm(g.prenom);
    const pres = g.presence === "OUI" ? "OUI" : g.presence === "NON" ? "NON" : "ATT";
    if (k in index) {
      const i = index[k], row = HEADER_ROW + 1 + i, cur = values[i];
      let changed = false;
      if (String(cur[3] || "") !== pres) { sh.getRange(row, 4).setValue(pres); changed = true; }
      const al = safe(g.allergie);
      if (String(cur[4] || "") !== al) { sh.getRange(row, 5).setValue(al); changed = true; }
      [[3, g.tel], [6, g.adresse], [7, g.age]].forEach(function (c) {
        const v = safe(c[1]);
        if (v && String(cur[c[0] - 1] || "") !== v) { sh.getRange(row, c[0]).setValue(v); changed = true; }
      });
      if (changed) updated++;
    } else if (norm(g.prenom)) {
      toAdd.push([safe(g.nom), safe(g.prenom), safe(g.tel), pres, safe(g.allergie), safe(g.adresse), safe(g.age)]);
    }
  });
  if (toAdd.length) sh.getRange(sh.getLastRow() + 1, 1, toAdd.length, 7).setValues(toAdd);
  return jsonOut({ ok: true, updated: updated, added: toAdd.length });
}
