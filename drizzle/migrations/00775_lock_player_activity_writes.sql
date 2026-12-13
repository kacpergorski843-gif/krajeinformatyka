-- Only the SECURITY DEFINER heartbeat RPC may write player activity.
-- Direct table writes let a player forge a fresh last_seen_at timestamp and
-- bypass the server-owned activity check used by daily economy payouts.

drop policy if exists "Players can insert their own activity" on public.player_activity;
drop policy if exists "Players can update their own activity" on public.player_activity;

revoke all on table public.player_activity from public, anon, authenticated;
grant select on table public.player_activity to authenticated;

-- record_player_activity() remains the only authenticated write path. It stamps
-- statement_timestamp() itself and always uses auth.uid() as the row owner.
