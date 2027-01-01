# Katalog funkcji Supabase — projekt docelowy

Projekt: `okgmokxndszzsugqlypm`. Dane sygnatur, typów zwracanych, języka, SECURITY DEFINER/INVOKER, ustawień funkcji i EXECUTE odczytano z katalogów PostgreSQL. Katalog jest inwentaryzacją techniczną, nie pełnym opisem kontraktu produktu.

## Zasady czytania

- **RPC** — funkcja z argumentami, która może być wywoływana z PostgREST; faktyczne użycie trzeba potwierdzić w kodzie.
- **Trigger** — funkcja zwracająca `trigger`; uruchamia ją przypięty trigger, nie klient jako zwykłe RPC.
- **Helper** — funkcja pomocnicza, którą mogą wywoływać inne funkcje lub polityki.
- **SECURITY DEFINER** — działa z uprawnieniami właściciela; wymaga kontroli autoryzacji wewnątrz funkcji i bezpiecznego search_path.
- **EXECUTE** — grant nie dowodzi, że aplikacja faktycznie wywołuje funkcję.

## Funkcje z opisem potwierdzonym przez definicję SQL

| Funkcja | Rola / zachowanie zaobserwowane w definicji |
|---|---|
| `active_income_bonus()` | Zwraca JSONB z najwcześniej kończącym się aktywnym bonusem ekonomicznym lub obiekt z zerowym bonusem. SECURITY DEFINER, pusty search_path, EXECUTE dla anon i authenticated. |
| `admin_adjust_country(uuid,jsonb,text)` | Zmienia whitelistę pól państwa, pomija `aa_defense`, synchronizuje AA i zapisuje różnicę w `admin_actions` oraz `transactions`. Wymaga administratora i respektuje blokadę rozgrywki. |
| `admin_assign_country(uuid,uuid)` | Przypisuje państwo do profilu użytkownika i zapisuje działanie administracyjne; sprawdza administratora i blokadę rozgrywki. |
| `admin_cancel_bilateral_agreement(uuid)` | Blokuje rekord umowy, wymaga statusu ACTIVE, ustawia CANCELLED i zapisuje akcję admina. |
| `admin_content_save_page(...)` | Tworzy/aktualizuje stronę treści; waliduje zakres, slug, tytuł, status, poziom dostępu i strukturę bloków JSON. |
| `admin_content_delete_page(uuid)` | Usuwa stronę treści po sprawdzeniu roli ADMIN/MAIN_ADMIN. |
| `admin_create_bilateral_agreement(...)` | Tworzy umowę dwustronną w modelu zasób+kwota dla każdej strony; waliduje zasoby, kwoty, interwał i datę końca. |
| `admin_create_bilateral_agreement_v2(...)` | Tworzy umowę w modelu osobnych kwot dla sześciu zasobów każdej strony; inny kontrakt niż starszy wariant. |
| `admin_create_country(text,text)` | Tworzy państwo, przyznaje fabryki startowe i zapisuje akcję administracyjną. |
| `admin_review_country_suggestion(uuid,boolean)` | Rozpatruje sugestię kraju — dokładny efekt zależy od parametru akceptacji. |
| `admin_purge_player(uuid)` | Operacja usuwania danych gracza; traktować jako destrukcyjną i wymagać osobnej procedury zatwierdzania. |
| `admin_reset_update_log()` | Resetuje dziennik aktualizacji; operacja destrukcyjna. |
| `build_in_slot(uuid,smallint,text)` | Buduje wskazany typ obiektu w slocie regionu. |
| `build_factories_batch(text,jsonb)`, `build_mines_batch(text,jsonb)` | Operacje seryjnej budowy fabryk/kopalń na zestawie celów JSON. |
| `claim_device(uuid)` | Zwraca boolean i operuje na przypisaniu urządzenia; dokładna polityka limitów i powiązania z klientem wymaga potwierdzenia w kodzie aplikacji. |
| `handle_new_user()` | Funkcja triggera obsługująca utworzenie użytkownika. |
| `has_role(uuid,app_role)`, `is_admin(uuid)` | Pomocnicze sprawdzanie roli i statusu administratora. |
| `launch_missile(...)`, `launch_salvo(...)` | Operacje uruchomienia pojedynczego uderzenia i salwy; zachować kontrakty i reguły walidacji. |
| `market_buy(uuid,numeric)`, `market_buy_total(uuid,numeric)` | Dwa warianty zakupu rynkowego; pierwszy INVOKER, drugi DEFINER. Nie traktować jako równoważnych bez porównania definicji i wywołań. |
| `market_expire_offers()` | Wygasza oferty rynku; funkcja używana przez harmonogram. |
| `run_daily_economy(date)` | Uruchamia cykl ekonomiczny dla daty. |
| `run_bilateral_agreements(date)` | Realizuje należne wykonania umów dwustronnych dla daty. |
| `transfer_resource(...)`, `transfer_military(...)` | Transfer zasobów i transfer wojskowy między państwami. |
| `sync_country_aa(uuid)`, `tg_sync_country_aa()` | Synchronizacja obrony AA; druga funkcja jest triggerem. |
| `stamp_player_activity()` | Trigger aktualizujący znacznik aktywności. |
| `capture_admin_action_in_update_log()`, `capture_shop_item_change_in_update_log()` | Triggery rejestrujące działania administracyjne i zmiany sklepu w dzienniku aktualizacji. |
| `winter_fest_start_country_quiz()` | Wznawia niedokończoną sesję lub przydziela kolejny quiz dzienny; wybiera pięć pytań i ustawia czas wygaśnięcia. |
| `winter_fest_submit_country_quiz(uuid,jsonb)` | Weryfikuje odpowiedzi sesji należącej do bieżącego użytkownika, zapisuje wynik i postęp misji. |
| `winter_fest_submit_mission(text,text)` | Zapisuje zgłoszenie misji, waliduje dostępność, przydział i brak wcześniejszego zgłoszenia/ukończenia. |
| `winter_fest_use_item(uuid,jsonb,text)` | Zużywa przedmiot z ekwipunku, stosuje efekt, obsługuje idempotency key i zapisuje audyt; respektuje blokadę gry i dostęp eventu. |
| `winter_fest_enforce_access_window()` | Trigger egzekwujący okno dostępu do danych eventu. |
| `winter_fest_sync_flag_mission()` | Trigger synchronizujący ukończenie misji flagi po zmianie flagi kraju lub profilu. |

