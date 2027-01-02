# Moduł `territory`

## Odpowiedzialność

Moduł `territory` zarządza regionami, ich nazwami, strukturą slotów budowlanych, obroną przeciwlotniczą regionu oraz historią zmian kontroli/okupacji. Region ma trwałą tożsamość (`regions.id`), pierwotnego właściciela i aktualnego kontrolera. Budynki są przypisane do slotów regionu, a nie bezpośrednio do kraju.

## Model danych

### `public.regions`

| Kolumna | Typ | NULL | Default |
|---|---|---:|---|
| `id` | uuid | nie | `gen_random_uuid()` |
| `country_id` | uuid | nie | — |
| `name` | text | nie | — |
| `created_at` | timestamptz | nie | `now()` |
| `aa_defense` | numeric | nie | `0` |
| `owner_country_id` | uuid | tak | — |

Constraints i indeksy:
- PK `id`.
- UNIQUE `(country_id, name)`.
- CHECK `aa_defense >= 0`.
- CHECK `aa_defense = trunc(aa_defense)` oznaczony `NOT VALID` — nie zakładać, że historyczne rekordy spełniają warunek.
- FK `country_id → countries.id ON DELETE CASCADE`.
- FK `owner_country_id → countries.id ON DELETE CASCADE`.
- Indeks `owner_country_id`.

Semantyka:
- `country_id` to aktualny kontroler regionu i punkt odniesienia dla bieżącego zarządzania/produkcji.
- `owner_country_id` przechowuje właściciela prawnego; NULL w starszym rekordzie oznacza, że należy użyć `country_id` jako wartości domyślnej.
- Region nie powinien być kopiowany przy okupacji — zachowuje ID i infrastrukturę.

RLS:
- SELECT `regions readable`, rola `authenticated`.
- Widoczność opiera się o kraj aktualnego kontrolera; regiony krajów testowych `Testy v1/v2` są ukrywane przed użytkownikami innymi niż MAIN_ADMIN.
- Brak bezpośrednich polityk zapisu w odczytanym katalogu. Zapis realizują RPC.

Triggery:
- `regions_sync_country_aa`: AFTER INSERT/UPDATE/DELETE → `tg_sync_country_aa()`; synchronizuje obronę OPL regionów z agregatem `countries.aa_defense`.
- `winter_fest_region_title_owner_sync`: AFTER UPDATE OF `country_id` → synchronizacja właściciela tytułu regionu w Winter Fest.
- `winter_fest_regions_named`: AFTER UPDATE OF `name` → sprawdzenie warunku nazwania wszystkich regionów dla wydarzenia.

### `public.region_slots`

| Kolumna | Typ | NULL | Default |
|---|---|---:|---|
| `id` | uuid | nie | `gen_random_uuid()` |
| `region_id` | uuid | nie | — |
| `slot_index` | smallint | nie | — |
| `building` | `building_type` | nie | — |
| `created_at` | timestamptz | nie | `now()` |
| `built_at` | timestamptz | nie | `now()` |
| `built_by` | uuid | tak | `auth.uid()` |

Constraints i indeksy:
- PK `id`.
- UNIQUE `(region_id, slot_index)`.
- CHECK `slot_index BETWEEN 1 AND 9`.
- FK `region_id → regions.id ON DELETE CASCADE`.
- FK `built_by → auth.users.id ON DELETE SET NULL`.

RLS:
- SELECT `slots readable`, rola `authenticated`.
- Dostęp jest filtrowany przez region i kraj kontrolera; regiony państw testowych są widoczne wyłącznie MAIN_ADMIN.
- Brak polityk bezpośredniego INSERT/UPDATE/DELETE.

### `public.region_occupations`

| Kolumna | Typ | NULL | Default |
|---|---|---:|---|
| `id` | uuid | nie | `gen_random_uuid()` |
| `region_id` | uuid | nie | — |
| `previous_country_id` | uuid | nie | — |
| `current_country_id` | uuid | nie | — |
| `occupied_at` | timestamptz | nie | `now()` |
| `actor_id` | uuid | nie | — |
| `event_type` | text | nie | `'OCCUPATION'` |

Constraints i indeksy:
- PK `id`.
- CHECK `event_type IN ('OCCUPATION','REVERT')`.
- FK `region_id → regions.id ON DELETE CASCADE`.
- FK `previous_country_id`, `current_country_id` → `countries.id`.
- FK `actor_id → auth.users.id`.
- Indeksy do historii według regionu, daty i poprzedniego/aktualnego kraju; częściowy indeks aktywnych zdarzeń `OCCUPATION`.

