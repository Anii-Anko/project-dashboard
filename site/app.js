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
  idee: { text: "Idee" },
  auftrag: { text: "Auftrag" },
};

// Symbole für den Stempel auf der Karte, gezeichnet auf 100 x 100. Welches ein Projekt bekommt,
// steht als "symbol" in projects.json. Ohne Angabe gibt es das Blatt.
const SYMBOLE = {
  feder: "M80 16C52 18 30 38 28 70C58 68 78 48 80 16ZM66 32L20 84M44 57L46 44M54 46L68 44M40 86H82",
  schwerter: "M20 16L28 16L70 60L64 66L20 24ZM80 16L72 16L30 60L36 66L80 24ZM56 74L78 52M44 74L22 52M68 64L82 78M32 64L18 78",
  buch: "M50 30C40 22 26 22 16 26V74C26 70 40 70 50 78C60 70 74 70 84 74V26C74 22 60 22 50 30V78M25 38C32 36 38 37 43 40M25 50C32 48 38 49 43 52M75 38C68 36 62 37 57 40M75 50C68 48 62 49 57 52",
  wuerfel: "M50 12L84 31V69L50 88L16 69V31ZM50 28L72 64H28ZM50 12V28M84 31L50 28L16 31M84 69L72 64L84 31M16 69L28 64L16 31M28 64L50 88L72 64",
  tabelle: "M22 18H70L82 30V82H22ZM70 18V30H82M32 42H72M32 54H72M32 66H72M45 42V74M59 42V74M32 42V74H72V42",
  tor: "M24 84V44C24 14 76 14 76 44V84ZM50 46A8 8 0 1 0 50.1 46M46 61L42 76H58L54 61M34 84V46C34 28 66 28 66 46V84",
  roboter: "M26 36H74V74H26ZM50 36V24M50 14A5 5 0 1 0 50.1 14M38 46A5 5 0 1 0 38.1 46M62 46A5 5 0 1 0 62.1 46M40 65H60M26 48H16V62H26M74 48H84V62H74M36 74V84H64V74",
  kristall: "M50 14L86 50L50 86L14 50ZM50 32L68 50L50 68L32 50ZM50 14V32M86 50H68M50 86V68M14 50H32",
  ringe: "M18 60A20 20 0 1 0 58 60A20 20 0 1 0 18 60M42 60A20 20 0 1 0 82 60A20 20 0 1 0 42 60M50 14L59 23L50 34L41 23ZM41 23H59",
  sanduhr: "M28 16H72M28 84H72M34 16C34 40 66 56 66 84M66 16C66 40 34 56 34 84M42 77L50 64L58 77ZM41 31H59",
  blatt: "M26 16H62L76 30V84H26ZM62 16V30H76M37 44H65M37 57H65M37 70H54",
};

function stempel(p) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  const pfad = document.createElementNS(NS, "path");
  pfad.setAttribute("d", Object.hasOwn(SYMBOLE, p.symbol || "") ? SYMBOLE[p.symbol] : SYMBOLE.blatt);
  svg.append(pfad);
  return el("span", { class: "stempel", "aria-hidden": "true" }, svg);
}

const istPrivat = (p) => (p.tags || []).some((t) => t.toLowerCase() === "privat");

function artVon(p) {
  const art = p.art || p.status;
  return ART[art] ? art : null;
}

const zustand = { daten: null, filter: "alle", sortierung: "aenderung", pushes: {} };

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
  if (st === "fertig" || st === "archiviert" || st === "live") return null;
  const key = pushSchluessel(p);
  const info = zustand.pushes[key] || { anzahl: 0, gepusht: false };
  const b = el("button", {
    type: "button", class: "push", "aria-pressed": String(info.gepusht),
    title: info.gepusht
      ? "Heute schon gepusht. Morgen kannst du wieder pushen. Klick nimmt den heutigen Push zurück."
      : "Pushen: Ich hätte das gern eher fertig. Geht einmal pro Tag.",
  }, info.gepusht ? "Heute gepusht " : "Pushen ", el("b", {}, String(info.anzahl)));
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

// Ab so vielen Zeichen wird eine Karte doppelt breit, damit ihr Text nicht alle anderen streckt.
const BREIT_AB_ZEICHEN = 160;

