# Moduł `events` — Winter Fest

## Odpowiedzialność

W produkcyjnym schemacie moduł wydarzeń jest obecnie reprezentowany przede wszystkim przez rodzinę tabel i funkcji `winter_fest_*`. Obsługuje wydarzenie sezonowe Winter Fest: portfele dwóch walut, nagrody i roszczenia, misje, quizy, aktywności, sklep, ekwipunek, efekty, tytuły, głosowania/ranking oraz audyt. Jest odrębnym podsystemem od podstawowego `shop` i `economy`.

Ważne granice:
- portfel wydarzenia i jego ledger (`winter_fest_wallets`, `winter_fest_transactions`) są odrębne od salda KR i `public.transactions`;
- nagrody i przedmioty wydarzenia mogą wpływać na podstawowe domeny (`countries`, `territory`, `military`), ale logika efektów i uprawnień wydarzenia należy do `events`;
- podstawowe funkcje gry korzystają z globalnego gameplay lock, a funkcje wydarzenia mają osobny warunek dostępu `winter_fest_access_allowed()`.

## Inwentarz tabel

Wszystkie poniższe tabele mają RLS włączone w odczytanym schemacie produkcyjnym.

| Obszar | Tabele | Rola |
|---|---|---|
| Konfiguracja wydarzenia | `winter_fest_events`, `winter_fest_feature_flags` | Definicja wydarzenia, okres, status, ustawienia i przełączniki funkcji |
| Portfel i ledger | `winter_fest_wallets`, `winter_fest_transactions`, `winter_fest_claims` | Waluty snowflakes/candy canes, historia zmian salda, idempotentne odbiory nagród |
| Misje | `winter_fest_missions`, `winter_fest_mission_assignments`, `winter_fest_mission_completions`, `winter_fest_mission_submissions` | Definicje, przydziały, ukończenia automatyczne i zgłoszenia do moderacji |
| Quiz | `winter_fest_quiz_questions`, `winter_fest_quiz_sessions`, `winter_fest_quiz_user_drawn_questions`, `winter_fest_quiz_reset_archive` | Bank pytań, sesje, dobór pytań i archiwum resetów |
| Sklep i przedmioty | `winter_fest_shop_items`, `winter_fest_inventory`, `winter_fest_item_uses`, `winter_fest_loot_rewards`, `winter_fest_gift_openings`, `winter_fest_entry_gifts` | Katalog wydarzenia, ekwipunek, użycia, losowanie nagród i otwieranie prezentów |
| Państwa i efekty | `winter_fest_country_inventory`, `winter_fest_country_rockets`, `winter_fest_rocket_locks`, `winter_fest_effects`, `winter_fest_country_titles`, `winter_fest_region_titles` | Przedmioty przypisane państwom, rakiety, blokady, efekty czasowe i tytuły |
| Ranking i społeczność | `winter_fest_placements`, `winter_fest_activity_sessions`, `winter_fest_activity_votes` | Wyniki, aktywności i głosowania |
| Audyt i logi | `winter_fest_audit_log` | Historia działań administracyjnych i zdarzeń wydarzenia |
| Serie logowania | `winter_fest_login_streaks` | Stan serii logowań |

Lista obejmuje 31 tabel odczytanych z `public`. Nie jest to lista tabel podstawowej ekonomii/rynku; przykładowo `transactions`, `market_sales` i `shop_items` należą do innych modułów.

## Dostęp i RLS

- RLS jest włączone na wszystkich 31 tabelach.
- W politykach występują warunki właściciela rekordu (`auth.uid()`), członkostwa państwa przez `profiles.country_id`, roli administratora z `user_roles` oraz wspólny warunek `winter_fest_access_allowed()`.
- Część tabel ma polityki permissive dla konkretnej operacji i dodatkowe polityki restrictive ograniczające dostęp do aktywnego okna wydarzenia. Przy ocenie dostępu trzeba uwzględniać łączny efekt wszystkich polityk, nie analizować pojedynczej nazwy.
- Odczyty rankingu są realizowane przez kontrolowane funkcje; nie należy zakładać, że użytkownik ma bezpośredni dostęp do wszystkich rekordów uczestników.
- Wiele funkcji jest `SECURITY DEFINER`. To uprzywilejowane API, nawet jeżeli EXECUTE ma rola authenticated. W każdej funkcji istotna jest kontrola `auth.uid()`, roli administratora, właściciela portfela/państwa, okresu wydarzenia oraz parametrów wejściowych.

