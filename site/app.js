const STATUS = {
  live: { text: "Live", farbe: "var(--live)", rang: 0 },
  aktiv: { text: "In Arbeit", farbe: "var(--aktiv)", rang: 0.5 },
  neu: { text: "Neu", farbe: "var(--neu)", rang: 1 },
  planung: { text: "In Planung", farbe: "var(--idee)", rang: 2 },
  pausiert: { text: "Pausiert", farbe: "var(--pausiert)", rang: 3 },
  fertig: { text: "✓ Erledigt", farbe: "var(--fertig)", rang: 4 },
  archiviert: { text: "Archiviert", farbe: "var(--archiviert)", rang: 5 },
};

// Art eines Projekts, zusätzlich zum Status: Idee oder Auftrag (Kundenprojekt).
const ART = {
  idee: { text: "Idee", farbe: "var(--idee)" },
  auftrag: { text: "Auftrag", farbe: "var(--auftrag)" },
};

function artVon(p) {
  const art = p.art || p.status;
  return ART[art] ? art : null;
}

const zustand = { daten: null, filter: "alle", suche: "", sortierung: "aenderung", pushes: {} };

// Pushes: Besucher zeigen, welches Projekt sie sich eher fertig wünschen.
// Gespeichert in Supabase, ein Push pro Browser. Der Schlüssel ist öffentlich.
const SUPABASE_URL = "https://fshmxedxfzbtusfyvbze.supabase.co";
const SUPABASE_KEY = "sb_publishable_a0akNBy-Feu_Y3Xa_vWwlg_Fo5mDntg";

function browserId() {
  let id = localStorage.getItem("projekt-browser");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("projekt-browser", id);
  }
  return id;
}

async function rpc(name, body) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  return res.json();
}

async function ladePushes() {
  const zeilen = await rpc("projekt_pushes_liste", { p_browser: browserId() });
  zustand.pushes = Object.fromEntries(zeilen.map((z) => [z.projekt, { anzahl: Number(z.anzahl), gepusht: z.gepusht }]));
}

const pushSchluessel = (p) => p.id || p.repo || p.name;

function pushKnopf(p) {
  const st = statusVon(p);
  if (st === "fertig" || st === "archiviert") return null;
  const key = pushSchluessel(p);
  const info = zustand.pushes[key] || { anzahl: 0, gepusht: false };
  const b = el("button", {
    type: "button", class: "push", "aria-pressed": String(info.gepusht),
    title: info.gepusht ? "Push zurücknehmen" : "Pushen: Ich hätte das gern eher fertig",
  }, el("span", { "aria-hidden": "true" }, "🔥"), info.gepusht ? " Gepusht" : " Pushen",
    el("span", { class: "push-zahl" }, String(info.anzahl)));
  b.addEventListener("click", async () => {
    b.disabled = true;
    try {
      const [neu] = await rpc("projekt_push_umschalten", { p_projekt: key, p_browser: browserId() });
      zustand.pushes[key] = { anzahl: Number(neu.anzahl), gepusht: neu.gepusht };
      zeichneListe();
    } catch {
      b.disabled = false;
      b.title = "Hat gerade nicht geklappt, bitte später nochmal";
    }
  });
  return b;
}

function el(tag, attrs = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "style") e.style.cssText = v;
    else e.setAttribute(k, v);
  }
  for (const k of kinder.flat()) if (k != null && k !== false) e.append(k);
  return e;
}

function sichereUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

const datumFormat = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", year: "numeric" });

const datumKurz = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "numeric" });

function relativ(iso) {
  if (!iso) return "";
  const tage = Math.floor((Date.now() - new Date(iso)) / 86400000);
  if (tage <= 0) return "heute";
  if (tage === 1) return "gestern";
  if (tage < 30) return `vor ${tage} Tagen`;
  const monate = Math.floor(tage / 30);
  if (monate < 12) return monate === 1 ? "vor einem Monat" : `vor ${monate} Monaten`;
  const jahre = Math.floor(monate / 12);
  return jahre === 1 ? "vor einem Jahr" : `vor ${jahre} Jahren`;
}

