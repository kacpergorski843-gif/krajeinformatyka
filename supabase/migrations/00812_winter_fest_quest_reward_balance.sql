-- Balance all active Winter Fest quest rewards for the 7-day event.
-- Daily quest maximum across all 13 active quests: 520 snowflakes + 101 candy canes.
-- Permanent quests remain one-time rewards; inactive holiday knowledge stays inactive and unchanged.

update public.winter_fest_missions
set
  snowflakes_reward = case id
    when 'daily_alliance' then 50
    when 'daily_austria_map' then 35
    when 'daily_chat_greeting' then 25
    when 'daily_fortification' then 50
    when 'daily_fresh_air' then 25
    when 'daily_gift' then 50
    when 'daily_holiday_description' then 40
    when 'daily_regions' then 50
    when 'daily_shrimp' then 40
    when 'daily_snowman' then 50
    when 'daily_transfer' then 50
    when 'daily_wishes' then 30
    when 'daily_youtube_like' then 25
    when 'permanent_country_quiz' then 75
    when 'permanent_economic_cooperation' then 150
    when 'permanent_flag_contest' then 50
    else snowflakes_reward
  end,
  candy_reward = case id
    when 'daily_alliance' then 10
    when 'daily_austria_map' then 5
    when 'daily_chat_greeting' then 5
    when 'daily_fortification' then 10
    when 'daily_fresh_air' then 5
    when 'daily_gift' then 10
    when 'daily_holiday_description' then 8
    when 'daily_regions' then 10
    when 'daily_shrimp' then 8
    when 'daily_snowman' then 10
    when 'daily_transfer' then 10
    when 'daily_wishes' then 5
    when 'daily_youtube_like' then 5
    when 'permanent_country_quiz' then 10
    when 'permanent_economic_cooperation' then 20
    when 'permanent_flag_contest' then 5
    else candy_reward
  end
where id in (
  'daily_alliance','daily_austria_map','daily_chat_greeting','daily_fortification',
  'daily_fresh_air','daily_gift','daily_holiday_description','daily_regions',
  'daily_shrimp','daily_snowman','daily_transfer','daily_wishes','daily_youtube_like',
  'permanent_country_quiz','permanent_economic_cooperation','permanent_flag_contest'
);

do $$
declare
  v_daily_count integer;
  v_daily_snow integer;
  v_daily_candy integer;
  v_permanent_count integer;
begin
  select count(*), coalesce(sum(snowflakes_reward),0), coalesce(sum(candy_reward),0)
  into v_daily_count, v_daily_snow, v_daily_candy
  from public.winter_fest_missions
  where active and mission_type='daily';

  select count(*) into v_permanent_count
  from public.winter_fest_missions
  where active and mission_type='permanent';

  if v_daily_count <> 13 or v_daily_snow <> 520 or v_daily_candy <> 101 or v_permanent_count <> 3 then
    raise exception 'Quest economy validation failed: daily count %, snowflakes %, candy %, active permanent %',
      v_daily_count, v_daily_snow, v_daily_candy, v_permanent_count;
  end if;
end $$;
