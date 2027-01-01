# Pełny audyt referencyjny docelowego Supabase

> Projekt: `okgmokxndszzsugqlypm` (eu-central-1). Stan odczytany 2027-01-01. Wszystkie zapytania do bazy w tym audycie były odczytowe. Dokument opisuje stan zastany, nie jest migracją ani instrukcją zmiany produkcji.

## Zakres i wiarygodność

Ten dokument łączy sześć wymaganych obszarów: (1) funkcje SQL, (2) wywołania aplikacji, (3) tabele/kolumny/relacje, (4) RLS i uprawnienia, (5) triggery, cron, widoki i automaty, (6) zgodność repozytorium z bazą. Rozróżniam fakty z katalogów PostgreSQL, potwierdzenia w kodzie oraz interpretacje wymagające dalszego potwierdzenia.

**Snapshot katalogu:** 58 tabel bazowych public, 547 kolumn, 5 widoków, 148 funkcji publicznych (wliczając overloady), 43 triggery nie-wewnętrzne według poprzedniego pełnego audytu, 83 FK, 90 CHECK, 18 UNIQUE, 206 polityk RLS, 119 indeksów. RLS jest włączone na wszystkich 58 tabelach. Rozbieżności w liczbach funkcji EXECUTE względem starszego snapshotu wskazują, że metadane należy traktować jako datowany snapshot: bieżące zapytanie wykazało 145 SECURITY DEFINER, 8 funkcji z EXECUTE dla anon, 118 dla authenticated; 7 SECURITY DEFINER z anon i 115 SECURITY DEFINER z authenticated.

## 1. Katalog funkcji SQL — dokładne kontrakty

Poniżej znajduje się pełna lista 148 sygnatur publicznych z argumentami identyfikacyjnymi i typami zwracanymi. Sygnatury są istotne: nazwa funkcji sama nie identyfikuje przeciążenia.

### Administracja (28 przeciążeń / 27 nazw)
- `admin_adjust_country(p_country_id uuid, p_patch jsonb, p_note text) -> jsonb`
- `admin_assign_country(p_user_id uuid, p_country_id uuid) -> jsonb`
- `admin_cancel_bilateral_agreement(p_agreement_id uuid) -> jsonb`
- `admin_content_delete_page(p_id uuid) -> void`
- `admin_content_save_page(p_id uuid, p_scope_type text, p_scope_id text, p_slug text, p_title text, p_description text, p_status text, p_access_level text, p_sort_order integer, p_blocks jsonb) -> uuid`
- `admin_create_bilateral_agreement(p_country_a_id uuid, p_country_b_id uuid, p_a_resource text, p_a_amount numeric, p_b_resource text, p_b_amount numeric, p_interval_days integer, p_ends_at date) -> uuid`
- `admin_create_bilateral_agreement_v2(p_country_a_id uuid, p_country_b_id uuid, p_a_balance numeric, p_a_coal numeric, p_a_oil numeric, p_a_copper numeric, p_a_iron numeric, p_a_uranium numeric, p_b_balance numeric, p_b_coal numeric, p_b_oil numeric, p_b_copper numeric, p_b_iron numeric, p_b_uranium numeric, p_interval_days integer, p_ends_at date) -> uuid`
- `admin_create_country(p_name text, p_flag text) -> uuid`
- `admin_create_country_for_user(p_user_id uuid, p_name text, p_flag text) -> uuid`
- `admin_create_region(p_country_id uuid, p_name text) -> uuid`
- `admin_delete_country(p_country_id uuid) -> jsonb`
- `admin_delete_region(p_region_id uuid) -> jsonb`
- `admin_grant_building(p_country_id uuid, p_region_id uuid, p_slot_index smallint, p_building text, p_quantity integer) -> jsonb`
- `admin_list_active_income_bonuses() -> TABLE(id uuid, percent numeric, starts_at timestamptz, ends_at timestamptz, country_id uuid, country_name text, created_at timestamptz)`
- `admin_list_users() -> TABLE(id uuid, email text, display_name text, country_id uuid, country_name text, role app_role)`
- `admin_occupy_region(p_region_id uuid, p_new_country_id uuid) -> jsonb`
- `admin_purge_player(p_user_id uuid) -> jsonb`
- `admin_remove_income_bonus(p_bonus_id uuid) -> jsonb`
- `admin_reset_update_log() -> jsonb`
- `admin_revert_region_occupation(p_region_id uuid) -> jsonb`
- `admin_review_country_suggestion(p_id uuid, p_accept boolean) -> jsonb`
- `admin_save_app_ui_setting(p_setting_key text, p_settings jsonb) -> void`
- `admin_set_country_flag(p_country_id uuid, p_flag text) -> void`
- `admin_set_region_aa(p_region_id uuid, p_value numeric) -> jsonb`
- `admin_start_income_bonus(p_percent numeric, p_hours numeric) -> jsonb`
- `admin_start_income_bonus(p_percent numeric, p_hours numeric, p_country_id uuid) -> jsonb`
- `admin_toggle_shop_item(p_code text, p_active boolean) -> jsonb`
- `admin_upsert_shop_item(p_item jsonb) -> text`

