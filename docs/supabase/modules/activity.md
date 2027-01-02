# Moduł `activity`

## Cel i granice odpowiedzialności

Moduł `activity` rejestruje ostatnią potwierdzoną aktywność zalogowanego gracza w aplikacji. Jest to mechanizm heartbeat, a nie dziennik zdarzeń użytkownika, historia sesji ani telemetryka kliknięć.

Właścicielem danych jest tabela `public.player_activity`. Frontend uruchamia heartbeat w uwierzytelnionym layoucie, a PostgreSQL ustala czas i identyfikator użytkownika. Moduł `economy` może wykorzystywać te dane do kwalifikowania państw do wypłat — jednak aktualna definicja produkcyjna `run_daily_economy()` w chwili audytu nie filtruje już wypłat na podstawie heartbeatów (szczegóły niżej).

## Model danych

### `public.player_activity`

| Kolumna | Typ | Znaczenie |
|---|---|---|
| `user_id` | `uuid` | Identyfikator użytkownika; klucz główny i FK do `auth.users(id)` |
| `last_seen_at` | `timestamptz` | Czas ostatniego heartbeat; domyślnie `now()`, aktualizowany przez serwer |

Ograniczenia i indeksy:
- PK `player_activity_pkey` na `user_id`;
- FK do `auth.users(id)` z `ON DELETE CASCADE` — usunięcie konta Auth usuwa również rekord aktywności;
- indeks `player_activity_last_seen_idx` na `last_seen_at`, przydatny dla filtrów przedziału czasu;
- trigger `stamp_player_activity_timestamp` wykonuje `stamp_player_activity()` przed INSERT lub UPDATE.

Tabela nie przechowuje historii heartbeatów. Każdy użytkownik ma najwyżej jeden rekord, a nowy heartbeat nadpisuje `last_seen_at`.

## Przepływ heartbeat

1. Trasa `src/routes/_authenticated/route.tsx` sprawdza sesję przez `supabase.auth.getUser()`.
2. W uwierzytelnionym layoucie uruchamiany jest `startPlayerActivity()` z `src/lib/player-activity.ts`.
3. Przy wejściu do aplikacji wykonywany jest pierwszy heartbeat.
4. Kolejne wywołania następują co 10 sekund, ale tylko gdy `document.visibilityState === 'visible'`.
5. Heartbeat jest ponawiany przy `visibilitychange`, `focus`, `pageshow` i `online`.
6. Żądania nie nakładają się. Jeśli zdarzenie pojawi się podczas trwającego żądania, helper wykonuje jedno wywołanie uzupełniające.
7. Przy odmontowaniu layoutu / wylogowaniu timer i listenery są usuwane.

Frontend wywołuje `supabase.rpc("record_player_activity")` bez przekazywania identyfikatora użytkownika ani czasu. Błędy są raportowane do `console.warn`; nie zatrzymują kolejnych prób.

## Funkcje i triggery

### `public.record_player_activity() -> timestamptz`

- `SECURITY DEFINER`, właściciel `postgres`;
- `search_path = public`;
- EXECUTE dla `authenticated` i `service_role`; brak EXECUTE dla `PUBLIC` i `anon`;
- pobiera użytkownika wyłącznie z `auth.uid()`; brak sesji powoduje wyjątek;
- wykonuje UPSERT rekordu dla `auth.uid()`;
- używa `statement_timestamp()`, więc klient nie może podrobić czasu;
- zwraca zapisany timestamp.

To jedyna ścieżka zapisu dostępna zwykłemu klientowi `authenticated`. Bezpieczeństwo funkcji opiera się na tym, że nie przyjmuje ona `user_id` ani timestampu jako argumentów oraz sprawdza `auth.uid()` przed zapisem.

### `public.stamp_player_activity() -> trigger`

- funkcja triggerowa `SECURITY INVOKER`, `search_path = public`;
- przy UPDATE odrzuca zmianę `user_id`;
- nadpisuje `NEW.last_seen_at` przez `statement_timestamp()`;
- trigger `stamp_player_activity_timestamp` jest przypięty do INSERT i UPDATE.

