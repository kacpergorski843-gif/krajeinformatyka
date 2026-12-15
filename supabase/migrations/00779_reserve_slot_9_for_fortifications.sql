-- Reserve slot 9 in every region exclusively for fortifications.
-- The two test regions had uranium workshops in slot 9; remove only those rows.
delete from public.region_slots s
using public.regions r, public.countries c
where s.region_id = r.id
  and r.country_id = c.id
  and c.name in ('Testy v1', 'Testy v2')
  and r.name = 'Region 1'
  and s.slot_index = 9
  and s.building::text = 'mine_uranium';

create or replace function public.enforce_reserved_fortification_slot()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.slot_index = 9 and new.building::text not in ('fort_1', 'fort_2', 'fort_3') then
    raise exception 'Slot 9 jest zarezerwowany wyłącznie na fortyfikacje';
  end if;
  if new.building::text in ('fort_1', 'fort_2', 'fort_3') and new.slot_index <> 9 then
    raise exception 'Fortyfikacje można budować wyłącznie w slocie 9';
  end if;
  return new;
end;
$$;

drop trigger if exists region_slots_reserved_fortification_slot on public.region_slots;
create trigger region_slots_reserved_fortification_slot
before insert or update of slot_index, building on public.region_slots
for each row execute function public.enforce_reserved_fortification_slot();