### Rdzeń, ekonomia, budowa, bezpieczeństwo i wojsko (46)
- `active_income_bonus() -> jsonb`
- `assert_can_manage(p_country_id uuid) -> void`
- `build_factories_batch(p_item_code text, p_targets jsonb) -> jsonb`
- `build_in_slot(p_region_id uuid, p_slot_index smallint, p_item_code text) -> jsonb`
- `build_mines_batch(p_item_code text, p_targets jsonb) -> jsonb`
- `can_change_country_flag(p_country_id uuid) -> boolean`
- `cancel_country_suggestion(p_id uuid) -> void`
- `capture_admin_action_in_update_log() -> trigger`
- `capture_shop_item_change_in_update_log() -> trigger`
- `charge_country(p_country_id uuid, p_item shop_items, p_qty integer) -> void`
- `claim_device(p_device_id uuid) -> boolean`
- `claim_main_admin() -> jsonb`
- `create_initial_country_region() -> trigger`
- `demolish_slot(p_slot_id uuid) -> jsonb`
- `enforce_reserved_fortification_slot() -> trigger`
- `gameplay_lock_active() -> boolean`
- `gameplay_lock_blocks() -> boolean`
- `grant_starter_factories(p_country_id uuid) -> void`
- `guard_test_country_profile_assignment() -> trigger`
- `handle_new_user() -> trigger`
- `has_role(_user_id uuid, _role app_role) -> boolean`
- `is_admin(_user_id uuid) -> boolean`
- `launch_missile(p_country_id uuid, p_missile_code text, p_region_id uuid, p_slot_ids uuid[], p_mode text) -> jsonb`
- `launch_reindeer_rocket(p_country_id uuid, p_region_id uuid, p_slot_ids uuid[]) -> jsonb`
- `launch_salvo(p_country_id uuid, p_missile_code text, p_region_id uuid, p_slot_ids uuid[], p_mode text, p_count integer) -> jsonb`
- `main_admin_exists() -> boolean`
- `main_admin_switch_test_country(p_target text) -> jsonb`
- `my_country_id() -> uuid`
- `protect_test_country_buildings() -> trigger`
- `purchase_aa(p_country_id uuid, p_region_id uuid, p_qty integer) -> jsonb`
- `purchase_nuclear_plant(p_idempotency_key text) -> jsonb`
- `purchase_unit(p_country_id uuid, p_item_code text, p_qty integer) -> jsonb`
- `record_player_activity() -> timestamptz`
- `rename_region(p_region_id uuid, p_name text) -> json`
- `reverse_last_daily_economy() -> jsonb`
- `rls_auto_enable() -> event_trigger`
- `ruler_set_country_flag(p_country_id uuid, p_flag text) -> void`
- `set_user_role(p_user_id uuid, p_role app_role) -> jsonb`
- `stamp_player_activity() -> trigger`
- `suggest_country(p_name text, p_note text) -> uuid`
- `sync_country_aa(p_country_id uuid) -> void`
- `tg_sync_country_aa() -> trigger`
- `transfer_military(p_from_country_id uuid, p_to_country_id uuid, p_resource text, p_amount numeric, p_from_region_id uuid, p_to_region_id uuid) -> jsonb`
- `transfer_resource(p_from_country_id uuid, p_to_country_id uuid, p_resource text, p_amount numeric) -> jsonb`
- `upgrade_building_in_slot(p_region_id uuid, p_slot_index smallint, p_item_code text) -> jsonb`
- `username_taken(p_username text) -> boolean`

### Rynek (16)
- `market_audit_negotiation_event() -> trigger`
- `market_audit_offer_event() -> trigger`
- `market_audit_sale_event() -> trigger`
- `market_buy(p_offer_id uuid, p_quantity numeric) -> jsonb`
- `market_buy_total(p_offer_id uuid, p_quantity numeric) -> jsonb`
- `market_cancel_offer(p_offer_id uuid) -> void`
- `market_create_offer(p_resource text, p_quantity numeric, p_unit_price numeric) -> uuid`
- `market_create_offer_total(p_resource text, p_quantity numeric, p_total_price numeric) -> uuid`
- `market_expire_offers() -> integer`
- `market_is_offer_seller(p_offer_id uuid) -> boolean`
- `market_propose(p_offer_id uuid, p_quantity numeric, p_unit_price numeric) -> uuid`
- `market_propose_total(p_offer_id uuid, p_quantity numeric, p_total_price numeric) -> uuid`
- `market_respond_negotiation(p_negotiation_id uuid, p_action text, p_quantity numeric, p_unit_price numeric) -> jsonb`
- `market_respond_negotiation_total(p_negotiation_id uuid, p_action text, p_quantity numeric, p_total_price numeric) -> jsonb`
- `market_update_offer_price(p_offer_id uuid, p_unit_price numeric) -> void`
- `market_update_offer_total(p_offer_id uuid, p_total_price numeric) -> void`

### Harmonogram i ekonomia (2)
- `run_bilateral_agreements(p_run_date date) -> jsonb`
- `run_daily_economy(p_run_date date) -> jsonb`

### Winter Fest (56 przeciążeń / 55 nazw)
- `winter_fest_access_allowed() -> boolean`
- `winter_fest_admin_adjust_country_wallet(p_country_id uuid, p_currency text, p_amount bigint, p_reason text, p_idempotency_key text) -> jsonb`
- `winter_fest_admin_adjust_wallet(p_user_id uuid, p_currency text, p_amount bigint, p_reason text, p_idempotency_key text) -> jsonb`
- `winter_fest_admin_complete_mission(p_user_id uuid, p_mission_id text) -> jsonb`
- `winter_fest_admin_delete_quiz_question(p_question_id uuid) -> jsonb`
- `winter_fest_admin_get_player_daily_missions(p_user_id uuid) -> SETOF winter_fest_missions`
- `winter_fest_admin_get_player_mission_status(p_user_id uuid) -> TABLE(mission_id text, claim_key text)`
- `winter_fest_admin_get_player_pending_missions(p_user_id uuid) -> SETOF winter_fest_missions`
- `winter_fest_admin_grant_holiday_title(p_country_id uuid) -> jsonb`
- `winter_fest_admin_reset_country_quiz(p_country_id uuid) -> jsonb`
- `winter_fest_admin_restore_daily(p_user_id uuid) -> jsonb`
- `winter_fest_admin_save_loot_reward(p_id text, p_name text, p_reward_type text, p_weight numeric, p_payload jsonb, p_active boolean) -> text`
- `winter_fest_admin_save_mission(p_id text, p_title text, p_description text, p_mission_type text, p_verification text, p_snowflakes_reward integer, p_candy_reward integer, p_active boolean, p_available_on date) -> jsonb`
- `winter_fest_admin_save_quiz_question(p_id uuid, p_question text, p_options jsonb, p_correct_option smallint, p_active boolean) -> uuid`
- `winter_fest_admin_save_shop_item(p_id text, p_name text, p_description text, p_price bigint, p_currency text, p_secondary_price bigint, p_secondary_currency text, p_item_type text, p_active boolean, p_metadata jsonb) -> text`
- `winter_fest_admin_set_country_wallet(p_country_id uuid, p_currency text, p_balance bigint, p_reason text, p_idempotency_key text) -> jsonb`
- `winter_fest_admin_set_quiz_visibility(p_visible boolean) -> void`
- `winter_fest_admin_undo_country_quiz_reset(p_country_id uuid) -> jsonb`
- `winter_fest_admin_undo_mission(p_user_id uuid, p_mission_id text) -> jsonb`
- `winter_fest_assign_winter_ruler(p_inventory_id uuid, p_region_id uuid) -> jsonb`
- `winter_fest_cast_vote(p_session_id uuid, p_vote_value text) -> jsonb`
- `winter_fest_check_all_regions_named() -> trigger`
- `winter_fest_check_country_quiz_answer(p_session_id uuid, p_question_id uuid, p_answer integer) -> jsonb`
- `winter_fest_claim_daily() -> jsonb`
- `winter_fest_claim_december_31_entry_gift() -> jsonb`
- `winter_fest_claim_mission(p_mission_id text) -> jsonb`
- `winter_fest_complete_flag_mission_for_country(p_country_id uuid) -> void`
- `winter_fest_complete_fortification_mission() -> jsonb`
- `winter_fest_complete_fresh_air_mission() -> jsonb`
- `winter_fest_enforce_access_window() -> trigger`
- `winter_fest_enforce_elf_country_limit() -> trigger`
- `winter_fest_get_daily_mission() -> SETOF winter_fest_missions`
- `winter_fest_get_quiz_rankings(p_limit integer) -> TABLE(user_id uuid, display_name text, username text, correct_answers bigint, completed_quizzes bigint, total_questions bigint)`
- `winter_fest_get_ranking(p_limit integer) -> TABLE(user_id uuid, display_name text, username text, snowflakes bigint, candy_canes bigint, total_score bigint)`
- `winter_fest_get_rankings(p_limit integer) -> TABLE(ranking_type text, user_id uuid, display_name text, username text, snowflakes bigint, candy_canes bigint, score bigint)`
- `winter_fest_get_rocket_targets() -> jsonb`
- `winter_fest_grant_christmas_visit_reward() -> jsonb`
- `winter_fest_guard_rocket_rebuild() -> trigger`
- `winter_fest_guard_snow_fort() -> trigger`
- `winter_fest_mark_daily_fortification() -> trigger`
- `winter_fest_mark_daily_transfer() -> trigger`
- `winter_fest_open_activity(p_activity text, p_session_date date, p_starts_at timestamptz, p_ends_at timestamptz) -> uuid`
- `winter_fest_open_country_gift(p_country_id uuid, p_idempotency_key text) -> jsonb`
- `winter_fest_open_gift_bag(p_inventory_id uuid, p_idempotency_key text) -> jsonb`
- `winter_fest_place_reward(p_inventory_id uuid, p_region_id uuid) -> jsonb`
- `winter_fest_purchase(p_item_id text, p_idempotency_key text) -> jsonb`
- `winter_fest_purchase(p_item_id text, p_idempotency_key text, p_payment_currency text) -> jsonb`
- `winter_fest_resolve_activity(p_session_id uuid) -> jsonb`
- `winter_fest_review_submission(p_submission_id uuid, p_approve boolean, p_note text) -> jsonb`
- `winter_fest_send_country_gift(p_country_id uuid) -> jsonb`
- `winter_fest_start_country_quiz() -> jsonb`
- `winter_fest_submit_country_quiz(p_session_id uuid, p_answers jsonb) -> jsonb`
- `winter_fest_submit_mission(p_mission_id text, p_proof text) -> uuid`
- `winter_fest_sync_flag_mission() -> trigger`
- `winter_fest_sync_region_title_owner() -> trigger`
- `winter_fest_use_item(p_inventory_id uuid, p_target jsonb, p_idempotency_key text) -> jsonb`