Trigger zapewnia spójność czasu nawet dla innych zaufanych ścieżek zapisu. Nie jest jednak samodzielną granicą autoryzacji.

### Brak triggera automatycznego tworzenia rekordu profilu

Migracja `00759_initialize_activity_for_new_profiles.sql` dodawała trigger tworzący rekord przy INSERT do `profiles`. Migracja `00760_activity_requires_heartbeat.sql` usuwała ten trigger i funkcję, a także usuwała rekordy syntetyczne oparte na czasie utworzenia/logowania. Aktualny katalog triggerów potwierdza, że trigger inicjalizujący już nie istnieje.

W konsekwencji rekord aktywności powstaje przy rzeczywistym heartbeat, a nie przy samym utworzeniu profilu.

## RLS i uprawnienia tabeli

RLS jest włączone. Aktualnie istnieje polityka:
- `Players can read their own activity` — SELECT dla `authenticated`, warunek `auth.uid() = user_id`.

Nie ma polityk INSERT ani UPDATE. Dodatkowo efektywne uprawnienia tabeli:
- `authenticated`: SELECT — tak; INSERT/UPDATE/DELETE — nie;
- `anon`: SELECT/INSERT/UPDATE — nie;
- `service_role`: ma bezpośrednie uprawnienia operacyjne tabeli;
- `postgres`: właścicielskie uprawnienia administracyjne.

To celowy model: klient może odczytać wyłącznie własny rekord, a zapis wykonuje kontrolowane RPC z `SECURITY DEFINER`. Historyczne migracje, które nadawały authenticated bezpośrednie INSERT/UPDATE i tworzyły polityki zapisu, zostały później zablokowane przez migrację `00775_lock_player_activity_writes.sql`.

## Powiązanie z ekonomią

Historyczne migracje `00758` i `00760` modyfikowały `run_daily_economy()`, aby agregować `max(player_activity.last_seen_at)` dla użytkowników przypisanych do państwa. Państwo bez aktywnego heartbeat lub z ostatnią aktywnością starszą niż 5 dni miało być pomijane. `00761_unlimited_manual_economy_cycles.sql` zachowywała filtr przy zmianie obsługi cykli ręcznych i automatycznych.

**Stan produkcyjny odczytany w tym audycie jest inny.** Aktualna definicja `public.run_daily_economy(date)`:
- pobiera wszystkie rekordy z `country_stats`;
- zawiera komentarz, że wypłaty są wykonywane dla każdego państwa, a heartbeat nie jest warunkiem;
- nie wykonuje JOIN z `profiles` ani `player_activity`;
- nie pomija nieaktywnych państw;
- mimo to utrzymuje w zmiennych i wyniku JSON pole `inactive_skipped`, którego licznik pozostaje zerowy.

To rozbieżność pomiędzy dawną intencją zapisaną w migracjach a aktualną funkcją produkcyjną. Nie należy opisywać heartbeatów jako aktualnie egzekwowanego warunku wypłaty. Jeżeli reguła 5 dni nadal jest wymagana biznesowo, trzeba najpierw uzgodnić oczekiwane zachowanie (w szczególności dla państw wieloosobowych), a następnie przygotować osobną zmianę funkcji i testy. W ramach tej dokumentacji niczego w bazie nie zmieniono.

## Stan danych w chwili audytu

Odczyt agregatów produkcyjnych:
- 46 rekordów w `player_activity`;
- 28 rekordów z heartbeatem w ostatnich 5 dniach;
- 18 rekordów starszych niż 5 dni;
- 41 użytkowników w `auth.users`;
- 33 profile przypisane do państwa;
- 0 profili przypisanych do państwa bez rekordu aktywności.

Liczby są migawką z chwili audytu i będą się zmieniać. Nie są listą użytkowników ani informacją o ich tożsamości. Sam fakt, że rekord istnieje, nie oznacza aktywności w ostatnich 5 dniach.

