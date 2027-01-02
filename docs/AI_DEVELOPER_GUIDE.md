# Przewodnik dla agentów AI i programistów

Ten dokument jest punktem wejścia do pracy nad KrajeInformatyka. Ma umożliwić agentowi, który nie zna historii projektu, bezpieczne zrozumienie architektury, granic odpowiedzialności i sposobu wprowadzania zmian.

## 1. Kontekst projektu

- Repozytorium: `kacpergorski843-gif/krajeinformatyka`.
- Główna gałąź: `main`.
- Aktywny projekt Supabase aplikacji: `okgmokxndszzsugqlypm`.
- Repozytorium i domyślna konfiguracja aplikacji wskazują na projekt docelowy; poprzedni projekt Lovable (`kbcofzdboyzgsquvtzfq`) nie jest już domyślnym backendem.
- Przy wdrożeniach sprawdzaj, czy build-time `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` oraz serwerowe `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` wskazują na ten sam projekt. Nie odczytuj ani nie loguj sekretów.
- Historyczne migracje i dokumenty mogą opisywać poprzedni stan. Nie uruchamiaj ich automatycznie.

## 2. Kolejność czytania

1. `AGENTS.md` — reguły nadrzędne.
2. `README.md` — szybki start i mapa repozytorium.
3. `docs/architecture.md` — przepływ danych i granice warstw.
4. Dokument modułu w `docs/supabase/modules/` — jeżeli zmiana dotyczy bazy.
5. `docs/DATABASE_DICTIONARY.md` i `docs/SUPABASE_FUNCTION_CATALOG.md` — nazwy obiektów i RPC.
6. `docs/SUPABASE_MIGRATIONS_MANUAL.md` — przed pracą z migracjami.

Indeks wszystkich materiałów: [docs/README.md](README.md).

## 3. Architektura w skrócie

- **React**: komponenty interfejsu.
- **TanStack Router**: routing i układ tras.
- **TanStack Query**: cache, pobieranie i unieważnianie danych.
- **TanStack Start**: funkcje serwerowe i operacje wymagające zaufanego środowiska.
- **Supabase Auth**: tożsamość i sesje.
- **PostgreSQL/Supabase**: źródło prawdy dla danych gry, reguł domenowych i atomowych operacji.
- **Cloudflare**: docelowa warstwa hostingu/infrastruktury w trakcie migracji; nie zakładaj, że domena lub deploy są gotowe tylko na podstawie plików konfiguracyjnych.

Szczegóły oraz przepływy Realtime/cron opisuje [architecture.md](architecture.md).

## 4. Układ kodu

| Ścieżka | Przeznaczenie |
|---|---|
| `src/routes/` | Trasy i kompozycja ekranów |
| `src/components/` | Komponenty UI |
| `src/lib/api.ts` | Warstwa API wykorzystywana przez UI |
| `src/lib/*.functions.ts` | Funkcje serwerowe TanStack Start |
| `src/integrations/supabase/` | Klienci, middleware i integracja Supabase |
| `src/hooks/` | Wspólne hooki |
| `src/styles.css` | Globalne style i tokeny |
| `supabase/migrations/` | Migracje schematu Supabase |
| `drizzle/migrations/` | Historyczny katalog migracji Drizzle |
| `docs/` | Dokumentacja techniczna i operacyjna |

Przed utworzeniem nowego katalogu sprawdź, czy istnieje już moduł o tej odpowiedzialności. Nie twórz równoległych warstw API ani drugiego klienta bazy bez uzasadnienia.

## 5. Granice odpowiedzialności

### Interfejs

UI prezentuje dane, obsługuje interakcje i wywołuje warstwę API. Nie jest miejscem egzekwowania reguł finansowych, wojskowych, ról ani własności danych.

### Serwer

Funkcje serwerowe weryfikują sesję i uprawnienia. Nigdy nie traktuj parametrów od klienta jako dowodu tożsamości lub roli.

### Baza danych

PostgreSQL odpowiada za integralność, ograniczenia, transakcje i atomowość operacji domenowych. Operacje obejmujące saldo, zasoby, zakupy, transfery lub rozliczenia nie mogą być rozbijane na nieskoordynowane mutacje klienta.

### Migracje

- `supabase/migrations/` jest głównym katalogiem migracji aplikacji.
- Historia katalogu jest rozbudowana i zawiera stare nazewnictwo oraz potencjalne rozbieżności; nie zakładaj, że czysty replay jest bezpieczny.
- `drizzle/migrations/` jest historycznym towarzyszącym katalogiem. Nie stosuj go automatycznie.
- Przed migracją porównaj lokalne pliki, historię migracji projektu docelowego i aktualny schemat.
- Nie wykonuj zmian DDL na produkcji bez jawnej zgody właściciela.

