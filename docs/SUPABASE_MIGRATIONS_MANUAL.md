# Zarządzanie zmianami bazy Supabase

## Źródło prawdy

- `supabase/migrations/` jest docelowym katalogiem migracji produkcyjnej bazy Supabase.
- `drizzle/migrations/` zawiera starszą, równoległą historię zmian i nie może być uruchamiany jako zamiennik katalogu Supabase.
- GitHub Actions może sprawdzać pliki SQL, ale samo sprawdzenie nie oznacza, że migracje zostały wykonane w bazie.

## Ważne przed pierwszą instalacją

Historia migracji w repozytorium wymaga uporządkowania przed uruchomieniem na nowym projekcie. Katalogi mają różną liczbę plików, część początkowych migracji znajduje się wyłącznie w `drizzle/migrations/`, a nazwy plików nie tworzą jednolitej, jednoznacznej sekwencji.

**Nie uruchamiaj `supabase db push` na nowym projekcie, dopóki nie zostanie przygotowany i sprawdzony kompletny zestaw bazowy.** W przeciwnym razie można uzyskać niekompletną bazę albo konflikty obiektów.

## Bezpieczeństwo

- Zmiany schematu przygotowuj jako pliki SQL w `supabase/migrations/`.
- Sprawdź zależności, funkcje, triggery, RLS, uprawnienia, rozszerzenia, Storage i harmonogramy.
- Nigdy nie zapisuj haseł bazy ani kluczy `service_role` / `sb_secret_` w repozytorium.
- Migracje na działającej bazie wykonuj dopiero po kopii zapasowej i wyraźnej zgodzie właściciela projektu.
