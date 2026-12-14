# Wdrożenie na Cloudflare Workers + Supabase

Kod aplikacji jest przygotowany pod Cloudflare Workers. Przed pierwszym wdrożeniem trzeba dodać konfigurację środowiska i przygotować schemat nowej bazy.

## 1. Zmienne kompilacji

W ustawieniach Build Variables projektu Cloudflare ustaw:

- `VITE_SUPABASE_URL` = `https://okgmokxndszzsugqlypm.supabase.co`
- `VITE_SUPABASE_PUBLISHABLE_KEY` = publiczny klucz `sb_publishable_...` z nowego projektu

Te dwie wartości są używane przez przeglądarkę i są wstawiane podczas budowania aplikacji.

## 2. Zmienne i sekrety Workera

W ustawieniach Worker → Settings → Variables and Secrets dodaj:

Zwykłe zmienne:
- `SUPABASE_URL` = `https://okgmokxndszzsugqlypm.supabase.co`
- `SUPABASE_PUBLISHABLE_KEY` = ten sam klucz publiczny `sb_publishable_...`

Sekrety:
- `SUPABASE_SERVICE_ROLE_KEY` = klucz serwerowy `sb_secret_...` z nowego projektu
- `APP_CRON_SECRET` = długi, losowy sekret dla chronionych zadań cyklicznych, jeśli są używane

Nigdy nie umieszczaj `sb_secret_...` w zmiennych kompilacji, kodzie przeglądarki ani repozytorium. Nie wpisuj sekretów do plików projektu.

## 3. Wdrożenie kodu

- Repozytorium: `kacpergorski843-gif/krajeinformatyka`
- Gałąź: `main`
- Konfiguracja Workera: `wrangler.jsonc`
- Build: `bun run build`
- Wdrożenie: `bunx wrangler deploy`

Alternatywnie lokalnie, po zalogowaniu do Cloudflare przez Wrangler, można użyć `bun run deploy`.

## 4. Baza danych — nie pomijaj

Nowy projekt Supabase jest obecnie pusty. Nie uruchamiaj `supabase db push` ani migracji Drizzle: historia migracji w repozytorium jest niekompletna, ma nakładające się numery i wymaga uzgodnienia z docelowym schematem. Najpierw trzeba przygotować kompletny, sprawdzony zestaw bazowy SQL.

Po przygotowaniu schematu trzeba też sprawdzić konfigurację Auth, polityki RLS, funkcje RPC, Storage (w tym bucket `country-flags`), rozszerzenia i harmonogramy.

## 5. Konta użytkowników

Dane użytkowników ze starego, wstrzymanego projektu nie zostały przeniesione. Jeśli nie uda się odzyskać eksportu starej bazy, gracze będą musieli utworzyć konta ponownie. Aplikacja używa adresów logowania w formacie `nazwa@okgmokxndszzsugqlypm.supabase.co`; ustawienia potwierdzania adresu e-mail muszą być zgodne z tym sposobem rejestracji albo trzeba skonfigurować własny SMTP.
