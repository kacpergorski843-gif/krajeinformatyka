# Moduł `identity`

## Odpowiedzialność

Moduł zarządza tożsamością gracza po stronie aplikacji: profilem, rolami, identyfikatorem użytkownika Supabase, przypisaniem konta do urządzenia oraz specjalną sesją przełączania państwa testowego przez głównego administratora.

**Nie jest właścicielem** danych ekonomicznych państwa ani samej encji państwa. Relacja `profiles.country_id` wskazuje na państwo z modułu `countries`.

## Tabele

### `public.profiles`

Profil aplikacyjny powiązany 1:1 z `auth.users`.

| Kolumna | Typ | NULL | Domyślna wartość / uwagi |
|---|---|---:|---|
| `id` | uuid | nie | PK; FK do `auth.users(id)`, `ON DELETE CASCADE` |
| `email` | text | tak | — |
| `display_name` | text | tak | — |
| `country_id` | uuid | tak | FK do `countries(id)`, `ON DELETE SET NULL` |
| `created_at` | timestamptz | nie | `now()` |
| `username` | text | tak | — |

Indeksy: PK `profiles_pkey(id)`; unikalny indeks funkcyjny `profiles_username_lower_idx(lower(username))`. Ten drugi wymusza unikalność nazw użytkownika bez rozróżniania wielkości liter, ale dopuszczanie wielu wartości NULL pozostaje zachowaniem PostgreSQL.

RLS:
- SELECT `profiles self or admin`, role `authenticated`: `id = auth.uid() OR is_admin(auth.uid())`.
- UPDATE `profiles update self name`, role `authenticated`: `USING (id = auth.uid())`, `WITH CHECK (id = auth.uid())`.

Ważne: polityka UPDATE nie ogranicza sama z siebie aktualizowanych kolumn. Jeżeli wymagane jest edytowanie wyłącznie `display_name`/nazwy użytkownika, trzeba zweryfikować GRANT-y kolumnowe lub wymusić to przez kontrolowany RPC. Nie zakładać, że nazwa polityki „self name” jest takim ograniczeniem.

Triggery:
- `guard_test_country_profile_assignment`: BEFORE UPDATE OF `country_id`; wykonuje `guard_test_country_profile_assignment()`.
- `winter_fest_profile_flag_mission`: AFTER INSERT OR UPDATE OF `country_id`; wykonuje `winter_fest_sync_flag_mission()`. To zależność do modułu `events`.

### `public.user_roles`

Role aplikacyjne użytkownika.

| Kolumna | Typ | NULL | Domyślna wartość / uwagi |
|---|---|---:|---|
| `id` | uuid | nie | PK; `gen_random_uuid()` |
| `user_id` | uuid | nie | FK `auth.users(id)`, `ON DELETE CASCADE` |
| `role` | app_role | nie | enum `app_role` |

Ograniczenia/indeksy: PK `id`; UNIQUE `(user_id, role)` — jeden wpis danej roli na użytkownika.

RLS:
- SELECT `roles self or admin`, role `authenticated`: `user_id = auth.uid() OR is_admin(auth.uid())`.
- Brak polityki INSERT/UPDATE/DELETE w odczycie katalogu. Zmiany ról muszą iść kontrolowaną ścieżką uprzywilejowaną.

### `public.device_account_bindings`

Powiązanie identyfikatora urządzenia z kontem.

| Kolumna | Typ | NULL | Domyślna wartość / uwagi |
|---|---|---:|---|
| `device_id` | uuid | nie | PK |
| `user_id` | uuid | nie | FK `auth.users(id)`, `ON DELETE CASCADE` |
| `created_at` | timestamptz | nie | `now()` |

Brak polityk RLS w odczycie. Poprzedni audyt potwierdził włączone RLS dla tabeli, co oznacza domyślną odmowę dostępu klientom bez odpowiedniej polityki. Funkcja `claim_device(uuid)` jest ścieżką zapisu.

### `public.main_admin_test_sessions`

Zapamiętuje tymczasowe przełączenie głównego administratora na państwo testowe.

| Kolumna | Typ | NULL | Domyślna wartość / uwagi |
|---|---|---:|---|
| `user_id` | uuid | nie | PK; FK `auth.users(id)`, `ON DELETE CASCADE` |
| `original_country_id` | uuid | tak | FK `countries(id)`, `ON DELETE SET NULL` |
| `active_test_country_id` | uuid | nie | FK `countries(id)`, `ON DELETE CASCADE` |
| `updated_at` | timestamptz | nie | `now()` |

Brak polityk RLS w odczycie; RLS jest włączone. Tabela nie powinna być bezpośrednio dostępna z klienta. Dostęp i zmiany przez kontrolowany RPC administratora.

## Funkcje powiązane

Poniższe nazwy i sygnatury pochodzą z katalogu produkcyjnej bazy. Lista jest zakresem modułu, nie stwierdzeniem, że każda funkcja jest wywoływana bezpośrednio z frontendu.