const PAUSE_NACH_TAGEN = 30;

function statusVon(p) {
  if (p.github?.archiviert) return "archiviert";
  if (p.status === "erledigt") return "fertig";
  if (p.status === "idee" || p.status === "auftrag") return "planung";
  const st = STATUS[p.status] ? p.status : "aktiv";
  // Aktiv und pausiert richten sich nach dem letzten Commit, wenn GitHub ein Datum liefert.
  const zuletzt = p.github?.letzteAenderung;
  if ((st === "aktiv" || st === "pausiert") && zuletzt && !p.statusFest) {
    const tage = (Date.now() - new Date(zuletzt)) / 86400000;
    return tage > PAUSE_NACH_TAGEN ? "pausiert" : "aktiv";
  }
  return st;
}

function letzteAenderung(p) {
  return p.github?.letzteAenderung || p.aktualisiert || null;
}

function karte(p) {
  const s = STATUS[statusVon(p)];
  const gh = p.github || {};
  const geaendert = letzteAenderung(p);

  const links = [];
  for (const l of p.links || []) {
    const url = sichereUrl(l.url);
    if (url) links.push(el("a", { href: url, target: "_blank", rel: "noopener" }, l.titel || url));
  }
  const homepage = sichereUrl(gh.homepage);
  if (homepage && p.websiteZeigen !== false && !(p.links || []).some((l) => l.url === gh.homepage)) {
    links.push(el("a", { href: homepage, target: "_blank", rel: "noopener" }, "Website"));
  }

  return el(
    "article",
    { class: "karte", style: `--farbe: ${s.farbe}` },
    el("div", { class: "karte-kopf" }, el("h2", {}, p.name),
      el("span", { class: "abzeichen" },
        artVon(p) && el("span", { class: "status art", style: `--farbe: ${ART[artVon(p)].farbe}` }, ART[artVon(p)].text),
        el("span", { class: "status" }, s.text))),
    p.beschreibung && el("p", { class: "beschreibung" }, p.beschreibung),
    p.stand && el("p", { class: "stand" }, el("strong", {}, "Aktueller Stand"), p.stand),
    p.naechsteSchritte?.length > 0 &&
      el("div", { class: "stand" }, el("strong", {}, "Als Nächstes"),
        el("ul", { class: "schritte" }, p.naechsteSchritte.map((x) => el("li", {}, x)))),
    gh.aenderungen?.length > 0 &&
      el("details", { class: "aenderungen" },
        el("summary", {}, `Letzte Änderung: ${gh.aenderungen[0].text}`),
        el("ul", {}, gh.aenderungen.map((a) =>
          el("li", {}, el("span", { class: "datum" }, datumKurz.format(new Date(a.datum))), " ", a.text)))),
    p.tags?.length > 0 && el("div", { class: "tags" }, p.tags.map((t) => el("span", { class: "tag" }, t))),
    el(
      "div",
      { class: "meta" },
      geaendert && el("span", { title: datumFormat.format(new Date(geaendert)) }, `Bearbeitet ${relativ(geaendert)}`),
      gh.sprache && el("span", {}, gh.sprache),
      gh.offeneIssues > 0 && el("span", {}, `${gh.offeneIssues} offen`),
      gh.privat && el("span", {}, "Privates Repo")
    ),
    (links.length > 0 || pushKnopf(p)) && el("div", { class: "fuss-zeile" },
      el("div", { class: "links" }, links), pushKnopf(p))
  );
}

function zeichneZahlen(projekte) {
  const zaehle = (st) => projekte.filter((p) => statusVon(p) === st).length;
  const letzte = projekte.map(letzteAenderung).filter(Boolean).sort().pop();
  const box = document.getElementById("zahlen");
  box.replaceChildren(...[
    el("div", { class: "zahl" }, el("b", {}, String(projekte.length)), el("span", {}, "Projekte")),
    el("div", { class: "zahl" }, el("b", {}, String(zaehle("aktiv"))), el("span", {}, "in Arbeit")),
    el("div", { class: "zahl" }, el("b", {}, String(zaehle("pausiert"))), el("span", {}, "pausiert")),
    zaehle("planung") > 0 && el("div", { class: "zahl" }, el("b", {}, String(zaehle("planung"))), el("span", {}, "in Planung")),
    zaehle("live") > 0 && el("div", { class: "zahl" }, el("b", {}, String(zaehle("live"))), el("span", {}, "live")),
    zaehle("fertig") > 0 && el("div", { class: "zahl" }, el("b", {}, String(zaehle("fertig"))), el("span", {}, "erledigt")),
    letzte && el("div", { class: "zahl" }, el("b", {}, relativ(letzte)), el("span", {}, "zuletzt gearbeitet")),
  ].filter(Boolean));
}

