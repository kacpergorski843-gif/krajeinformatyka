# KrajeInformatyka

Aplikacja do zarządzania państwami, gospodarką, terytorium i rozgrywką strategiczną w formie roleplay.

> **Ważne:** repozytorium zawiera historię rozwoju i migracji. Przed zmianami przeczytaj [AGENTS.md](AGENTS.md) oraz [dokumentację dla agentów AI](docs/AI_DEVELOPER_GUIDE.md). Nie zakładaj, że historyczne wpisy o Lovable opisują obecne środowisko docelowe.

## Szybki start

Wymagania: Bun w wersji zgodnej z CI (obecnie 1.4.5) oraz dostęp do wymaganych zmiennych środowiskowych.

```bash
git clone https://github.com/kacpergorski843-gif/krajeinformatyka.git
cd krajeinformatyka
bun install --frozen-lockfile
bun run dev
```

Podstawowe kontrole jakości:

```bash
bun run typecheck
bun run lint
bunx vitest run
bun run build
```

Nie umieszczaj sekretów w repozytorium. Publiczna konfiguracja klienta może zawierać wyłącznie publishable key. Klucze secret/service-role są przeznaczone wyłącznie dla środowiska serwerowego.

## Mapa repozytorium

| Ścieżka | Odpowiedzialność |
|---|---|
| `src/routes/` | Trasy i kompozycja ekranów aplikacji |
| `src/components/` | Komponenty interfejsu |
| `src/lib/` | Wspólna logika, API i funkcje serwerowe |
| `src/integrations/supabase/` | Klienci i integracja Supabase |
| `src/hooks/` | Współdzielone hooki React |
| `supabase/migrations/` | Migracje Supabase; nie uruchamiać bez przeglądu i zgody |
| `drizzle/migrations/` | Historyczny równoległy katalog migracji; nie stosować w ciemno |
| `docs/` | Architektura, instrukcje, słownik danych i dokumentacja modułów |
| `.github/workflows/` | CI, analiza bezpieczeństwa i workflow migracji |

To mapa orientacyjna. Zawsze sprawdź aktualną strukturę przed dodaniem nowego modułu.

## Dokumentacja

- [Indeks dokumentacji](docs/README.md) — gdzie znaleźć odpowiedzi.
- [Instrukcje dla agentów AI](docs/AI_DEVELOPER_GUIDE.md) — zasady pracy, bezpieczeństwo i workflow.
- [Architektura](docs/architecture.md) — przepływ danych i granice warstw.
- [Supabase — mapa modułów](docs/supabase/README.md) — tabele, moduły i stan dokumentacji.
- [Słownik bazy danych](docs/DATABASE_DICTIONARY.md) — nazwy i znaczenie obiektów.
- [Katalog funkcji SQL](docs/SUPABASE_FUNCTION_CATALOG.md) — funkcje RPC i ich odpowiedzialności.
- [Procedura migracji](docs/SUPABASE_MIGRATIONS_MANUAL.md) — zasady bezpiecznego zarządzania migracjami.

## Zasady bezpieczeństwa i zmian

1. PostgreSQL/Supabase jest źródłem prawdy dla danych i transakcyjnej logiki gry.
2. Walidacja ekonomii, wojska, rynku i uprawnień musi pozostać po stronie serwera/bazy.
3. Nie ufaj identyfikatorom, rolom ani wartościom przesłanym przez przeglądarkę.
4. Nie zmieniaj kontraktów RPC, RLS, triggerów, harmonogramów ani danych bez analizy zależności i testów.
5. Nie wykonuj produkcyjnych migracji, resetów ani operacji destrukcyjnych bez jawnej zgody właściciela.
6. Zmiany wprowadzaj w osobnej gałęzi i przedstawiaj przez pull request.

## Status środowisk

Konfiguracja infrastruktury może zmieniać się w trakcie migracji. Aktualny projekt Supabase i zasady migracji są opisane w [AI Developer Guide](docs/AI_DEVELOPER_GUIDE.md). Nie wyciągaj wniosków o aktywnym hostingu na podstawie starych linków lub historycznych plików.