# Winter Fest — podział na moduły

## Cel i zakres

Winter Fest pozostaje częścią istniejącego schematu `public`. Ten dokument porządkuje odpowiedzialność funkcji, tabel i dokumentacji. Nie oznacza fizycznego przenoszenia obiektów PostgreSQL do nowych schematów ani zmiany nazw RPC.

**Zasada kompatybilności:** zachować obecne nazwy tabel, sygnatury RPC, relacje, triggery, polityki RLS, uprawnienia, harmonogramy i zachowanie gry. Każda przyszła zmiana implementacyjna wymaga osobnego przeglądu zależności oraz testów.

## Moduły funkcjonalne

### 1. `winter_fest_core` — cykl życia wydarzenia

Odpowiedzialność: konfiguracja wydarzenia, dostępność, flagi funkcji, kontrola okna wydarzenia i synchronizacja stanu.

Tabele:
- `winter_fest_events`
- `winter_fest_feature_flags`
- `winter_fest_audit_log`

Funkcje:
- `winter_fest_access_allowed()`
- `winter_fest_enforce_access_window()`
- `winter_fest_open_activity(text, date, timestamptz, timestamptz)`
- `winter_fest_resolve_activity(uuid)`
- `winter_fest_sync_region_title_owner()`

### 2. `winter_fest_missions` — misje i ich weryfikacja

Odpowiedzialność: katalog misji, dzienne przypisania, zgłoszenia, zatwierdzanie i rejestrowanie ukończeń.

Tabele:
- `winter_fest_missions`
- `winter_fest_mission_assignments`
- `winter_fest_mission_completions`
- `winter_fest_mission_submissions`
- `winter_fest_login_streaks`

Funkcje:
- `winter_fest_get_daily_mission()`
- `winter_fest_claim_daily()`
- `winter_fest_claim_mission(text)`
- `winter_fest_submit_mission(text, text)`
- `winter_fest_complete_flag_mission_for_country(uuid)`
- `winter_fest_complete_fortification_mission()`
- `winter_fest_complete_fresh_air_mission()`
- `winter_fest_sync_flag_mission()`
- `winter_fest_admin_complete_mission(uuid, text)`
- `winter_fest_admin_undo_mission(uuid, text)`
- `winter_fest_admin_restore_daily(uuid)`
- `winter_fest_admin_get_player_daily_missions(uuid)`
- `winter_fest_admin_get_player_mission_status(uuid)`
- `winter_fest_admin_get_player_pending_missions(uuid)`
- `winter_fest_admin_save_mission(...)`
- `winter_fest_admin_review_submission(uuid, boolean, text)` — nazwa w bazie: `winter_fest_review_submission`

### 3. `winter_fest_quiz` — quizy

Odpowiedzialność: pytania, sesje, losowanie, odpowiedzi, rankingi oraz bezpieczny reset i archiwizacja.

Tabele:
- `winter_fest_quiz_questions`
- `winter_fest_quiz_sessions`
- `winter_fest_quiz_user_drawn_questions`
- `winter_fest_quiz_reset_archive`

Funkcje:
- `winter_fest_start_country_quiz()`
- `winter_fest_check_country_quiz_answer(uuid, uuid, integer)`
- `winter_fest_submit_country_quiz(uuid, jsonb)`
- `winter_fest_get_quiz_rankings(integer)`
- `winter_fest_admin_save_quiz_question(...)`
- `winter_fest_admin_delete_quiz_question(uuid)`
- `winter_fest_admin_reset_country_quiz(uuid)`
- `winter_fest_admin_undo_country_quiz_reset(uuid)`
- `winter_fest_admin_set_quiz_visibility(boolean)`

### 4. `winter_fest_economy` — waluty i sklep wydarzenia

Odpowiedzialność: salda, księgowanie transakcji, zakupy i administracyjne korekty portfeli.

Tabele:
- `winter_fest_wallets`
- `winter_fest_transactions`
- `winter_fest_shop_items`

Funkcje:
- `winter_fest_purchase(text, text)`
- `winter_fest_purchase(text, text, text)`
- `winter_fest_admin_adjust_wallet(uuid, text, bigint, text, text)`
- `winter_fest_admin_adjust_country_wallet(uuid, text, bigint, text, text)`
- `winter_fest_admin_set_country_wallet(uuid, text, bigint, text, text)`
- `winter_fest_admin_save_shop_item(...)`