| Funkcja | Sygnatura / wynik | Odpowiedzialność i uwagi |
|---|---|---|
| `handle_new_user` | trigger | Tworzenie profilu po utworzeniu użytkownika Auth; należy sprawdzić pełny trigger na `auth.users` i zachowanie przy duplikatach |
| `has_role` | `(uuid, app_role) → boolean` | Weryfikacja roli |
| `is_admin` | `(uuid) → boolean` | Weryfikacja uprawnień administratora |
| `my_country_id` | `() → uuid` | Wyznaczenie aktywnego państwa użytkownika; należy uwzględnić sesję testową |
| `claim_device` | `(uuid) → boolean` | Atomowe przypisanie urządzenia do zalogowanego użytkownika |
| `claim_main_admin` | `() → jsonb` | Jednorazowe ustanowienie głównego administratora |
| `main_admin_exists` | `() → boolean` | Sprawdzenie, czy istnieje główny administrator |
| `main_admin_switch_test_country` | sygnatura do dalszego potwierdzenia | Przełączenie administratora na państwo testowe |
| `set_user_role` | sygnatura do dalszego potwierdzenia | Zarządzanie rolami |
| `username_taken` | przeciążenia do dalszego potwierdzenia | Sprawdzanie zajętości nazwy |
| `guard_test_country_profile_assignment` | trigger | Ochrona przypisania państwa testowego |
| `assert_can_manage` | `(uuid) → void` | Wspólny guard: wymaga zalogowania; administrator może zarządzać; zwykły gracz tylko swoim państwem |

### Potwierdzone zachowanie wybranych funkcji

- `claim_device(p_device_id)` pobiera `auth.uid()`, odrzuca brak uwierzytelnienia, próbuje wstawić powiązanie `ON CONFLICT DO NOTHING`, odczytuje właściciela urządzenia i zwraca, czy należy ono do bieżącego użytkownika. Klucz główny `device_id` zapobiega równoczesnemu przypisaniu tego samego urządzenia do wielu kont.
- `claim_main_admin()` wymaga zalogowanego użytkownika, używa blokady advisory transaction lock, sprawdza brak istniejącej roli `MAIN_ADMIN` i wymaga, aby w `auth.users` było dokładnie jedno konto. Następnie nadaje rolę. Funkcja jest `SECURITY DEFINER`, więc jej EXECUTE i zachowanie trzeba traktować jako krytyczną ścieżkę autoryzacji.
- `assert_can_manage(p_country_id)` odrzuca `auth.uid() IS NULL`; administrator przechodzi, pozostali muszą wskazać państwo równe `my_country_id()`.

## Relacje

```text
auth.users
  ├── profiles.id (1:1)
  │     └── profiles.country_id ──> countries.id
  ├── user_roles.user_id
  ├── device_account_bindings.user_id
  └── main_admin_test_sessions.user_id
                                  ├── original_country_id ──> countries.id
                                  └── active_test_country_id -> countries.id

country_suggestions.user_id ─────> profiles.id
```

`country_suggestions` jest własnością modułu `countries`, mimo że jego `user_id` wskazuje na profil.

## Bezpieczeństwo i ryzyka do zamknięcia

1. Zweryfikować dokładne EXECUTE ACL wszystkich funkcji modułu, w szczególności `claim_main_admin`, `set_user_role`, `main_admin_switch_test_country` i `username_taken`.
2. Potwierdzić definicję triggera `auth.users` i zachowanie przy błędzie tworzenia profilu.
3. Zweryfikować, czy `profiles` pozwala użytkownikowi aktualizować tylko dozwolone pola; RLS UPDATE kontroluje wiersz, nie kolumny.
4. Dla `device_account_bindings` i `main_admin_test_sessions` potwierdzić GRANT-y oraz czy wszystkie operacje przechodzą przez funkcje z walidacją `auth.uid()`.
5. Sprawdzić, czy funkcje używające `SECURITY DEFINER` ustawiają bezpieczny `search_path` i kwalifikują nazwy obiektów.
6. Nie wykorzystywać `user_metadata` jako źródła ról/uprawnień. Autoryzacja ma bazować na kontrolowanych rolach po stronie bazy.

## Zależności

- Zależność do `countries`: profil przechowuje `country_id`; sesja testowa wskazuje państwo aktywne i pierwotne.
- Zależność do `events`: trigger profilu może synchronizować misję flagi.
- Zależność do `administration`: przypisywanie państw i zmiany administracyjne powinny tworzyć audyt.
- Zależność do `territory`: tworzenie państwa może uruchamiać tworzenie początkowego regionu przez trigger na `countries`.

## Status weryfikacji

Kolumny, indeksy, klucze, polityki i cztery triggery tabel modułu zostały odczytane z katalogu PostgreSQL. Część definicji funkcji i pełne ACL wymagają dalszego, osobnego odczytu. Nie uruchamiano testów mutujących i nie wykonywano zmian w bazie.
