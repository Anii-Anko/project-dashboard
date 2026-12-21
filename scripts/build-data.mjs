// Liest projects.json, ergänzt die Angaben mit aktuellen Daten von GitHub
// und schreibt das Ergebnis nach site/data.json.
//
// Token: GH_TOKEN (in der GitHub Action: Secret PROJECTS_TOKEN, sonst GITHUB_TOKEN).
// Ohne Token mit Zugriff auf private Repos werden für private Projekte nur
// die Angaben aus projects.json angezeigt.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";

const root = new URL("..", import.meta.url);
const config = JSON.parse(await readFile(new URL("projects.json", root), "utf8"));
const owner = config.github;
const token = process.env.GH_TOKEN || "";

async function gh(path) {
  const res = await fetch(`https://api.github.com/${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "project-dashboard",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) return null;
  return res.json();
}

async function repoInfo(name) {
  const repo = await gh(`repos/${owner}/${name}`);
  if (!repo) return null;
  const commits = await gh(`repos/${owner}/${name}/commits?per_page=15`);
  const liste = Array.isArray(commits) ? commits : [];
  const c = liste[0];
  // Commit-Nachrichten privater Repos werden nicht veröffentlicht.
  const aenderungen = repo.private
    ? []
    : liste
        .filter((x) => x.parents?.length < 2)
        .map((x) => ({ datum: x.commit.committer.date, text: x.commit.message.split("\n")[0] }))
        .filter((x) => !/^(merge|wip|test|blup|\d+)$/i.test(x.text.trim()))
        .slice(0, 5);
  return {
    privat: repo.private,
    url: null, // Keine Links zum Code auf der öffentlichen Seite.
    sprache: repo.language,
    sterne: repo.stargazers_count,
    offeneIssues: repo.open_issues_count,
    archiviert: repo.archived,
    homepage: repo.homepage || null,
    beschreibung: repo.description || null,
    erstellt: repo.created_at,
    letzteAenderung: c ? c.commit.committer.date : repo.pushed_at,
    letzterCommit: aenderungen[0]?.text || null,
    aenderungen,
  };
}

// Liest PROJEKT.md aus dem Repo, falls vorhanden. Format:
//
//   Status: aktiv
//   Beschreibung: Worum es geht
//   Stand: Was gerade läuft
//
//   ## Als Nächstes
//   - Schritt 1
//   - Schritt 2
async function projektDatei(name) {
  const datei = await gh(`repos/${owner}/${name}/contents/PROJEKT.md`);
  if (!datei?.content) return {};
  const text = Buffer.from(datei.content, "base64").toString("utf8");
  const ergebnis = {};
  const felder = { status: "status", beschreibung: "beschreibung", stand: "stand", tags: "tags" };
  let inSchritte = false;
  const schritte = [];
  for (const zeile of text.split(/\r?\n/)) {
    const ueberschrift = zeile.match(/^#+\s*(.+)/);
    if (ueberschrift) {
      inSchritte = /n[äa]chst|todo|geplant/i.test(ueberschrift[1]);
      continue;
    }
    const punkt = zeile.match(/^\s*[-*]\s+(?:\[[ x]\]\s*)?(.+)/i);
    if (inSchritte && punkt) {
      schritte.push(punkt[1].trim());
      continue;
    }
    const feld = zeile.match(/^\s*([A-Za-zÄÖÜäöü]+)\s*:\s*(.+)$/);
    if (feld && felder[feld[1].toLowerCase()]) {
      const key = felder[feld[1].toLowerCase()];
      ergebnis[key] = key === "tags" ? feld[2].split(",").map((t) => t.trim()).filter(Boolean) : feld[2].trim();
      if (key === "status") ergebnis.status = ergebnis.status.toLowerCase();
    }
  }
  if (schritte.length) ergebnis.naechsteSchritte = schritte;
  return ergebnis;
}

async function anreichern(p) {
  if (!p.repo) return { ...p, github: null };
  const github = await repoInfo(p.repo);
  // "geheim": nur die Angaben aus projects.json, nichts aus dem Repo.
  if (p.geheim) {
    if (github) {
      github.letzterCommit = null;
      github.aenderungen = [];
      github.beschreibung = null;
    }
    return { ...p, repo: undefined, github: github && { ...github, url: null, homepage: null } };
  }
  // "aenderungenZeigen": false blendet die Liste der letzten Commits aus.
  if (github && p.aenderungenZeigen === false) github.aenderungen = [];
  // "websiteZeigen": false: Die Adresse auch nicht in die öffentliche data.json schreiben.
  if (github && p.websiteZeigen === false) github.homepage = null;
  const aus = github ? await projektDatei(p.repo) : {};
  return {
    ...p,
    ...aus,
    // "live" in projects.json gilt immer, auch wenn die PROJEKT.md etwas anderes sagt.
    status: p.status === "live" ? "live" : aus.status || p.status,
    beschreibung: aus.beschreibung || p.beschreibung || github?.beschreibung || "",
    github,
  };
}

const bekannt = new Set(config.projekte.map((p) => p.repo).filter(Boolean));
const projekte = [];
for (const p of config.projekte) {
  if (p.verstecken) continue;
  projekte.push(await anreichern(p));
}

// Neue öffentliche Repos, die noch nicht in projects.json stehen, automatisch aufnehmen.
const alle = (await gh(`users/${owner}/repos?per_page=100&type=owner`)) || [];

for (const r of alle) {
  if (bekannt.has(r.name) || r.fork || r.private) continue;
  const hash = "sha256:" + createHash("sha256").update(r.name).digest("hex");
  if ((config.ausblenden || []).some((a) => a === r.name || a === hash)) continue;
  projekte.push(
    await anreichern({
      name: r.name,
      repo: r.name,
      status: r.archived ? "archiviert" : "neu",
      tags: [],
      links: [],
    })
  );
}

await mkdir(new URL("site/", root), { recursive: true });
await writeFile(
  new URL("site/data.json", root),
  JSON.stringify(
    {
      titel: config.titel,
      untertitel: config.untertitel,
      github: owner,
      aktualisiert: new Date().toISOString(),
      projekte,
    },
    null,
    2
  )
);
console.log(`${projekte.length} Projekte geschrieben.`);
