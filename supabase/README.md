# Sign-in setup (Supabase)

Only needed if you run your own copy of Pickwise. The public site already has this done, and players never need it.

Sign-in is off until `config.js` has a Supabase project URL and key. To turn it on:

1. Create a free project at [supabase.com](https://supabase.com).
2. **Authentication > Sign In / Providers**: make sure **Email** is enabled (magic links are on by default).
3. **Authentication > URL Configuration**: set **Site URL** to your site's address and add it to **Redirect URLs**, plus `http://localhost:8000/` for local testing.
4. **Project Settings > API**: copy the **Project URL** and the **publishable** key (or legacy **anon public** key) into `config.js`. Both are meant to be public.
5. Run [`schema.sql`](schema.sql) once (**SQL Editor > New query > Run**). It creates the sync and daily-score tables and turns on Row Level Security, so each person can only read and write their own sync data and their own score row. Part 3 adds anonymous usage counts (a daily total per mode, nothing about the player); running the whole file again is safe.

The Supabase JS library (v2.120.1, MIT) is vendored in `vendor/` and only downloads once sign-in is configured.

## Dev tools (optional)

Accounts with the `dev` role get a **DEV** button (header and Daily tab) that opens **Daily answers**: every round of any day's daily, ranked with grades, reasons and why each pick beats the next. To give an account the role, sign in on the site once, then run [`dev-role.sql`](dev-role.sql) in the SQL Editor with that email, and sign out and back in.

`app_metadata` can only be changed with the service key or SQL, so users can't give themselves the role. It only unlocks extra views in the browser; there's no server data behind it.

On a local server you can open the dev tools without an account: `http://localhost:8000/?dev`.