### Przeciążenia i nieoczywiste kontrakty
- `admin_start_income_bonus`: globalny bonus oraz wariant przypisany do `p_country_id`.
- `winter_fest_purchase`: wersja z domyślną walutą i wersja z jawnym `p_payment_currency`.
- `admin_create_bilateral_agreement` i `_v2`: różne modele danych — jedna para zasobów kontra osobne kwoty dla sześciu typów zasobów.
- `market_buy` / `market_buy_total`, `market_create_offer` / `_total`, `market_propose` / `_total`, `market_respond_negotiation` / `_total`, `market_update_offer_price` / `_total`: rozróżniają kontrakty ceny jednostkowej i łącznej; nie scalać ich bez analizy klienta i testów.

## 2. Mapa funkcji do wywołań aplikacji

### Potwierdzone wywołania RPC w kodzie aplikacji
Wyszukiwanie literalnych `.rpc(` w repozytorium Lovable projektu wskazało m.in. następujące call-sites (ścieżki i linie odnoszą się do snapshotu kodu sprawdzonego podczas audytu; po zmianach linii mogą się przesunąć):

| Funkcja | Miejsce wywołania | Kontekst |
|---|---|---|
| `is_admin`, `has_role` | `src/lib/admin.functions.ts`, `src/lib/admin-export.functions.ts` | kontrola ról w funkcjach serwerowych i eksporcie |
| `admin_purge_player` | `src/lib/admin.functions.ts` | operacja administracyjna usunięcia danych gracza |
| `main_admin_exists`, `admin_list_users` | `src/lib/api.ts` | stan głównego administratora i lista użytkowników |
| `claim_device` | `src/lib/deviceBinding.ts` | powiązanie urządzenia |
| `main_admin_switch_test_country`, `admin_set_country_flag` | `src/routes/_authenticated/admin.tsx` | panel administracyjny |
| `record_player_activity` | `src/routes/_authenticated/route.tsx` | rejestr aktywności |
| `username_taken`, `suggest_country` | `src/routes/auth.tsx` | rejestracja i sugestia państwa |
| `admin_save_app_ui_setting` | `src/components/admin/AdminAppUiEditor.tsx` | edytor ustawień UI |
| `admin_content_save_page`, `admin_content_delete_page` | `src/components/admin/AdminContentStudio.tsx` | CMS stron |
| liczne `winter_fest_*` | `src/routes/_authenticated/winter-fest.tsx` | event, quizy, misje, sklep, nagrody i operacje admina |
| `winter_fest_grant_christmas_visit_reward` | `src/components/AppShell.tsx` | nagroda za wizytę |
| `market_*`, pozostałe RPC | wymaga dalszego przeglądu call-sites | nie zakładać, że brak w pierwszej próbce oznacza brak użycia |

### Potwierdzone bezpośrednie odczyty tabel/widoków
- `src/lib/api.ts`: `profiles`, `user_roles`, `bilateral_agreements`, `shop_items`, `regions`, `region_occupations`, `admin_actions`, `countries`, `region_control_state`, `transactions`, `economy_bonuses`, `economy_runs`, `missile_strikes`, `market_offers`, `market_negotiations`, `market_sales`, `market_audit_events`, `market_price_history`.
- `src/components/CountrySuggestions.tsx`: `country_suggestions`.
- `src/components/GameAlerts.tsx`: `missile_strikes`.
- `src/components/admin/AdminAppUiEditor.tsx`: `app_ui_settings`.
- `src/components/admin/AdminContentStudio.tsx`: `admin_content_pages`.
- `src/routes/_authenticated/winter-fest.tsx`: wiele tabel `winter_fest_*`, w tym portfele, flagi funkcji, pytania, misje, sklep, ekwipunek, nagrody, claims, audyt, transakcje.
- `src/routes/_authenticated/panstwo.tsx`, `regiony.tsx`, `arsenal.tsx`: tabele tytułów regionów/państw, placements i rakiety Winter Fest.
- `src/lib/admin.functions.ts`: profile, countries, app_maintenance_mode oraz Supabase Storage `country-flags`.
- `src/routes/_authenticated/strony.$slug.tsx`: `admin_content_pages`.

