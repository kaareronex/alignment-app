-- Make table/sequence privileges explicit, so the schema no longer depends on
-- the "Grant API access to new tables automatically" project-creation setting.
--
-- Security model: the anon and authenticated API roles hold NO privileges on
-- any table or sequence in public. Participants reach data only through the
-- two SECURITY DEFINER RPCs (get_project_public_state, get_leaders_for_project).
-- The app's server-side admin client uses service_role, which bypasses RLS but
-- NOT table privileges - so it needs explicit DML grants.
--
-- Function EXECUTE grants are deliberately NOT touched here: anon keeps
-- EXECUTE on the two RPCs (granted in earlier migrations) and nothing else.

-- 1. Remove everything the API roles may have received (including TRUNCATE,
--    REFERENCES, TRIGGER from Supabase's default privileges).
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- 2. Stop future tables/sequences created by postgres from being granted to
--    the API roles automatically.
alter default privileges for role postgres in schema public
  revoke all on tables    from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;

-- 3. service_role: explicit DML on every existing table (and sequence usage).
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- 4. ...and the same for future tables/sequences created by postgres.
alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to service_role;
