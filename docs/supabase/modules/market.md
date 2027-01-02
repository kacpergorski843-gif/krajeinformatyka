# Moduł `market`

## Odpowiedzialność

`market` zarządza ofertami sprzedaży zasobów między państwami, negocjacjami, realizacją transakcji i historią zdarzeń rynku. Moduł jest właścicielem procesu handlowego, ale nie powinien implementować alternatywnego księgowania: saldo KR i zasoby są fizycznie przechowywane w `countries`, a operacje handlowe zapisują odpowiadające im pozycje w `transactions` należących do `economy`.

Rynek obsługuje m.in. węgiel, ropę, miedź, żelazo, uran, pakiety żołnierzy i czołgów oraz rakiety I–III. Dopuszczalny słownik jest walidowany w RPC, nie przez constraint tabeli.

## Tabele

### `public.market_offers`

| Kolumna | Typ | NULL | Default |
|---|---|---:|---|
| `id` | uuid | nie | `gen_random_uuid()` |
| `seller_country_id` | uuid | nie | — |
| `resource` | text | nie | — |
| `quantity_total` | numeric | nie | — |
| `quantity_remaining` | numeric | nie | — |
| `unit_price` | numeric | nie | — |
| `created_at` | timestamptz | nie | `now()` |
| `expires_at` | timestamptz | nie | `now() + 7 days` |
| `status` | text | nie | `'ACTIVE'` |
| `total_price_remaining` | numeric | nie | — |

- PK `id`; FK `seller_country_id → countries.id ON DELETE CASCADE`.
- RLS włączone. SELECT dla `authenticated`: aktywne oferty albo oferty własnego państwa (`status = 'ACTIVE' OR seller_country_id = my_country_id()`).
- Brak polityk bezpośredniego INSERT/UPDATE/DELETE.
- Oferta rezerwuje zasób: RPC tworzące ofertę odejmuje go od sprzedawcy. Anulowanie lub wygaśnięcie zwraca pozostałą ilość.

### `public.market_negotiations`

| Kolumna | Typ | NULL | Default |
|---|---|---:|---|
| `id` | uuid | nie | `gen_random_uuid()` |
| `offer_id` | uuid | nie | — |
| `buyer_country_id` | uuid | nie | — |
| `quantity` | numeric | nie | — |
| `unit_price` | numeric | nie | — |
| `last_offer_by` | text | nie | — |
| `status` | text | nie | `'PENDING'` |
| `expires_at` | timestamptz | nie | `now() + 7 days` |
| `created_at` | timestamptz | nie | `now()` |
| `updated_at` | timestamptz | nie | `now()` |
| `total_price` | numeric | nie | — |

- PK `id`; FK `offer_id → market_offers.id`, `buyer_country_id → countries.id`.
- RLS włączone. SELECT dla `authenticated`: własne negocjacje kupującego albo negocjacje oferty sprzedawcy (`my_country_id() = buyer_country_id OR market_is_offer_seller(offer_id)`).
- Brak bezpośrednich polityk zapisu.
- Negocjacja ma status, termin, stronę ostatniej propozycji oraz ilość i cenę. W nowszej ścieżce cenowej `total_price` jest kwotą łączną.

### `public.market_sales`

| Kolumna | Typ | NULL | Default |
|---|---|---:|---|
| `id` | uuid | nie | `gen_random_uuid()` |
| `offer_id` | uuid | nie | — |
| `seller_country_id` | uuid | nie | — |
| `buyer_country_id` | uuid | nie | — |
| `resource` | text | nie | — |
| `quantity` | numeric | nie | — |
| `unit_price` | numeric | nie | — |
| `total_price` | numeric | nie | — |
| `created_at` | timestamptz | nie | `now()` |

- PK `id`; FK do oferty oraz obu państw.
- RLS włączone. SELECT dla `authenticated`: sprzedawca, kupujący lub administrator.
- Brak bezpośrednich polityk zapisu. Sprzedaż powstaje wewnątrz RPC zakupu/akceptacji negocjacji.

### `public.market_audit_events`

