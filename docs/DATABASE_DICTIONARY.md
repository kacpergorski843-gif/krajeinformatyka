# Słownik bazy danych — KrajeInformatyka

> Snapshot schematu docelowej bazy Supabase `okgm...`, odczyt tylko do odczytu.

## Zakres
- Obiekty tabelaryczne z kolumnami: **63** (zawiera tabele bazowe; widoki należy odróżniać na podstawie katalogu PostgreSQL).
- Kolumny podano w kolejności z katalogu `information_schema`; typy są typami SQL.
- Opisy biznesowe są podane wyłącznie tam, gdzie istnieje potwierdzenie w kodzie lub dokumentacji. W pozostałych przypadkach opis oznaczono jako wymagający weryfikacji.
- `nullable` nie jest walidacją biznesową; `numeric` nie określa jednostki bez potwierdzenia w logice gry.

### `admin_actions`

- **Moduł:** Ekonomia i administracja.
- **Opis:** Dziennik działań administracyjnych.
- **Kolumny:** id (uuid), actor_id (uuid), country_id (uuid), action (text), details (jsonb), created_at (timestamp with time zone)

### `admin_content_pages`

- **Moduł:** Moduł do potwierdzenia.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), scope_type (text), scope_id (text), slug (text), title (text), description (text), status (text), access_level (text), sort_order (integer), blocks (jsonb), created_by (uuid), updated_by (uuid), created_at (timestamp with time zone), updated_at (timestamp with time zone)

### `ai_advisor_conversations`

- **Moduł:** Moduł do potwierdzenia.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), user_id (uuid), country_id (uuid), role (text), content (text), created_at (timestamp with time zone)

### `ai_advisor_memory`

- **Moduł:** Moduł do potwierdzenia.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), user_id (uuid), country_id (uuid), memory (text), created_at (timestamp with time zone)

### `app_maintenance_mode`

- **Moduł:** Moduł do potwierdzenia.
- **Opis:** Konfiguracja trybu konserwacji i blokady rozgrywki.
- **Kolumny:** id (smallint), enabled (boolean), updated_at (timestamp with time zone), pages (ARRAY), message_title (text), message_body (text), hide_site (boolean), hidden_apps (ARRAY), gameplay_lock (boolean)

### `app_ui_settings`

- **Moduł:** Moduł do potwierdzenia.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** setting_key (text), settings (jsonb), updated_at (timestamp with time zone), updated_by (uuid)

### `app_update_log`

- **Moduł:** Ekonomia i administracja.
- **Opis:** Dziennik aktualizacji aplikacji.
- **Kolumny:** id (uuid), source (text), actor_id (uuid), actor_label (text), summary (text), details (jsonb), created_at (timestamp with time zone)

### `bilateral_agreement_runs`

- **Moduł:** Rynek i umowy.
- **Opis:** Rejestr wykonań umów; dalsza weryfikacja zależności harmonogramu jest wymagana.
- **Kolumny:** id (uuid), agreement_id (uuid), run_date (date), status (text), created_at (timestamp with time zone)

### `bilateral_agreements`

- **Moduł:** Rynek i umowy.
- **Opis:** Umowy dwustronne między państwami; mechanika jest używana przez aplikację.
- **Kolumny:** id (uuid), country_a_id (uuid), country_b_id (uuid), a_resource (text), a_amount (numeric), b_resource (text), b_amount (numeric), interval_days (integer), next_run_date (date), ends_at (date), status (text), created_by (uuid), cancelled_by (uuid), cancelled_at (timestamp with time zone), created_at (timestamp with time zone), a_balance (numeric), a_coal (numeric), a_oil (numeric), a_copper (numeric), a_iron (numeric), a_uranium (numeric), b_balance (numeric), b_coal (numeric), b_oil (numeric), b_copper (numeric), b_iron (numeric), b_uranium (numeric)

### `countries`