function karte(p) {
  const s = STATUS[statusVon(p)];
  const art = artVon(p);
  const tags = (p.tags || []).filter((t) => t.toLowerCase() !== "privat");
  // „In Planung.“ steht schon oben auf der Karte und wird nur gezeigt, wenn es sonst keinen Text gibt.
  const doppelt = p.beschreibung && p.stand?.replace(/\.$/, "") === s.text;
  const stand = doppelt ? "" : p.stand || "";
  const breit = (p.beschreibung || "").length + stand.length > BREIT_AB_ZEICHEN;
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
    { class: breit ? "karte breit" : "karte", style: `--farbe: ${s.farbe}` },
    stempel(p),
    el("p", { class: "status" }, el("span", { class: "status-text" }, s.text),
      art && el("span", { class: "art" }, ART[art].text),
      istPrivat(p) && el("span", { class: "privat" }, "Privat")),
    el("h2", {}, p.name),
    p.beschreibung && el("p", { class: "beschreibung" }, p.beschreibung),
    stand && el("p", { class: "stand" }, stand),
    p.naechsteSchritte?.length > 0 &&
      el("div", { class: "stand" }, el("strong", {}, "Als Nächstes"),
        el("ul", { class: "schritte" }, p.naechsteSchritte.map((x) => el("li", {}, x)))),
    el("div", { class: "fuss-zeile" },
      el("div", { class: "tags" }, tags.map((t) => el("span", {}, t))),
      links.length > 0 && el("div", { class: "links" }, links),
      pushKnopf(p))
  );
}

function zeichneZahlen(projekte) {
  const zaehle = (st) => projekte.filter((p) => statusVon(p) === st).length;
  const letzte = projekte.map(letzteAenderung).filter(Boolean).sort().pop();
  const box = document.getElementById("zahlen");
  // Die kleinen Knöpfe sind gleichzeitig der Filter. Nochmal klicken zeigt wieder alle.
  const kaestchen = (st, zahl, text) => {
    const aktiv = zustand.filter === st;
    const b = el("button", {
      type: "button", class: "zahl", "aria-pressed": String(aktiv),
      title: st === "alle" ? "Alle Projekte zeigen" : aktiv ? "Filter aufheben" : `Nur „${text}“ zeigen`,
    }, `${text} `, el("b", {}, String(zahl)));
    b.addEventListener("click", () => {
      zustand.filter = aktiv && st !== "alle" ? "alle" : st;
      zeichneZahlen(projekte);
      zeichneListe();
    });
    return b;
  };
  box.replaceChildren(...[
    kaestchen("alle", projekte.length, "Alle"),
    zaehle("live") > 0 && kaestchen("live", zaehle("live"), "Live"),
    kaestchen("aktiv", zaehle("aktiv"), "In Arbeit"),
    zaehle("planung") > 0 && kaestchen("planung", zaehle("planung"), "In Planung"),
    kaestchen("pausiert", zaehle("pausiert"), "Pausiert"),
    zaehle("fertig") > 0 && kaestchen("fertig", zaehle("fertig"), "Erledigt"),
    zaehle("archiviert") > 0 && kaestchen("archiviert", zaehle("archiviert"), "Archiviert"),
  ].filter(Boolean));
  document.getElementById("zuletzt").textContent = letzte ? `Zuletzt gearbeitet: ${relativ(letzte)} ·` : "";
}

function zeichneListe() {
  let liste = zustand.daten.projekte.filter((p) => zustand.filter === "alle" || statusVon(p) === zustand.filter);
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
    knopf.textContent = dunkel ? "Tag" : "Nacht";
    knopf.title = dunkel ? "Hellen Modus einschalten" : "Dunklen Modus einschalten";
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
  if (d.aktualisiert) {
    document.getElementById("aktualisiert").textContent =
      `Stand der Daten: ${datumFormat.format(new Date(d.aktualisiert))}`;
  }
  zeichneZahlen(d.projekte);
  ladePushes().then(zeichneListe).catch(() => {});

  const auswahl = document.getElementById("sortierung");
  // Manche Browser merken sich die Auswahl beim Neuladen.
  zustand.sortierung = auswahl.value;
  auswahl.addEventListener("change", () => {
    zustand.sortierung = auswahl.value;
    zeichneListe();
  });
  zeichneListe();
}

const gestartet = start();
gestartet.catch(() => {
  document.getElementById("liste").replaceChildren(
    el("p", { class: "leer" }, "Die Projektdaten konnten nicht geladen werden.")
  );
});
