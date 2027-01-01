# Audyt czytelności Supabase — stan i katalog funkcji

> Projekt docelowy: Supabase `okgmokxndszzsugqlypm`. Audyt wykonany przez odczyt katalogów PostgreSQL i definicji funkcji. Dokument nie wprowadza zmian do bazy.

## 1. Stan dokumentacji w bazie

| Obszar | Stan odczytany | Ocena |
|---|---:|---|
| Tabele bazowe w `public` | 58 | zinwentaryzowane w słowniku |
| Kolumny tabel bazowych | 547 | typy ujęte w słowniku |
| Komentarze tabel (`COMMENT ON TABLE`) | 0/58 | do uzupełnienia |
| Komentarze kolumn (`COMMENT ON COLUMN`) | 2/547 | do uzupełnienia |
| Widoki | 5 | opisane w katalogu relacji |
| Komentarze widoków | 0/5 | do uzupełnienia |
| Funkcje publiczne | 148 | katalog roboczy w tym dokumencie |
| Komentarze funkcji | 0/148 | do uzupełnienia |

Komentarze są częścią metadanych PostgreSQL i będą widoczne w narzędziach bazodanowych. Słownik Markdown jest pomocny, ale nie zastępuje komentarzy w katalogu bazy.

## 2. Co już jest dobrze opisane w repozytorium

Plik `docs/DATABASE_DICTIONARY.md` zawiera listę 58 tabel bazowych, kolumny i typy SQL. Rozróżnia tabele od widoków, a niepotwierdzone znaczenie oznacza jako wymagające weryfikacji. To prawidłowa zasada — nie należy dopowiadać znaczenia na podstawie samej nazwy.

Szczególnie dobrze rozpoznane obszary:
- stan gry: `countries`, `profiles`, `regions`, `region_slots`, `user_roles`;
- ekonomia i administracja: `economy_bonuses`, `economy_runs`, `transactions`, `admin_actions`;
- rynek i umowy: `market_offers`, `market_sales`, `market_negotiations`, `market_audit_events`, `bilateral_agreements`, `bilateral_agreement_runs`;
- aktywność i działania wojskowe: `player_activity`, `missile_strikes`, `region_occupations`;
- Winter Fest: tabele z prefiksem `winter_fest_`.

## 3. Moduły tabel — mapa robocza

| Moduł | Tabele / rodziny | Stan opisu |
|---|---|---|
| Administracja i treści | `admin_actions`, `admin_content_pages`, `app_ui_settings`, `app_update_log`, `app_maintenance_mode` | dziennik działań i aktualizacji oraz tryb utrzymania rozpoznane; strony treści i ustawienia UI wymagają uzupełnienia kontekstem aplikacji |
| Tożsamość i dostęp | `profiles`, `user_roles`, `device_account_bindings`, `main_admin_test_sessions` | profile i role rozpoznane; powiązania urządzeń wymagają potwierdzenia dokładnej reguły |
| Rdzeń gry | `countries`, `regions`, `region_slots`, `region_occupations`, `country_suggestions` | główne obiekty rozpoznane; szczegóły historii okupacji i statusów sugestii do uzupełnienia |
| Ekonomia | `economy_bonuses`, `economy_runs`, `transactions`, `shop_items` | przeznaczenie ogólne rozpoznane; jednostki, wartości statusów i formaty JSON wymagają słowników |
| Rynek i umowy | `market_*`, `bilateral_agreements`, `bilateral_agreement_runs` | przeznaczenie ogólne rozpoznane; stany i reguły rozliczeń wymagają opisania |
| Działania wojskowe | `missile_strikes` i dane obrony/regionów | rejestr uderzeń rozpoznany; wartości `result`, `missile_code` i format `destroyed` wymagają słownika |
| AI advisor | `ai_advisor_conversations`, `ai_advisor_memory` | nazwy wskazują rozmowy i pamięć doradcy; zakres przechowywania i cykl życia wymagają sprawdzenia kodu |
| Winter Fest | wszystkie tabele `winter_fest_*` | moduł i główne podobszary rozpoznane; szczegóły nagród, walut, misji, quizów i efektów opisane niżej na poziomie funkcji |

## 4. Katalog funkcji — grupowanie na podstawie nazw i definicji SQL

W bazie jest 148 funkcji publicznych, w tym funkcje wywoływane jako RPC, funkcje pomocnicze oraz funkcje triggerów. Sam fakt, że funkcja ma `SECURITY DEFINER`, nie oznacza błędu ani nie uzasadnia automatycznego odebrania uprawnień.

### Administracja i moderacja

