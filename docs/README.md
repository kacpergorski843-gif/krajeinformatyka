# Indeks dokumentacji

Ten katalog jest przewodnikiem po projekcie. Zacznij od [AI Developer Guide](AI_DEVELOPER_GUIDE.md), jeśli jesteś nowym agentem lub programistą.

## Start

- [Przewodnik dla agentów AI](AI_DEVELOPER_GUIDE.md) — architektura, zasady bezpieczeństwa, standard kodu i workflow.
- [Architektura](architecture.md) — przepływ danych, procesy w tle, granice modułów.
- [Instrukcje nadrzędne](../AGENTS.md) — krótkie reguły obowiązujące w całym repozytorium.

## Baza danych i backend

- [Mapa Supabase](supabase/README.md) — moduły domenowe, tabele, status dokumentacji i uwagi.
- [Słownik bazy danych](DATABASE_DICTIONARY.md) — encje i kolumny.
- [Katalog funkcji SQL](SUPABASE_FUNCTION_CATALOG.md) — RPC i funkcje.
- [Relacje i polityki](SUPABASE_RELATIONSHIPS_AND_POLICIES.md) — klucze obce i RLS.
- [Audyt dokumentacji Supabase](SUPABASE_DOCUMENTATION_AUDIT.md) — zakres i ograniczenia inwentaryzacji.
- [Pełna referencja Supabase](SUPABASE_COMPLETE_REFERENCE.md) — szczegółowy materiał referencyjny.
- [Procedura migracji](SUPABASE_MIGRATIONS_MANUAL.md) — zasady pracy z migracjami.

## Dokumentacja modułów Supabase

| Moduł | Dokument |
|---|---|
| Aktywność graczy | [activity.md](supabase/modules/activity.md) |
| Administracja | [administration.md](supabase/modules/administration.md) |
| Państwa | [countries.md](supabase/modules/countries.md) |
| Ekonomia | [economy.md](supabase/modules/economy.md) |
| Wydarzenia | [events.md](supabase/modules/events.md) |
| Tożsamość i role | [identity.md](supabase/modules/identity.md) |
| Rynek | [market.md](supabase/modules/market.md) |
| Wojsko | [military.md](supabase/modules/military.md) |
| Sklep | [shop.md](supabase/modules/shop.md) |
| Terytorium | [territory.md](supabase/modules/territory.md) |

## Zasady utrzymania dokumentacji

- Dokumentacja opisuje stan faktycznie zweryfikowany; dodawaj datę/commit/środowisko, jeśli dane są migawką.
- Nie przedstawiaj historycznego audytu jako aktualnego stanu produkcji.
- Gdy zmieniasz API, tabele, RLS, cron lub procesy w tle, aktualizuj właściwy dokument modułu.
- Oznaczaj niezweryfikowane założenia i znane rozbieżności.
- Nie zapisuj sekretów, tokenów, danych użytkowników ani prywatnych rekordów.
- Komentarze w kodzie i SQL powinny wyjaśniać intencję, nie powtarzać składni.
