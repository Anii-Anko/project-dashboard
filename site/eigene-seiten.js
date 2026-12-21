// Links zu allen eigenen GitHub Pages, nur für die Besitzerin sichtbar.
// Angemeldet wird mit Discord über Supabase, ob jemand die Links sehen darf, entscheidet
// die Datenbankfunktion ist_admin(). Hier und in data.json stehen bewusst keine Links.

const SITZUNG = `sb-${new URL(SUPABASE_URL).hostname.split(".")[0]}-auth-token`;
let supabaseClient = null;

// Die Bibliothek wird erst geladen, wenn sie gebraucht wird, also nicht für normale Besucher.
function ladeSupabase() {
  supabaseClient ??= new Promise((fertig, fehler) => {
    const s = el("script", {
      src: "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js",
      integrity: "sha384-rwykjmWNwVxboyFmvK9OXN0wj9hnMHA2aAHtits54DuACyCq0M2PrSNxhRb+hvXT",
      crossorigin: "anonymous",
    });
    s.onload = () => fertig(window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY));
    s.onerror = () => {
      supabaseClient = null;
      s.remove();
      fehler(new Error("Supabase nicht geladen"));
    };
    document.head.append(s);
  });
  return supabaseClient;
}

const anmeldeKnopf = document.getElementById("anmelden");
const seitenBox = document.getElementById("eigene-seiten");
let angemeldet = false;

function hinweis(text) {
  document.getElementById("anmelde-hinweis").textContent = text;
}

function setzeAngemeldet(ja) {
  angemeldet = ja;
  anmeldeKnopf.textContent = ja ? "Abmelden" : "Anmelden";
  anmeldeKnopf.title = ja ? "Meldet dich in diesem Browser auch bei WWM Builds ab" : "";
  if (!ja) {
    seitenBox.hidden = true;
    seitenBox.replaceChildren();
  }
}

async function holeSeiten(besitzer) {
  const repos = [];
  for (let seite = 1; ; seite++) {
    const res = await fetch(`https://api.github.com/users/${besitzer}/repos?per_page=100&page=${seite}`);
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    const teil = await res.json();
    repos.push(...teil);
    if (teil.length < 100) break;
  }
  const domain = `${besitzer.toLowerCase()}.github.io`;
  const namen = Object.fromEntries(zustand.daten.projekte.filter((p) => p.repo).map((p) => [p.repo, p.name]));
  return repos
    .filter((r) => r.has_pages)
    .map((r) => ({
      name: namen[r.name] || r.name,
      url: r.name.toLowerCase() === domain ? `https://${domain}/` : `https://${domain}/${r.name}/`,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
}

async function zeigeSeiten() {
  const sb = await ladeSupabase();
  const { data: { session } } = await sb.auth.getSession();
  setzeAngemeldet(Boolean(session));
  if (!session) return;

  const { data: darf, error } = await sb.rpc("ist_admin");
  if (error) throw error;
  if (darf !== true) {
    hinweis("Mit diesem Konto gibt es hier nichts weiter zu sehen.");
    return;
  }

  let inhalt;
  try {
    await gestartet;
    const seiten = await holeSeiten(zustand.daten.github);
    inhalt = seiten.length
      ? el("div", { class: "links" }, seiten.map((s) => el("a", { href: s.url, target: "_blank", rel: "noopener" }, s.name)))
      : el("p", {}, "Keine GitHub Pages gefunden.");
  } catch {
    inhalt = el("p", {}, "GitHub antwortet gerade nicht, bitte später neu laden.");
  }
  if (!angemeldet) return;
  seitenBox.replaceChildren(el("h2", {}, "Meine GitHub Pages"), el("p", {}, "Nur für dich sichtbar"), inhalt);
  seitenBox.hidden = false;
}

anmeldeKnopf.addEventListener("click", async () => {
  anmeldeKnopf.disabled = true;
  hinweis("");
  try {
    const sb = await ladeSupabase();
    if (angemeldet) {
      const { error } = await sb.auth.signOut({ scope: "local" });
      if (error) throw error;
      setzeAngemeldet(false);
    } else {
      const { error } = await sb.auth.signInWithOAuth({
        provider: "discord",
        // "guilds" braucht WWM Builds: Beide Seiten teilen sich die Anmeldung, und dort wird
        // damit die Mitgliedschaft geprüft.
        options: { scopes: "identify guilds", redirectTo: location.origin + location.pathname },
      });
      if (error) throw error;
    }
  } catch {
    hinweis("Hat gerade nicht geklappt, bitte später nochmal.");
  }
  anmeldeKnopf.disabled = false;
});

// Nur bei vorhandener Anmeldung oder direkt nach der Rückkehr von Discord nachsehen.
if (localStorage.getItem(SITZUNG) || /access_token=/.test(location.hash)) {
  zeigeSeiten().catch(() => hinweis("Die Anmeldung konnte gerade nicht geprüft werden."));
} else if (/[?#&]error=/.test(location.href)) {
  hinweis("Die Anmeldung hat nicht geklappt.");
}
