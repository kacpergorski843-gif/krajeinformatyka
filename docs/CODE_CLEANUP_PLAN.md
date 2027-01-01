# Audyt i plan porządkowania kodu

Stan bazowy: 2027-01-01. Backup `backup/pre-code-cleanup-2027-01-01` jest identyczny z `main` (0 ahead/behind), commit `95ea7466ff6e1999513f06e98e9aa81f8cc1a1b2`.

## Zasady
- Zachować mechanikę, balans, teksty i układ UI.
- Nie zmieniać kontraktów RPC, kształtów odpowiedzi, query keys ani cache bez analizy konsumentów.
- Nie dotykać migracji, danych, RLS/ACL, triggerów, cron, sekretów ani deploy.
- Każdy etap osobny branch/PR, mały zakres, typecheck/lint/build.

## Obserwacje
1. `src/lib/api.ts` jest dużym modułem łączącym query, typy domenowe, normalizację danych liczbowych i RPC. Występują ręczne normalizatory oraz rzutowania `as any`.
2. `src/lib/admin-export.functions.ts` używa `any[]` i `supabaseAdmin as any`; dane są stronicowane po 1000 rekordów. Refaktoryzacja powinna użyć `unknown` i jawnego zawężania, zachowując dokładny format eksportu i zakres tabel.
3. `src/routes/_authenticated/route.tsx` łączy maintenance gate, Realtime invalidation i player activity. Nie ruszać bez testów fail-closed, mapowania tabel na query keys i regresji sesji.
4. Wygenerowane typy bazy istnieją w `src/integrations/supabase/types.ts`; przed usuwaniem rzutowań trzeba odróżnić brak typu, niezgodność historycznego schematu i rzeczywisty błąd.
5. `package.json` ma `typecheck`, `lint`, `build`, ale brak skryptu `test`; obecny jest Vitest i `vitest.config.ts`. Najpierw zinwentaryzować istniejące testy.
6. Repo ma `bun.lock`; nie generować dodatkowego lockfile.

## Kolejność
1. Eksport administracyjny — jawne typy i testy agregacji/paginacji, bez zmiany formatu.
2. Adaptery Supabase — jeden moduł (rynek lub Winter Fest) na PR.
3. Podział `api.ts` — zachować wszystkie eksporty i query keys.
4. Realtime/maintenance — dopiero po testach.
5. Porządki mechaniczne na końcu.

## Weryfikacja
Każdy PR przechodzi `npm run typecheck`, `npm run lint`, `npm run build` i dostępne testy. Nie scalać starych PR-ów automatycznie; przed edycją współdzielonych plików porównać ich diffy z `main`.

## Bazowy CI
CI na commitcie bazowym zakończyło się sukcesem; CodeQL był jeszcze w trakcie działania w momencie audytu.

To jest raport bazowy. Nie zmieniono logiki aplikacji ani bazy; nie uruchomiono migracji ani deploy.