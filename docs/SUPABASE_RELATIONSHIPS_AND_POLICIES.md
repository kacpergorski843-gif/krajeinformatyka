# Relacje operacyjne, widoki, triggery i RLS — Supabase

> Projekt: `okgmokxndszzsugqlypm`. Stan odczytany z katalogów PostgreSQL w ramach audytu read-only. Dokument opisuje konfigurację zastaną; nie jest instrukcją wdrożenia zmian.

## 1. Widoki publiczne

| Widok | Źródła i znaczenie potwierdzone definicją SQL |
|---|---|
| `country_stats` | `countries`, `regions`, `region_slots`, `shop_items`. Agreguje stan państwa, produkcję i utrzymanie zasobów, liczbę regionów, fortyfikacje, obronę AA oraz wartości rankingowe. |
| `world_country_stats` | Bazuje na `country_stats`; filtruje państwa testowe, dopuszczając je dla roli `MAIN_ADMIN`. |
| `public_ranking` | `countries`, `regions`, `region_slots`, `shop_items`. Wylicza przychód, wartość militarną, głosy wojenne i liczbę regionów; ukrywa państwa testowe poza `MAIN_ADMIN`. |
| `region_control_state` | `regions` i dwa odwołania do `countries`. Rozdziela państwo-właściciela regionu od państwa-kontrolera oraz wylicza `is_occupied`. |
| `market_price_history` | Projekcja pól `resource`, `created_at`, `unit_price`, `quantity`, `total_price` z `market_sales`. |

### Uwagi do widoków
- `country_stats` i `public_ranking` zawierają logikę wyliczania wartości ekonomicznych/wojskowych. Zmiana wzorów może zmienić rankingi i prezentację państw.
- `world_country_stats` ma dodatkowy filtr państw testowych. Nie należy traktować go jako zwykłego aliasu `country_stats`.
- Widoki nie mają komentarzy PostgreSQL. Powyższe opisy są pochodną definicji SQL, a nie formalnym kontraktem produktu.

## 2. Triggery — mapa tabela → zdarzenie → funkcja

Poniżej zebrano triggery aplikacyjne z `information_schema.triggers`. Wpisy dla tej samej tabeli i triggera mogą występować osobno dla INSERT/UPDATE/DELETE.

| Tabela | Trigger / zdarzenie | Funkcja i rola wynikająca z definicji/nazwy |
|---|---|---|
| `admin_actions` | AFTER INSERT — `capture_admin_action_in_update_log` | Dopisuje działania administracyjne do dziennika aktualizacji. |
| `countries` | AFTER INSERT — `trg_create_initial_country_region` | Tworzy początkowy region nowego państwa. |
| `countries`, `profiles` | AFTER INSERT/UPDATE — `winter_fest_*_flag_mission` | Synchronizuje postęp misji flagi Winter Fest. |
| `market_negotiations` | AFTER INSERT/UPDATE — `market_audit_negotiation_events` | Rejestruje zdarzenia negocjacji. |
| `market_offers` | AFTER INSERT/UPDATE — `market_audit_offer_events` | Rejestruje zdarzenia ofert. |
| `market_sales` | AFTER INSERT — `market_audit_sale_events` | Rejestruje zdarzenia sprzedaży. |
| `player_activity` | BEFORE INSERT/UPDATE — `stamp_player_activity_timestamp` | Ustawia/odświeża znacznik czasu aktywności. |
| `profiles` | BEFORE UPDATE — `guard_test_country_profile_assignment` | Chroni przypisania profili związane z krajem testowym. |
| `region_slots` | BEFORE DELETE — `protect_test_country_buildings` | Chroni budynki kraju testowego. |
| `region_slots` | BEFORE INSERT/UPDATE — `region_slots_reserved_fortification_slot` | Egzekwuje regułę zarezerwowanego slotu fortyfikacji. |
| `region_slots` | AFTER INSERT/UPDATE — `winter_fest_daily_fortification_completed` | Oznacza dzienny postęp fortyfikacji Winter Fest. |
| `region_slots` | BEFORE INSERT/UPDATE — `winter_fest_rocket_rebuild_guard` | Kontroluje odbudowę obiektów związanych z rakietami Winter Fest. |
| `region_slots` | BEFORE UPDATE/DELETE — `winter_fest_snow_fort_protection` | Chroni zimową fortyfikację. |
| `regions` | AFTER INSERT/UPDATE/DELETE — `regions_sync_country_aa` | Synchronizuje łączną obronę AA państwa po zmianie regionów. |
| `regions` | AFTER UPDATE — `winter_fest_region_title_owner_sync` | Synchronizuje właściciela tytułu regionu Winter Fest. |
| `regions` | AFTER UPDATE — `winter_fest_regions_named` | Sprawdza warunek nazwania regionów w Winter Fest. |
| `shop_items` | AFTER INSERT/UPDATE/DELETE — `capture_shop_item_change_in_update_log` | Rejestruje zmiany sklepu w dzienniku aktualizacji. |
| `transactions` | AFTER INSERT — `winter_fest_daily_transfer_completed` | Oznacza dzienny postęp transferu Winter Fest. |
| Tabele `winter_fest_*` | BEFORE INSERT/UPDATE/DELETE — `winter_fest_access_window` | Egzekwuje okno dostępu Winter Fest na tabelach eventowych. |
| `winter_fest_effects` | BEFORE INSERT — `winter_fest_elf_country_limit` | Egzekwuje limit efektów/elfów przypisanych do państwa. |