- **Moduł:** Stan podstawowy gry.
- **Opis:** Państwa i ich podstawowy stan gry. Potwierdzone w kodzie i dokumentacji projektu.
- **Kolumny:** id (uuid), name (text), flag (text), balance (numeric), coal (numeric), oil (numeric), copper (numeric), iron (numeric), uranium (numeric), aa_defense (numeric), missile_1 (numeric), missile_2 (numeric), missile_3 (numeric), soldier_packs (numeric), tank_packs (numeric), created_at (timestamp with time zone), indestructible_buildings (boolean)

### `country_stats`

- **Moduł:** Moduł do potwierdzenia.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** country_id (uuid), name (text), flag (text), balance (numeric), coal (numeric), oil (numeric), copper (numeric), iron (numeric), uranium (numeric), aa_defense (numeric), missile_1 (numeric), missile_2 (numeric), missile_3 (numeric), soldier_packs (numeric), tank_packs (numeric), war_votes (numeric), regions_count (bigint), gross_income (numeric), coal_upkeep (numeric), coal_prod (numeric), oil_prod (numeric), copper_prod (numeric), iron_prod (numeric), uranium_prod (numeric), forts (bigint), military_value (numeric), fort_votes (integer), total_votes (integer), vote_potential (numeric), region_aa_total (numeric)

### `country_suggestions`

- **Moduł:** Moduł do potwierdzenia.
- **Opis:** Sugestie dotyczące państw; wykorzystywane w interfejsie.
- **Kolumny:** id (uuid), user_id (uuid), name (text), note (text), status (text), country_id (uuid), reviewed_by (uuid), reviewed_at (timestamp with time zone), created_at (timestamp with time zone)

### `device_account_bindings`

- **Moduł:** Moduł do potwierdzenia.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** device_id (uuid), user_id (uuid), created_at (timestamp with time zone)

### `economy_bonuses`

- **Moduł:** Ekonomia i administracja.
- **Opis:** Bonusy ekonomiczne wykorzystywane przez logikę gry.
- **Kolumny:** id (uuid), percent (numeric), starts_at (timestamp with time zone), ends_at (timestamp with time zone), created_by (uuid), created_at (timestamp with time zone), country_id (uuid)

### `economy_runs`

- **Moduł:** Ekonomia i administracja.
- **Opis:** Historia uruchomień cykli ekonomicznych; nie jest sama w sobie źródłem sald.
- **Kolumny:** id (uuid), run_date (date), ran_at (timestamp with time zone), triggered_by (uuid), summary (jsonb), run_number (smallint)

### `main_admin_test_sessions`

- **Moduł:** Moduł do potwierdzenia.
- **Opis:** Sesje testowe głównego administratora.
- **Kolumny:** user_id (uuid), original_country_id (uuid), active_test_country_id (uuid), updated_at (timestamp with time zone)

### `market_audit_events`

- **Moduł:** Rynek i umowy.
- **Opis:** Zdarzenia audytowe rynku.
- **Kolumny:** id (bigint), offer_id (uuid), negotiation_id (uuid), event_type (text), actor_country_id (uuid), counterparty_country_id (uuid), resource (text), quantity (numeric), total_price (numeric), details (jsonb), created_at (timestamp with time zone)

### `market_negotiations`

- **Moduł:** Rynek i umowy.
- **Opis:** Dane negocjacji rynkowych; występują odwołania w kodzie.
- **Kolumny:** id (uuid), offer_id (uuid), buyer_country_id (uuid), quantity (numeric), unit_price (numeric), last_offer_by (text), status (text), expires_at (timestamp with time zone), created_at (timestamp with time zone), updated_at (timestamp with time zone), total_price (numeric)

### `market_offers`

