# Instrukcje dla programistów i agentów AI

## Aktualna architektura i migracja
- Repozytorium: `kacpergorski843-gif/krajeinformatyka`.
- Docelowy backend migracji: Supabase project ref `okgmokxndszzsugqlypm`.
- Aplikacja jest przenoszona z Lovable do infrastruktury Cloudflare + GitHub + Supabase.
- Stary projekt Lovable (`kbco...`) pozostaje źródłem migracyjnym do czasu zakończenia migracji i jawnego odłączenia.
- Starsze dokumenty mogą opisywać hosting Lovable; nie uznawaj ich automatycznie za aktualną konfigurację.
- Klient przeglądarkowy korzysta z publicznych zmiennych build-time `VITE_SUPABASE_URL` i `VITE_SUPABASE_PUBLISHABLE_KEY`. Service-role/secret wyłącznie po stronie serwera.

## Granice architektury
- React + TanStack Router: interfejs i nawigacja.
- TanStack Query: cache i odświeżanie danych.
- TanStack Start Server Functions: operacje serwerowe.
- PostgreSQL/Supabase: źródło prawdy dla danych gry i atomowych operacji biznesowych.
- `src/lib/api.ts`: odczyty/mutacje używane przez UI.
- `src/lib/*.functions.ts`: funkcje serwerowe.
- `supabase/migrations/`: katalog kanoniczny, ale historia migracji jest niekompletna i ma nakładające się/nienumeryczne nazwy.
- `drizzle/migrations/`: historyczny odpowiednik; nie stosować w ciemno.

## Reguły bezpieczeństwa
1. Nigdy nie umieszczaj service-role ani secret keys w kodzie przeglądarkowym, repozytorium, logach lub dokumentacji.
2. Nie omijaj RPC i serwerowej walidacji przy modyfikacji ekonomii, wojska, rynku lub uprawnień.
3. Nie ufaj roli ani identyfikatorom przesłanym przez klienta; autoryzację egzekwuj po stronie serwera i/lub RLS.
4. Nie zmieniaj sygnatur RPC, RLS, triggerów, harmonogramów, stref czasowych ani kluczy cache bez analizy konsumentów i testów regresji.
5. Nie usuwaj tabel/kolumn na podstawie samego braku rekordów lub prostego wyszukania w UI.
6. Nie uruchamiaj `supabase db push`, migracji produkcyjnych, resetów, seedów ani operacji destrukcyjnych bez jawnej zgody właściciela.
7. Nie odłączaj starego projektu Lovable, dopóki migracja danych i funkcji nie zostanie zweryfikowana.

## Workflow
- Przeczytaj `docs/architecture.md`, `docs/SUPABASE_MIGRATIONS_MANUAL.md`, `docs/DATABASE_DICTIONARY.md`.
- Przed zmianą sprawdź kod, funkcje SQL, triggery, FK, RLS, cron i Realtime.
- Zachowuj istniejące zachowanie gry i kompatybilność API.
- Uruchom `npm run typecheck`, `npm run lint`, `npm run build` oraz odpowiednie testy.
- Oznaczaj niepewność; nie wymyślaj znaczenia kolumn ani statusów.
- Aktualizuj słownik danych po zatwierdzonych zmianach schematu.