**Ważne:** nazwy triggerów i funkcji wskazują ich rolę, ale warunki biznesowe należy odczytywać z pełnego kodu funkcji. Nie należy usuwać triggerów ani przenosić ich logiki do aplikacji bez testów regresji.

## 3. RLS — stan i miejsca wymagające świadomej decyzji

RLS jest włączony na wszystkich 58 tabelach bazowych schematu `public`. W inwentaryzacji występują dwie tabele z RLS, ale bez żadnej polityki:

| Tabela | RLS | Liczba polityk | Interpretacja |
|---|---:|---:|---|
| `device_account_bindings` | ON | 0 | Brak polityk oznacza domyślną odmowę dostępu przez role objęte RLS. Może być zamierzone, jeśli dostęp odbywa się wyłącznie przez kontrolowane funkcje SECURITY DEFINER. Wymaga potwierdzenia ścieżki użycia. |
| `main_admin_test_sessions` | ON | 0 | Analogicznie: domyślna odmowa. Nazwa sugeruje sesje testowe głównego administratora; nie dodawać polityki bez analizy RPC i funkcji administracyjnych. |

### Główne wzorce polityk
- Dane profilu i roli: odczyt własnych danych lub administratora; ograniczony update profilu.
- Dane świata gry: większość tabel podstawowych ma polityki odczytu, natomiast zapisy wykonywane są przez kontrolowane RPC/funkcje.
- Rynek: odczyt ofert, sprzedaży, negocjacji i audytu jest ograniczony do właściwych odbiorców/uczestników zgodnie z nazwami i warunkami polityk.
- Winter Fest: wiele tabel ma warstwy polityk dostępu do okna eventu i ograniczenia operacji podczas wyłączenia eventu; część ma dodatkowe polityki odczytu właściciela lub administratora.

### Zasady interpretacji RLS
1. Brak polityki przy włączonym RLS nie jest sam w sobie błędem — oznacza domyślną odmowę dla zwykłych zapytań.
2. Polityki o podobnych nazwach mogą być celowo łączone (PERMISSIVE/RESTRICTIVE). Nie upraszczać ich bez sprawdzenia `polpermissive`, `polcmd`, `USING` i `WITH CHECK`.
3. Wykryte nakładanie polityk Winter Fest wymaga analizy semantyki, nie automatycznego usuwania.
4. `SECURITY DEFINER` może omijać RLS zależnie od właściciela i konfiguracji funkcji. Każdy taki punkt wejścia musi mieć jawny check użytkownika/roli i bezpieczny `search_path`.
5. Nie zmieniać ACL ani polityk w ramach porządkowania dokumentacji.

## 4. Kontrole bezpieczeństwa do wykonania przed zmianami

- Dla każdej funkcji `SECURITY DEFINER`: sprawdzić pełną sygnaturę, właściciela, EXECUTE dla `anon`/`authenticated`/`service_role`, `search_path`, walidację `auth.uid()` i role.
- Funkcje z pustym `search_path` powinny kwalifikować odwołania do obiektów schematem. Sam pusty `search_path` nie jest błędem, jeśli kod jest poprawnie kwalifikowany.
- Funkcje triggerów dokumentować razem z tabelą, zdarzeniem i kolejnością działania.
- Weryfikować funkcje o przeciążonych sygnaturach osobno. Nazwa nie jest unikalnym kontraktem RPC.
- Nie wykonywać masowego REVOKE/GRANT, DROP POLICY, DROP TRIGGER ani zmian definicji funkcji jako „automatycznego hardeningu”.

## 5. Granice tego dokumentu

- Stan pochodzi z katalogów PostgreSQL projektu docelowego i może zmienić się po kolejnych migracjach.
- Dokument opisuje definicje widoków, przypisania triggerów i widoczne metadane RLS; nie zastępuje testów autoryzacji.
- Pełna analiza wyrażeń polityk RLS, grantów funkcji i wywołań aplikacyjnych pozostaje osobnym krokiem.
- Nie wykonano żadnych zmian w bazie.


## Uzupełnienie 2027-01-01 — widoki, RLS i triggery

Szczegółowy opis pięciu widoków, polityk, funkcji SECURITY DEFINER i triggerów znajduje się w [SUPABASE_COMPLETE_REFERENCE.md](SUPABASE_COMPLETE_REFERENCE.md). Widoki potwierdzone w katalogu: `country_stats`, `market_price_history`, `public_ranking`, `region_control_state`, `world_country_stats`. Należy sprawdzić `security_invoker`/właściciela i granty widoków przed zmianą uprawnień.

RLS pozostaje włączone na 58/58 tabelach. Tabele `device_account_bindings` i `main_admin_test_sessions` mają RLS bez polityk w snapshotcie — interpretować jako domyślny deny, nie automatyczny błąd. Polityki RESTRICTIVE Winter Fest nie są duplikatami do usunięcia bez analizy łączenia z PERMISSIVE.

Nie zmieniono żadnej polityki, ACL, triggera ani widoku.


## Finalizacja dokumentacji

Pełna mapa funkcji i zachowania, kontrakty JSONB, statusy tekstowe oraz call-sites zostały rozszerzone w [SUPABASE_COMPLETE_REFERENCE.md](SUPABASE_COMPLETE_REFERENCE.md). Wszystkie 148 sygnatur pozostają odrębne, a funkcje triggerów są rozróżnione od RPC. RLS nie było zmieniane ani testowane destrukcyjnie na produkcji.
