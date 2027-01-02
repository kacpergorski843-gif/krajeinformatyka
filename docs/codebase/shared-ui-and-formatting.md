# Współdzielone UI i formatowanie

## Współdzielone komponenty

- `src/components/ui/` — prymitywy interfejsu oparte na komponentach UI i Radix.
- `src/components/stat.tsx` — wspólne elementy prezentacji paneli i sekcji.
- `src/components/AppShell.tsx` — powłoka ekranów aplikacji.
- `src/components/CountryFlag.tsx`, `FlagImagePicker.tsx` — prezentacja i wybór flag.
- `src/components/GameAlerts.tsx` — przeglądarkowe powiadomienia o zdarzeniach gry.

## Formatowanie domenowe

`src/lib/format.ts` centralizuje formatowanie wartości liczbowych i etykiet gry:

- `big` — konwersja wartości całkowitych do BigInt.
- `fmtNum`, `fmtKR`, `fmtKRCompact` — prezentacja liczb i kwot.
- `timeToDailyCycle` — odliczanie do cyklu w strefie `Europe/Warsaw`.
- `dateTime`, `units` i mapy etykiet — wspólne formatowanie w interfejsie.

Nie przenoś obliczeń pieniężnych do arytmetyki zmiennoprzecinkowej JavaScript. Wartości gry mogą przekraczać bezpieczny zakres `number`; zachowuj BigInt/string zgodnie z istniejącymi kontraktami.

## Standard stylu

Ustawienia Prettiera w repo:

- `printWidth: 100`
- średniki włączone
- podwójne cudzysłowy
- trailing commas: `all`

Ignorowane są m.in. `node_modules`, `dist`, `.output`, `.vinxi`, lockfile i generowany `routeTree.gen.ts`.

Formatowanie należy wykonywać wyłącznie dla plików, których treść jest już zmieniana. Nie stosować globalnego `prettier --write .` w ramach małej refaktoryzacji, ponieważ może wygenerować ogromny, nieczytelny diff.

## Weryfikacja

Po zmianie współdzielonego komponentu sprawdź wszystkie jego importy/konsumentów. Po zmianie `format.ts` sprawdź zachowanie dużych liczb, wartości ujemnych, zerowych i notacji wykładniczej.