## Testy aplikacyjne

`src/lib/player-activity.test.ts` obejmuje:
- natychmiastowy heartbeat po wejściu do uwierzytelnionej aplikacji;
- cykliczne wywołanie co 10 sekund;
- brak heartbeatów w ukrytej karcie i odświeżenie po powrocie;
- odświeżenie po `focus`, `pageshow` i `online`;
- brak nakładających się żądań i pojedyncze wywołanie uzupełniające;
- ponawianie po błędzie;
- zatrzymanie timera i listenerów po odmontowaniu layoutu.

Testy helpera nie zastępują testów integracyjnych RPC, RLS i wpływu heartbeatów na wypłaty.

## Ocena bezpieczeństwa i zalecenia

1. **Zapis przez RPC jest prawidłowo ograniczony.** Brak argumentu user ID i timestampu oraz kontrola `auth.uid()` zapobiegają zapisowi aktywności innego użytkownika przez klienta.
2. **SECURITY DEFINER wymaga zachowania ostrożności.** Funkcja ma stały `search_path = public`, nie jest wykonywalna przez anon/PUBLIC i sprawdza sesję. Przy zmianach należy zachować te właściwości oraz nie dodawać argumentów pozwalających wskazać innego użytkownika.
3. **Nie przywracać bezpośrednich INSERT/UPDATE dla authenticated.** Umożliwiłoby to klientowi manipulowanie heartbeatami i mogłoby wpływać na logikę biznesową, jeśli znów zacznie z nich korzystać.
4. **Sprawdzić politykę retencji.** Tabela ma po jednym rekordzie na konto, ale konta usuwane są przez FK cascade. Nie ma historii zdarzeń ani TTL; indeks czasowy służy do zapytań, nie do automatycznego czyszczenia.
5. **Rozstrzygnąć regułę ekonomiczną.** Migracje historyczne wskazują próg pięciu dni, natomiast aktualna funkcja go nie stosuje. To najważniejszy punkt do decyzji właściciela produktu.
6. **Rozważyć obserwowalność błędów.** Błędy heartbeat są obecnie raportowane przez `console.warn`; dla produkcyjnej diagnostyki warto mierzyć odsetek błędów RPC bez zapisywania wrażliwych danych.
7. **Nie utożsamiać heartbeatów z obecnością człowieka.** Widoczna karta i cykliczne żądanie dowodzą aktywności klienta, nie interakcji użytkownika ani jego tożsamości poza zalogowaną sesją.

## Pliki i migracje referencyjne

- `src/routes/_authenticated/route.tsx` — uruchomienie heartbeat w layoucie.
- `src/lib/player-activity.ts` — harmonogram, obsługa widoczności i retry.
- `src/lib/player-activity.test.ts` — testy helpera.
- `supabase/migrations/00756_track_live_player_activity.sql` — tabela, indeks i pierwsze polityki.
- `supabase/migrations/00758_fix_live_activity_payout_filter.sql` — historyczne powiązanie z wypłatami.
- `supabase/migrations/00759_initialize_activity_for_new_profiles.sql` — tymczasowy trigger inicjalizujący.
- `supabase/migrations/00760_activity_requires_heartbeat.sql` — usunięcie syntetycznej aktywności i zmiana kryterium wypłat.
- `supabase/migrations/00762_record_visible_player_activity.sql` — RPC heartbeat.
- `supabase/migrations/00763_harden_player_activity_rpc.sql` — utwardzenie RPC jako SECURITY DEFINER.
- `supabase/migrations/00775_lock_player_activity_writes.sql` — wyłączenie bezpośredniego zapisu przez klienta.

Wszystkie powyższe migracje są materiałem historycznym; opis bieżących uprawnień i funkcji opiera się na odczycie katalogu produkcyjnego. Nie wykonywano migracji ani zapisów w Supabase podczas tego audytu.
