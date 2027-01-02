# Moduł `administration`

## Zakres i granice odpowiedzialności

`administration` jest warstwą kontroli i operacji uprzywilejowanych nad pozostałymi domenami gry. Nie jest właścicielem sald, zasobów, regionów, sklepu ani danych tożsamości. Administruje nimi przez jawne RPC, sprawdza role po stronie bazy i zapisuje ślady działań.

Moduł obejmuje:
- role `ADMIN` i `MAIN_ADMIN` oraz bootstrap pierwszego głównego administratora;
- zarządzanie państwami, graczami, przypisaniami, regionami i propozycjami;
- operacje moderacyjne i korekty stanu gry;
- historię działań administracyjnych i log zmian;
- tryb konserwacji, globalny gameplay lock i dostępność poszczególnych stron/aplikacji;
- testowe przełączanie państwa dla `MAIN_ADMIN`;
- edycję UI/treści aplikacji;
- eksport danych aplikacji i usuwanie kont graczy.

Granica z innymi modułami:
- `identity` dostarcza profil, sesję, role i identyfikator użytkownika;
- `countries`, `territory`, `economy`, `shop`, `military` pozostają właścicielami danych domenowych;
- `administration` udostępnia kontrolowane operacje zarządcze i nie powinien omijać reguł integralności tych domen;
- `events` ma własne role/operacje wydarzenia, ale globalny gameplay lock i konserwacja są zarządzane z administracji.

## Model uprawnień

W aplikacji występują trzy poziomy:
- `PLAYER` — zwykły użytkownik;
- `ADMIN` — administrator gry;
- `MAIN_ADMIN` — główny administrator z operacjami najwyższego ryzyka.

W bazie wykorzystywane są m.in. `public.user_roles`, `has_role(_user_id, _role)`, `is_admin(_user_id)`, `claim_main_admin()` oraz `main_admin_exists()`. UI pobiera stan bieżącego użytkownika przez `meQuery`; dostęp do panelu jest prezentacyjnie ograniczony do administratorów. To ograniczenie UI nie jest granicą bezpieczeństwa — każda funkcja uprzywilejowana musi sama weryfikować rolę i zakres działania.

### Bootstrap MAIN_ADMIN

Panel pokazuje możliwość `claim_main_admin()` tylko wtedy, gdy użytkownik nie ma uprawnień administratora i `mainAdminExists` jest fałszywe. To jest ścieżka inicjalizacji, a nie zwykła metoda nadawania roli. Funkcja musi atomowo zagwarantować, że istnieje najwyżej jeden pierwszy claim zgodnie z regułą biznesową. Nie wolno zastępować tej kontroli frontendowym warunkiem.

### Zasada najmniejszych uprawnień

- `ADMIN` może obsługiwać codzienne operacje panelu.
- `MAIN_ADMIN` ma dodatkowo środowisko testowe, ustawienia konserwacji i operacje wrażliwe, np. usuwanie kont administratorów.
- Przed usunięciem konta kod serwerowy ponownie weryfikuje role celu i wykonawcy. ADMIN nie może usunąć konta ADMIN/MAIN_ADMIN; MAIN_ADMIN może usunąć konto administratora. Nie można usunąć własnego konta.
- Nie należy zakładać, że wszystkie funkcje o prefiksie `admin_` są automatycznie dostępne wyłącznie dla roli ADMIN. Konieczna jest kontrola ACL i warunków wewnątrz każdej definicji.

## Obiekty danych

### `public.user_roles`

Źródło przypisania ról aplikacyjnych. Jest odrębne od roli PostgreSQL i od samego faktu zalogowania w Supabase Auth. Zmiany roli muszą być wykonywane przez kontrolowaną funkcję administracyjną, a nie przez bezpośredni zapis klienta.

### `public.admin_actions`

Dziennik zdarzeń panelu: nazwa akcji, czas, opcjonalne państwo i szczegóły w JSON. Panel pobiera historię przez `adminActionsQuery`. Jest to ślad operacyjny, nie należy utożsamiać go z kompletnym audytem każdej zmiany w każdej tabeli. Zakres zdarzeń zależy od tego, które RPC/operacje jawnie zapisują rekord.

