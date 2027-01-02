# Audyt komentarzy i dokumentacji PostgreSQL

Projekt docelowy: Supabase `okgmokxndszzsugqlypm`  
Zakres: schemat `public`, odczyt katalogów PostgreSQL.  
Cel: ustalić rzeczywisty stan opisów w bazie i bezpieczną kolejność ich uzupełniania.

## Stan pokrycia

| Obiekt | Liczba | Z komentarzem | Pokrycie |
|---|---:|---:|---:|
| Tabele bazowe | 56 | 56 | 100% |
| Kolumny tabel bazowych | 457 | 2 | ok. 0,4% |
| Funkcje/procedury public | 148 | 0 | 0% |
| Triggery użytkownika public | 43 | 0 | 0% |

Liczby dotyczą tabel bazowych (relkind `r` i `p`); widoki nie są wliczane do liczby tabel ani kolumn.

## Istniejąca dokumentacja repozytorium

- `docs/DATABASE_DICTIONARY.md` — słownik tabel i kolumn.
- `docs/SUPABASE_FUNCTION_CATALOG.md` — katalog sygnatur i opis wybranych funkcji.
- `docs/SUPABASE_RELATIONSHIPS_AND_POLICIES.md` — relacje i polityki.
- `docs/SUPABASE_MIGRATIONS_MANUAL.md` — zasady migracji.
- `docs/supabase/README.md` oraz `docs/supabase/modules/` — mapa modułów.

Dokumentacja repozytorium jest szersza niż komentarze w katalogu PostgreSQL. Komentarz SQL i opis w Markdown pełnią różne role: pierwszy jest dostępny bezpośrednio w narzędziach bazodanowych, drugi pozwala opisać kontekst, zależności i zachowanie.

## Ustalenia i ograniczenia

1. Komentarze tabel są kompletne na poziomie liczby obiektów, ale ich aktualność i precyzja wymagają okresowego porównania z kodem.
2. Nie należy generować opisów kolumn wyłącznie z nazw i typów. Przykładowo jednostki pól liczbowych, znaczenie statusów i semantyka JSONB muszą wynikać z kodu, constraintów lub potwierdzonej dokumentacji.
3. Nie należy opisywać funkcji wyłącznie na podstawie nazwy. Opis powinien uwzględniać autoryzację, skutki uboczne, idempotencję, wyjątki i zależności.
4. Komentarze triggerów powinny opisywać zdarzenie, tabelę, moment wykonania i efekt, a nie tylko powtarzać nazwę funkcji.
5. Uzupełnianie komentarzy jest zmianą metadanych, ale nadal wymaga migracji, przeglądu i weryfikacji. Nie zmieniać logiki, ACL, RLS ani danych w ramach tego zadania.

## Zalecana kolejność uzupełniania

1. Kolumny kluczowe dla tożsamości i autoryzacji: `profiles`, `user_roles`, `device_account_bindings`, `main_admin_test_sessions`.
2. Stan podstawowy i ekonomia: `countries`, `regions`, `region_slots`, `transactions`, `economy_runs`, `economy_bonuses`.
3. Operacje rynku i umowy bilateralne.
4. Funkcje RPC i triggery — grupami domenowymi, po przeglądzie definicji.
5. Pozostałe moduły, w tym Winter Fest.

## Zakres wykonanych prac

Ten dokument zapisuje wynik audytu pokrycia komentarzami i zasady dalszego uzupełniania. W tej zmianie nie wykonano żadnych poleceń `COMMENT ON` ani zmian schematu, uprawnień, polityk, funkcji, triggerów czy danych.

## Weryfikacja

Wyniki uzyskano z `pg_class`, `pg_attribute`, `pg_proc` i `pg_trigger` w docelowym projekcie Supabase. Ponowny audyt należy wykonać po każdej partii komentarzy i porównać liczbę obiektów opisanych z powyższą tabelą.
