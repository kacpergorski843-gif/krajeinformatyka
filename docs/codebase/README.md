# Przewodnik po kodzie

Ten katalog opisuje **kod aplikacji** (React, TanStack Start, TanStack Router, TanStack Query i integrację Supabase). Dokumentacja schematu PostgreSQL znajduje się osobno w `docs/supabase/`.

## Jak czytać repozytorium

- `src/routes/` — routing plikowy i kompozycja ekranów.
- `src/components/` — komponenty interfejsu, współdzielone elementy i obszary domenowe.
- `src/lib/` — zapytania, mutacje, funkcje serwerowe, formatowanie i logika pomocnicza.
- `src/integrations/supabase/` — klienci Supabase, middleware i typy bazy.
- `src/styles.css` — globalne style aplikacji.
- `supabase/migrations/` — kanoniczna historia zmian schematu Supabase; nie jest częścią refaktoryzacji UI.
- `drizzle/migrations/` — historyczny zestaw migracji; nie uruchamiać go automatycznie.

## Mapa modułów kodu

| Obszar | Punkt wejścia / kluczowe pliki | Odpowiedzialność |
| --- | --- | --- |
| Powłoka aplikacji | `src/routes/__root.tsx` | HTML shell, provider React Query, obsługa błędów i globalne elementy UI |
| Routing | `src/routes/README.md`, `src/routes/` | Trasy TanStack Router, layouty i granice dostępu |
| Sesja i dostęp | `src/routes/_authenticated/route.tsx`, `src/integrations/supabase/` | Weryfikacja użytkownika, kontekst sesji i ochrona tras |
| Dostęp do danych | `src/lib/api.ts`, `src/lib/market-api.ts`, `src/lib/region-api.ts`, `src/lib/shop-api.ts`, `src/lib/country-api.ts`, `src/lib/combat-api.ts` | Wspólne query options oraz wydzielone zapytania rynku, regionów, sklepu i statystyk państw |
| Funkcje serwerowe | `src/lib/*.functions.ts` | Operacje wykonywane po stronie serwera; autoryzacja musi być weryfikowana serwerowo |
| Administracja | `src/routes/_authenticated/admin.tsx`, `src/components/admin/`, `src/lib/admin*.functions.ts` | Panel administracyjny, typy domenowe, narzędzia i operacje administracyjne |
| Państwa i sugestie | `src/components/CountrySuggestions.tsx`, `src/lib/api.ts` | Zgłaszanie i moderacja propozycji państw oraz odświeżanie danych |
| Aktywność gracza | `src/lib/player-activity.ts` | Heartbeat widocznej, uwierzytelnionej sesji |
| Formatowanie domenowe | `src/lib/format.ts` | Formatowanie liczb, KR, dat, cyklu i etykiet gry |
| UI współdzielone | `src/components/ui/`, `src/components/stat.tsx` | Primitives UI i wspólne elementy prezentacyjne |
| Style | `src/styles.css` | Globalny system stylów; zmiany wizualne nie mogą zmieniać operacji gry |

Mapa jest oparta na aktualnie przejrzanych punktach wejścia i istniejącej dokumentacji. Nie oznacza, że każdy ekran domenowy został już rozdzielony do osobnego katalogu. Nie przenosimy plików tras tylko po to, aby uzyskać symetrię katalogów — TanStack Router używa nazw plików jako definicji tras.

## Zasady bezpiecznego porządkowania

1. Zachowuj URL-e i nazwy plików tras. `routeTree.gen.ts` jest generowany i nie powinien być edytowany ręcznie.
2. Nie przenoś logiki ekonomii, wojska, rynku ani uprawnień z PostgreSQL/RPC do przeglądarki.
3. Nie zmieniaj kluczy TanStack Query, payloadów RPC, kształtu odpowiedzi ani polityk RLS bez osobnego audytu konsumentów.
4. Klucze Service Role/secret mogą być używane wyłącznie po stronie serwera.
5. Przy ekstrakcji modułu zachowuj dotychczasowe ścieżki importów przez kompatybilne re-eksporty, jeśli to potrzebne.
6. Zmiany formatowania ograniczaj do plików faktycznie poprawianych; stosuj istniejący `.prettierrc`.

## Weryfikacja

Skrypty z `package.json`:

- `bun run typecheck` — TypeScript bez emitowania plików.
- `bun run lint` — ESLint.
- `bun run build` — build Vite/TanStack.
- `bunx prettier --check <zmienione-pliki>` — kontrola formatowania wybranych plików.

W `package.json` nie ma osobnego skryptu `test`, ale workflow CI uruchamia `bunx vitest run` bezpośrednio. W repozytorium istnieją m.in. testy jednostkowe modułu aktywności gracza.

## Dokumenty modułów

- [Routing i powłoka](./routing-and-shell.md)
- [Dostęp do danych](./data-access.md)
- [Uwierzytelnianie i granice bezpieczeństwa](./authentication-and-security.md)
- [Administracja](./administration.md)
- [Komponenty współdzielone i formatowanie](./shared-ui-and-formatting.md)

## Co wymaga dalszego przeglądu

- Pełna mapa wszystkich tras i ekranów domenowych wraz z ich zależnościami.
- Inwentaryzacja wszystkich plików `src/components/` oraz `src/lib/` i ich przypisanie do domen.
- Ustalenie istniejących testów i konfiguracji Vitest; nie zakładać, że sama zależność oznacza testy.
- Weryfikacja typów i kontraktów server functions, szczególnie operacji administracyjnych.
