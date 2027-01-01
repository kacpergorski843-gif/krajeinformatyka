-- DRAFT ONLY — NOT APPLIED TO ANY DATABASE.
-- Review before execution. This migration adds documentation metadata only.
-- It does not alter rows, schemas, policies, grants, triggers, or game logic.
-- Existing comments on tables/functions were reported as empty during the audit.
-- Re-check comments immediately before applying this file.

begin;

comment on table public.countries is
  'Państwa w świecie gry. Przechowuje podstawowy stan państwa, zasoby i dane wykorzystywane przez ekonomię oraz mechaniki wojskowe.';

comment on table public.profiles is
  'Profile użytkowników aplikacji. Łączy konto użytkownika z danymi profilu i przypisanym państwem.';

comment on table public.user_roles is
  'Przypisania ról aplikacyjnych do użytkowników; wykorzystywane przez funkcje autoryzacji i administracji.';

comment on table public.regions is
  'Regiony należące do państw. Zmiany regionów mogą wpływać na kontrolę terytorium i sumaryczną obronę przeciwlotniczą państwa.';

comment on table public.region_slots is
  'Sloty obiektów/budynków przypisane do regionów. Uczestniczą w budowaniu, ulepszaniu, rozbiórce i mechanikach fortyfikacji.';

comment on table public.region_occupations is
  'Historia lub rejestr zajęcia regionów; szczegółowe reguły statusów należy odczytywać z funkcji okupacji.';

comment on table public.transactions is
  'Rejestr transakcji i operacji zasobowych państw, w tym operacji ekonomicznych oraz wybranych korekt administracyjnych.';

comment on table public.admin_actions is
  'Dziennik działań administracyjnych wykonywanych w świecie gry. Wybrane wpisy są kopiowane do dziennika aktualizacji przez trigger.';

comment on table public.economy_runs is
  'Rejestr wykonań cyklu ekonomicznego. Powiązany z funkcją run_daily_economy i harmonogramem ekonomii.';

comment on table public.economy_bonuses is
  'Przedziały czasowe bonusów procentowych dochodu, opcjonalnie przypisane do konkretnego państwa.';

comment on table public.shop_items is
  'Definicje pozycji standardowego sklepu gry. Zmiany rekordów są rejestrowane w dzienniku aktualizacji przez trigger.';

comment on table public.country_suggestions is
  'Sugestie nowych państw zgłaszane przez użytkowników i rozpatrywane przez administrację.';

comment on table public.bilateral_agreements is
  'Umowy dwustronne między państwami, określające cykliczne przekazywanie zasobów do daty zakończenia.';

comment on table public.bilateral_agreement_runs is
  'Rejestr wykonań harmonogramu umów dwustronnych.';

comment on table public.market_offers is
  'Oferty sprzedaży zasobów na rynku gry. Zmiany ofert są rejestrowane przez funkcję audytową uruchamianą triggerem.';

comment on table public.market_sales is
  'Zrealizowane transakcje sprzedaży na rynku gry; wpisy zasilają historię cen i audyt sprzedaży.';

comment on table public.market_negotiations is
  'Negocjacje dotyczące ofert rynkowych, wraz z ich stanem i parametrami propozycji.';

comment on table public.market_audit_events is
  'Zdarzenia audytowe rynku związane z ofertami, sprzedażą i negocjacjami.';

comment on table public.missile_strikes is
  'Rejestr uderzeń rakietowych wykonywanych w mechanice wojskowej gry.';

comment on table public.player_activity is
  'Rejestr aktywności graczy. Znacznik czasu jest ustawiany lub odświeżany przez trigger.';

comment on table public.app_maintenance_mode is
  'Konfiguracja trybu utrzymania aplikacji i blokady rozgrywki, w tym widoczności oraz ograniczeń gameplay.';

comment on table public.app_update_log is
  'Dziennik komunikatów o aktualizacjach i wybranych zmianach administracyjnych/sklepowych.';

comment on table public.main_admin_test_sessions is
  'Sesje związane z trybem testowym głównego administratora. Dostęp jest ograniczony przez RLS; tabela nie ma polityk RLS.';

comment on table public.device_account_bindings is
  'Powiązania identyfikatorów urządzeń z kontami użytkowników. Dostęp jest ograniczony przez RLS; tabela nie ma polityk RLS.';

comment on view public.country_stats is
  'Widok agregujący statystyki państw, regionów, slotów i pozycji sklepu na potrzeby prezentacji stanu oraz rankingów.';

comment on view public.world_country_stats is
  'Widok statystyk świata oparty na country_stats, z dodatkowym filtrowaniem państw testowych zależnym od roli MAIN_ADMIN.';

comment on view public.public_ranking is
  'Widok rankingu publicznego państw, wyliczający m.in. wartości ekonomiczne i wojskowe oraz liczbę regionów.';

comment on view public.region_control_state is
  'Widok stanu kontroli regionu, rozróżniający państwo-właściciela od państwa-kontrolera i wskazujący okupację.';

comment on view public.market_price_history is
  'Widok historii cen rynkowych oparty na zrealizowanych transakcjach market_sales.';

comment on function public.active_income_bonus() is
  'Zwraca JSONB z aktywnym bonusem dochodu o najwcześniejszym terminie zakończenia albo obiekt z wartościami zerowymi, gdy brak aktywnego bonusu.';

comment on function public.admin_adjust_country(uuid, jsonb, text) is
  'Administracyjnie aktualizuje dozwolone pola państwa, synchronizuje obronę AA i zapisuje różnicę w admin_actions oraz transactions. Wymaga uprawnień administratora i respektuje blokadę rozgrywki.';