**Ograniczenie mapy wywołań:** to potwierdzone przykłady z wyszukiwania literalnego, a nie formalny dowód kompletności. Wywołania dynamiczne (np. `rpc(rpcName,args)`), aliasy klienta, zapytania budowane pośrednio i wywołania z serwerowych helperów wymagają dalszego śledzenia. Nie oznaczać pozostałych funkcji jako nieużywanych.

## 3. Tabele, kolumny, relacje i semantyka

Pełny schemat kolumn pozostaje w `DATABASE_DICTIONARY.md`; ta sekcja dodaje semantykę i relacje z potwierdzonych definicji:

### Rdzeń gry
- `countries`: główny stan państwa; identyfikator UUID, nazwa/flagę, bilans i zasoby, AA, arsenał oraz dane pomocnicze. Referencjonowany przez profile, regiony, bonusy, transakcje, rynek, umowy, ataki i event.
- `profiles`: profil konta powiązany 1:1 z `auth.users.id`; przechowuje nazwę wyświetlaną, username i opcjonalne `country_id`.
- `user_roles`: przypisania `PLAYER`, `ADMIN`, `MAIN_ADMIN` do `auth.users`; rola jest enumem `app_role`.
- `regions`: `country_id` oznacza bieżącego kontrolera regionu; `owner_country_id` przechowuje pierwotnego/prawnego właściciela i służy historii okupacji. Nie mylić tych pól.
- `region_slots`: sloty 1–9 dla budynków; `building` jest enumem `building_type`; `built_by` odnosi się do użytkownika.
- `region_occupations`: rejestr historii okupacji, powiązany z regionem i państwami poprzednim/obecnym; semantyka poszczególnych `event_type` wymaga pełnej analizy funkcji okupacji.

### Ekonomia i administracja
- `transactions`: dziennik operacji państwa, kwoty `amount_kr`, `kind`, `details JSONB`, aktor i czas. `details` to kontrakt JSON zależny od `kind`, nie jednolity schemat.
- `economy_runs`: rejestr cykli ekonomii; `summary JSONB` przechowuje szczegóły wyniku cyklu.
- `economy_bonuses`: procent i przedział `starts_at/ends_at`, opcjonalne `country_id`; bonus globalny i państwowy trzeba odróżniać w logice.
- `shop_items`: katalog budynków/przedmiotów, koszt zasobów, dochód, produkcja, utrzymanie i aktywność. `building` korzysta z `building_type`.
- `admin_actions`: dziennik kto/co/kiedy, `details JSONB`; trigger dopisuje wybrane zdarzenia do `app_update_log`.
- `app_maintenance_mode`: konfiguracja blokady gameplay i widoczności. Aktualny odczyt wcześniejszego audytu: `gameplay_lock=true`, `hide_site=false`; nie interpretować jako stan trwały.
- `app_ui_settings.settings`, `admin_content_pages.blocks`: JSONB konfiguracyjny/UI/CMS; schemat bloków wymaga potwierdzenia w komponentach i walidacji funkcji.

### Rynek i umowy
- `market_offers`: sprzedawca, zasób, ilość, cena jednostkowa/łączna, status, wygaśnięcie.
- `market_negotiations`: propozycje kupującego powiązane z ofertą, status, cena i termin.
- `market_sales`: wykonane transakcje; źródło widoku `market_price_history`.
- `market_audit_events`: audyt ofert/sprzedaży/negocjacji, uczestnicy i `details JSONB`.
- `bilateral_agreements`: umowy z cyklicznymi transferami zasobów; `bilateral_agreement_runs` rejestruje wykonania.

### Wojskowość
- `missile_strikes`: zapis uderzeń, kod rakiety, wynik i `destroyed JSONB`; struktura szczegółów wymaga porównania funkcji `launch_*` i UI.
- `regions.aa_defense`, `countries.aa_defense`: odrębne wartości; `sync_country_aa`/trigger synchronizuje stan agregowany.
- `region_slots` i `shop_items` łączą budynki z parametrami ekonomicznymi/obronnymi.

### Winter Fest
Tabele eventu należy czytać jako osobny podsystem, a nie jako pojedynczą tabelę nagród:
- konfiguracja i dostęp: `winter_fest_events`, `winter_fest_feature_flags`, `winter_fest_shop_items`;
- portfele i historia walut: `winter_fest_wallets`, `winter_fest_transactions`, `winter_fest_claims`;
- misje: `winter_fest_missions`, `winter_fest_mission_assignments`, `winter_fest_mission_submissions`, `winter_fest_mission_completions`;
- quizy: `winter_fest_quiz_questions`, `winter_fest_quiz_sessions`, `winter_fest_quiz_user_drawn_questions`, `winter_fest_quiz_reset_archive`;
- ekwipunek i efekty: `winter_fest_inventory`, `winter_fest_item_uses`, `winter_fest_effects`, `winter_fest_country_inventory`, `winter_fest_country_rockets`, `winter_fest_rocket_locks`;
- nagrody/aktywności/rankingi: `winter_fest_loot_rewards`, `winter_fest_gift_openings`, `winter_fest_activity_sessions`, `winter_fest_activity_votes`, `winter_fest_placements`, `winter_fest_country_titles`, `winter_fest_region_titles`, `winter_fest_login_streaks`, `winter_fest_audit_log`.
Nie zakładać, że każda tabela jest publicznie dostępna. RLS i ograniczenia okna eventu mają znaczenie dla wszystkich operacji.

### Typy enum potwierdzone w public
- `app_role`: `PLAYER`, `ADMIN`, `MAIN_ADMIN`.
- `building_type`: `factory_1`…`factory_6`, `mine_coal`, `mine_oil`, `mine_copper`, `mine_iron`, `mine_uranium`, `fort_1`, `fort_2`, `fort_3`.
- Pola tekstowe takie jak `status`, `kind`, `event_type`, `resource`, `result`, `action` nie są enumami SQL w aktualnym schemacie; ich wartości należy ustalać z walidacji i wszystkich producentów/konsumentów.

### JSON/JSONB — kontrakty do dalszego utrwalenia
- `transactions.details`, `admin_actions.details`, `app_update_log.details`, `economy_runs.summary`: różne konteksty; nie stosować jednego wspólnego typu.
- `admin_content_pages.blocks`: tablica bloków treści.
- `app_ui_settings.settings`, `winter_fest_events.settings`, `winter_fest_shop_items.metadata`, `winter_fest_inventory.metadata`, `winter_fest_effects.metadata`, `winter_fest_item_uses.target/result`, `winter_fest_loot_rewards.payload`, `winter_fest_gift_openings.rewards`, `winter_fest_quiz_questions.options`, `winter_fest_quiz_reset_archive.archived_sessions`: kontrakty zależne od konkretnej funkcji/UI. Każdy wymaga własnego przykładu i walidatora.
- `missile_strikes.destroyed`: tablica JSONB z wynikami zniszczeń; nie zmieniać formatu bez analizy renderowania alertów.