- **Moduł:** Rynek i umowy.
- **Opis:** Oferty na rynku gry; wykorzystywane przez aplikację.
- **Kolumny:** id (uuid), seller_country_id (uuid), resource (text), quantity_total (numeric), quantity_remaining (numeric), unit_price (numeric), created_at (timestamp with time zone), expires_at (timestamp with time zone), status (text), total_price_remaining (numeric)

### `market_price_history`

- **Moduł:** Moduł do potwierdzenia.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** resource (text), created_at (timestamp with time zone), unit_price (numeric), quantity (numeric), total_price (numeric)

### `market_sales`

- **Moduł:** Rynek i umowy.
- **Opis:** Historia sprzedaży na rynku.
- **Kolumny:** id (uuid), offer_id (uuid), seller_country_id (uuid), buyer_country_id (uuid), resource (text), quantity (numeric), unit_price (numeric), total_price (numeric), created_at (timestamp with time zone)

### `missile_strikes`

- **Moduł:** Moduł do potwierdzenia.
- **Opis:** Rejestr uderzeń rakietowych.
- **Kolumny:** id (uuid), attacker_country_id (uuid), defender_country_id (uuid), region_id (uuid), region_name (text), missile_code (text), result (text), aa_defense (numeric), destroyed (jsonb), actor_id (uuid), created_at (timestamp with time zone), region_aa (numeric), required_aa (numeric), salvo_index (integer)

### `player_activity`

- **Moduł:** Moduł do potwierdzenia.
- **Opis:** Aktywność graczy.
- **Kolumny:** user_id (uuid), last_seen_at (timestamp with time zone)

### `profiles`

- **Moduł:** Stan podstawowy gry.
- **Opis:** Profile użytkowników aplikacji.
- **Kolumny:** id (uuid), email (text), display_name (text), country_id (uuid), created_at (timestamp with time zone), username (text)

### `public_ranking`

- **Moduł:** Moduł do potwierdzenia.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** country_id (uuid), name (text), flag (text), gross_income (numeric), military_value (numeric), war_votes (numeric), regions_count (integer)

### `region_control_state`

- **Moduł:** Moduł do potwierdzenia.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** region_id (uuid), region_name (text), owner_country_id (uuid), owner_country_name (text), controller_country_id (uuid), controller_country_name (text), is_occupied (boolean)

### `region_occupations`

- **Moduł:** Stan podstawowy gry.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), region_id (uuid), previous_country_id (uuid), current_country_id (uuid), occupied_at (timestamp with time zone), actor_id (uuid), event_type (text)

### `region_slots`

- **Moduł:** Stan podstawowy gry.
- **Opis:** Sloty budynków w regionach.
- **Kolumny:** id (uuid), region_id (uuid), slot_index (smallint), building (USER-DEFINED), created_at (timestamp with time zone), built_at (timestamp with time zone), built_by (uuid)

### `regions`

- **Moduł:** Stan podstawowy gry.
- **Opis:** Regiony należące do państw; część modelu terytorialnego gry.
- **Kolumny:** id (uuid), country_id (uuid), name (text), created_at (timestamp with time zone), aa_defense (numeric), owner_country_id (uuid)

### `shop_items`

- **Moduł:** Moduł do potwierdzenia.
- **Opis:** Definicje przedmiotów sklepu gry.
- **Kolumny:** code (text), name (text), category (text), description (text), building (USER-DEFINED), cost_kr (numeric), cost_coal (numeric), cost_oil (numeric), cost_copper (numeric), cost_iron (numeric), cost_uranium (numeric), income_kr (numeric), upkeep_coal (numeric), produces (text), produces_amount (numeric), sort_order (integer), active (boolean)

### `transactions`

- **Moduł:** Ekonomia i administracja.
- **Opis:** Historia operacji ekonomicznych. Nie traktować automatycznie jako źródła aktualnego salda.
- **Kolumny:** id (uuid), country_id (uuid), kind (text), label (text), amount_kr (numeric), details (jsonb), actor_id (uuid), created_at (timestamp with time zone)

