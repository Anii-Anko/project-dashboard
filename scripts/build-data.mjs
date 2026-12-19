// Liest projects.json, ergänzt die Angaben mit aktuellen Daten von GitHub
// und schreibt das Ergebnis nach site/data.json.
//
// Token: GH_TOKEN (in der GitHub Action: Secret PROJECTS_TOKEN, sonst GITHUB_TOKEN).
// Ohne Token mit Zugriff auf private Repos werden für private Projekte nur
// die Angaben aus projects.json angezeigt.

import { readFile, writeFile, mkdir } from "node:fs/promises";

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
  const commits = await gh(`repos/${owner}/${name}/commits?per_page=1`);
  const c = Array.isArray(commits) && commits[0];
  return {
    privat: repo.private,
    url: repo.private ? null : repo.html_url,
    sprache: repo.language,
    sterne: repo.stargazers_count,
    offeneIssues: repo.open_issues_count,
    archiviert: repo.archived,
    homepage: repo.homepage || null,
    erstellt: repo.created_at,
    letzteAenderung: c ? c.commit.committer.date : repo.pushed_at,
    // Commit-Nachrichten privater Repos werden nicht veröffentlicht.
    letzterCommit: c && !repo.private ? c.commit.message.split("\n")[0] : null,
  };
}

const bekannt = new Set(config.projekte.map((p) => p.repo).filter(Boolean));
const projekte = [];
for (const p of config.projekte) {
  if (p.verstecken) continue;
  const github = p.repo ? await repoInfo(p.repo) : null;
  projekte.push({ ...p, github });
}

// Neue öffentliche Repos, die noch nicht in projects.json stehen, automatisch aufnehmen.
const alle = (await gh(`users/${owner}/repos?per_page=100&type=owner`)) || [];
for (const r of alle) {
  if (bekannt.has(r.name) || r.fork || r.private) continue;
  if ((config.ausblenden || []).includes(r.name)) continue;
  projekte.push({
    name: r.name,
    repo: r.name,
    status: r.archived ? "archiviert" : "neu",
    beschreibung: r.description || "",
    stand: "",
    tags: [],
    links: [],
    github: await repoInfo(r.name),
  });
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