| Kolumna | Typ | NULL | Default |
|---|---|---:|---|
| `id` | bigint | nie | — |
| `offer_id` | uuid | tak | — |
| `negotiation_id` | uuid | tak | — |
| `event_type` | text | nie | — |
| `actor_country_id` | uuid | tak | — |
| `counterparty_country_id` | uuid | tak | — |
| `resource` | text | tak | — |
| `quantity` | numeric | tak | — |
| `total_price` | numeric | tak | — |
| `details` | jsonb | nie | `'{}'` |
| `created_at` | timestamptz | nie | `now()` |

- RLS włączone. SELECT dla `authenticated`: administrator, aktor, kontrahent albo uczestnik wskazany przez powiązaną ofertę/negocjację.
- Brak bezpośrednich polityk zapisu. Trzy triggery audytowe zapisują zdarzenia po INSERT/UPDATE ofert, negocjacji i sprzedaży.
- Nie odczytano FK dla `offer_id` i `negotiation_id`; audyt powinien pozostać odporny na usunięcie/zmianę obiektów nadrzędnych.

## RPC i przebiegi

| Funkcja | Sygnatura | EXECUTE authenticated w odczytanym ACL | Rola |
|---|---|---:|---|
| `market_create_offer` | `(text,numeric,numeric) → uuid` | nie | Utworzenie oferty z ceną jednostkową |
| `market_create_offer_total` | `(text,numeric,numeric) → uuid` | tak | Utworzenie oferty z ceną łączną |
| `market_cancel_offer` | `(uuid) → void` | tak | Anulowanie własnej aktywnej oferty i zwrot zasobu |
| `market_update_offer_price` | `(uuid,numeric) → void` | nie | Zmiana ceny jednostkowej własnej oferty |
| `market_update_offer_total` | `(uuid,numeric) → void` | tak | Zmiana pozostałej ceny łącznej |
| `market_propose` | `(uuid,numeric,numeric) → uuid` | nie | Propozycja kupującego w modelu ceny jednostkowej |
| `market_propose_total` | `(uuid,numeric,numeric) → uuid` | tak | Propozycja kupującego w modelu ceny łącznej |
| `market_respond_negotiation` | `(uuid,text,numeric,numeric) → jsonb` | nie | Odpowiedź w negocjacji jednostkowej |
| `market_respond_negotiation_total` | `(uuid,text,numeric,numeric) → jsonb` | tak | Odpowiedź w negocjacji ceny łącznej |
| `market_buy` | `(uuid,numeric) → jsonb` | tak | Wrapper SQL do `market_buy_total` |
| `market_buy_total` | `(uuid,numeric) → jsonb` | tak | Zakup pozostałej ilości oferty |
| `market_expire_offers` | `() → integer` | nie | Wewnętrzne wygaszanie ofert i negocjacji |
| `market_is_offer_seller` | `(uuid) → boolean` | tak | Helper RLS sprawdzający sprzedawcę |

Wszystkie wymienione funkcje mają ustawiony `search_path = public`. Funkcje operacyjne poza wrapperem `market_buy` są `SECURITY DEFINER`; helpery triggerów audytowych również są `SECURITY DEFINER`, ale ich ACL w odczycie obejmuje tylko postgres i service_role. ACL jest migawką produkcyjną; należy porównywać konkretne sygnatury, nie same nazwy.

### Potwierdzone reguły

- Tworzenie oferty wymaga zalogowanego użytkownika z przypisanym państwem i `assert_can_manage`; zasób musi należeć do dozwolonego słownika, a ilość/cena muszą być dodatnimi liczbami całkowitymi.
- Limit aktywnych ofert wynosi 10 na państwo. Utworzenie blokuje wiersz państwa i odejmuje ilość z magazynu przed zapisaniem oferty.
- Nie można kupić własnej oferty. Zakup sprawdza saldo, blokuje oba państwa w deterministycznej kolejności ID, przenosi KR i zasób, aktualizuje ofertę, zapisuje `market_sales` oraz dwie pozycje w `transactions`.
- Ścieżka `market_buy_total` wymaga zakupu całej pozostałej ilości oferty. Kwota pobierana jest z `total_price_remaining`.
- Negocjacje mają działania REJECT, COUNTER, ACCEPT i ACCEPT_COUNTER. Akceptacja weryfikuje stronę wykonującą ruch, status i termin, saldo kupującego oraz dostępność ilości.
- Nowsza ścieżka negocjacji total blokuje najpierw ofertę, potem negocjację; komentarz w funkcji wskazuje, że ta kolejność jest wspólna dla zakupu, propozycji i wygaszania, aby ograniczyć deadlocki.
- Wszystkie główne operacje sprawdzają `gameplay_lock_blocks()`; standardowe ścieżki rynku są więc blokowane podczas aktywnej blokady rozgrywki.