## 6. Zasady bezpieczeństwa

1. Nigdy nie umieszczaj `service_role`, `sb_secret_*`, tokenów ani haseł w kodzie klienta, repozytorium, logach lub dokumentacji.
2. Przeglądarkowy klient może używać wyłącznie publicznego publishable key wraz z RLS.
3. RLS musi odpowiadać faktycznemu modelowi dostępu; samo `TO authenticated` nie zapewnia kontroli własności rekordu.
4. `SECURITY DEFINER` omija zwykły model uprawnień/RLS w zakresie uprawnień właściciela funkcji. Dla każdej takiej funkcji analizuj `search_path`, EXECUTE, walidację `auth.uid()`, role i zakres operacji.
5. Nie ufaj `user_metadata` jako źródłu uprawnień.
6. Widoki muszą mieć jawnie przeanalizowane zachowanie RLS; dla odpowiednich widoków Postgresa używaj `security_invoker = true`.
7. Nie zmieniaj polityk, grantów, kluczy, funkcji uprzywilejowanych ani ustawień Auth bez osobnego audytu i testów.
8. Nie odłączaj starego środowiska, dopóki migracja danych, logowania, RPC, cron i plików nie jest zweryfikowana.

## 7. Standard czytelnego kodu

- Nazwy opisują domenę i intencję; unikaj skrótów zrozumiałych wyłącznie dla autora.
- Preferuj małe funkcje o jednej odpowiedzialności.
- Oddzielaj odczyt danych od mutacji i efektów ubocznych.
- Waliduj dane wejściowe na granicy zaufania.
- Utrzymuj spójne typy kontraktów API; nie maskuj błędów przez szerokie `any` lub puste catch.
- Nie dodawaj abstrakcji tylko po to, aby skrócić pojedynczy fragment kodu.
- Nie formatuj hurtowo całego repozytorium, jeśli zmiana dotyczy jednego modułu.

### Komentarze

Komentarz powinien wyjaśniać **dlaczego**, nie przepisywać kodu.

Dodawaj komentarze przy:
- regułach domenowych, których nie da się wywnioskować z nazwy;
- ograniczeniach kompatybilności i obejściach;
- nietrywialnych warunkach brzegowych, kolejności operacji i blokadach;
- granicach bezpieczeństwa, uprawnieniach i skutkach ubocznych;
- zadaniach cron, strefach czasowych i ochronie przed podwójnym wykonaniem.

Nie dodawaj komentarza do każdej linijki. Nie zostawiaj nieaktualnych komentarzy po zmianie logiki.

### Dokumentowanie API

Dla publicznych funkcji, serwerowych akcji i RPC dokumentuj:
- cel i moduł domenowy;
- parametry i kształt odpowiedzi;
- wymagane role/tożsamość;
- tabele odczytywane i modyfikowane;
- skutki uboczne, transakcje i błędy;
- wywołujące komponenty lub procesy w tle, jeśli są znane.

## 8. Workflow każdej zmiany

1. Sprawdź gałąź i commit bazowy.
2. Określ zakres; nie mieszaj porządkowania dokumentacji z refaktoryzacją logiki.
3. Przeczytaj moduł i wszystkie istotne wywołania/odbiorców zmienianego API.
4. Wprowadź mały, odwracalny zestaw zmian na osobnej gałęzi.
5. Dodaj lub popraw testy dla zachowania, które mogło się zmienić.
6. Zaktualizuj dokumentację i komentarze.
7. Uruchom:
   - `bun run typecheck`
   - `bun run lint`
   - `bunx vitest run`
   - `bun run build`
8. W PR opisz: co zmieniono, czego celowo nie zmieniono, ryzyka, wyniki testów i ograniczenia walidacji.
9. Nie scalaj i nie wdrażaj bez zgody właściciela.

## 9. Czego nie robić bez zgody

- produkcyjne migracje, `db push`, reset lub seed bazy;
- usuwanie tabel, kolumn, funkcji, triggerów, polityk, cronów lub danych;
- zmiany ról, RLS, grantów i `SECURITY DEFINER`;
- deploy Cloudflare Worker/Pages lub Edge Functions;
- zmiany DNS, domen, sekretów i zmiennych produkcyjnych;
- odłączanie Lovable/starego backendu;
- zmiany ekonomii, balansu gry i harmonogramów.

## 10. Zgłaszanie niepewności

Jeżeli kod, dokumentacja i środowisko nie są zgodne, opisz rozbieżność z dokładnymi ścieżkami/nazwami obiektów. Nie zgaduj. Preferuj odczyt i test na środowisku nieprodukcyjnym zamiast naprawy „na ślepo”.