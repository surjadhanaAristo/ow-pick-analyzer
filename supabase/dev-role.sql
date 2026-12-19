-- Gives one account the "dev" role (Daily answers page). Replace the email, run once in Supabase's SQL Editor,
-- then sign out and back in on the site.
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "dev"}'::jsonb
where email = 'DEV_EMAIL_HERE';
