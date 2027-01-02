# Moduł `economy`

## Odpowiedzialność

`economy` jest jedynym logicznym właścicielem księgowania salda KR i podstawowych surowców państwa. Odpowiada za naliczanie ekonomii, rejestrację transakcji, premie ekonomiczne i bezpieczne obciążanie państw. Inne moduły (market, shop, agreements, military) inicjują operacje biznesowe, ale nie powinny implementować własnych, równoległych mechanizmów odejmowania/dodawania zasobów.

Dane salda i zasobów są fizycznie przechowywane w `public.countries`, której właścicielem encji jest `countries`. Oznacza to współdzielony rekord, ale nie współdzieloną odpowiedzialność za zapis.

## Tabele

### `public.transactions` — dziennik operacji

| Kolumna | Typ | NULL | Default |
|---|---|---:|---|
| `id` | uuid | nie | `gen_random_uuid()` |
| `country_id` | uuid | tak | — |
| `kind` | text | nie | — |
| `label` | text | nie | — |
| `amount_kr` | numeric | nie | `0` |
| `details` | jsonb | nie | `'{}'::jsonb` |
| `actor_id` | uuid | tak | — |
| `created_at` | timestamptz | nie | `now()` |

Ograniczenia i indeksy:
- PK `id`.
- FK `country_id → countries.id ON DELETE CASCADE`.
- Indeksy: `(country_id, created_at DESC)`, `(created_at DESC)`.
- Brak odczytanego CHECK ograniczającego słownik `kind` lub znak `amount_kr`; format i semantyka `details` są kontraktem aplikacyjnym/RPC, nie constraintem tabeli.

RLS:
- SELECT `tx readable`, role `authenticated`.
- `USING (is_admin(auth.uid()) OR country_id = my_country_id())`.
- Brak polityk INSERT/UPDATE/DELETE w katalogu. Zapis powinien pochodzić z kontrolowanych funkcji transakcyjnych, nie z bezpośredniego klienta.

Trigger:
- `winter_fest_daily_transfer_completed`: AFTER INSERT wywołuje `winter_fest_mark_daily_transfer()`. To zależność do `events`; sprawdza transakcje typu TRANSFER i może oznaczyć dzienną misję wydarzenia.

### `public.economy_bonuses`

| Kolumna | Typ | NULL | Default |
|---|---|---:|---|
| `id` | uuid | nie | `gen_random_uuid()` |
| `percent` | numeric | nie | — |
| `starts_at` | timestamptz | nie | `now()` |
| `ends_at` | timestamptz | nie | — |
| `created_by` | uuid | nie | — |
| `created_at` | timestamptz | nie | `now()` |
| `country_id` | uuid | tak | — |

Ograniczenia i indeksy:
- PK `id`.
- CHECK `ends_at > starts_at`.
- CHECK `percent > 0 AND percent <= 1000`.
- FK `country_id → countries.id ON DELETE CASCADE`.
- FK `created_by → auth.users.id`.
- Indeks `(country_id, starts_at, ends_at)`.

RLS:
- SELECT `economy_bonuses_public_read`, role `authenticated`, `USING (true)`.
- Nie ma polityk modyfikacji w katalogu. Zarządzanie premiami powinno być przez RPC administracyjne.

### `public.economy_runs`

| Kolumna | Typ | NULL | Default |
|---|---|---:|---|
| `id` | uuid | nie | `gen_random_uuid()` |
| `run_date` | date | nie | — |
| `ran_at` | timestamptz | nie | `now()` |
| `triggered_by` | uuid | tak | — |
| `summary` | jsonb | nie | `'{}'::jsonb` |
| `run_number` | smallint | nie | `1` |

Ograniczenia i indeksy:
- PK `id`.
- CHECK `run_number > 0`.
- UNIQUE indeks `(run_date, run_number)`, pozwala zapisać osobne numerowane przebiegi dla tej samej daty.
- Brak FK dla `triggered_by` w odczytanym katalogu.

RLS:
- SELECT `runs readable`, role `authenticated`, `USING (true)`.
- Brak polityk zapisu w katalogu; przebieg jest zapisywany przez funkcję serwerową.

## Funkcje i kontrakty

| Funkcja | Sygnatura | EXECUTE (odczyt ACL) | Znaczenie |
|---|---|---|---|
| `run_daily_economy` | `(p_run_date date) → jsonb` | postgres, authenticated, service_role | Uruchamia dzienny przebieg ekonomii |
| `reverse_last_daily_economy` | `() → jsonb` | postgres, authenticated, service_role | Funkcja odwracająca ostatni przebieg; ścieżka wysokiego ryzyka |
| `charge_country` | `(p_country_id uuid, p_item shop_items, p_qty integer) → void` | postgres, service_role | Wspólny mechanizm obciążenia państwa; nie jest bezpośrednio dostępny dla authenticated |
| `assert_can_manage` | `(p_country_id uuid) → void` | postgres, service_role | Guard tożsamości i prawa do zarządzania państwem |
| `gameplay_lock_active` | `() → boolean` | postgres, authenticated, service_role | Odczyt globalnej blokady rozgrywki |
| `gameplay_lock_blocks` | `() → boolean` | postgres, authenticated, service_role | Blokada z wyjątkiem MAIN_ADMIN |