## Mapa pozostałych funkcji według modułów

Poniższe grupowanie opiera się na sygnaturach, nazwach i przypięciach triggerów. Dla każdej pozycji należy zachować pełną sygnaturę z katalogu bazy; nie wyciągać wniosków o logice wyłącznie z nazwy.

### Administracja, kraje, regiony, role i sklep
`admin_adjust_country`, `admin_assign_country`, `admin_cancel_bilateral_agreement`, `admin_content_delete_page`, `admin_content_save_page`, `admin_create_bilateral_agreement`, `admin_create_bilateral_agreement_v2`, `admin_create_country`, `admin_create_country_for_user`, `admin_create_region`, `admin_delete_country`, `admin_delete_region`, `admin_grant_building`, `admin_list_active_income_bonuses`, `admin_list_users`, `admin_occupy_region`, `admin_purge_player`, `admin_remove_income_bonus`, `admin_reset_update_log`, `admin_revert_region_occupation`, `admin_review_country_suggestion`, `admin_save_app_ui_setting`, `admin_set_country_flag`, `admin_set_region_aa`, `admin_start_income_bonus` (dwie sygnatury), `admin_toggle_shop_item`, `admin_upsert_shop_item`, `assert_can_manage`, `cancel_country_suggestion`, `claim_main_admin`, `main_admin_exists`, `main_admin_switch_test_country`, `my_country_id`, `rename_region`, `ruler_set_country_flag`, `set_user_role`, `suggest_country`.

### Budowa, zasoby i flaga państwa
`build_factories_batch`, `build_in_slot`, `build_mines_batch`, `can_change_country_flag`, `charge_country`, `demolish_slot`, `grant_starter_factories`, `purchase_aa`, `purchase_nuclear_plant`, `purchase_unit`, `upgrade_building_in_slot`.