### `public.app_maintenance_mode`

Centralny rekord ustawień dostępności aplikacji (w kodzie identyfikator `id = 1`). Odczytywane i zapisywane pola:
- `enabled` — globalne wyłączenie gry dla władców;
- `gameplay_lock` — blokada zwykłych operacji rozgrywki;
- `pages` — lista ścieżek objętych konserwacją;
- `hidden_apps` — lista paneli ukrywanych z listy aplikacji;
- `message_title`, `message_body` — komunikat dla graczy.

Globalny przełącznik ma pierwszeństwo przed listą stron. Panel opisuje zachowanie tak, że administratorzy zachowują dostęp. `gameplay_lock` to osobna blokada operacji domenowych, a nie tylko ekran konserwacji.

### `app_update_log`

Log zmian wykorzystywany przez funkcje triggerowe, m.in. `capture_admin_action_in_update_log` i `capture_shop_item_change_in_update_log`. To inny strumień niż `admin_actions`: może rejestrować zmiany danych w wybranych tabelach, ale nie należy zakładać, że obejmuje każdą tabelę lub każdą ścieżkę zapisu.

### `app_ui_settings` i `admin_content_pages`

Ustawienia interfejsu oraz treści zarządzane z panelu. Frontend udostępnia `AdminAppUiEditor` i `AdminContentStudio`. To dane konfiguracyjne renderowane przez aplikację; każda wartość wpływająca na treść HTML, linki lub zachowanie UI wymaga walidacji i bezpiecznego renderowania.

### `main_admin_test_sessions`

Stan sesji testowego przełączania państwa przez głównego administratora. Funkcja `main_admin_switch_test_country(p_target)` obsługuje cele `V1`, `V2` i `ORIGINAL`. Testowy kontekst nie może zmieniać rzeczywistego właściciela państwa ani nadpisywać danych produkcyjnych przez przypadkowe operacje.

## Funkcje i kontrakty

Poniższe nazwy są potwierdzone w kodzie aplikacji lub w kontraktach odwołań; sygnatury należy zawsze porównywać z aktualnym katalogiem PostgreSQL.

| Funkcja / kontrakt | Zastosowanie | Kontrola wymagana |
|---|---|---|
| `has_role(uuid, app_role)` | Sprawdzenie roli użytkownika | Użytkownik i rola muszą być weryfikowane w DB |
| `is_admin(uuid)` | Weryfikacja uprawnień administratora | Nie może ufać danym przesłanym przez klienta |
| `claim_main_admin()` | Pierwsze przejęcie roli MAIN_ADMIN | Atomowość i brak możliwości ponownego claimu |
| `main_admin_exists()` | Informacja o bootstrapie | Nie może ujawniać danych wrażliwych |
| `main_admin_switch_test_country(text)` | Zmiana kontekstu testowego | Wyłącznie MAIN_ADMIN, dozwolony enum/zbiór celów |
| `gameplay_lock_blocks()` | Wspólna bramka dla mutacji rozgrywki | Spójna obsługa przez wszystkie domeny |
| `admin_purge_player(uuid)` | Usunięcie danych gry gracza | Autoryzacja, integralność, audyt, transakcyjność |
| `admin_create_country(text,text)` | Utworzenie państwa | Walidacja nazwy i danych wejściowych |
| `set_user_role(uuid,app_role)` | Zmiana roli | Ochrona MAIN_ADMIN i audyt |
| `admin_*` | Operacje państw, regionów, sklepu, bonusów i moderacji | Weryfikacja roli, zakresu zasobu i logowanie |

### Ważne: usuwanie konta

