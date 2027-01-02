# Dostęp do danych i kontrakty API

## Odpowiedzialność

`src/lib/api.ts` pozostaje kompatybilnym, współdzielonym punktem importu query options i typów używanych przez UI. Moduł rynku został wydzielony do `src/lib/market-api.ts`, a zapytania regionów i historii okupacji do `src/lib/region-api.ts` oraz `src/lib/shop-api.ts` i `src/lib/country-api.ts` (statystyki państw oraz ranking publiczny) i `src/lib/combat-api.ts` (typy oraz zapytania uderzeń rakietowych). Eksporty tych modułów są nadal re-eksportowane z `api.ts`, więc istniejące importy UI pozostają kompatybilne. Moduły łączą TanStack Query z klientem Supabase.

## Kluczowe elementy

- `supabase` z `src/integrations/supabase/client.ts` — klient przeglądarkowy.
- `meQuery` — ładuje sesję, profil, role i informację o istnieniu głównego administratora.
- `countriesQuery` — odczyt statystyk państw z kompatybilnym fallbackiem widoku.
- `shopQuery` — pobiera aktywne pozycje sklepu i normalizuje wartości liczbowe.
- `unwrap` — zamienia błędy Supabase na wyjątki i zwraca dane.
- `withTimeout` — ogranicza czas oczekiwania na wskazane odczyty.
- `normalizeCountryStats`, `normalizeMissileStrike`, `normalizeShopItem` — normalizują pola liczbowe do postaci tekstowej zgodnej z typami aplikacji.

## Przepływ danych

Komponent lub route korzysta z query options przez `useQuery`. TanStack Query zarządza cache'em, ponawianiem i unieważnianiem. Funkcje mutujące korzystają z RPC lub odpowiednich funkcji serwerowych. PostgreSQL/Supabase pozostaje źródłem prawdy dla sald, zasobów i operacji atomowych.

## Kontrakty, których nie wolno zmieniać przy samym porządkowaniu

- Nazwy RPC i ich argumenty.
- Kształty typów publicznych, np. `Me`, `CountryStats`, `ShopItem`, `MissileStrike`, `RegionWithSlots`.
- Klucze `queryKey` — są współdzielonym kontraktem pomiędzy zapytaniami, invalidation i Realtime.
- Semantyka fallbacków dla brakujących widoków/tabel.
- Reprezentacja dużych wartości pieniężnych i surowcowych jako tekstu; nie konwertować ich bezrefleksyjnie do `number`.

## Zależności

- TanStack Query: `queryOptions`, cache i invalidation.
- Supabase JS: zapytania do tabel/widoków i RPC.
- Typy DB: `src/integrations/supabase/types.ts`.

## Ryzyka / obszary do osobnego audytu

- `src/routes/_authenticated/route.tsx` używa w jednym miejscu `(supabase as any).from("app_maintenance_mode")`. To ogranicza kontrolę typów, ale naprawa wymaga sprawdzenia zgodności wygenerowanych typów z aktualnym schematem. Nie zastępować tego rzutowania przypadkowym typem.
- Duży plik `api.ts` łączy wiele domen. Rozdzielanie go powinno następować domenami, z zachowaniem kompatybilnych re-eksportów i identycznych query keys.
- Zmiana kolejności lub równoległości zapytań może zmienić stany ładowania i obsługę błędów; nie traktować jej jako formatowania.

## Testy

W `package.json` nie zdefiniowano skryptu `test`. Przed dodaniem testów trzeba sprawdzić, czy istnieje konfiguracja Vitest i jaki zakres modułów jest testowalny bez łączenia się z produkcyjnym Supabase.
