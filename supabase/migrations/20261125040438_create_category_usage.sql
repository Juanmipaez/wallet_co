-- Category usage for quick-add (SPEC §8.1): chips sorted by how often each
-- category was used recently, and the account each category was last used with.

-- security_invoker so the caller's RLS applies to categories and transactions.
-- "Recent" = the last 90 days by transaction date. current_date is the
-- database's (UTC) date: a few hours' difference from the user's timezone
-- doesn't matter for a ranking.
create view public.category_usage
with (security_invoker = true) as
select
  c.id as category_id,
  (count(t.id) filter (where t.date >= current_date - 90))::int as use_count,
  (
    select t2.account_id
    from public.transactions t2
    where t2.category_id = c.id
    order by t2.date desc, t2.created_at desc
    limit 1
  ) as last_account_id
from public.categories c
left join public.transactions t on t.category_id = c.id
group by c.id;

revoke all on table public.category_usage from anon, authenticated;
grant select on table public.category_usage to authenticated;