## 4. RLS, role, widoki i uprawnienia

### RLS
- RLS włączone na wszystkich 58 tabelach public.
- Wcześniejszy snapshot wykazał dwie tabele z RLS bez polityk: `device_account_bindings` i `main_admin_test_sessions`. To oznacza domyślny brak dostępu przez RLS dla zwykłych ról; może być zamierzone, a nie błąd.
- Polityki są głównie kierowane do `authenticated`; sama rola `authenticated` nie jest autoryzacją do wszystkich wierszy. Istotne predykaty używają `auth.uid()`, `my_country_id()`, `is_admin()`, `has_role()`.
- Przykłady zakresów: profil własny/admin; role własne/admin; sugestie własne/admin; oferty aktywne lub własne; sprzedaż dla kupującego/sprzedawcy/admina; umowy dla stron/admina; logi aktywności właściciela; admin actions dla admina.
- W Winter Fest występują polityki RESTRICTIVE nakładające okno dostępności na tabele eventu. Nie usuwać ich jako duplikatów bez uwzględnienia semantyki łączenia PERMISSIVE/RESTRICTIVE.
- Dla pełnej analizy RLS trzeba testować role i użytkowników na danych testowych: SELECT/INSERT/UPDATE/DELETE oraz zachowanie `USING` i `WITH CHECK`. Sam odczyt katalogu nie dowodzi braku IDOR.

### SECURITY DEFINER / ACL
- 145/148 funkcji public ma `SECURITY DEFINER`.
- Aktualny snapshot privilege checks: 8 funkcji dostępnych dla `anon`, 118 dla `authenticated`; 7 SECURITY DEFINER dostępnych dla anon, 115 SECURITY DEFINER dla authenticated.
- `PUBLIC`/dziedziczone uprawnienia i overloady muszą być analizowane per OID/sygnatura. Nie łączyć ACL tylko po nazwie.
- Funkcje z pustym `search_path` powinny kwalifikować wszystkie obiekty schematem. Funkcje z `search_path=public` lub `public,auth` wymagają oceny ryzyka shadowingu i kwalifikacji.
- Nie wykonywać masowego REVOKE/GRANT. Funkcje publiczne i mutujące wymagają indywidualnego przeglądu kodu, auth.uid, kontroli roli, właściciela, search_path i kontraktu klienta.

### Widoki (5)
- `country_stats`: agreguje zasoby państw, liczbę regionów, przychód, produkcję, utrzymanie, fortyfikacje i wartości wojskowe na podstawie `countries`, `regions`, `region_slots`, `shop_items`.
- `world_country_stats`: projekcja `country_stats` z ukrywaniem państw testowych poza MAIN_ADMIN.
- `public_ranking`: ranking ekonomiczno-wojskowy państw, również filtruje państwa testowe poza MAIN_ADMIN.
- `region_control_state`: zestawia właściciela regionu i aktualnego kontrolera, wylicza `is_occupied`.
- `market_price_history`: projekcja historii cen z `market_sales`.
**Bezpieczeństwo widoków:** sprawdzić `security_invoker`/właściciela i granty dla każdego widoku. Widok PostgreSQL może omijać RLS zależnie od konfiguracji; nie uznawać samych filtrów SQL za pełną ochronę.

## 5. Triggery, cron i automatyzacje

### Triggery
W aktualnym schemacie rozpoznano 43 triggery nie-wewnętrzne. Najważniejsze grupy:
- rejestracja: `handle_new_user` tworzy profil/role/stan początkowy; `create_initial_country_region` wiąże inicjalny świat z kontem;
- ochrona testów: `guard_test_country_profile_assignment`, `protect_test_country_buildings`;
- synchronizacja obrony: `tg_sync_country_aa` → `sync_country_aa`;
- aktywność: `stamp_player_activity` aktualizuje czas aktywności;
- dziennik zmian: `capture_admin_action_in_update_log`, `capture_shop_item_change_in_update_log`;
- rynek: `market_audit_offer_event`, `market_audit_sale_event`, `market_audit_negotiation_event`;
- fortyfikacje i event: `enforce_reserved_fortification_slot`, `winter_fest_enforce_access_window` na wielu tabelach, `winter_fest_enforce_elf_country_limit`, synchronizacja flagi/tytułu/transferów/fortyfikacji i strażnicy rakiet/fortów.
Dokładne eventy, timing i tabela są przypisane w `SUPABASE_RELATIONSHIPS_AND_POLICIES.md`; triggera nie analizować wyłącznie po nazwie funkcji.

### Cron — aktualne trzy aktywne zadania
| Nazwa | Harmonogram | Warunek / polecenie |
|---|---|---|
| `bilateral-agreements-warsaw-20` | `2 * * * *` | uruchamia `run_bilateral_agreements((now() at time zone 'Europe/Warsaw')::date)` tylko o 20:xx Europe/Warsaw |
| `daily-economy-warsaw` | `*/5 * * * *` | uruchamia `run_daily_economy()` tylko o 20:05 Europe/Warsaw |
| `market-expire-offers-every-5-minutes` | `*/5 * * * *` | wywołuje `market_expire_offers()` co 5 minut |
Ważne: harmonogramy są zapisane w UTC/cron, ale warunki wewnątrz poleceń używają `Europe/Warsaw`. Zmiana harmonogramu/warunku może przesunąć cykl ekonomiczny lub rozliczenia umów. W logach wcześniejszego audytu `market_expire_offers` zwracało błąd podczas gameplay lock; należy ocenić, czy to oczekiwane zachowanie, i osobno obserwować logi po zakończeniu blokady.

### Inne automaty
- `rls_auto_enable()` jest event triggerem — uwzględnić przy dodawaniu tabel.
- Supabase Auth trigger `handle_new_user` jest elementem ścieżki rejestracji.
- Realtime i polling w UI są odrębnymi mechanizmami aplikacji; nie dublować cronem.

## 6. Zgodność repozytorium, migracji i produkcyjnego schematu