comment on function public.admin_assign_country(uuid, uuid) is
  'Przypisuje wskazane państwo do profilu użytkownika i zapisuje działanie w admin_actions. Wymaga uprawnień administratora.';

comment on function public.admin_cancel_bilateral_agreement(uuid) is
  'Anuluje aktywną umowę dwustronną i zapisuje działanie administracyjne.';

comment on function public.admin_create_country(text, text) is
  'Tworzy państwo, przyznaje fabryki startowe i zapisuje działanie administracyjne.';

comment on function public.admin_create_bilateral_agreement(uuid, uuid, text, numeric, text, numeric, integer, date) is
  'Tworzy umowę dwustronną w modelu jednego zasobu i kwoty dla każdej strony, z interwałem i datą zakończenia.';

comment on function public.admin_create_bilateral_agreement_v2(uuid, uuid, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, integer, date) is
  'Tworzy umowę dwustronną w modelu osobnych kwot zasobów dla obu państw, z interwałem i datą zakończenia.';

comment on function public.admin_content_save_page(uuid, text, text, text, text, text, text, text, integer, jsonb) is
  'Tworzy lub aktualizuje stronę treści administracyjnych po walidacji zakresu, adresu, statusu, poziomu dostępu i bloków JSON.';

comment on function public.admin_content_delete_page(uuid) is
  'Usuwa stronę treści administracyjnych po sprawdzeniu roli ADMIN lub MAIN_ADMIN.';

comment on function public.build_in_slot(uuid, smallint, text) is
  'Buduje wskazany typ obiektu w wybranym slocie regionu.';

comment on function public.build_factories_batch(text, jsonb) is
  'Wykonuje seryjną budowę fabryk dla zestawu celów przekazanych w JSONB.';

comment on function public.build_mines_batch(text, jsonb) is
  'Wykonuje seryjną budowę kopalń dla zestawu celów przekazanych w JSONB.';

comment on function public.claim_device(uuid) is
  'Obsługuje przypisanie lub zgłoszenie identyfikatora urządzenia dla bieżącego konta. Szczegółowe reguły limitów i ponownego przypisania wymagają potwierdzenia w kodzie aplikacji.';

comment on function public.has_role(uuid, app_role) is
  'Zwraca informację, czy wskazany użytkownik ma określoną rolę aplikacyjną.';

comment on function public.is_admin(uuid) is
  'Zwraca informację, czy wskazany użytkownik ma uprawnienia administratora.';

comment on function public.market_expire_offers() is
  'Wygasza oferty rynkowe, których termin ważności upłynął. Funkcja jest uruchamiana przez harmonogram.';

comment on function public.run_daily_economy(date) is
  'Wykonuje cykl ekonomiczny dla wskazanej daty. Funkcja jest elementem harmonogramu ekonomii.';

comment on function public.run_bilateral_agreements(date) is
  'Realizuje należne wykonania umów dwustronnych dla wskazanej daty. Funkcja jest elementem harmonogramu umów.';

comment on function public.transfer_resource(uuid, uuid, text, numeric) is
  'Przenosi wskazaną ilość zasobu między dwoma państwami.';

comment on function public.transfer_military(uuid, uuid, text, numeric, uuid, uuid) is
  'Przenosi wskazany zasób wojskowy między państwami z określeniem regionu źródłowego i docelowego.';

comment on function public.sync_country_aa(uuid) is
  'Przelicza i synchronizuje sumaryczną obronę przeciwlotniczą wskazanego państwa.';

comment on function public.stamp_player_activity() is
  'Funkcja triggera ustawiająca lub odświeżająca znacznik czasu rekordu aktywności gracza.';

comment on function public.capture_admin_action_in_update_log() is
  'Funkcja triggera dopisująca nowe działania administracyjne do dziennika aktualizacji.';

comment on function public.capture_shop_item_change_in_update_log() is
  'Funkcja triggera rejestrująca dodanie, zmianę lub usunięcie pozycji standardowego sklepu w dzienniku aktualizacji.';

comment on function public.winter_fest_start_country_quiz() is
  'Wznawia niedokończoną sesję quizu kraju lub tworzy kolejną dzienną sesję z pięcioma pytaniami i terminem wygaśnięcia.';

comment on function public.winter_fest_submit_country_quiz(uuid, jsonb) is
  'Weryfikuje odpowiedzi bieżącego użytkownika dla jego sesji quizu, zapisuje wynik i oznacza postęp misji quizowej.';

comment on function public.winter_fest_submit_mission(text, text) is
  'Zapisuje zgłoszenie misji Winter Fest po sprawdzeniu dostępności, przydziału i braku wcześniejszego zgłoszenia lub ukończenia.';

comment on function public.winter_fest_use_item(uuid, jsonb, text) is
  'Zużywa przedmiot z ekwipunku Winter Fest, stosuje odpowiadający mu efekt, obsługuje klucz idempotencji i zapisuje zdarzenie audytowe.';

comment on function public.winter_fest_enforce_access_window() is
  'Funkcja triggera egzekwująca okno dostępu Winter Fest dla tabel objętych tym triggerem.';

comment on function public.winter_fest_sync_flag_mission() is
  'Funkcja triggera synchronizująca ukończenie misji flagi Winter Fest po zmianie flagi kraju lub przypisania państwa do profilu.';

commit;

-- Before applying:
-- 1. Confirm this is the intended target project.
-- 2. Re-query obj_description for every listed object; do not overwrite newer comments.
-- 3. Verify every function signature with pg_get_function_identity_arguments.
-- 4. Review the wording against current source code and product rules.
-- 5. Apply only after an explicit production-change approval and backup.