`deletePlayerAccount` jest funkcją serwerową, a nie bezpośrednim wywołaniem z przeglądarki:
1. `requireSupabaseAuth` wymaga zalogowanej sesji;
2. serwer sprawdza `is_admin` dla wykonawcy;
3. blokuje usunięcie własnego konta;
4. sprawdza role celu oraz wykonawcy przez `has_role`;
5. wywołuje `admin_purge_player(p_user_id)`, aby usunąć dane gry;
6. dopiero potem używa Supabase Auth Admin API do usunięcia konta logowania.

To nie jest jedna transakcja obejmująca PostgreSQL i Auth. Jeśli usuwanie Auth nie powiedzie się po udanym purge, dane gry są już usunięte, a konto logowania pozostaje. Kod jawnie zwraca taki stan i instruuje ponowienie operacji. To ważne ryzyko operacyjne; proces powinien mieć możliwość wznowienia i czytelny ślad audytowy.

### Tryb konserwacji i blokada gry

`getMaintenanceMode` odczytuje globalny przełącznik niezależnie od rozszerzonych kolumn. Jeżeli kolumny `pages`, `hidden_apps`, `message_title`, `message_body` lub `gameplay_lock` nie są dostępne w schemacie, serwer zwraca stan ograniczony i nie wywraca globalnego odczytu.

`setMaintenanceMode`:
- wymaga sesji;
- sprawdza w bazie rolę `MAIN_ADMIN`;
- waliduje typy, długości i dozwolone ścieżki;
- próbuje zapisać ustawienia rozszerzone;
- dla starszego schematu wykrywa brak kolumn i zapisuje tylko `enabled`, zwracając `supportsExtendedSettings = false`.

Ważna niespójność do usunięcia: lista ścieżek konserwacji w kodzie nadal zawiera `/umowy`, mimo że moduł umów został usunięty w PR #202. Wartość ta nie powinna być już proponowana w UI ani akceptowana przez walidator. To pozostałość kodu aplikacji, nie dowód istnienia tabel umów.

## Powierzchnia panelu administracyjnego

Aktualny `src/routes/_authenticated/admin.tsx` udostępnia sekcje:

| Sekcja UI | Funkcjonalność / domena |
|---|---|
| Państwa | Lista i filtrowanie państw, utworzenie, szczegóły, korekty i historia |
| Użytkownicy | Lista graczy, przypisania i operacje kont |
| Propozycje państw | Moderacja propozycji |
| Sklep / Produkty | Zarządzanie katalogiem sklepu |
| Cykl dobowy | Status ostatniego przebiegu ekonomii i odliczanie |
| Historia / Audyt | Historia akcji administracyjnych |
| Przejęcie regionów | Narzędzia operacji na zajętych regionach i cofania operacji |
| Środowisko testowe | Przełączanie V1/V2/oryginalnego państwa — tylko MAIN_ADMIN |
| Tryb konserwacji | Globalna konserwacja, blokada gry, strony, widoczność aplikacji i komunikat — tylko MAIN_ADMIN |
| Edytor aplikacji | `AdminAppUiEditor` |
| Strony i UI | `AdminContentStudio` |

Panel prezentuje KPI: liczbę państw, liczbę graczy z przypisaniami i odliczanie do cyklu dobowego. Udostępnia również eksport JSON i CSV. Eksport JSON obejmuje tabele oraz użytkowników Auth, a wynik raportuje błędy per tabela; CSV jest zestawieniem państw, sald, zasobów, regionów i budynków.

## Bezpieczeństwo — najważniejsze ryzyka i zalecenia

