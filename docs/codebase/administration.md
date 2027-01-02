# Moduł administracji

## Punkty wejścia

- `src/routes/_authenticated/admin.tsx` — główna trasa panelu administracyjnego.
- `src/components/admin/AdminContentStudio.tsx` — edycja treści administracyjnych.
- `src/components/admin/AdminAppUiEditor.tsx` — ustawienia UI aplikacji.
- `src/components/admin/AdminDataExportButton.tsx` — pobieranie pełnego eksportu JSON i zestawienia CSV.
- `src/components/admin/AdminKpis.tsx` — wskaźniki panelu: liczba państw, gracze z przypisanym państwem i odliczanie cyklu dobowego.
- `src/components/CountrySuggestions.tsx` — widok propozycji państw dla gracza oraz zakładka moderacji.
- `src/lib/admin-types.ts` — wspólne typy danych administracyjnych, definicje pól zasobów/wojska i pomocnicze porównywanie liczb całkowitych.\n- `src/lib/admin.functions.ts` — funkcje serwerowe związane z administracją.
- `src/lib/admin-export.functions.ts` — eksport danych aplikacji.

## Odpowiedzialność

Panel agreguje dane o użytkownikach, państwach, regionach, sklepie, transakcjach, ekonomii, atakach, rolach, ustawieniach aplikacji i działaniach administracyjnych. Trasa korzysta z query options z `src/lib/api.ts`, funkcji serwerowych i komponentów administracyjnych.

## Zasady bezpieczeństwa

- Weryfikuj role w funkcji serwerowej / bazie, nie na podstawie stanu komponentu.
- Operacje destrukcyjne muszą zachować istniejące potwierdzenia, audyt i walidację.
- Nie zmieniaj payloadów RPC ani kolejności invalidation przy czyszczeniu JSX.
- Eksport danych i usuwanie kont wymagają osobnego przeglądu prywatności, uprawnień i atomowości. Komponent eksportu pozostaje cienką warstwą UI; właściwe pobranie danych nadal wykonuje `admin-export.functions.ts`.

## Dług techniczny

`admin.tsx` jest dużą trasą zawierającą wiele paneli, typów i logiki widoku. Naturalnym kierunkiem jest wydzielanie sekcji do komponentów domenowych w `src/components/admin/`, ale etapami: jedna odpowiedzialność na raz, bez zmiany tras, query keys, mutation payloads i UI. Każdy etap powinien kończyć się typecheck, lint i build.