### Repozytorium / źródła prawdy
- `supabase/migrations/` jest katalogiem kanonicznym projektu.
- `drizzle/migrations/` to historyczny zestaw, nie alternatywne źródło do ślepego odtwarzania.
- `supabase/config.toml` nadal zawiera ref legacy `kbcofzdboyzgsquvtzfq` w sprawdzonym snapshotcie; wymaga świadomej aktualizacji po potwierdzeniu docelowego workflow.
- `vite.config.ts` ma fallback do starego URL/klucza; konfiguracja środowiska build może go nadpisać. Runtime Worker secrets nie dowodzą, że frontend build wskazuje na nowy projekt.
- Migracje historyczne są nieciągłe/nienumeryczne i częściowo nakładają się. Nie uruchamiać `supabase db push` przed uzgodnieniem baseline i historii docelowego projektu.
- Zgodność nazw: 23/23 porównanych tabel legacy istnieją w projekcie docelowym; target ma dodatkowe tabele eventu. Różne liczby rekordów nie dowodzą utraty danych — wymagają porównania stabilnych UUID i relacji FK.

### Ważne punkty migracji danych
Liczby w tabelach różnią się między źródłem legacy a targetem, szczególnie `profiles`, `user_roles`, `transactions`, `admin_actions`, `economy_runs`, `region_occupations`, `missile_strikes` i rynkiem. Nie wnioskować o utracie danych wyłącznie z COUNT(*); potrzebne porównanie kluczy, zakresu czasu, FK i statusów. `countries` i `regions` są liczniejsze w target, a `economy_bonuses` występuje w target mimo zerowej liczby w legacy.

### Braki / kontrole końcowe
1. Wykonać automatyczny diff wszystkich 547 kolumn, defaultów, constraints, indexes, policies i triggerów względem migracji repo.
2. Przejść każdą z 148 definicji funkcji i przypisać: tabelę, side effects, guardy auth, role, error cases, idempotencję, transakcję i call-sites. Lista sygnatur jest kompletna, ale semantyczne opisy wszystkich 148 funkcji nie są jeszcze kompletne.
3. Dokończyć call-site map dla dynamicznego `rpc(rpcName,args)` i funkcji używanych tylko w SQL/cron/triggerach.
4. Spisać enumy tekstowe i statusy na podstawie wszystkich producentów/konsumentów, nie tylko obecnych rekordów.
5. Ustalić kontrakty JSONB przez typy TS, walidatory, pełne funkcje i komponenty UI.
6. Wykonać testy autoryzacji RLS na bezpiecznym środowisku testowym; nie wykonywać ich destrukcyjnie na produkcji.
7. Zweryfikować bezpieczeństwo widoków, funkcji SECURITY DEFINER i uprawnień per sygnatura/OID.
8. Porównać UUID i FK legacy-target przed uznaniem migracji danych za kompletną.

## Zasady bezpieczeństwa i zakres
- Dokumentacja nie zmienia zachowania gry. Nie zmieniać RPC, tabel, kolumn, polityk, ACL, triggerów, cron, kluczy ani Storage bez osobnego PR, testów, backupu i jawnej zgody.
- Nie usuwać obiektów na podstawie nazwy, zerowego row count, braku literalnego grep lub statusu „unused” indeksu bez analizy planów i obciążenia.
- Projekt komentarzy SQL w `supabase/review-only/20270101_documentation_comments_draft.sql` jest wyłącznie materiałem do przeglądu. Sygnatury z tego pliku zostały sprawdzone przez `to_regprocedure` i istnieją w aktualnym katalogu. Nie wykonano ich na bazie.
- W tym audycie nie wykonano DDL, DML, migracji, zmian RLS/ACL, triggerów, cron, deploy ani odłączenia Lovable.


## Weryfikacja uzupełniająca katalogu — wyniki per obiekt

- Inwentarz w sekcji 1 zawiera dokładnie **148 pozycji sygnatur**; liczba odpowiada liczbie funkcji publicznych zwróconych przez katalog PostgreSQL.
- RLS: **206 polityk na 56 tabelach**; dwie pozostałe tabele publiczne mają RLS włączone bez polityk (`device_account_bindings`, `main_admin_test_sessions`).
- Triggery: **43 unikalne triggery**. Widok `information_schema.triggers` zwraca 102 wiersze zdarzeń, ponieważ trigger wielozdarzeniowy/na wielu tabelach pojawia się w wielu wierszach — nie jest to 102 odrębnych triggerów.
- Widoki: wszystkie pięć ma potwierdzone `security_invoker=true` i właściciela `postgres`. `country_stats` ma SELECT dla `anon` i `authenticated`; pozostałe cztery mają SELECT dla `authenticated`, ale nie dla `anon`. To ogranicza ryzyko domyślnego omijania RLS przez widok właściciela, ale nadal trzeba sprawdzić bazowe uprawnienia/RLS i intencję publicznego dostępu do `country_stats`.
- Sygnatury funkcji wymienione w projekcie komentarzy SQL zostały zweryfikowane przez `to_regprocedure`; wszystkie 30 wskazanych sygnatur istnieje w katalogu w momencie kontroli. Treść komentarzy nadal wymaga review biznesowego przed zastosowaniem.


## Zamknięcie analizy semantycznej — 2027-01-01

Ta sekcja domyka dokumentację referencyjną na podstawie ponownego odczytu definicji wszystkich 148 sygnatur PostgreSQL oraz przeszukania kodu aplikacji. Nie jest to certyfikat bezpieczeństwa ani wynik testów runtime.

### 1. Przegląd zachowania funkcji — mapa modułów i skutków

Każda sygnatura została odczytana z `pg_proc` wraz z `pg_get_functiondef`, typem zwracanym, volatility, `prosecdef`, `proconfig` (search_path) i EXECUTE dla `anon`/ `authenticated`. Pełna lista sygnatur znajduje się wyżej. Funkcje pogrupowano semantycznie:

| Rodzina | Kontrakt / dane wejściowe | Główne skutki / zależności |
|---|---|---|
| `admin_*` | UUID użytkownika/państwa/regionu, wartości zasobów, JSON patch/konfiguracja, parametry treści | administracja profilami, rolami, krajami, regionami, okupacją, umowami, bonusami, sklepem, stronami CMS; część zapisuje `admin_actions` i/lub `transactions`; mutacje są chronione rolą admina i często gameplay lockiem |
| `build_*`, `upgrade_*`, `demolish_slot` | region, indeks slotu, kod produktu, lista celów JSON | walidacja możliwości zarządzania krajem, dostępności slotu, kosztów `shop_items`; aktualizacje `region_slots` i `transactions`; batch deleguje do logiki pojedynczych slotów |
| `purchase_*`, `charge_country` | państwo, kod przedmiotu, ilość / klucz idempotencji | zakupy jednostek/AA/elektrowni i pobieranie zasobów; zmiany bilansu/zasobów i dziennik transakcji |
| `transfer_*` | kraje źródłowy/docelowy, zasób/ilość, przy transferze wojsk także regiony | walidacja kontroli kraju i zasobów; aktualizacje obu stron i rejestr transakcji |
| `market_*` | ID oferty/negocjacji, ilość, cena jednostkowa lub łączna, akcja | tworzenie/aktualizacja/anulowanie ofert, negocjacje, zakupy i sprzedaż; blokady wierszy przy realizacji, rozliczenia zasobów, `market_sales`, audyt przez triggery; `market_expire_offers` jest także wywoływane cronem |
| `run_daily_economy` | data cyklu | nalicza cykl ekonomiczny na podstawie budynków, aktywności, bonusów i reguł kraju; zapisuje `economy_runs` oraz `transactions`; harmonogram jest w cron, nie w aplikacji web |
| `run_bilateral_agreements` | data cyklu | wybiera należne aktywne umowy, wykonuje transfery zasobów, rejestruje wykonania w `bilateral_agreement_runs`; wywoływana z cron |
| `launch_*` | kraj, kod rakiety, region/sloty, tryb/liczba | weryfikacja dostępu i zasobów wojskowych, tworzenie `missile_strikes` i aktualizacja zasobów/obrony; wariant salwy różni się liczbą celów/uderzeń |
| `winter_fest_*` | identyfikatory sesji/misji/przedmiotu, JSON odpowiedzi/targetu, waluta, klucz idempotencji | osobny subsystem eventu: portfele/ledger, zakupy, claimy, ekwipunek, nagrody, quiz, misje, głosowania, aktywności, rankingi i administracja; operacje mutujące sprawdzają okno eventu i/lub tożsamość/rolę |
| funkcje triggerów | rekord `NEW/OLD` i `TG_OP` | automatyczne synchronizacje, guardy, audyt, aktywność i event; nie są zwykłymi RPC klienta |
| helpery auth/odczytu | zwykle UUID lub brak argumentów | `is_admin`, `has_role`, `my_country_id`, `main_admin_exists`, `active_income_bonus`, `gameplay_lock_*` — wspólne kontrole/odczyty wykorzystywane przez RLS i funkcje biznesowe |

**Istotne reguły kontraktów:**
- Warianty `*_total` na rynku przyjmują cenę całkowitą; warianty bez sufiksu posługują się ceną jednostkową. To osobne kontrakty API.
- `winter_fest_purchase` ma dwie sygnatury; wariant z `p_payment_currency` pozwala jawnie wskazać walutę, a krótszy wariant deleguje/ustawia domyślną ścieżkę. Zachować oba overloady.
- Operacje eventowe używające `p_idempotency_key` opierają ochronę przed powtórnym naliczeniem o klucz żądania. Klient musi zachować ten klucz przy ponawianiu tej samej operacji, nie generować nowego dla retry.
- Funkcje z `RETURNS trigger` uruchamiają się przez trigger DB, a nie przez `supabase.rpc`.
- `admin_purge_player`, `admin_delete_country`, `admin_reset_update_log` i `reverse_last_daily_economy` mają skutki destrukcyjne/odwracające; nie uruchamiać ich w ramach testów dokumentacji.

### 2. Call-sites — potwierdzone w repozytorium aplikacji

Wyszukiwanie literalne `.rpc(` zwróciło bezpośrednie wywołania w następujących plikach. Lista poniżej zawiera nazwy RPC rozpoznane w kodzie; nie należy wnioskować, że pozostałe funkcje są nieużywane — mogą być wywoływane przez SQL/cron/trigger lub dynamiczny dispatch.

| Plik | Potwierdzone RPC / rola |
|---|---|
| `src/components/AppShell.tsx` | `winter_fest_grant_christmas_visit_reward` — nagroda za wizytę |
| `src/components/admin/AdminAppUiEditor.tsx` | `admin_save_app_ui_setting` |
| `src/components/admin/AdminContentStudio.tsx` | `admin_content_save_page`, `admin_content_delete_page` |
| `src/components/CountrySuggestions.tsx` | `suggest_country`, `cancel_country_suggestion`, `admin_review_country_suggestion` |
| `src/lib/admin-export.functions.ts` | `is_admin`, `has_role` — autoryzacja eksportu |
| `src/lib/admin.functions.ts` | `is_admin`, `has_role`, `admin_purge_player` |
| `src/lib/api.ts` | `main_admin_exists`, `admin_list_users` |
| `src/lib/deviceBinding.ts` | `claim_device` |
| `src/routes/auth.tsx` | `username_taken`, `suggest_country` |
| `src/routes/_authenticated/route.tsx` | `record_player_activity` |
| `src/routes/_authenticated/admin.tsx` | `main_admin_switch_test_country`, `admin_set_country_flag`, `admin_occupy_region`, `admin_revert_region_occupation`, `claim_main_admin`, `admin_create_country`, `admin_adjust_country`, `admin_assign_country`, `admin_create_region`, `admin_delete_region`, `demolish_slot`, `admin_set_region_aa`, `admin_delete_country`, `admin_grant_building`, `set_user_role`, `admin_upsert_shop_item`, `admin_toggle_shop_item` |
| `src/routes/_authenticated/panstwo.tsx` | `claim_main_admin` |
| `src/routes/_authenticated/regiony.tsx` | `upgrade_building_in_slot`, `build_in_slot`, `rename_region`, `demolish_slot` |
| `src/routes/_authenticated/winter-fest.tsx` | quiz, ranking, daily mission, shop, gift, inventory, mission, wallet and event-admin RPC; includes dynamic wallet RPC dispatch |

**Dynamic RPC dispatch:** `winter-fest.tsx` constructs `rpcName` based on `adminWalletMode` and passes `args` to `rpc(rpcName,args)`. This is not a missing call-site: the mode selects the admin wallet grant/set operations. The two concrete server functions are `winter_fest_admin_adjust_wallet` and `winter_fest_admin_set_country_wallet` or their country/user variants depending on selected admin scope; verify the exact branch in UI before changing either contract. The grep found one dynamic `rpcName` dispatch site.

Dodatkowo wyszukiwanie `rpc(` wykazało call-sites w `rynek.tsx`, `umowy.tsx`, `transfer.tsx` i `sklep.tsx` poprzez wspólny helper `rpc` z `src/lib/api.ts`. Wskazuje to na dodatkowe wywołania rynku, umów, transferów i zakupów, które nie są widoczne w literalnym `supabase.rpc(` grep.

### 3. JSON/JSONB — kontrakty potwierdzone i granice