### Potwierdzone zachowanie

- `run_daily_economy` jest `SECURITY DEFINER`; poprzedni audyt definicji potwierdził ograniczenie wywołania do postgres lub administratora, kontrolę daty w strefie Europe/Warsaw, blokadę advisory, limit przebiegu dziennego i sprawdzenie blokady rozgrywki. Cron uruchamia zadanie co 5 minut, ale warunek czasu i ograniczenie dzienne decydują o faktycznym wykonaniu.
- `charge_country` jest `SECURITY DEFINER`, ale ACL nie przyznaje EXECUTE roli authenticated. Funkcje zakupowe wywołują ją wewnętrznie. To preferowany wzorzec: wewnętrzny helper nie jest publicznym RPC.
- `assert_can_manage` sprawdza `auth.uid()`; administrator przechodzi, pozostali mogą zarządzać wyłącznie `my_country_id()`.
- `gameplay_lock_blocks` zwraca aktywną blokadę z wyłączeniem MAIN_ADMIN. Poprzedni odczyt konfiguracji produkcyjnej wskazał `app_maintenance_mode.enabled=true` i `gameplay_lock=true` (stan z migawki audytu). W takim stanie standardowe ścieżki ekonomii i zakupów powinny odmawiać wykonania.

## Przepływ dziennej ekonomii

```text
pg_cron (co 5 minut)
  -> run_daily_economy(run_date)
      -> walidacja roli / daty Europe-Warsaw
      -> advisory transaction lock
      -> gameplay_lock_blocks()
      -> wyliczenie przychodów / kosztów / produkcji
      -> aktualizacja sald i zasobów countries
      -> zapis transactions i economy_runs
```

Schemat jest mapą logiczną na podstawie odczytanej funkcji i konfiguracji cron; szczegółowe formuły, kolejność wszystkich aktualizacji i obsługa wyjątków wymagają dokumentacji pełnej definicji funkcji jako osobnego artefaktu.

## Zasady integralności

1. Aktualizacja salda/zasobów i wpis `transactions` muszą być w tej samej transakcji PostgreSQL.
2. Wszelkie obciążenia powinny blokować rekord państwa `FOR UPDATE` lub używać równoważnej atomowej aktualizacji.
3. Każda operacja wielokrotnego ponowienia powinna mieć klucz idempotencji lub unikalny klucz biznesowy.
4. Nie przyjmować kwoty, ceny ani stanu salda z frontendu jako zaufanego źródła. Serwer wylicza kwotę na podstawie danych katalogowych i stanu wiersza.
5. `transactions` to dziennik, nie samodzielny mechanizm autoryzacji. Odczyt RLS nie daje prawa do zapisu.
6. Rozróżniać czas UTC przechowywany w timestamptz od doby rozliczeniowej Europe/Warsaw.

## Ryzyka i zadania do dalszego audytu

- `reverse_last_daily_economy` ma EXECUTE dla authenticated; trzeba zweryfikować warunek administratora w definicji, audyt i możliwość cofania przebiegów produkcyjnych.
- `run_daily_economy` ma EXECUTE authenticated; potwierdzony guard admina ogranicza dostęp, ale należy sprawdzić pełny ACL i wszystkie ścieżki błędów.
- `transactions.country_id` jest nullable i ma ON DELETE CASCADE. Usunięcie państwa może usuwać historię księgową. Wymaga decyzji retencyjnej przed jakąkolwiek zmianą.
- `transactions.kind` i `details` nie mają w tabeli ścisłego schematu. Należy udokumentować słownik zdarzeń i walidować format w RPC/testach.
- `economy_runs.triggered_by` nie ma FK w odczycie; ocenić, czy brak relacji jest celowy dla zadań systemowych.
- `economy_bonuses_public_read` ujawnia wszystkie aktywne i przyszłe rekordy bonusów zalogowanym użytkownikom. Potwierdzić, czy to zamierzony poziom widoczności.
- `reverse_last_daily_economy` oraz mechanizm korekt wymagają testów odtworzenia i idempotencji.

## Zależności

- `countries`: fizyczny zapis salda i surowców.
- `shop`: katalog cen i zakupów używa helpera obciążającego.
- `market`: transakcje handlowe muszą księgować przez kontrolowane operacje ekonomiczne.
- `agreements`: cykliczne transfery wymagają atomowego rozliczenia obu stron.
- `military`: zakup jednostek i operacje zasobowe.
- `events`: trigger transakcji synchronizuje misję transferu; wydarzenie może mieć własne waluty i ledger.
- `administration`: premie, korekty i przebiegi administracyjne.

## Status weryfikacji

Kolumny, indeksy, constraints, RLS i triggery trzech tabel odczytano z katalogu produkcyjnego. Odczytano ACL dla wskazanych funkcji oraz pełne definicje wybranych helperów i zakupów. Pełny przegląd formuł ekonomii, wszystkich RPC zapisujących zasoby i testów transakcyjnych pozostaje do wykonania. Nie wykonano zapisów do bazy.