Rodzina `admin_*` obejmuje operacje administracyjne na państwach, regionach, użytkownikach, rolach, budynkach, bonusach ekonomicznych, umowach, sugestiach państw, sklepie i stronach treści. Wiele definicji sprawdza rolę administratora przez `is_admin(auth.uid())` lub sprawdza role w `user_roles`. Część zapisuje ślad w `admin_actions`.

Funkcje rozpoznane po definicjach:
- `admin_adjust_country` — aktualizuje dozwolone pola państwa, synchronizuje AA, zapisuje zmianę w `admin_actions` i `transactions`; z patcha jawnie wyłącza `aa_defense`.
- `admin_assign_country` — przypisuje państwo do profilu użytkownika i zapisuje działanie administracyjne.
- `admin_create_country` — tworzy państwo, przyznaje fabryki startowe i zapisuje działanie administracyjne.
- `admin_create_country_for_user` — tworzy/przypisuje państwo dla wskazanego użytkownika.
- `admin_create_region`, `admin_delete_region`, `admin_delete_country` — operacje administracyjne na regionach i państwach.
- `admin_occupy_region`, `admin_revert_region_occupation` — administracyjne zajęcie regionu i cofnięcie ostatniej okupacji.
- `admin_create_bilateral_agreement`, `admin_create_bilateral_agreement_v2`, `admin_cancel_bilateral_agreement` — zarządzanie umowami dwustronnymi; warianty tworzenia mają różne modele parametrów.
- `admin_review_country_suggestion` — rozpatruje sugestię państwa.
- `admin_grant_building` — przyznaje budynki w slotach.
- `admin_start_income_bonus`, `admin_remove_income_bonus`, `admin_list_active_income_bonuses` — administracja bonusami dochodu.
- `admin_list_users` — zwraca listę użytkowników z profilem, państwem i rolą.
- `admin_content_save_page`, `admin_content_delete_page` — zapis i usuwanie stron treści; definicja waliduje zakres, slug, status, poziom dostępu i bloki JSON.
- `admin_save_app_ui_setting` — zapis ustawień UI.
- `admin_reset_update_log` — czyści dziennik aktualizacji; funkcja destrukcyjna, nie uruchamiać bez odrębnej procedury.
- `admin_purge_player` — procedura usuwania danych gracza; wymaga osobnego przeglądu skutków i zależności.

Pozostałe funkcje z rodziny `admin_*` należy opisywać po analizie całej definicji, nie tylko sygnatury.

### Autoryzacja, profil i kontrola dostępu

- `has_role`, `is_admin`, `assert_can_manage` — pomocnicze sprawdzanie ról i uprawnień.
- `my_country_id` — zwraca identyfikator państwa powiązanego z bieżącym użytkownikiem.
- `main_admin_exists`, `claim_main_admin`, `main_admin_switch_test_country` — mechanizmy głównego administratora i przełączania kraju testowego.
- `handle_new_user` — trigger obsługujący utworzenie nowego użytkownika.
- `claim_device` — nazwa sugeruje przejęcie/przypisanie identyfikatora urządzenia; dokładna reguła wymaga potwierdzenia kodem aplikacji.
- `username_taken` — sprawdza dostępność nazwy użytkownika.
- `record_player_activity`, `stamp_player_activity` — rejestracja/aktualizacja aktywności gracza.
- `guard_test_country_profile_assignment`, `protect_test_country_buildings` — zabezpieczenia dotyczące kraju testowego.

### Budowanie, zakupy i zasoby

- `build_in_slot`, `upgrade_building_in_slot` — budowa i ulepszanie obiektu w slocie regionu.
- `build_factories_batch`, `build_mines_batch` — operacje budowy seryjnej.
- `purchase_unit`, `purchase_aa`, `purchase_nuclear_plant` — zakup jednostek, obrony AA i elektrowni jądrowej.
- `demolish_slot` — rozbiórka obiektu w slocie.
- `charge_country` — wewnętrzna funkcja obciążenia zasobów państwa.
- `grant_starter_factories` — przyznaje fabryki startowe.
- `sync_country_aa`, `tg_sync_country_aa` — synchronizacja obrony przeciwlotniczej państwa i trigger.
- `can_change_country_flag`, `ruler_set_country_flag`, `admin_set_country_flag` — kontrola i zmiana flagi państwa.
- `rename_region` — zmiana nazwy regionu.

### Rynek i transfery

