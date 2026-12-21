# Projektübersicht

Eine Seite auf GitHub Pages, die alle meine Projekte mit ihrem aktuellen Stand zeigt.

## So funktioniert es

- **`projects.json`** ist die einzige Datei, die du pflegen musst. Pro Projekt:
  - `name`, `repo` (Name des GitHub-Repos, optional)
  - `status`: `live` (fertig und nutzbar, wird weiter gepflegt), `aktiv`, `planung` (noch nicht angefangen), `pausiert`, `fertig` (oder `erledigt`, wird als „✓ Erledigt“ markiert) oder `archiviert`
  - `beschreibung`: worum es geht
  - `stand`: der aktuelle Stand in ein, zwei Sätzen
  - `naechsteSchritte`: Liste mit den nächsten Schritten (optional)
  - `tags`, `links` (`{ "titel": "...", "url": "https://..." }`)
  - Bei `aktiv` und `pausiert` entscheidet automatisch der letzte Commit: länger als 30 Tage
    nichts passiert heißt „pausiert“, sonst „aktiv“. Mit `statusFest: true` gilt immer der eingetragene Status.
  - `symbol` (optional): das Bild im roten Stempel, `feder`, `schwerter`, `buch`, `wuerfel`, `tabelle`, `tor`, `roboter`, `kristall`, `ringe`, `sanduhr` oder `blatt` (Standard)
  - `art` (optional): `idee` oder `auftrag` (Kundenprojekt), erscheint als zusätzliches Abzeichen
  - `websiteZeigen: false` blendet den automatischen Website-Link aus GitHub aus
  - `verstecken: true` blendet ein Projekt aus
  - `aenderungenZeigen: false` blendet die Liste der letzten Commits aus
- Die GitHub Action (`.github/workflows/pages.yml`) holt bei jedem Push auf `main`
  und einmal täglich die aktuellen Daten von GitHub (letzte Änderung, Sprache,
  offene Issues, letzter Commit) und veröffentlicht die Seite.
- Neue **öffentliche** Repos tauchen automatisch auf (Status „Neu“). Mit
  `"ausblenden": ["repo-name"]` auf oberster Ebene in `projects.json` lassen sie sich ausschließen.
  Soll der Repo-Name nirgends stehen, geht statt des Namens auch sein Hash:
  `"sha256:<hash>"` (erzeugen mit `printf repo-name | sha256sum`).

## Stand direkt aus den Repos

Jedes Repo kann eine Datei **`PROJEKT.md`** im Hauptordner haben. Die Übersicht liest sie
täglich ein, und ihre Angaben ersetzen die aus `projects.json`:

```markdown
Status: aktiv
Beschreibung: Worum es in dem Projekt geht
Stand: Was gerade läuft, in ein, zwei Sätzen
Tags: Forum, PHP

## Als Nächstes
- Erster Schritt
- Zweiter Schritt
```

Status kann `live`, `aktiv`, `planung`, `pausiert`, `fertig` oder `archiviert` sein. Jede Zeile ist optional.
Ohne `PROJEKT.md` wird die GitHub-Beschreibung des Repos genommen.

Bei öffentlichen Repos zeigt die Karte außerdem die letzten Commits.

Mit `"geheim": true` in `projects.json` liest die Übersicht für ein Projekt gar nichts aus
dem Repo und zeigt nur den Text aus `projects.json`.

## Private Repos

Die Seite ist öffentlich. Für private Repos zeigt sie nur, was in `projects.json`
steht, plus Datum und Sprache, aber **nie** Commit-Nachrichten oder einen Link zum Code.

Damit die Action Datum und Sprache privater Repos lesen kann, braucht sie ein Token:

1. Auf GitHub unter *Settings → Developer settings → Fine-grained tokens* ein Token
   erstellen: Zugriff auf alle eigenen Repos, Berechtigung *Contents: Read-only*
   (Metadata ist automatisch dabei).
2. Im Repo `project-dashboard` unter *Settings → Secrets and variables → Actions*
   ein Secret `PROJECTS_TOKEN` mit diesem Token anlegen.

Ohne Token funktioniert alles, nur bei privaten Projekten fehlen dann die GitHub-Daten.

## Meine GitHub Pages (nur nach Anmeldung)

Unten auf der Seite gibt es „Anmelden“ (Discord, dasselbe Konto wie bei WWM Builds). Nur wer in
Supabase in der Tabelle `admins` steht, sieht danach oben die Links zu allen GitHub Pages.
Das prüft die Datenbankfunktion `ist_admin()`. Weitere Admins würden die Links auch sehen.

- Die Links stehen weder im Code noch in `data.json`. Nach der Anmeldung fragt der Browser bei GitHub
  die öffentlichen Repos mit aktivierten Pages ab, neue Seiten erscheinen also von selbst.
- Die verlinkten Seiten selbst bleiben öffentlich, wenn jemand ihre Adresse kennt.
- Bei einem Umzug auf eine andere Domain muss deren Adresse in Supabase unter
  *Authentication → URL Configuration → Redirect URLs* eingetragen werden.

## Einmalig einrichten

Im Repo unter *Settings → Pages* bei *Source* „**GitHub Actions**“ auswählen.

## Lokal ansehen

```sh
GH_TOKEN=... node scripts/build-data.mjs
cd site && python3 -m http.server
```