function zeichneFilter(projekte) {
  const vorhanden = Object.keys(STATUS).filter((st) => projekte.some((p) => statusVon(p) === st));
  const box = document.getElementById("filter");
  box.replaceChildren(
    ...["alle", ...vorhanden].map((st) => {
      const b = el("button", { type: "button", "aria-pressed": String(zustand.filter === st) },
        st === "alle" ? "Alle" : STATUS[st].text);
      b.addEventListener("click", () => {
        zustand.filter = st;
        zeichneFilter(projekte);
        zeichneListe();
      });
      return b;
    })
  );
}

function zeichneListe() {
  const q = zustand.suche.trim().toLowerCase();
  let liste = zustand.daten.projekte.filter((p) => {
    if (zustand.filter !== "alle" && statusVon(p) !== zustand.filter) return false;
    if (!q) return true;
    return [p.name, p.beschreibung, p.stand, p.repo, ...(p.tags || [])].join(" ").toLowerCase().includes(q);
  });
  const sort = {
    aenderung: (a, b) => String(letzteAenderung(b) || "").localeCompare(String(letzteAenderung(a) || "")),
    name: (a, b) => a.name.localeCompare(b.name, "de"),
    pushes: (a, b) => (zustand.pushes[pushSchluessel(b)]?.anzahl || 0) - (zustand.pushes[pushSchluessel(a)]?.anzahl || 0)
      || a.name.localeCompare(b.name, "de"),
    status: (a, b) => STATUS[statusVon(a)].rang - STATUS[statusVon(b)].rang || a.name.localeCompare(b.name, "de"),
  }[zustand.sortierung];
  liste = [...liste].sort(sort);
  document.getElementById("liste").replaceChildren(...liste.map(karte));
  document.getElementById("leer").hidden = liste.length > 0;
}

function modusKnopf() {
  const knopf = document.getElementById("modus");
  const zeige = () => {
    const dunkel = document.documentElement.dataset.theme === "dark";
    knopf.textContent = dunkel ? "☀" : "🌙";
    knopf.title = dunkel ? "Hellen Modus einschalten" : "Dunklen Modus einschalten";
    knopf.setAttribute("aria-label", knopf.title);
  };
  knopf.addEventListener("click", () => {
    const neu = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = neu;
    localStorage.setItem("modus", neu);
    zeige();
  });
  zeige();
}

async function start() {
  modusKnopf();
  const res = await fetch("data.json", { cache: "no-store" });
  zustand.daten = await res.json();
  const d = zustand.daten;
  if (d.titel) {
    document.getElementById("titel").textContent = d.titel;
    document.title = d.titel;
  }
  document.getElementById("untertitel").textContent = d.untertitel || "";
  if (d.aktualisiert) {
    document.getElementById("aktualisiert").textContent =
      `Stand der Daten: ${datumFormat.format(new Date(d.aktualisiert))}`;
  }
  zeichneZahlen(d.projekte);
  zeichneFilter(d.projekte);
  zeichneListe();
  ladePushes().then(zeichneListe).catch(() => {});

  document.getElementById("suche").addEventListener("input", (e) => {
    zustand.suche = e.target.value;
    zeichneListe();
  });
  document.getElementById("sortierung").addEventListener("change", (e) => {
    zustand.sortierung = e.target.value;
    zeichneListe();
  });
}

start().catch(() => {
  document.getElementById("liste").replaceChildren(
    el("p", { class: "leer" }, "Die Projektdaten konnten nicht geladen werden.")
  );
});
