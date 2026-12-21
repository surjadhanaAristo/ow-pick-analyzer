// Sign-in with Supabase (email magic link). The Supabase library (vendor/supabase.js, MIT) is only
// downloaded when sign-in is configured in config.js.
// Dev mode is for accounts whose app_metadata.role is "dev". Only the Supabase dashboard or SQL can set
// app_metadata, so users can't give it to themselves. This only hides UI in the browser: dev mode shows
// extra engine details, nothing secret.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js?v=27";

export const authConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
let clientPromise = null;
let onClient = null;

function loadLibrary() {
  if (window.supabase?.createClient) return Promise.resolve(window.supabase);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "vendor/supabase.js?v=27";
    s.onload = () => (window.supabase?.createClient ? resolve(window.supabase) : reject(new Error("Supabase didn't load")));
    s.onerror = () => reject(new Error("Couldn't download the sign-in library"));
    document.head.append(s);
  });
}
export function getClient() {
  if (!authConfigured) return Promise.resolve(null);
  if (!clientPromise) {
    clientPromise = loadLibrary().then((lib) => lib.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }));
    clientPromise.then((sb) => { const f = onClient; onClient = null; f?.(sb); }).catch(() => {});
  }
  return clientPromise;
}
export const isDevUser = (session) => session?.user?.app_metadata?.role === "dev";

// Whether this browser may have a session: a saved sign-in, or the link from a sign-in email being opened.
// Without one, the 220 KB library waits until something needs it (signing in, the daily leaderboard).
function maybeSignedIn() {
  try {
    const ref = new URL(SUPABASE_URL).hostname.split(".")[0];
    if (Object.keys(localStorage).some((k) => k.startsWith(`sb-${ref}-auth-token`))) return true;
  } catch { return true; }
  return /access_token=|[?&]code=|error_description=/.test(location.hash + location.search);
}
/** Calls onChange(session) now and on every sign-in or sign-out. */
export async function watchSession(onChange) {
  if (!authConfigured) return onChange(null);
  const attach = async (sb) => {
    const { data } = await sb.auth.getSession();
    onChange(data?.session ?? null);
    sb.auth.onAuthStateChange((_event, session) => onChange(session ?? null));
  };
  if (maybeSignedIn()) return attach(await getClient());
  onChange(null);
  onClient = attach; // start listening as soon as anything else loads the library
}
export async function sendMagicLink(email) {
  const sb = await getClient();
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
  if (error) throw error;
}
export async function signOut() {
  const sb = await getClient();
  if (sb) await sb.auth.signOut();
}

// Anonymous usage count (see supabase/schema.sql, part 3). A plain request, so the sign-in library isn't needed.
export function bumpUsage(event) {
  if (!authConfigured) return;
  fetch(`${SUPABASE_URL}/rest/v1/rpc/bump_usage`, { method: "POST", keepalive: true, headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ ev: event }) }).catch(() => {});
}
