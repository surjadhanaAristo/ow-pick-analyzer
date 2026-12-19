// Sign-in with Supabase (email magic link). The Supabase library (vendor/supabase.js, MIT) is only
// downloaded when sign-in is configured in config.js.
// Dev mode is for accounts whose app_metadata.role is "dev". Only the Supabase dashboard or SQL can set
// app_metadata, so users can't give it to themselves. This only hides UI in the browser: dev mode shows
// extra engine details, nothing secret.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js?v=22";

export const authConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
let clientPromise = null;

function loadLibrary() {
  if (window.supabase?.createClient) return Promise.resolve(window.supabase);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "vendor/supabase.js?v=22";
    s.onload = () => (window.supabase?.createClient ? resolve(window.supabase) : reject(new Error("Supabase didn't load")));
    s.onerror = () => reject(new Error("Couldn't download the sign-in library"));
    document.head.append(s);
  });
}
export function getClient() {
  if (!authConfigured) return Promise.resolve(null);
  return (clientPromise ??= loadLibrary().then((lib) => lib.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })));
}
export const isDevUser = (session) => session?.user?.app_metadata?.role === "dev";

/** Calls onChange(session) now and on every sign-in or sign-out. */
export async function watchSession(onChange) {
  const sb = await getClient();
  if (!sb) return onChange(null);
  const { data } = await sb.auth.getSession();
  onChange(data?.session ?? null);
  sb.auth.onAuthStateChange((_event, session) => onChange(session ?? null));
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
