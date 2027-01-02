# Supabase — mapa modułów i zasobów

> Stan dokumentacji: inwentaryzacja produkcyjnego projektu `okgmokxndszzsugqlypm`, PostgreSQL 17. Odczyt wykonany w trybie read-only. Punkt odniesienia kodu: commit `95ea7466ff6e1999513f06e98e9aa81f8cc1a1b2` (`main`). Dokumentacja opisuje stan odczytany; nie jest migracją ani deklaracją docelowego schematu fizycznego.

## Cel

Supabase jest wspólną warstwą danych i transakcji gry. Moduły są granicami odpowiedzialności w kodzie i dokumentacji. Na tym etapie **nie przenosimy tabel pomiędzy schematami PostgreSQL**, nie zmieniamy nazw obiektów i nie modyfikujemy RLS.

## Mapa domenowa

| Moduł | Obiekty `public` przypisane na poziomie domeny | Odpowiedzialność |
|---|---|---|
| `identity` | `profiles`, `user_roles`, `device_account_bindings`, `main_admin_test_sessions` | Profil gracza, tożsamość i role; testowa sesja administratora jest współdzielona operacyjnie z `administration` |
| `countries` | `countries`, `country_suggestions` | Państwa, podstawowe dane i zgłoszenia nowych państw |
| `economy` | `economy_bonuses`, `economy_runs`, `transactions`, `bilateral_agreements`, `bilateral_agreement_runs` | Rozliczenia, zasoby, saldo, premie i cykliczne umowy między państwami |
| `territory` | `regions`, `region_slots`, `region_occupations` | Regiony, sloty, zabudowa, kontrola terytorium |
| `military` | `missile_strikes` | Operacje rakietowe i ich zapis |
| `market` | `market_offers`, `market_negotiations`, `market_sales`, `market_audit_events` | Oferty, negocjacje, sprzedaż i audyt rynku |
| `shop` | `shop_items` | Katalog sklepu; wykonanie zakupu może delegować do ekonomii/wojska |
| `activity` | `player_activity` | Heartbeat zalogowanych graczy i sygnał ostatniej aktywności |
| `events` | wszystkie `winter_fest_*` | Stan wydarzenia, misje, quizy, nagrody, ekwipunek, tytuły i ranking |
| `administration` | `admin_actions`, `admin_content_pages`, `app_maintenance_mode`, `app_ui_settings`, `app_update_log` | Panel, treści, ustawienia, audyt i tryb konserwacji; korzysta z ról `identity` i sesji testowej `identity` |


To przypisanie jest wstępne. Funkcje, widoki i triggery mogą dotykać kilku modułów; właściciel tabeli nie oznacza wyłącznego prawa do jej odczytu.

## Warstwa techniczna

| Schemat | Zakres |
|---|---|
| `auth` | Tożsamość Supabase i sesje. Nie traktować tabel systemowych jako tabel domenowych aplikacji. |
| `storage` | Metadane plików i polityki dostępu do obiektów. |
| `realtime` | Infrastruktura subskrypcji i zmian. |
| `cron` | Harmonogram zadań PostgreSQL. |
| `vault` | Sekrety i ich bezpieczne przechowywanie. |
| `extensions` | Rozszerzenia, m.in. statystyki. |
| `supabase_migrations` | Historia migracji utrzymywana przez Supabase. |

## Zasady granic modułów

1. Każda tabela ma jednego logicznego właściciela.
2. Zmiana salda i zasobów należy do `economy`; moduł wywołujący (np. `market`) odpowiada za swój proces biznesowy, ale nie powinien implementować alternatywnego mechanizmu księgowania.
3. `identity` jest źródłem przypisania użytkownika i ról. Nie wolno ufać danym profilu edytowalnym przez użytkownika jako źródłu uprawnień.
4. `countries` jest właścicielem encji państwa; przypisanie państwa do gracza jest relacją z `identity`.
5. Funkcje `SECURITY DEFINER` są traktowane jako uprzywilejowane API. Dla każdej należy udokumentować właściciela, `search_path`, ACL/EXECUTE, walidację `auth.uid()`, kontrolę roli i zakres modyfikacji.
6. RLS opisujemy per operacja i per tabela. Samo `TO authenticated` nie jest autoryzacją do konkretnego wiersza.
7. Zmiany produkcyjnego schematu wyłącznie przez osobno sprawdzoną migrację; ta gałąź zawiera tylko dokumentację.

