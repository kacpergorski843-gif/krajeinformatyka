# Moduł `countries`

## Odpowiedzialność

Moduł jest właścicielem encji państwa, jego podstawowych danych oraz procesu zgłaszania nowych państw. Państwo jest centralnym agregatem gry: przechowuje zasoby i saldo, do którego odwołują się ekonomia, rynek, wojsko, terytorium i umowy.

Moduł nie powinien samodzielnie implementować księgowania, zakupów ani operacji wojskowych. Jest właścicielem rekordu `countries` i jego cyklu życia.

## Tabele

### `public.countries`

| Kolumna | Typ | NULL | Domyślna wartość / uwagi |
|---|---|---:|---|
| `id` | uuid | nie | PK; `gen_random_uuid()` |
| `name` | text | nie | Unikalna nazwa |
| `flag` | text | nie | `''` |
| `balance` | numeric | nie | `1500000000000` |
| `coal` | numeric | nie | `0` |
| `oil` | numeric | nie | `0` |
| `copper` | numeric | nie | `0` |
| `iron` | numeric | nie | `0` |
| `uranium` | numeric | nie | `0` |
| `aa_defense` | numeric | nie | `0` |
| `missile_1` | numeric | nie | `0` |
| `missile_2` | numeric | nie | `0` |
| `missile_3` | numeric | nie | `0` |
| `soldier_packs` | numeric | nie | `0` |
| `tank_packs` | numeric | nie | `0` |
| `created_at` | timestamptz | nie | `now()` |
| `indestructible_buildings` | boolean | nie | `false` |

Indeksy/ograniczenia:
- PK `countries_pkey(id)`.
- UNIQUE `countries_name_key(name)` oraz constraint `UNIQUE(name)` — unikalność nazwy.
- CHECK: `aa_defense`, `missile_1/2/3`, `soldier_packs`, `tank_packs` nie mogą być ujemne.
- CHECK NOT VALID: powyższe jednostkowe zasoby muszą być liczbami całkowitymi. Ponieważ constraint jest oznaczony NOT VALID, nie należy zakładać, że wszystkie istniejące rekordy zostały nim zweryfikowane; nowe/zmieniane wiersze podlegają kontroli.

RLS:
- SELECT `countries readable`, role `authenticated`.
- Warunek: nazwy różne od `Testy v1` i `Testy v2` albo użytkownik ma rolę `MAIN_ADMIN` przez `has_role(auth.uid(), 'MAIN_ADMIN')`.
- Brak polityk INSERT/UPDATE/DELETE w odczycie. Zmiany administracyjne realizowane są przez kontrolowane funkcje.

Triggery:
- `trg_create_initial_country_region`: AFTER INSERT; `create_initial_country_region()`. Zależność do modułu `territory`.
- `winter_fest_country_flag_mission`: AFTER INSERT OR UPDATE OF `flag`; `winter_fest_sync_flag_mission()`. Zależność do `events`.

Uwagi domenowe:
- `countries` zawiera zarówno saldo/zasoby, jak i część liczników jednostek wojskowych. To historycznie wspólny rekord agregatu. Docelowo właścicielstwo operacji powinno być podzielone logicznie: ekonomia kontroluje zasoby pieniężne/surowcowe, wojsko kontroluje stan jednostek, a moduł countries kontroluje tożsamość i podstawowe atrybuty państwa.
- Nie rozdzielać tych kolumn fizycznie bez osobnej analizy transakcji, RPC, widoków i frontendowych odczytów.
- Testowe państwa są ukryte zwykłym SELECT RLS, ale wyjątek MAIN_ADMIN jest częścią polityki.

### `public.country_suggestions`

| Kolumna | Typ | NULL | Domyślna wartość / uwagi |
|---|---|---:|---|
| `id` | uuid | nie | PK; `gen_random_uuid()` |
| `user_id` | uuid | nie | FK `profiles(id)`, `ON DELETE CASCADE` |
| `name` | text | nie | Proponowana nazwa |
| `note` | text | nie | `''` |
| `status` | text | nie | `'PENDING'` |
| `country_id` | uuid | tak | FK `countries(id)`, `ON DELETE SET NULL` |
| `reviewed_by` | uuid | tak | UUID recenzenta; brak FK w odczytanej definicji |
| `reviewed_at` | timestamptz | tak | — |
| `created_at` | timestamptz | nie | `now()` |

Ograniczenia/indeksy:
- PK `country_suggestions_pkey(id)`.
- CHECK statusu: tylko `PENDING`, `ACCEPTED`, `REJECTED`.
- Częściowy UNIQUE `country_suggestions_one_pending(user_id) WHERE status = 'PENDING'`: jeden oczekujący wniosek na użytkownika.
- FK `user_id → profiles.id ON DELETE CASCADE`.
- FK `country_id → countries.id ON DELETE SET NULL`.

RLS:
- SELECT `suggestions own or admin`, role `authenticated`: `user_id = auth.uid() OR is_admin(auth.uid())`.
- Brak polityk INSERT/UPDATE/DELETE w odczycie. Zgłoszenie, anulowanie i rozpatrzenie powinny odbywać się przez RPC.

## Funkcje powiązane