1. **UI nie jest autoryzacją.** Ukrycie zakładki lub sprawdzenie `me.isAdmin` nie zabezpiecza RPC. Każda mutacja musi mieć kontrolę po stronie PostgreSQL lub zaufanego serwera.
2. **SECURITY DEFINER i ACL.** Należy wygenerować pełny inwentarz każdej sygnatury: właściciel, `prosecdef`, `search_path`, EXECUTE dla PUBLIC/anon/authenticated/service_role oraz ciało funkcji. Nazwa `admin_*` nie jest dowodem bezpieczeństwa. Szczególnie ryzykowne są funkcje SECURITY DEFINER z EXECUTE dla anon/PUBLIC.
3. **Rola MAIN_ADMIN.** Chronić przed samodzielnym odebraniem ostatniej roli, eskalacją przez `set_user_role`, usunięciem jedynego głównego administratora i równoległym bootstrapem. Te invariants powinny być wymuszone transakcyjnie.
4. **Audyt kompletności.** `admin_actions` i `app_update_log` to odrębne dzienniki. Ustalić, które mutacje zapisują który dziennik, czy logowanie jest atomowe z mutacją, czy wpisów nie można edytować/usunąć przez klienta i czy log przechowuje actor ID.
5. **Usuwanie gracza.** Operacja łączy purge bazy z usunięciem Auth poza wspólną transakcją. Wymaga procedury retry, wykrywania stanu częściowego, idempotencji i audytu. Należy testować FK/ON DELETE, anonimizację transakcji i retencję wymaganych zapisów.
6. **Eksport danych.** JSON zawiera dane tabel i użytkowników Auth; traktować jako operację wysokiego ryzyka. Ograniczyć dostęp, logować eksport, nie przechowywać plików w publicznym storage i nie ujawniać sekretów/tokenów.
7. **Tryb konserwacji a gameplay lock.** To dwa różne mechanizmy. Sprawdzić każdą ścieżkę mutacji (w tym cron, eventy i RPC administracyjne), czy respektuje lock, oraz czy MAIN_ADMIN ma jawne, ograniczone wyjątki.
8. **Testowe państwo.** Sprawdzić, czy kontekst testowy jest izolowany od produkcyjnego zapisu, czy wszystkie ścieżki serwerowe korzystają z właściwego kontekstu i czy przywrócenie `ORIGINAL` działa również po wygaśnięciu sesji.
9. **Walidacja treści/UI.** Edytor treści i UI powinien walidować URL-e, sanitizować HTML/Markdown i unikać wykonania skryptów. RLS nie zastępuje walidacji renderowania.
10. **Pozostałość po umowach.** Usunąć `/umowy` z walidatora i listy stron konserwacji. PR #202 usunął moduł, ale obecny kod `admin.functions.ts` i `admin.tsx` wciąż zawiera tę ścieżkę.
11. **Spójność schematu.** Obsługa fallbacku dla brakujących rozszerzonych kolumn konserwacji wskazuje na kompatybilność ze starszym schematem. Warto ujednolicić migracje i wygenerowane typy, aby frontend nie musiał maskować driftu schematu.

## Zależności i odpowiedzialność między modułami

- `identity`: auth, profiles, user_roles, bieżący użytkownik.
- `countries`: państwa, salda i zasoby — administracja wywołuje operacje, nie przejmuje własności tabel.
- `territory`: regiony, okupacje i budynki.
- `economy`: przebiegi dobowe, transakcje, korekty sald.
- `shop`: katalog i produkty.
- `military`: wojsko, OPL i operacje militarne.
- `events`: moderacja/konfiguracja wydarzeń i wpływ gameplay lock.
- `administration`: role, panel, audyt, konserwacja, eksport i uprzywilejowane workflow.

## Stan audytu i ograniczenia

Dokumentację oparto na kodzie `src/routes/_authenticated/admin.tsx`, `src/lib/admin.functions.ts`, nazwach kontraktów RPC oraz katalogu produkcyjnego Supabase. Nie wykonywano mutacji bazy.

Nie uznaję jeszcze inwentarza bezpieczeństwa za zamknięty. Przed zmianami uprawnień należy dopisać automatyczny raport per sygnatura dla wszystkich funkcji administracyjnych i wszystkich funkcji SECURITY DEFINER dostępnych dla anon/PUBLIC, przeanalizować kompletne definicje `admin_purge_player`, `set_user_role`, `claim_main_admin`, `gameplay_lock_blocks` i triggerów logujących, a następnie przetestować scenariusze eskalacji roli, IDOR, usuwania konta i trybu konserwacji. W tej iteracji nie zmieniono RLS, ACL, funkcji ani danych produkcyjnych.