## Główne kontrakty funkcji

Katalog produkcyjny zawiera ponad 50 funkcji `winter_fest_*` (w tym funkcje triggerów). Najważniejsze grupy:

| Grupa | Przykładowe funkcje | Odpowiedzialność |
|---|---|---|
| Dostęp i lifecycle | `winter_fest_access_allowed()`, `winter_fest_enforce_access_window()` | Centralna bramka dostępności wydarzenia i trigger ochronny |
| Portfel | `winter_fest_admin_adjust_wallet`, `winter_fest_admin_set_country_wallet`, `winter_fest_claim_daily` | Korekty administratora, nagrody i aktualizacja walut |
| Misje | `winter_fest_get_daily_mission`, `winter_fest_submit_mission`, `winter_fest_claim_mission`, `winter_fest_admin_complete_mission`, `winter_fest_admin_undo_mission` | Przydzielanie, zgłaszanie, weryfikacja, odbiór i cofanie ukończeń |
| Quiz | `winter_fest_start_country_quiz`, `winter_fest_check_country_quiz_answer`, `winter_fest_submit_country_quiz`, `winter_fest_get_quiz_rankings` | Sesje quizu, odpowiedzi, wynik i ranking |
| Sklep i ekwipunek | `winter_fest_purchase`, `winter_fest_use_item`, `winter_fest_open_gift_bag`, `winter_fest_open_country_gift` | Zakup, zużycie przedmiotów, otwieranie nagród |
| Aktywności | `winter_fest_open_activity`, `winter_fest_cast_vote`, `winter_fest_resolve_activity` | Głosowania i rozstrzyganie aktywności |
| Państwa/wojsko/terytorium | `winter_fest_send_country_gift`, `winter_fest_get_rocket_targets`, `winter_fest_assign_winter_ruler`, `winter_fest_place_reward` | Efekty i nagrody przypisane państwom/regionom |
| Triggery | `winter_fest_guard_snow_fort`, `winter_fest_guard_rocket_rebuild`, `winter_fest_sync_flag_mission`, `winter_fest_sync_region_title_owner` | Ochrona integralności i synchronizacja z innymi domenami |

To mapa grup, nie pełny katalog sygnatur. Pełny wykaz funkcji należy generować z `pg_proc` i utrzymywać per sygnatura, ponieważ istnieją przeciążenia, a ACL różni się między funkcjami.

## Potwierdzone mechanizmy

- `winter_fest_access_allowed()` jest wspólną bramką używaną w funkcjach i politykach RLS. Trigger `winter_fest_enforce_access_window()` został przypięty do wielu tabel wydarzenia.
- `winter_fest_wallets` ma klucz użytkownika oraz osobne salda `snowflakes` i `candy_canes`. `winter_fest_transactions` przechowuje `event_id`, użytkownika, walutę, kwotę, saldo po operacji, typ, referencję, klucz idempotencji i metadane.
- `winter_fest_claims` utrwala odbiory nagród z `claim_type` i `claim_key`; kombinacja ta jest podstawą ochrony przed wielokrotnym odbiorem, ale wymaga weryfikacji unikalnego indeksu i atomowości w pełnej definicji.
- Misje mają rozdzielone definicje, przydziały, ukończenia i zgłoszenia. Zgłoszenia mogą być weryfikowane przez administratora.
- Quiz ma sesje przypisane do użytkownika i daty. Funkcja startowa używa advisory lock per użytkownik i wznawia rozpoczętą, niewysłaną sesję; termin sesji jest odnawiany. Daty quizu są liczone według Europe/Warsaw.
- Funkcje administracyjne sprawdzają role ADMIN/MAIN_ADMIN wewnątrz definicji, a nie tylko przez ukrycie panelu frontendowego.
- Trigger ochrony fortu śnieżnego może blokować usunięcie/zmianę slotów regionu w okresie ochrony. Odrębny trigger chroni odbudowę slotów po użyciu rakiety.
- Dane wydarzenia są powiązane z wieloma domenami gry. Nie wolno usuwać tabel wydarzenia bez sprawdzenia zależności triggerów, RPC, widoków, polityk i danych historycznych.