| Funkcja | Sygnatura / wynik | Odpowiedzialność |
|---|---|---|
| `admin_create_country` | `(p_name text, p_flag text DEFAULT '') → uuid` | Tworzy państwo, nadaje startowe fabryki, zapisuje `admin_actions`; wymaga administratora i respektuje blokadę rozgrywki |
| `admin_create_country_for_user` | `(p_user_id uuid, p_name text, p_flag text DEFAULT '') → uuid` | Tworzy państwo dla gracza bez państwa, przypisuje je do profilu, nadaje startowe fabryki i zapisuje audyt |
| `admin_assign_country` | `(p_user_id uuid, p_country_id uuid) → jsonb` | Przypisuje istniejące państwo użytkownikowi; wymaga administratora i zapisuje audyt |
| `admin_delete_country` | `(p_country_id uuid) → jsonb` | Usuwa państwo i powiązane dane wskazane w definicji; operacja destrukcyjna i uprzywilejowana |
| `suggest_country` | sygnatura do dalszego potwierdzenia | Zgłoszenie nowego państwa |
| `cancel_country_suggestion` | `(p_id uuid) → void` | Usuwa własne zgłoszenie o statusie PENDING |
| `admin_review_country_suggestion` | sygnatura do dalszego potwierdzenia | Akceptacja/odrzucenie zgłoszenia |
| `grant_starter_factories` | `(uuid) → ...` | Przydziela startową infrastrukturę; zależność do `territory` |
| `create_initial_country_region` | trigger | Tworzy początkowy region po INSERT państwa |

### Potwierdzone szczegóły funkcji

- `admin_create_country`: sprawdza `gameplay_lock_blocks()`, następnie `is_admin(auth.uid())`; wstawia państwo, uruchamia `grant_starter_factories`, zapisuje `CREATE_COUNTRY` do `admin_actions` i zwraca UUID.
- `admin_create_country_for_user`: dodatkowo sprawdza niepusty `p_user_id`, istnienie profilu, brak już przypisanego państwa i niepustą nazwę. Tworzy państwo, nadaje startowe fabryki, ustawia `profiles.country_id` i zapisuje `CREATE_AND_ASSIGN_COUNTRY`.
- `admin_assign_country`: sprawdza blokadę rozgrywki i `is_admin(auth.uid())`, aktualizuje `profiles.country_id` i zapisuje `ASSIGN_COUNTRY`.
- `admin_delete_country`: sprawdza blokadę i administratora; przed usunięciem zapisuje audyt, usuwa sloty/regiony, transakcje i uderzenia rakietowe powiązane z państwem, czyści referencje w `admin_actions` i `profiles`, a następnie usuwa rekord państwa. Przed zmianą tej funkcji trzeba przeanalizować wszystkie pozostałe FK i zależności — opisane operacje nie stanowią dowodu, że usuwanie obejmuje każdy moduł.

Wszystkie powyższe funkcje administracyjne odczytane w katalogu były `SECURITY DEFINER` i miały `SET search_path TO 'public'`. Konieczny jest osobny przegląd EXECUTE ACL, właściciela funkcji, pełnych zależności i uprawnień.

## Relacje

```text
countries.id
  ├── profiles.country_id
  ├── main_admin_test_sessions.original_country_id
  ├── main_admin_test_sessions.active_test_country_id
  ├── country_suggestions.country_id
  ├── regions.country_id
  ├── transactions.country_id
  └── inne tabele domenowe (market, military, events, agreements)

country_suggestions.user_id -> profiles.id
countries INSERT -> create_initial_country_region() -> territory
countries.flag change -> winter_fest_sync_flag_mission() -> events
```

Lista relacji powyżej jest przykładową mapą zależności znanych z odczytu; pełny wykaz FK do wszystkich modułów będzie prowadzony w centralnym katalogu relacji.

## Bezpieczeństwo i ryzyka

1. `countries` przechowuje wartości o wysokiej wartości biznesowej (saldo, surowce, zasoby wojskowe). Nie przyznawać klientowi bezpośredniego UPDATE tylko na podstawie tego, że użytkownik ma przypisane państwo.
2. Funkcje administracyjne muszą weryfikować `auth.uid()` i rolę wewnątrz funkcji, a nie polegać na ukryciu przycisku w UI.
3. Zweryfikować pełne ACL/EXECUTE funkcji administracyjnych i czy istnieją inne przeciążenia.
4. `admin_delete_country` wymaga testu integracyjnego dla wszystkich FK i efektów ubocznych; obecna definicja jawnie czyści tylko część relacji.
5. Zweryfikować constraint integer oznaczony NOT VALID i ewentualne historyczne rekordy niezgodne z nim.
6. Sprawdzić, czy `reviewed_by` powinno mieć FK do `auth.users` lub `profiles`; nie dodawać go bez sprawdzenia historycznych danych i polityk.
7. Polityka `countries readable` ma wyjątek dla MAIN_ADMIN i ukrywa dwa państwa testowe. Utrzymać tę regułę również w widokach i RPC, które zwracają państwa.

## Zależności

- `identity`: profil wskazuje państwo; państwo może być przypisane do gracza.
- `territory`: tworzenie państwa uruchamia inicjalizację regionu i startowych fabryk.
- `economy`: saldo i zasoby są przechowywane na rekordzie państwa, ale księgowanie należy do modułu ekonomii.
- `military`: liczniki jednostek i rakiet są przechowywane na rekordzie państwa.
- `market` i `agreements`: procesy wymiany odnoszą się do państw.
- `events`: flaga państwa może wywołać synchronizację misji Winter Fest.
- `administration`: operacje tworzenia, przypisywania i usuwania państw są audytowane.

## Status weryfikacji

Kolumny, typy, nullability, domyślne wartości, indeksy, ograniczenia, polityki RLS i triggery zostały odczytane z produkcyjnego katalogu PostgreSQL. Pełne ACL funkcji, wszystkie przeciążenia, wszystkie relacje do pozostałych modułów oraz kompletne testy destrukcyjnego usuwania pozostają do dalszej weryfikacji. Nie wykonano żadnych zmian w bazie.