- `market_create_offer`, `market_create_offer_total` — tworzenie ofert z ceną jednostkową lub całkowitą.
- `market_buy`, `market_buy_total` — zakup z oferty w wariancie ceny jednostkowej lub całkowitej.
- `market_propose`, `market_propose_total` — składanie propozycji negocjacyjnej.
- `market_respond_negotiation`, `market_respond_negotiation_total` — odpowiedź na negocjację.
- `market_cancel_offer`, `market_update_offer_price`, `market_update_offer_total` — anulowanie i aktualizacja ceny oferty.
- `market_expire_offers` — wygasza oferty rynkowe; jest wywoływana harmonogramem.
- `market_is_offer_seller` — pomocniczo sprawdza sprzedawcę oferty.
- `market_audit_offer_event`, `market_audit_sale_event`, `market_audit_negotiation_event` — funkcje triggerów rejestrujące zdarzenia audytowe rynku.
- `transfer_resource`, `transfer_military` — transfer zasobów i transfer wojskowy między państwami.
- `run_bilateral_agreements` — realizuje należne wykonania umów dwustronnych.
- `reverse_last_daily_economy` — odwraca ostatni cykl ekonomiczny; operacja administracyjna wymagająca ostrożności.

### Ekonomia

- `run_daily_economy` — wykonuje dzienny cykl ekonomiczny.
- `active_income_bonus` — zwraca aktywny bonus dochodu; definicja wybiera bonus, którego przedział czasu obejmuje teraz, i zwraca wartości domyślne, gdy brak aktywnego bonusu.
- `gameplay_lock_active`, `gameplay_lock_blocks` — odczytują stan blokady rozgrywki.
- `capture_admin_action_in_update_log`, `capture_shop_item_change_in_update_log` — triggery rejestrujące wybrane zmiany w dzienniku aktualizacji.

### Rakiety i działania wojskowe

- `launch_missile`, `launch_salvo` — uruchamianie pojedynczego uderzenia i salwy.
- `launch_reindeer_rocket` — uruchamianie specjalnej rakiety Winter Fest.
- `enforce_reserved_fortification_slot` — trigger pilnujący zarezerwowanego slotu fortyfikacji.

### Winter Fest

Rodzina `winter_fest_*` obsługuje event i jest duża. Na podstawie nazw, sygnatur i odczytanych definicji można rozdzielić ją na:
- dostęp i konfigurację eventu: `winter_fest_access_allowed`, `winter_fest_enforce_access_window`;
- portfele, zakupy i nagrody: `winter_fest_purchase`, `winter_fest_claim_daily`, `winter_fest_claim_mission`, `winter_fest_claim_december_31_entry_gift`, `winter_fest_grant_christmas_visit_reward`, `winter_fest_open_gift_bag`, `winter_fest_open_country_gift`;
- misje: `winter_fest_submit_mission`, `winter_fest_review_submission`, `winter_fest_complete_flag_mission_for_country`, `winter_fest_complete_fortification_mission`, `winter_fest_complete_fresh_air_mission`, `winter_fest_mark_daily_fortification`, `winter_fest_mark_daily_transfer`, `winter_fest_sync_flag_mission`;
- quizy: `winter_fest_start_country_quiz`, `winter_fest_check_country_quiz_answer`, `winter_fest_submit_country_quiz`, `winter_fest_get_quiz_rankings`, `winter_fest_admin_save_quiz_question`, `winter_fest_admin_delete_quiz_question`, `winter_fest_admin_reset_country_quiz`, `winter_fest_admin_undo_country_quiz_reset`;
- aktywności i głosowania: `winter_fest_open_activity`, `winter_fest_cast_vote`, `winter_fest_resolve_activity`;
- przedmioty i efekty: `winter_fest_use_item`, `winter_fest_place_reward`, `winter_fest_assign_winter_ruler`, `winter_fest_guard_snow_fort`, `winter_fest_guard_rocket_rebuild`, `winter_fest_sync_region_title_owner`;
- rankingi: `winter_fest_get_ranking`, `winter_fest_get_rankings`, `winter_fest_get_rocket_targets`;
- funkcje administracyjne: rodzina `winter_fest_admin_*` zarządza portfelami, misjami, quizem, przedmiotami sklepu, nagrodami i stanem graczy.

Powyższe grupowanie nie jest kompletną specyfikacją zasad eventu. Warunki czasowe, limity, nagrody i skutki uboczne należy przepisać z pełnych definicji oraz kodu wywołującego.

## 5. Rzeczy do poprawy w dokumentacji

1. Dodać komentarze tabel dla wszystkich 58 tabel.
2. Dodać komentarze kolumn, zaczynając od pól o nieoczywistych nazwach, JSON/JSONB, statusów, kwot, dat i identyfikatorów.
3. Dodać komentarze do 5 widoków wraz z opisem źródłowych tabel.
4. Dodać komentarze do funkcji (148), z rozróżnieniem RPC, helperów, funkcji triggerów i zadań cron.
5. Udokumentować wartości enumów i pól tekstowych używanych jako status/type/kind/action.
6. Opisać kontrakty JSON/JSONB: `details`, `metadata`, `settings`, `blocks`, `result`, `destroyed` itp.
7. Dodać mapę: tabela → funkcje SQL → triggery → polityki RLS → wywołania aplikacji.
8. Weryfikować funkcje o podobnych nazwach i wersjach, np. `admin_create_bilateral_agreement` i `_v2`, `market_buy` i `market_buy_total`, `winter_fest_purchase` z dwiema sygnaturami. Nie oznaczać ich jako duplikatów bez porównania zachowania i użycia.

