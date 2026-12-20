-- Winter Fest: remove the Santa shot action; rockets remain for 3-building strikes.
update public.winter_fest_shop_items
set description = 'Atakuj rakietą dokładnie 3 budynki w jednym regionie przeciwnika. Odbudowa zniszczonych budynków jest zablokowana na 24 godziny. Limit zakupu: 2 dziennie.',
    updated_at = now()
where event_id = 'winter_fest_2026' and id = 'rocket';

do $$
declare
  v_def text;
  v_old_default text := 'v_action := coalesce(p_target->>''action'',''shoot_santa'');';
  v_new_default text := 'v_action := coalesce(p_target->>''action'','''');';
  v_new_def text;
begin
  select pg_get_functiondef('public.winter_fest_use_item(uuid,jsonb,text)'::regprocedure) into v_def;
  if position(v_old_default in v_def) = 0 then
    raise exception 'Nie znaleziono domyślnej akcji shoot_santa w winter_fest_use_item';
  end if;
  v_new_def := replace(v_def, v_old_default, v_new_default);
  v_new_def := regexp_replace(
    v_new_def,
    '    if v_action = ''shoot_santa'' then.*?    elsif v_action = ''strike_buildings'' then',
    '    if v_action = ''strike_buildings'' then',
    's'
  );
  if position('shoot_santa' in v_new_def) > 0 then
    raise exception 'Nie udało się usunąć całej obsługi shoot_santa';
  end if;
  execute v_new_def;
end;
$$;

notify pgrst, 'reload schema';
