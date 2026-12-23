do $block$
declare
  r record;
  d text;
  names text[] := array[
    'admin_adjust_country','admin_assign_country','admin_create_bilateral_agreement','admin_create_bilateral_agreement_v2',
    'admin_cancel_bilateral_agreement','admin_create_country','admin_create_country_for_user','admin_create_region',
    'admin_delete_country','admin_delete_region','admin_grant_building','admin_occupy_region','admin_revert_region_occupation',
    'admin_set_country_flag','admin_set_region_aa','admin_start_income_bonus','admin_remove_income_bonus',
    'admin_toggle_shop_item','admin_upsert_shop_item','admin_review_country_suggestion'
  ];
begin
  for r in
    select p.oid
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    join pg_language l on l.oid = p.prolang
    where n.nspname = 'public'
      and p.proname = any(names)
      and l.lanname = 'plpgsql'
  loop
    d := pg_get_functiondef(r.oid);
    if position('public.gameplay_lock_blocks()' in d) = 0 then
      d := regexp_replace(
        d,
        E'\\mbegin\\M',
        E'begin\n  if public.gameplay_lock_blocks() then\n    raise exception ''Rozgrywka jest tymczasowo zablokowana na czas Winter Fest'';\n  end if;\n',
        'i'
      );
      execute d;
    end if;
  end loop;
end;
$block$;
