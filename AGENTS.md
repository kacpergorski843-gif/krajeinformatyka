# Instrukcje dla agentów pracujących w repozytorium

Przed każdą pracą przeczytaj [docs/AI_DEVELOPER_GUIDE.md](docs/AI_DEVELOPER_GUIDE.md). Ten plik zawiera krótkie reguły nadrzędne dla wszystkich agentów AI i osób rozwijających projekt.

## Źródła prawdy

- Kod aplikacji: aktualna gałąź Git, nie stare zrzuty ani opisy z czatów.
- Docelowa baza danych podczas migracji: Supabase project ref `okgmokxndszzsugqlypm`.
- Kanoniczny katalog migracji aplikacji: `supabase/migrations/`; jego zgodność z historią produkcyjną musi być sprawdzana przed wdrożeniem.
- `drizzle/migrations/` jest katalogiem historycznym/kompatybilnościowym. Nie uruchamiaj go bez jawnego planu uzgodnienia.
- Dokumentacja jest pomocniczym opisem stanu. Jeśli nie zgadza się z kodem lub bazą, zgłoś rozbieżność i ustal właściwy stan zamiast zgadywać.
- Historyczne pliki mogą zawierać instrukcje Lovable. Nie traktuj ich jako dowodu, że Lovable jest nadal środowiskiem docelowym.

## Architektura i niezmienniki

- Zachowuj istniejący stos i granice warstw opisane w [docs/architecture.md](docs/architecture.md).
- UI nie jest źródłem prawdy dla ekonomii, wojska, rynku, ról ani uprawnień.
- Operacje finansowe i wieloetapowe muszą pozostać atomowe po stronie PostgreSQL.
- Nie zmieniaj zachowania ekranów przy pracach dokumentacyjnych i porządkowych.
- Nie zmieniaj sygnatur RPC, kształtów odpowiedzi, kluczy cache, RLS, triggerów, cron ani Realtime bez sprawdzenia wszystkich zależności.
- Zachowuj kompatybilność istniejących ścieżek importu; przy przenoszeniu modułów stosuj re-eksporty, jeśli są potrzebne.
- Nie usuwaj kodu, tabel, kolumn, funkcji ani migracji wyłącznie dlatego, że nie znaleziono prostego odwołania.

## Bezpieczeństwo

- Nigdy nie commituj sekretów, tokenów, service-role/secret keys ani danych osobowych użytkowników.
- Klucze secret/service-role mogą być używane wyłącznie po stronie serwera.
- Nie ufaj rolom ani identyfikatorom przesłanym przez klienta. Weryfikuj tożsamość i uprawnienia po stronie serwera oraz w RLS.
- Traktuj `SECURITY DEFINER` jako kod uprzywilejowany: sprawdź właściciela, `search_path`, EXECUTE/ACL, walidację użytkownika i zakres danych.
- Nie wyłączaj RLS i nie dodawaj szerokich polityk jako sposobu na obejście błędów dostępu.
- Nie uruchamiaj `supabase db push`, migracji produkcyjnych, resetów, seedów, deployów funkcji ani operacji destrukcyjnych bez jawnej zgody właściciela.

## Standard kodu i komentarzy

- Stosuj istniejące konwencje formatowania, nazewnictwa i importów; nie wprowadzaj drugiego wzorca bez uzasadnienia.
- Komentuj **dlaczego** istnieje reguła, ograniczenie, obejście lub nietrywialna decyzja — nie opisuj oczywistego kodu linia po linii.
- Publiczne funkcje, RPC, serwerowe akcje i złożone komponenty powinny mieć krótki opis: cel, parametry/kontrakt, skutki uboczne, uprawnienia i błędy.
- SQL: dokumentuj tabele/kolumny domenowe, funkcje, triggery i polityki tam, gdzie znaczenie nie wynika z nazwy. Nie umieszczaj sekretów ani danych przykładowych z produkcji w komentarzach.
- Przy zmianie zachowania aktualizuj dokumentację modułu i testy.

## Workflow zmian

1. Ustal aktualną gałąź, commit i zakres zmian.
2. Przeczytaj dokumentację modułu oraz prześledź wszystkich konsumentów zmienianego API.
3. Wprowadzaj małe, tematyczne zmiany w osobnej gałęzi.
4. Dodaj/aktualizuj testy i komentarze opisujące nietrywialne niezmienniki.
5. Uruchom `bun run typecheck`, `bun run lint`, `bunx vitest run` i `bun run build` (o ile środowisko pozwala).
6. Podsumuj pliki, ryzyko, wyniki testów i elementy niezweryfikowane.
7. Nie wdrażaj na produkcję ani nie scalaj PR bez zgody właściciela.

## Zgłaszanie niepewności

Jeżeli brakuje kontekstu, nazwa jest niejednoznaczna albo dokumentacja jest nieaktualna: zatrzymaj się, wskaż konkretną rozbieżność i zaproponuj bezpieczny odczyt. Nie wymyślaj znaczenia kolumn, statusów, ról ani danych.