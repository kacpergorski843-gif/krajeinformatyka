update public.winter_fest_missions
set verification='automatic',
    description=case id
      when 'daily_regions' then 'Nazwij wszystkie regiony swojego państwa. Aplikacja sprawdzi kompletność nazw.'
      when 'daily_fresh_air' then 'Misja zalicza się automatycznie każdego dnia.'
      when 'daily_transfer' then 'Przekaż KR lub surowce innemu państwu. Aplikacja zweryfikuje operację.'
      when 'daily_fortification' then 'Wybuduj fortyfikację w regionie swojego państwa. Aplikacja sprawdzi budowę.'
      else description end
where id in ('daily_regions','daily_fresh_air','daily_transfer','daily_fortification');