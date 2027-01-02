# Routing i powłoka aplikacji

## Odpowiedzialność

Aplikacja używa TanStack Start i routingu plikowego TanStack Router. Pliki tras znajdują się w `src/routes/`; szczegółowe konwencje składniowe są opisane również w [src/routes/README.md](../../src/routes/README.md).

## Kluczowe pliki

- `src/routes/__root.tsx` — główna powłoka dokumentu HTML, metadane, globalne style, `QueryClientProvider`, globalny toaster, ekran 404 i obsługa błędów tras.
- `src/routes/_authenticated/route.tsx` — layout chronionych tras. `beforeLoad` sprawdza użytkownika przez Supabase Auth i przekierowuje niezalogowane sesje do `/auth`.
- `src/routes/_authenticated/admin.tsx` — wejście do panelu administracyjnego.
- `src/routes/README.md` — zasady plikowego routingu.

## Przepływ

1. Root route tworzy powłokę i dostarcza kontekst aplikacji.
2. Router dopasowuje URL do pliku trasy.
3. Trasy wewnątrz `_authenticated` przechodzą kontrolę sesji w `beforeLoad`.
4. Layout uwierzytelniony ładuje profil przez `meQuery`, obsługuje tryb konserwacji i uruchamia heartbeat aktywności.
5. Ekrany pobierają dane przez query options z `src/lib/api.ts` lub odpowiednie funkcje domenowe.

## Niezmienniki

- Nie zmieniaj nazw plików tras ani ich eksportów bez sprawdzenia wygenerowanego drzewa tras.
- Nie edytuj ręcznie `routeTree.gen.ts`.
- Zachowaj `<Outlet />` w root/layout routes.
- Kontrola dostępu nie może opierać się wyłącznie na ukryciu elementu UI; operacje wymagające uprawnień muszą weryfikować je po stronie serwera i/lub RLS.
- Zachowaj aktualne zachowanie SSR/CSR i przekierowań.

## Uwagi do porządkowania

`_authenticated/route.tsx` skupia kilka przekrojowych odpowiedzialności: auth gate, tryb konserwacji, Realtime invalidation, aktywność gracza i przejścia między trasami. To potencjalny kandydat do późniejszego wydzielenia hooków/serwisów, ale wyłącznie po opisaniu zależności i dodaniu testów. W tej iteracji nie przenosimy logiki, która wpływa na dostęp lub synchronizację danych.