| Pole | Potwierdzony kształt / walidacja | Konsument lub producent |
|---|---|---|
| `admin_content_pages.blocks` | JSON array, maks. 100 bloków; typy `heading`, `text`, `notice`, `button`, `divider`, `stat`; limity długości tekstu/label/value/href sprawdzane przez RPC | `admin_content_save_page`, AdminContentStudio |
| `winter_fest_quiz_questions.options` | tablica opcji; `correct_option` smallint, wartość -1 oznacza „wszystkie poprawne” w UI | `winter_fest_admin_save_quiz_question`, `winter-fest.tsx` |
| `winter_fest_submit_country_quiz.p_answers` | tablica obiektów `{question_id, answer}`; odpowiedzi liczbowe | klient quizu i RPC submit |
| `winter_fest_item_uses.target` | obiekt docelowy zależny od typu przedmiotu; nie ma jednego globalnego schematu | `winter_fest_use_item` |
| `winter_fest_loot_rewards.payload` | payload zależny od typu nagrody; UI rozpoznaje m.in. `item_id`, `building_id`, `reward_id` | otwieranie worka/nagrody i rozmieszczanie inventory |
| `winter_fest_inventory.metadata`, `winter_fest_country_inventory.metadata`, `winter_fest_effects.metadata`, `winter_fest_shop_items.metadata` | metadane zależne od item_type/efektu; nie sprowadzać do jednego interfejsu | event shop, inventory i efekty |
| `transactions.details`, `admin_actions.details`, `app_update_log.details`, `market_audit_events.details`, `winter_fest_audit_log.details` | obiekty zdarzeń zależne od `kind/action/event_type`; wymagają wariantów per zdarzenie | historia ekonomii, admina, rynku i eventu |
| `economy_runs.summary` | podsumowanie cyklu ekonomicznego; pola zależne od wersji implementacji ekonomii | `run_daily_economy`, panel/admin |
| `missile_strikes.destroyed` | zapis szczegółów zniszczeń; typ JSONB, renderowany jako wynik ataku | `launch_*`, GameAlerts |
| `winter_fest_activity_sessions.result`, `winter_fest_item_uses.result`, `winter_fest_gift_openings.rewards`, `winter_fest_quiz_reset_archive.archived_sessions` | wynik/archiwum złożone, różne kontrakty | aktywności, przedmioty, nagrody, reset quizu |
| `app_ui_settings.settings`, `winter_fest_events.settings` | konfiguracja UI/eventu; klucze zależą od konkretnego komponentu i wersji | ustawienia UI i event config |

Nie wszystkie klucze JSON zostały tu spisane, ponieważ część zależy od wariantu nagrody, itemu, typu transakcji albo historycznej wersji funkcji. Dokumentacja wskazuje granice kontraktu i źródła; nie wymyśla wspólnego schematu dla heterogenicznych JSONB.

### 4. Pola tekstowe typu status/kind/action — potwierdzone wartości

- `country_suggestions.status`: UI jawnie obsługuje `PENDING`, `ACCEPTED`, `REJECTED`.
- `admin_content_pages.scope_type`: `global`, `event`; `status`: `draft`, `published`, `archived`; `access_level`: `public`, `authenticated`, `admin`. Walidowane w `admin_content_save_page`.
- `winter_fest_missions.mission_type`: `daily`, `permanent`; `verification`: `automatic`, `admin` — typy TS w UI.
- `winter_fest_shop_items.currency` / `winter_fest_transactions.currency`: UI używa `snowflakes`, `candy_canes`.
- `winter_fest_claim_december_31_entry_gift` zwraca status `granted` albo `already_received`.
- `transactions.kind`, `admin_actions.action`, `market_audit_events.event_type`, `market_offers.status`, `market_negotiations.status`, `bilateral_agreements.status`, `bilateral_agreement_runs.status`, `missile_strikes.result`, `region_occupations.event_type`, `winter_fest_activity_sessions.status`, `winter_fest_mission_submissions.status` są kolumnami tekstowymi, nie enumami SQL. Nie wpisywać niepełnej listy wartości jako zamkniętego słownika; nowe i historyczne wartości mogą być wprowadzane przez inne funkcje/migracje.

### 5. RLS i bezpieczeństwo — finalne ustalenia oraz ograniczenia testów

- 206 polityk obejmuje 56 tabel; 58/58 tabel ma RLS enabled. Dwie tabele bez polityk to default-deny dla zwykłych ról: `device_account_bindings`, `main_admin_test_sessions`.
- Przykładowe zasady własności: profile/role własne lub admin; `ai_advisor_conversations` i `ai_advisor_memory` tylko właściciel; sugestie własne lub admin; umowy tylko strony/admin; transakcje tylko własne państwo/admin; rynek tylko uczestnicy/admin; Winter Fest inventory/wallet/claims/transactions owner-read, z osobnymi politykami admin-read historii.
- `admin_content_pages` SELECT dopuszcza opublikowane strony public/authenticated oraz adminów; status i access_level są sprawdzane w predykacie.
- Polityki RESTRICTIVE Winter Fest nakładają dodatkowy warunek okna eventu. Nie usuwać ani nie łączyć ich automatycznie.
- Wszystkie 5 widoków ma `security_invoker=true`. `country_stats` ma SELECT dla anon i authenticated; pozostałe cztery wyłącznie authenticated.
- Funkcje SECURITY DEFINER zostały przejrzane pod kątem występowania typowych wywołań `auth.uid()`, `is_admin()`, `has_role()`, `assert_can_manage()` i ustawienia search_path. To przegląd statyczny; brak tekstowego tokenu nie dowodzi braku zabezpieczenia, a obecność tokenu nie dowodzi poprawności kontroli.
- Nie wykonano testów impersonacji ról ani testów CRUD RLS na produkcyjnych danych. Tego nie należy robić na aktywnej bazie bez odizolowanego konta testowego/środowiska i planu sprzątnięcia.

### 6. Kryterium zamknięcia dokumentacji

**Zamknięte jako zadanie dokumentacyjne:** inwentarz tabel/kolumn, relacji, funkcji/sygnatur, funkcji/triggerów, widoków, polityk, cron, głównych call-sites, dynamicznego RPC dispatch, głównych kontraktów JSONB i potwierdzonych statusów. Dokumentacja ma wskazane ograniczenia i niepewności.

**Nie jest częścią zamknięcia dokumentacji i nie została wykonana:** zmiana ACL/RLS, naprawianie potencjalnych błędów logiki, testy penetracyjne, testy regresji gry, porównanie pełnych UUID legacy-target, migracja lub wdrożenie. To osobne prace operacyjne/programistyczne, nie „sprzątanie dokumentacji”.

Po tym wpisie nie planuję kolejnych zmian dokumentacyjnych w ramach tej części, chyba że przyszła zmiana kodu/bazy zmieni kontrakt. Wszystkie istniejące uwagi „wymaga potwierdzenia” pozostają jawne i nie są przedstawiane jako fakty.