### `user_roles`

- **Moduł:** Stan podstawowy gry.
- **Opis:** Przypisania ról aplikacyjnych użytkownikom; role projektu obejmują PLAYER, ADMIN i MAIN_ADMIN.
- **Kolumny:** id (uuid), user_id (uuid), role (USER-DEFINED)

### `winter_fest_activity_sessions`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), event_id (text), activity_type (text), session_date (date), starts_at (timestamp with time zone), ends_at (timestamp with time zone), status (text), target_votes (integer), result (jsonb), created_at (timestamp with time zone)

### `winter_fest_activity_votes`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), session_id (uuid), user_id (uuid), vote_value (text), created_at (timestamp with time zone)

### `winter_fest_audit_log`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), event_id (text), actor_id (uuid), target_user_id (uuid), action (text), entity_type (text), entity_id (text), details (jsonb), created_at (timestamp with time zone)

### `winter_fest_claims`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), user_id (uuid), claim_type (text), claim_key (text), snowflakes (integer), candy_canes (integer), created_at (timestamp with time zone)

### `winter_fest_country_inventory`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), event_id (text), country_id (uuid), item_id (text), quantity (integer), metadata (jsonb), acquired_at (timestamp with time zone), updated_at (timestamp with time zone)

### `winter_fest_country_rockets`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** country_id (uuid), quantity (integer), updated_at (timestamp with time zone)

### `winter_fest_country_titles`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** country_id (uuid), title_id (text), title_name (text), bonus_percent (numeric), granted_at (timestamp with time zone), expires_at (timestamp with time zone), granted_by (uuid)

### `winter_fest_effects`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), event_id (text), user_id (uuid), effect_type (text), source_item_id (text), starts_at (timestamp with time zone), ends_at (timestamp with time zone), metadata (jsonb), created_at (timestamp with time zone)

### `winter_fest_entry_gifts`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** user_id (uuid), gift_date (date), created_at (timestamp with time zone)

### `winter_fest_events`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (text), title (text), starts_at (timestamp with time zone), ends_at (timestamp with time zone), timezone (text), status (text), settings (jsonb), created_at (timestamp with time zone), updated_at (timestamp with time zone)

### `winter_fest_feature_flags`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** event_id (text), quiz_visible (boolean), updated_at (timestamp with time zone), updated_by (uuid)

### `winter_fest_gift_openings`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), event_id (text), user_id (uuid), inventory_id (uuid), idempotency_key (text), rewards (jsonb), created_at (timestamp with time zone)

### `winter_fest_inventory`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), event_id (text), user_id (uuid), item_id (text), quantity (integer), acquired_at (timestamp with time zone), expires_at (timestamp with time zone), metadata (jsonb)

### `winter_fest_item_uses`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), event_id (text), user_id (uuid), inventory_id (uuid), item_id (text), target (jsonb), result (jsonb), idempotency_key (text), used_at (timestamp with time zone)

### `winter_fest_login_streaks`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** user_id (uuid), last_claim_date (date), streak_days (integer), updated_at (timestamp with time zone)

### `winter_fest_loot_rewards`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (text), event_id (text), name (text), reward_type (text), weight (numeric), payload (jsonb), active (boolean), created_at (timestamp with time zone), updated_at (timestamp with time zone)

### `winter_fest_mission_assignments`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), user_id (uuid), mission_id (text), assigned_on (date), created_at (timestamp with time zone)

### `winter_fest_mission_completions`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), user_id (uuid), mission_id (text), completion_key (text), completed_at (timestamp with time zone)

### `winter_fest_mission_submissions`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), user_id (uuid), mission_id (text), mission_date (date), proof (text), status (text), reviewed_by (uuid), reviewed_at (timestamp with time zone), review_note (text), created_at (timestamp with time zone)

### `winter_fest_missions`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (text), title (text), description (text), mission_type (text), verification (text), snowflakes_reward (integer), candy_reward (integer), active (boolean), created_at (timestamp with time zone), available_on (date)