## Inwentarz odczytany z katalogów PostgreSQL

- 56 tabel bazowych w schemacie `public`; wszystkie mają RLS w bieżącym odczycie.
- 148 sygnatur funkcji w `public` (liczba obejmuje przeciążenia).
- 206 polityk RLS w `public`.
- 43 triggery użytkownika w `public`.
- 5 widoków w `public`; poprzedni odczyt potwierdził `security_invoker = true` dla wszystkich pięciu.
- 6 zainstalowanych rozszerzeń: `pg_cron`, `pg_stat_statements`, `pgcrypto`, `plpgsql`, `supabase_vault`, `uuid-ossp`.

Liczby są migawką odczytu, a nie stałymi projektu. Nie należy porównywać ich z lokalnymi plikami migracji bez uzgodnienia wersji.

## Status dokumentacji

| Obszar | Status |
|---|---|
| Mapa modułów i tabel | Przypisanie 56/56 tabel; mapowanie logiczne, bez zmian schematu fizycznego |
| `identity` | Szczegółowa dokumentacja tabel, RLS, relacji i wybranych funkcji — patrz [identity.md](modules/identity.md) |
| `countries` | Szczegółowa dokumentacja tabel, RLS, relacji i funkcji administracyjnych — patrz [countries.md](modules/countries.md) |
| `economy` | Szczegółowa dokumentacja tabel, RLS, transakcji, cron i helperów — patrz [economy.md](modules/economy.md) |
| `shop` | Szczegółowa dokumentacja katalogu, zakupów, audytu i zależności — patrz [shop.md](modules/shop.md) |
| `territory` | Szczegółowa dokumentacja regionów, slotów, okupacji, RLS i RPC — patrz [territory.md](modules/territory.md) |
| `military` | Szczegółowa dokumentacja arsenału, OPL, historii ataków i RPC — patrz [military.md](modules/military.md) |
| `market` | Szczegółowa dokumentacja ofert, negocjacji, sprzedaży, audytu, RLS, RPC i cron — patrz [market.md](modules/market.md) |
| `activity` | Szczegółowa dokumentacja heartbeatów, RLS, RPC i zależności ekonomicznych — patrz [activity.md](modules/activity.md) |
| `events` | Szczegółowa mapa Winter Fest: tabele, RLS, RPC, triggery, ledger i zależności — patrz [events.md](modules/events.md) |
| `administration` | Panel, role, uprzywilejowane RPC, audyt, konserwacja, eksport i bezpieczeństwo — patrz [administration.md](modules/administration.md) |
| Pozostałe moduły | Przypisanie tabel wykonane; pełne opisy obiektów do opracowania |
| Pełny katalog ACL funkcji | Do opracowania dla wszystkich 148 sygnatur |
| Storage/Auth/Cron/Realtime | Inwentarz techniczny do osobnego opisu |
| Migracje | Wymagają uzgodnienia lokalnego łańcucha z historią produkcyjną |

## Ograniczenia i uwagi

- Definicje i uprawnienia funkcji należy oceniać dla konkretnej sygnatury, nie tylko nazwy.
- Poprzedni audyt wykazał 145 funkcji `SECURITY DEFINER` spośród 148 sygnatur. To wymaga przeglądu EXECUTE i kodu każdej funkcji; samo `SECURITY DEFINER` nie dowodzi podatności.
- Dwie tabele `device_account_bindings` i `main_admin_test_sessions` nie miały polityk RLS w odczycie wcześniejszego audytu. RLS włączone bez polityk oznacza domyślną odmowę dostępu przez role objęte RLS, ale dostęp przez właściciela/role uprzywilejowane nadal wymaga osobnego sprawdzenia.
- Dokumentacja nie ujawnia wartości sekretów, danych użytkowników ani zawartości prywatnych rekordów.