## Stan danych — migawka katalogowa

Szacunkowe liczby wierszy z `pg_class.reltuples` (nie są dokładnymi COUNT(*) i mogą być nieaktualne): `winter_fest_audit_log` 804, `winter_fest_transactions` 576, `winter_fest_quiz_user_drawn_questions` 354, `winter_fest_mission_completions` 238, `winter_fest_claims` 168, `winter_fest_mission_assignments` 109, `winter_fest_gift_openings` 62, `winter_fest_quiz_sessions` 48, `winter_fest_wallets` 25, `winter_fest_missions` 25, `winter_fest_loot_rewards` 20 i `winter_fest_placements` 3. Pozostałe tabele w migawce miały estymatę 0; wartość -1 oznacza brak statystyki, a nie potwierdzone zero rekordów.

Dane portfeli, transakcji, nagród i audytu są danymi użytkowników/rozliczeń. Nie należy ich czyścić przy wyłączaniu widoczności wydarzenia bez osobnej decyzji retencyjnej.

## Bezpieczeństwo i zadania audytowe

1. **SECURITY DEFINER i search_path.** W katalogu są funkcje z `search_path = public, auth`, `public` oraz ustawionym pustym search_path. Wariant pusty wymaga kwalifikowania wszystkich obiektów; każdą definicję należy sprawdzić pod kątem niekwalifikowanych nazw i możliwości shadowingu.
2. **EXECUTE ACL.** Część funkcji ma szeroki ACL obejmujący PUBLIC/anon/authenticated, a inne są ograniczone. Nie można traktować całej rodziny jako jednorodnej. Konieczny jest eksport pełnej tabeli sygnatura → ACL → security_definer → search_path oraz ocena każdej funkcji.
3. **Polityki restrictive.** Weryfikować łączny efekt polityk permissive i restrictive. Błędne założenie o OR między wszystkimi politykami może prowadzić do błędnej oceny dostępu.
4. **Idempotencja portfela.** Zweryfikować unikalność `idempotency_key` w obrębie właściwego użytkownika/wydarzenia/waluty oraz atomowe zapisanie ledger i salda.
5. **Granica wydarzenia.** Dostęp musi być kontrolowany w RPC, RLS i triggerach, a nie wyłącznie flagą frontendową. Sprawdzić zachowanie istniejących danych po zakończeniu okna wydarzenia.
6. **Uprawnienia administratora.** Testować IDOR na `user_id`, `country_id`, `event_id`, identyfikatorach misji i nagród; każda funkcja administracyjna powinna weryfikować rolę w bazie.
7. **Dane historyczne.** Zachować ledger, claims, audit log i wyniki quizów zgodnie z polityką retencji; nie resetować portfeli przez ręczne UPDATE.
8. **Zależności krzyżowe.** Triggery dotyczące slotów regionów i misji flagowych łączą events z territory/military/economy. Migracje muszą być analizowane jako zmiany wielomodułowe.

## Zależności

- `identity`: `auth.uid()`, profile, role i identyfikacja uczestnika.
- `countries`: nagrody i efekty przypisane do państw.
- `economy`: misje reagujące na wpisy w podstawowym ledgerze `transactions`.
- `territory`: sloty, regiony, tytuły i fort śnieżny.
- `military`: rakiety wydarzenia i blokady odbudowy.
- `shop`: odrębny katalog podstawowy; Winter Fest ma własny `winter_fest_shop_items`.
- `administration`: moderacja zgłoszeń, korekty portfeli, reset quizu i konfiguracja wydarzenia.

## Status weryfikacji

Odczytano listę tabel, stan RLS, nazwy funkcji `winter_fest_*`, konfiguracje `search_path`, wybrane pełne definicje funkcji i triggery. Estymaty liczby rekordów pochodzą z katalogu statystyk, nie z dokładnego liczenia. Pełny audyt wszystkich polityk, ACL, constraints, indeksów i zależności kodu frontendowego pozostaje do wykonania. Nie wykonano zapisów do bazy.