### Ekonomia i blokada rozgrywki
`active_income_bonus`, `gameplay_lock_active`, `gameplay_lock_blocks`, `reverse_last_daily_economy`, `run_daily_economy`, `run_bilateral_agreements`.

### Rynek i audyt
`market_audit_negotiation_event`, `market_audit_offer_event`, `market_audit_sale_event`, `market_buy`, `market_buy_total`, `market_cancel_offer`, `market_create_offer`, `market_create_offer_total`, `market_expire_offers`, `market_is_offer_seller`, `market_propose`, `market_propose_total`, `market_respond_negotiation`, `market_respond_negotiation_total`, `market_update_offer_price`, `market_update_offer_total`, `transfer_military`, `transfer_resource`.

### Rakiety, regiony i ochrona kraju testowego
`launch_missile`, `launch_reindeer_rocket`, `launch_salvo`, `enforce_reserved_fortification_slot`, `guard_test_country_profile_assignment`, `protect_test_country_buildings`, `create_initial_country_region`, `sync_country_aa`, `tg_sync_country_aa`.

### Użytkownicy i aktywność
`claim_device`, `handle_new_user`, `has_role`, `is_admin`, `record_player_activity`, `stamp_player_activity`, `username_taken`.

### Winter Fest — portfele, nagrody, misje, quizy i event
`winter_fest_access_allowed`, `winter_fest_admin_adjust_country_wallet`, `winter_fest_admin_adjust_wallet`, `winter_fest_admin_complete_mission`, `winter_fest_admin_delete_quiz_question`, `winter_fest_admin_get_player_daily_missions`, `winter_fest_admin_get_player_mission_status`, `winter_fest_admin_get_player_pending_missions`, `winter_fest_admin_grant_holiday_title`, `winter_fest_admin_reset_country_quiz`, `winter_fest_admin_restore_daily`, `winter_fest_admin_save_loot_reward`, `winter_fest_admin_save_mission`, `winter_fest_admin_save_quiz_question`, `winter_fest_admin_save_shop_item`, `winter_fest_admin_set_country_wallet`, `winter_fest_admin_set_quiz_visibility`, `winter_fest_admin_undo_country_quiz_reset`, `winter_fest_admin_undo_mission`, `winter_fest_assign_winter_ruler`, `winter_fest_cast_vote`, `winter_fest_check_all_regions_named`, `winter_fest_check_country_quiz_answer`, `winter_fest_claim_daily`, `winter_fest_claim_december_31_entry_gift`, `winter_fest_claim_mission`, `winter_fest_complete_flag_mission_for_country`, `winter_fest_complete_fortification_mission`, `winter_fest_complete_fresh_air_mission`, `winter_fest_enforce_access_window`, `winter_fest_enforce_elf_country_limit`, `winter_fest_get_daily_mission`, `winter_fest_get_quiz_rankings`, `winter_fest_get_ranking`, `winter_fest_get_rankings`, `winter_fest_get_rocket_targets`, `winter_fest_grant_christmas_visit_reward`, `winter_fest_guard_rocket_rebuild`, `winter_fest_guard_snow_fort`, `winter_fest_mark_daily_fortification`, `winter_fest_mark_daily_transfer`, `winter_fest_open_activity`, `winter_fest_open_country_gift`, `winter_fest_open_gift_bag`, `winter_fest_place_reward`, `winter_fest_purchase` (dwie sygnatury), `winter_fest_resolve_activity`, `winter_fest_review_submission`, `winter_fest_send_country_gift`, `winter_fest_start_country_quiz`, `winter_fest_submit_country_quiz`, `winter_fest_submit_mission`, `winter_fest_sync_flag_mission`, `winter_fest_sync_region_title_owner`, `winter_fest_use_item`.

## Wnioski bezpieczeństwa z metadanych