### Cron

Aktywne zadanie `pg_cron` o identyfikatorze 6 wykonuje `SELECT public.market_expire_offers();` co 5 minut (`*/5 * * * *`). Funkcja wygasza przeterminowane aktywne oferty, zwraca sprzedawcy pozostałe zasoby, zamyka oczekujące negocjacje i wygasza negocjacje, których termin minął.

## Bezpieczeństwo i ryzyka

1. **Rozbieżne ACL między generacjami RPC.** W ACL odczytanym z produkcji nowsze funkcje `*_total` mają EXECUTE dla authenticated, podczas gdy część starszych wariantów jednostkowych nie ma. Przed zmianą frontendowego wywołania trzeba sprawdzić, z których sygnatur faktycznie korzysta aplikacja i czy brak EXECUTE jest zamierzony.
2. **SECURITY DEFINER.** Funkcje są uprzywilejowanym API. Należy zachować `search_path`, weryfikację `auth.uid()`, przypisania państwa i uprawnień, a także walidację identyfikatorów. Samo EXECUTE dla authenticated nie jest autoryzacją do dowolnego państwa.
3. **RLS jest wyłącznie odczytowe.** To właściwy kierunek dla zapisów przez RPC, ale każda nowa ścieżka zapisu musi zachować transakcyjność i autoryzację po stronie serwera.
4. **Brak ograniczeń CHECK.** W odczytanym schemacie nie ma CHECK dla statusów, słownika zasobów, dodatnich ilości/cen ani spójności ilości pozostałej z całkowitą. Walidacja jest rozproszona po RPC; należy rozważyć constrainty dopiero po analizie historycznych danych i ścieżek migracji.
5. **Powiązania audytu.** Pola referencyjne w `market_audit_events` są nullable i bez odczytanych FK. To może być celowe dla trwałości historii, ale należy jasno opisać semantykę snapshotów.
6. **Dwa modele cenowe.** W bazie istnieją warianty jednostkowe i total. Utrzymywanie dwóch równoległych kontraktów zwiększa ryzyko rozjazdu walidacji, ACL i zachowania. Wskazane jest ustalenie jednego kanonicznego API po audycie użycia w kodzie.
7. **Blokada rozgrywki a cron.** `market_expire_offers()` również wywołuje `gameplay_lock_blocks()`; gdy blokada jest aktywna, zadanie cron może kończyć się wyjątkiem i opóźniać zwroty zasobów. Sprawdzić logi joba i zdecydować, czy wygaszanie systemowe powinno działać niezależnie od blokady interakcji graczy.
8. **Audyt triggerów.** Trigger functions działają jako SECURITY DEFINER. Zachować wąski ACL, kontrolowany `search_path` i testy, że użytkownik nie może wstrzyknąć nieautoryzowanych zdarzeń audytowych.

## Zależności

- `countries`: państwa, saldo KR i zasoby.
- `economy`: dziennik `transactions` i wspólne zasady księgowania.
- `identity`: `auth.uid()`, `my_country_id()`, `assert_can_manage`, `is_admin`.
- `administration`: blokada rozgrywki i przegląd zdarzeń administracyjnych.
- `events`: zasady globalnej blokady podczas wydarzeń mogą zatrzymać standardowy rynek.

## Stan danych i weryfikacja

W chwili odczytu produkcyjnego wszystkie cztery tabele rynku miały po 0 rekordów: `market_offers`, `market_negotiations`, `market_sales` i `market_audit_events`. Nie oznacza to, że moduł jest nieużywany — cron i RPC są aktywne w schemacie.

Kolumny, RLS, klucze obce, wybrane pełne definicje RPC, ACL i zadanie cron odczytano z katalogów produkcyjnych. Nie wykonano zapisów ani testowych zakupów. Do domknięcia pozostaje audyt indeksów/constraintów, pełne porównanie frontendowych wywołań z ACL oraz testy współbieżności, zwrotów zasobów i wygaszania w trakcie blokady rozgrywki.