### `winter_fest_placements`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), event_id (text), user_id (uuid), country_id (uuid), region_id (uuid), item_id (text), production_per_day (numeric), production_currency (text), placed_at (timestamp with time zone), consumption_per_day (numeric), consumption_currency (text)

### `winter_fest_quiz_questions`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), event_id (text), question (text), options (jsonb), correct_option (smallint), active (boolean), created_by (uuid), created_at (timestamp with time zone), updated_at (timestamp with time zone)

### `winter_fest_quiz_reset_archive`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), event_id (text), country_id (uuid), actor_id (uuid), session_date (date), archived_sessions (jsonb), reset_count (integer), created_at (timestamp with time zone), undone_at (timestamp with time zone)

### `winter_fest_quiz_sessions`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), event_id (text), user_id (uuid), session_date (date), question_ids (ARRAY), started_at (timestamp with time zone), expires_at (timestamp with time zone), submitted_at (timestamp with time zone), score (smallint)

### `winter_fest_quiz_user_drawn_questions`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** event_id (text), user_id (uuid), question_id (uuid), first_drawn_at (timestamp with time zone), first_session_id (uuid)

### `winter_fest_region_titles`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), region_id (uuid), title_id (text), title_name (text), bonus_percent (numeric), granted_by (uuid), granted_at (timestamp with time zone), economy_bonus_id (uuid)

### `winter_fest_rocket_locks`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** region_id (uuid), slot_index (smallint), locked_until (timestamp with time zone), attacker_country_id (uuid), destroyed_building (text), created_at (timestamp with time zone)

### `winter_fest_shop_items`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (text), event_id (text), name (text), description (text), price (bigint), currency (text), item_type (text), stock_limit (integer), daily_limit (integer), active (boolean), metadata (jsonb), updated_at (timestamp with time zone), secondary_price (bigint), secondary_currency (text)

### `winter_fest_transactions`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** id (uuid), event_id (text), user_id (uuid), currency (text), amount (bigint), balance_after (bigint), transaction_type (text), reference_type (text), reference_id (text), idempotency_key (text), metadata (jsonb), created_at (timestamp with time zone)

### `winter_fest_wallets`

- **Moduł:** Winter Fest.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** user_id (uuid), snowflakes (bigint), candy_canes (bigint), updated_at (timestamp with time zone)

### `world_country_stats`

- **Moduł:** Moduł do potwierdzenia.
- **Opis:** Znaczenie biznesowe wymaga potwierdzenia w kodzie aplikacji, funkcjach SQL, triggerach i RLS.
- **Kolumny:** country_id (uuid), name (text), flag (text), balance (numeric), coal (numeric), oil (numeric), copper (numeric), iron (numeric), uranium (numeric), aa_defense (numeric), missile_1 (numeric), missile_2 (numeric), missile_3 (numeric), soldier_packs (numeric), tank_packs (numeric), war_votes (numeric), fort_votes (integer), total_votes (integer), regions_count (bigint), gross_income (numeric), coal_upkeep (numeric), coal_prod (numeric), oil_prod (numeric), copper_prod (numeric), iron_prod (numeric), uranium_prod (numeric), forts (bigint), military_value (numeric), vote_potential (numeric), region_aa_total (numeric)

## Zasady bezpieczeństwa interpretacji

- Nie usuwaj tabel ani kolumn na podstawie braku rekordów lub braku prostego odwołania w UI.
- Przed zmianą sprawdź zależności FK, funkcje SQL/RPC, triggery, RLS, cron, Realtime i wywołania aplikacji.
- Pola JSON/JSONB wymagają osobnego opisu payloadu.
- Pola status/type/kind/source wymagają listy wartości i opisu przejść stanów.
- Po każdej zatwierdzonej zmianie schematu odśwież ten słownik.