### 5. `winter_fest_inventory` — przedmioty i nagrody

Odpowiedzialność: ekwipunek użytkowników i państw, pule nagród, prezenty, otwieranie i używanie przedmiotów.

Tabele:
- `winter_fest_inventory`
- `winter_fest_country_inventory`
- `winter_fest_loot_rewards`
- `winter_fest_gift_openings`
- `winter_fest_entry_gifts`
- `winter_fest_item_uses`
- `winter_fest_effects`

Funkcje:
- `winter_fest_open_gift_bag(uuid, text)`
- `winter_fest_open_country_gift(uuid, text)`
- `winter_fest_use_item(uuid, jsonb, text)`
- `winter_fest_claim_december_31_entry_gift()`
- `winter_fest_grant_christmas_visit_reward()`
- `winter_fest_admin_save_loot_reward(...)`
- `winter_fest_admin_grant_holiday_title(uuid)`
- `winter_fest_enforce_elf_country_limit()`

### 6. `winter_fest_gameplay` — aktywności na mapie i rywalizacja

Odpowiedzialność: aktywności i głosowania, rozmieszczenie obiektów, rakiety, blokady oraz tytuły państw i regionów.

Tabele:
- `winter_fest_activity_sessions`
- `winter_fest_activity_votes`
- `winter_fest_country_rockets`
- `winter_fest_country_titles`
- `winter_fest_placements`
- `winter_fest_region_titles`
- `winter_fest_rocket_locks`

Funkcje:
- `winter_fest_cast_vote(uuid, text)`
- `winter_fest_check_all_regions_named()`
- `winter_fest_get_ranking(integer)`
- `winter_fest_get_rankings(integer)`
- `winter_fest_get_rocket_targets()`
- `winter_fest_assign_winter_ruler(uuid, uuid)`
- `winter_fest_place_reward(uuid, uuid)`
- `winter_fest_send_country_gift(uuid)`
- `winter_fest_guard_rocket_rebuild()`
- `winter_fest_guard_snow_fort()`
- `winter_fest_mark_daily_fortification()`
- `winter_fest_mark_daily_transfer()`

## Warstwa administracyjna

Funkcje z prefiksem `winter_fest_admin_` pozostają interfejsem administracyjnym, ale ich logika domenowa należy do odpowiedniego modułu powyżej. Nie tworzymy osobnego schematu ani wspólnego „admin module” w bazie tylko ze względu na prefiks. Każda funkcja administracyjna musi zachować obecne kontrole roli, walidację wejścia, audyt i ograniczenia dostępu.

## Obiekty współdzielone i zależności

Winter Fest integruje się z istniejącymi obiektami platformy:
- `auth.users` i `public.profiles` — tożsamość i właściciel danych;
- `public.countries` i `public.regions` — stan świata gry;
- `public.economy_bonuses` oraz inne obiekty ekonomii — premie i efekty;
- mechanizmy blokady rozgrywki i okna dostępu — globalne reguły dostępności.

Te zależności pozostają poza granicą własności Winter Fest. Nie kopiować ich do modułu wydarzenia.

## Zasady dalszego rozwoju

1. Nowa tabela lub funkcja Winter Fest musi mieć wskazany jeden moduł właścicielski.
2. Funkcja może wywoływać inny moduł przez istniejący interfejs, ale nie powinna dublować jego logiki.
3. Nie zmieniać nazw ani sygnatur istniejących RPC bez równoczesnej aktualizacji wszystkich klientów i testów.
4. Zachować istniejące RLS, restrictive policies, uprawnienia i triggery; refaktoryzacja nie jest pretekstem do ich upraszczania.
5. Przy zmianach `SECURITY DEFINER` sprawdzić właściciela, `search_path`, jawne kwalifikowanie obiektów, autoryzację użytkownika i grants.
6. Zmiany schematu wykonywać osobno, przez kontrolowaną migrację, z testami regresji i planem rollbacku.
7. Nie zmieniać historii migracji ani `supabase/config.toml` w ramach tego porządkowania — trwają prace migracyjne związane z Lovable.

## Zakres tego PR

Ten PR wprowadza wyłącznie dokumentację granic modułów Winter Fest. Nie zmienia schematu bazy, danych, funkcji, polityk, uprawnień, triggerów, harmonogramów ani kodu aplikacji.
