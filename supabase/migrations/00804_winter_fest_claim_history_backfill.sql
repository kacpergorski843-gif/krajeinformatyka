-- Backfill existing reward claims that predate transactional logging.
-- The balance at claim time is reconstructed from the first subsequent transaction:
-- its balance_after minus its own amount equals the balance immediately before it.
-- This avoids fabricating a snapshot from the current wallet balance.

with missing_claims as (
  select c.*
  from public.winter_fest_claims c
  where not exists (
    select 1 from public.winter_fest_transactions t
    where t.user_id = c.user_id
      and t.reference_type = 'claim'
      and t.reference_id = c.id::text
  )
), reward_rows as (
  select c.id as claim_id, c.user_id, c.created_at, 'snowflakes'::text as currency,
         c.snowflakes::bigint as amount
  from missing_claims c where c.snowflakes > 0
  union all
  select c.id, c.user_id, c.created_at, 'candy_canes'::text, c.candy_canes::bigint
  from missing_claims c where c.candy_canes > 0
), reconstructed as (
  select r.*,
         (next_tx.balance_after - next_tx.amount)::bigint as reconstructed_balance,
         next_tx.id as source_transaction_id
  from reward_rows r
  join lateral (
    select t.id, t.amount, t.balance_after
    from public.winter_fest_transactions t
    where t.user_id = r.user_id
      and t.currency = r.currency
      and t.event_id = 'winter_fest_2026'
      and t.created_at > r.created_at
    order by t.created_at asc
    limit 1
  ) next_tx on true
)
insert into public.winter_fest_transactions(
  event_id, user_id, currency, amount, balance_after, transaction_type,
  reference_type, reference_id, idempotency_key, metadata, created_at
)
select 'winter_fest_2026', r.user_id, r.currency, r.amount, r.reconstructed_balance,
       case when c.claim_type = 'daily_login' then 'daily_login' else 'mission_reward' end,
       'claim', r.claim_id::text,
       'backfill:claim:' || r.claim_id::text || ':' || r.currency,
       jsonb_build_object('claim_id', r.claim_id, 'claim_type', c.claim_type,
                          'historical_backfill', true,
                          'balance_reconstructed_from_transaction', r.source_transaction_id),
       c.created_at
from reconstructed r
join public.winter_fest_claims c on c.id = r.claim_id
where r.reconstructed_balance >= 0
  and not exists (
    select 1 from public.winter_fest_transactions t
    where t.user_id = r.user_id and t.reference_type = 'claim'
      and t.reference_id = r.claim_id::text and t.currency = r.currency
  );

insert into public.winter_fest_audit_log(
  event_id, actor_id, target_user_id, action, entity_type, entity_id, details, created_at
)
select 'winter_fest_2026', c.user_id, c.user_id, 'claim_history_backfill',
       'claim', c.id::text,
       jsonb_build_object('claim_type', c.claim_type, 'claim_key', c.claim_key,
                          'snowflakes', c.snowflakes, 'candy_canes', c.candy_canes,
                          'historical_backfill', true),
       c.created_at
from public.winter_fest_claims c
where not exists (
  select 1 from public.winter_fest_audit_log a
  where a.entity_type = 'claim' and a.entity_id = c.id::text
    and a.action in ('daily_login_claim','mission_reward_claim','claim_history_backfill')
);