## 6. Obserwacje wymagające dalszego przeglądu (nie są automatycznie błędami)

- Wiele funkcji ma `SECURITY DEFINER`. Należy sprawdzić każdą pod kątem `search_path`, walidacji `auth.uid()`, sprawdzania ról i minimalnych uprawnień EXECUTE. Nie należy hurtowo zmieniać ACL.
- Występują różne strategie `search_path`: pusty, `public`, albo `public, auth`. Przy pustym `search_path` odwołania powinny być kwalifikowane schematem. Warto sprawdzić spójność i odporność na shadowing.
- Wersjonowane funkcje i funkcje z sufiksem `_total` mogą reprezentować różne kontrakty API. Zachować obie wersje, dopóki kod aplikacji i historia migracji nie potwierdzą, że któraś jest zbędna.
- Funkcje triggerów należy dokumentować razem z triggerem, który je wywołuje, ponieważ sama definicja nie pokazuje tabeli i zdarzenia uruchamiającego.
- `claim_device` wymaga powiązania z tabelą `device_account_bindings` i wywołaniem w kodzie klienta; sama nazwa nie wyjaśnia polityki limitów urządzeń.
- `admin_reset_update_log` i `admin_purge_player` są operacjami o potencjalnie szerokich skutkach; opisać wymagane role, zakres usuwania i zależności.
- `active_income_bonus` zwraca jeden najwcześniej kończący się aktywny bonus globalnie lub przypisany do kraju; trzeba potwierdzić, czy globalny wybór jest zgodny z regułami produktu, zanim opis zostanie uznany za pełną specyfikację.

## 7. Powiązane dokumenty i zasady kolejnych prac

- [Słownik tabel i kolumn](DATABASE_DICTIONARY.md).
- [Mapa widoków, triggerów i RLS](SUPABASE_RELATIONSHIPS_AND_POLICIES.md).
- [Przewodnik deweloperski AI](AI_DEVELOPER_GUIDE.md).

Ten audyt jest read-only. Nie wykonano `COMMENT ON`, DDL, zmian danych, polityk, uprawnień, triggerów ani harmonogramów. Nie usuwać obiektów na podstawie samej nazwy, zerowej liczby rekordów lub braku prostego odwołania. Najpierw przygotować komentarze SQL jako plik migracji do przeglądu, potem dopiero — po akceptacji — rozważyć ich zastosowanie. Zachować wszystkie mechaniki gry i zgodność sygnatur RPC.


## Uzupełnienie audytu — 2027-01-01

Dodano [pełny dokument referencyjny Supabase](SUPABASE_COMPLETE_REFERENCE.md), który konsoliduje sześć obszarów: komplet sygnatur 148 funkcji, potwierdzone przykłady call-sites, semantykę kluczowych tabel i relacji, RLS/ACL/widoki, triggery/cron oraz zgodność repozytorium i migracji.

Korekta po ponownym odczycie katalogu funkcji: 145 SECURITY DEFINER; 8 funkcji z EXECUTE dla anon; 118 dla authenticated; 7 SECURITY DEFINER dostępnych dla anon i 115 dla authenticated. To nowszy snapshot niż poprzednie wartości w tym audycie.

Ważne ograniczenie: pełna lista sygnatur jest zinwentaryzowana, lecz semantyczny opis każdej z 148 funkcji, pełne dynamiczne call-sites, wszystkie statusy tekstowe i komplet kontraktów JSONB nadal wymagają dalszego mapowania. Nie oznaczono niezweryfikowanych elementów jako gotowych.


## Status końcowy — 2027-01-01

Dokumentacja referencyjna została uzupełniona i zamknięta w ramach PR #199. Szczegółowy dokument [SUPABASE_COMPLETE_REFERENCE.md](SUPABASE_COMPLETE_REFERENCE.md) zawiera: 148 sygnatur, przegląd definicji, mapę call-sites, dynamiczne RPC, kontrakty JSONB, potwierdzone statusy, RLS/ACL, widoki, triggery i cron.

Nie oznaczamy jako wykonanych prac operacyjnych: testów RLS na izolowanym środowisku, testów regresji gry, audytu penetracyjnego ani porównania wszystkich UUID legacy-target. Nie zmieniono produkcyjnej bazy.