- Funkcje SECURITY DEFINER stanowią dominujący wzorzec. To nie jest automatycznie luka, ale wymaga sprawdzenia każdej ścieżki wejścia.
- Występują różne search_path: pusty, `public`, `public, auth`, a także `pg_catalog` dla event triggera. Przy pustym search_path odwołania powinny być kwalifikowane schematem.
- Widoczne granty EXECUTE obejmują anon dla wybranych funkcji, m.in. `active_income_bonus`, `username_taken`, `winter_fest_access_allowed`, `winter_fest_grant_christmas_visit_reward`, `winter_fest_assign_winter_ruler`, a także `purchase_nuclear_plant` i `winter_fest_admin_save_mission` mają grant PUBLIC/anon. To są **priorytety do przeglądu**, nie dowód exploita. Nie zmieniać grantów bez sprawdzenia walidacji w definicji i użycia z klienta.
- `market_buy` jest SECURITY INVOKER, a `market_buy_total` SECURITY DEFINER; nie scalać ich.
- Funkcje triggerów zwykle mają EXECUTE tylko dla postgres/service_role; nie wywoływać ich bezpośrednio z klienta.
- Część grantów jest odczytana na poziomie nazwy funkcji przez widok information_schema i może łączyć metadane overloadów. Przed zmianą ACL trzeba sprawdzić `proacl` dla konkretnego OID/sygnatury.

## Ograniczenia i następne kroki

Ten dokument nie twierdzi, że opisuje semantykę wszystkich 148 funkcji. Pełne sygnatury i definicje są dostępne w katalogu PostgreSQL; opis produktu jest potwierdzony tylko dla funkcji wymienionych w pierwszej tabeli. Pozostałe wymagają analizy ciała funkcji i call-site w repozytorium.

Do ukończenia audytu trzeba jeszcze:
1. porównać każdą sygnaturę z wywołaniami `supabase.rpc()` w aktualnym kodzie GitHub;
2. wyodrębnić ACL per OID, nie grupować overloadów;
3. sprawdzić wszystkie warunki auth/role i search_path dla każdej funkcji DEFINER;
4. przeanalizować funkcje destrukcyjne i idempotency;
5. dodać testy kontraktów RPC przed jakąkolwiek zmianą.

Żadna funkcja, uprawnienie ani obiekt bazy nie został zmieniony.


## Uzupełnienie audytu 2027-01-01 — inwentarz sygnatur i ACL

Pełna lista 148 sygnatur (argumenty i typy zwracane) znajduje się teraz w [SUPABASE_COMPLETE_REFERENCE.md](SUPABASE_COMPLETE_REFERENCE.md). Rozkład: administracja 28 przeciążeń/27 nazw; core/other 46; rynek 16; harmonogram/ekonomia 2; Winter Fest 56 przeciążeń/55 nazw.

Ponowny odczyt katalogu PostgreSQL wykazał 145 funkcji SECURITY DEFINER, 8 funkcji z EXECUTE dla anon, 118 dla authenticated; w tym 7 SECURITY DEFINER dostępnych anon i 115 SECURITY DEFINER dostępnych authenticated. Są to liczby na poziomie funkcji/OID, a nie liczby nazw. Nie należy porównywać ACL tylko po nazwie ani wykonywać hurtowego REVOKE.

Pełna semantyczna dokumentacja każdej funkcji nadal wymaga przejścia przez wszystkie definicje i call-sites. Inwentarz sygnatur jest kompletny, ale nie jest równoznaczny z kompletnym opisem zachowania.


## Finalizacja 2027-01-01

Uzupełniono analizę definicji wszystkich 148 sygnatur o typ zwracany, volatility, SECURITY DEFINER, search_path, EXECUTE dla anon/authenticated oraz referencje do obiektów public. Szczegółowa mapa rodzin, skutków, call-sites i dynamicznego RPC dispatch znajduje się w [SUPABASE_COMPLETE_REFERENCE.md](SUPABASE_COMPLETE_REFERENCE.md).

Potwierdzone call-sites w aplikacji: admin, CMS, sugestie państw, rejestracja, urządzenia, aktywność, regiony, panel państwa, Winter Fest oraz helpery API. Wspólny helper `rpc()` jest używany także w rynek/umowy/transfer/sklep; nie klasyfikować funkcji bez literalnego call-site jako nieużywanych.

Dokumentacja tej części jest zamknięta. Testy runtime RLS i regresji gry oraz zmiany ACL/RLS/SQL nie należą do tego zamknięcia i nie zostały wykonane.
