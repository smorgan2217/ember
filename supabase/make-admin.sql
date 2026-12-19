-- Run once, after creating your own account in Supabase (Authentication > Users > Add user).
-- Replace the email and first name, then run in SQL Editor.
update public.profiles
set is_admin = true,
    first_name = 'YOUR FIRST NAME'
where email = lower('you@example.com');
