# Moduł `military`

## Odpowiedzialność

Moduł `military` zarządza stanem arsenału państwa, obroną przeciwlotniczą i operacjami rakietowymi. W podstawowym modelu część stanu wojskowego jest przechowywana bezpośrednio w `countries`, a nie w osobnej tabeli jednostek. Historia ataków jest przechowywana w `missile_strikes`. Specjalna Rakieta Renifera, jej zapasy i blokady odbudowy są elementami wydarzenia Winter Fest i należą do `events`.

## Dane

### Agregat `public.countries`

Następujące pola wojskowe znajdują się w tabeli krajów:

| Kolumna | Typ | Znaczenie |
|---|---|---|
| `missile_1` | numeric | Stan rakiet I |
| `missile_2` | numeric | Stan rakiet II |
| `missile_3` | numeric | Stan rakiet III |
| `aa_defense` | numeric | Zbiorczy stan OPL kraju |
| `indestructible_buildings` | boolean | Ochrona budynków przed zniszczeniem |

Pola te są częścią agregatu kraju. Nie wprowadzono osobnej tabeli `country_military` ani `missile_defenses` w produkcyjnym schemacie odczytanym podczas audytu.

### `public.missile_strikes`

| Kolumna | Typ | NULL | Default |
|---|---|---:|---|
| `id` | uuid | nie | `gen_random_uuid()` |
| `attacker_country_id` | uuid | tak | — |
| `defender_country_id` | uuid | tak | — |
| `region_id` | uuid | tak | — |
| `region_name` | text | nie | `''` |
| `missile_code` | text | nie | — |
| `result` | text | nie | — |
| `aa_defense` | numeric | nie | `0` |
| `destroyed` | jsonb | nie | `[]` |
| `actor_id` | uuid | tak | — |
| `created_at` | timestamptz | nie | `now()` |
| `region_aa` | numeric | tak | — |
| `required_aa` | numeric | tak | — |
| `salvo_index` | integer | tak | — |

Constraints i indeksy:
- PK `id`.
- FK `attacker_country_id → countries.id ON DELETE SET NULL`.
- FK `defender_country_id → countries.id ON DELETE SET NULL`.
- Indeksy po atakującym, broniącym i czasie.
- Brak FK `region_id` w odczytanej definicji — nazwa regionu jest dodatkowo utrwalana jako snapshot tekstowy.
- Brak CHECK dla słownika `missile_code`, `result`, wartości OPL i kształtu JSONB `destroyed`.

RLS:
- SELECT `strikes readable`, rola `authenticated`, `USING (true)`.
- Brak bezpośrednich polityk zapisu w katalogu. Historia jest tworzona przez RPC.

## RPC i zachowanie

### `launch_missile(p_country_id, p_missile_code, p_region_id, p_slot_ids, p_mode)`

- `SECURITY DEFINER`; EXECUTE przyznane postgres, authenticated i service_role.
- Sprawdza blokadę rozgrywki, kod rakiety z zestawu `missile_1/2/3` i uprawnienie do zarządzania krajem przez `assert_can_manage`.
- Blokuje region oraz rekordy atakującego i obrońcy; kolejność blokowania krajów jest deterministyczna według ID, co ogranicza ryzyko deadlocków.
- Sprawdza zapas rakiety.
- Dla rakiety I/II wymaga wskazania dozwolonej liczby slotów; dla rakiety III wybiera grupę fabryk albo kopalń według trybu.
- OPL regionu porównuje z wymaganym poziomem: 1 dla rakiety I, 2 dla II, 10 dla III.
- Przy przechwyceniu zmniejsza OPL regionu i agregat OPL kraju obrońcy.
- Przy trafieniu usuwa wybrane sloty, o ile kraj obrońcy nie ma `indestructible_buildings`.
- Zapisuje historię w `missile_strikes` i wpisy księgowe typu STRIKE/DEFENSE w `transactions`.
- Aktywna ochrona Winter Fest może anulować atak przed zużyciem rakiety; wynik jest rejestrowany, a RPC zwraca `missile_consumed=false`.

### `purchase_unit(p_country_id,p_item_code,p_qty)`

Funkcja należy do kontraktu zakupowego sklepu i korzysta z katalogu `shop_items` oraz helpera ekonomii `charge_country`. Właścicielem domenowym stanu jednostek jest `military`, natomiast zakup i katalog są współdzielonym procesem `shop`. Pełna definicja tej funkcji pozostaje do osobnego przeglądu.

### Winter Fest — Rakieta Renifera

`launch_reindeer_rocket` jest funkcją wydarzenia, nie podstawowego arsenału. Wymaga dostępu do Winter Fest, uprawnień do kraju i dokładnie trzech różnych slotów w jednym regionie. Korzysta z `winter_fest_country_rockets`, `winter_fest_rocket_locks` i `winter_fest_audit_log`. Nakłada blokadę odbudowy slotów na 24 godziny. Ochrona fortem śnieżnym może anulować atak bez zużycia rakiety.

## Zależności

- `countries`: arsenał, OPL i flagi ochronne są polami agregatu kraju.
- `territory`: cel ataku to region, a zniszczenia dotyczą `region_slots`.
- `shop`: zakup jednostek i amunicji/obrony korzysta z katalogu produktów.
- `economy`: zakup obciąża saldo i surowce; historia ataku zapisuje transakcje.
- `events`: efekty fortu, Rakieta Renifera i blokady odbudowy.
- `administration`: konfiguracja ochrony i narzędzia administracyjne.

## Bezpieczeństwo i ryzyka

1. `missile_strikes` jest czytelne dla każdego authenticated. Historia może ujawniać aktywność militarną i wyniki; potwierdzić, czy to zamierzona widoczność.
2. Brak FK `region_id` oznacza, że historia może wskazywać usunięty region. Snapshot `region_name` zachowuje kontekst, ale nie zapewnia referential integrity.
3. `missile_code`, `result` i `destroyed` nie mają ograniczeń schematowych. Słownik zdarzeń powinien być centralny i walidowany w RPC/testach.
4. OPL jest utrzymywana jednocześnie na poziomie regionu i kraju; trigger synchronizujący musi być testowany przy przejęciach i usuwaniu regionów.
5. Funkcja `launch_missile` ma wiele skutków ubocznych w jednej transakcji. Testy muszą objąć równoległe ataki, równoczesne zakupy/zmiany OPL, rollback i ochronę fortem.
6. EXECUTE dla authenticated jest bezpieczne tylko przy poprawnym `assert_can_manage` i walidacji wszystkich identyfikatorów; należy przejrzeć każdą ścieżkę i testować ID innego kraju.
7. Flaga `indestructible_buildings` oraz OPL agregatowa są polami `countries`; zmiany przez inne RPC muszą zachować spójność z modułem territory.

## Status weryfikacji

Kolumny wojskowe w `countries`, struktura i polityka `missile_strikes`, ACL oraz pełna definicja `launch_missile` i `launch_reindeer_rocket` zostały odczytane. Nie wykonano ataku, zakupów ani zmian w bazie. Pełny audyt wszystkich zakupów wojskowych i testy współbieżności pozostają do wykonania.