RLS:
- SELECT `region_occupations_authenticated_read`, role `authenticated`, `USING (true)`.
- Brak polityk zapisu dla klienta.

## RPC i kontrakty

| Funkcja | EXECUTE | Zastosowanie |
|---|---|---|
| `rename_region(uuid,text)` | authenticated | Zmiana nazwy regionu przez admina lub użytkownika przypisanego do aktualnego kraju |
| `admin_create_region(uuid,text)` | authenticated | Administracyjne utworzenie regionu |
| `admin_delete_region(uuid)` | authenticated | Administracyjne usunięcie regionu |
| `admin_occupy_region(uuid,uuid)` | authenticated | Zmiana kontrolera z zachowaniem właściciela |
| `admin_revert_region_occupation(uuid)` | authenticated | Przywrócenie właściciela prawnego |
| `admin_set_region_aa(uuid,numeric)` | authenticated | Administracyjna zmiana OPL regionu |

Wszystkie powyższe funkcje są `SECURITY DEFINER`; ACL obejmuje również postgres i service_role. Nie oznacza to automatycznie, że każde wywołanie authenticated jest dostępne bez warunków — definicje zawierają kontrole ról/państwa. Każda zmiana administracyjna sprawdza blokadę rozgrywki.

### Okupacja

`admin_occupy_region`:
1. Wymaga roli ADMIN lub MAIN_ADMIN.
2. Blokuje rekord regionu `FOR UPDATE`.
3. Sprawdza istnienie państwa przejmującego i odrzuca przejęcie przez aktualnego kontrolera.
4. Zachowuje dotychczasowego właściciela prawnego, zmienia `country_id` na nowego kontrolera.
5. Dopisuje zdarzenie `OCCUPATION` i rekord `admin_actions`.
6. Zwraca ID regionu, właściciela i kontrolera.

`admin_revert_region_occupation`:
1. Wymaga ADMIN/MAIN_ADMIN i blokuje region `FOR UPDATE`.
2. Ustala właściciela jako `coalesce(owner_country_id,country_id)`.
3. Weryfikuje, czy ostatnie zdarzenie to okupacja bieżącego kontrolera.
4. Przywraca `country_id` do właściciela i dopisuje zdarzenie `REVERT`.
5. Rejestruje akcję administracyjną.

### Zmiana nazwy

`rename_region` wymaga zalogowanego użytkownika, przycina białe znaki, wymaga długości 2–60 znaków, blokuje wiersz regionu i sprawdza, czy użytkownik jest administratorem lub należy do kraju będącego aktualnym kontrolerem.

## Zależności

- `countries`: region ma kontrolera i właściciela będących krajami.
- `shop`: budynki katalogowe są instalowane w `region_slots`.
- `military`: OPL i cele ataków są związane z regionem/slotami.
- `economy`: produkcja i przychód muszą podążać za aktualnym kontrolerem zgodnie z kontraktem okupacji.
- `events`: Winter Fest synchronizuje tytuły i może blokować sloty po ataku specjalną rakietą.
- `administration`: RPC administracyjne, dziennik `admin_actions`.

## Ryzyka i zadania

- FK `owner_country_id ON DELETE CASCADE` może usuwać region przy usunięciu właściciela prawnego, nawet jeśli inny kraj jest aktualnym kontrolerem. Wymaga świadomej polityki usuwania krajów.
- `country_id` i `owner_country_id` są dwoma znaczeniowo różnymi polami; kod frontendowy i RPC nie mogą ich traktować zamiennie.
- CHECK całkowitości OPL jest `NOT VALID`; zweryfikować istniejące rekordy przed walidacją constraintu.
- Synchronizacja `countries.aa_defense` triggerem wymaga testów insert/update/delete i równoległych zmian.
- Brak unikalnego indeksu gwarantującego pojedynczą aktywną okupację na region; funkcje walidują najnowsze zdarzenie, ale warto dodać testy spójności historii.
- Odczyt historii okupacji jest publiczny dla authenticated; potwierdzić, czy pełna widoczność jest zamierzona.
- Usunięcie regionu kaskadowo usuwa sloty i historię okupacji; nie jest to operacja odwracalna.

## Status weryfikacji

Kolumny, indeksy, constraints, RLS i triggery trzech tabel odczytano z katalogu produkcyjnego. Odczytano pełne definicje RPC okupacji, zmiany nazwy, zarządzania regionem i OPL. Nie zmieniano bazy.
