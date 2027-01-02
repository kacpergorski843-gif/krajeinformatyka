# Moduł `shop`

## Odpowiedzialność

`shop` jest właścicielem katalogu podstawowych produktów gry: kodów produktów, kategorii, cen, kosztów surowcowych, parametrów produkcji i dostępności. Nie jest właścicielem salda państwa, regionów ani stanów jednostek. Zakup jest transakcją domenową, która musi atomowo współpracować z `economy`, `territory` lub `military`.

Winter Fest ma osobny katalog `winter_fest_shop_items` i osobny portfel. Ten katalog należy do modułu `events`, nie do podstawowego `shop`.

## Tabela `public.shop_items`

Klucz główny: `code text`.

| Kolumna | Typ | NULL | Default |
|---|---|---:|---|
| `code` | text | nie | — |
| `name` | text | nie | — |
| `category` | text | nie | — |
| `description` | text | nie | `''` |
| `building` | `building_type` | tak | — |
| `cost_kr` | numeric | nie | `0` |
| `cost_coal` | numeric | nie | `0` |
| `cost_oil` | numeric | nie | `0` |
| `cost_copper` | numeric | nie | `0` |
| `cost_iron` | numeric | nie | `0` |
| `cost_uranium` | numeric | nie | `0` |
| `income_kr` | numeric | nie | `0` |
| `upkeep_coal` | numeric | nie | `0` |
| `produces` | text | tak | — |
| `produces_amount` | numeric | nie | `0` |
| `sort_order` | integer | nie | `0` |
| `active` | boolean | nie | `true` |

Ograniczenia i indeksy:
- PK `shop_items_pkey(code)`.
- Brak dodatkowych CHECK i FK w odczytanej definicji.
- Jedyny indeks: unikalny indeks PK po `code`.

RLS:
- SELECT `shop readable`, role `authenticated`, `USING (true)`.
- Brak polityk INSERT/UPDATE/DELETE. Zapis katalogu realizują funkcje administracyjne.

Trigger:
- `capture_shop_item_change_in_update_log`: AFTER INSERT OR UPDATE OR DELETE; zapisuje zmianę produktu do `app_update_log`. Funkcja triggera jest `SECURITY DEFINER` i ustawia `search_path = public`.

## Funkcje i zakupy

| Funkcja | Sygnatura | EXECUTE (odczyt ACL) | Opis |
|---|---|---|---|
| `purchase_aa` | `(p_country_id uuid, p_region_id uuid, p_qty integer DEFAULT 1) → jsonb` | postgres, authenticated, service_role | Zakup OPL do wskazanego regionu |
| `purchase_unit` | `(p_country_id uuid, p_item_code text, p_qty integer) → jsonb` | postgres, authenticated, service_role | Zakup jednostek na podstawie kodu produktu |
| `admin_toggle_shop_item` | `(p_code text, p_active boolean) → jsonb` | postgres, authenticated, service_role | Włączenie/wyłączenie pozycji katalogu |
| `admin_upsert_shop_item` | `(p_item jsonb) → text` | postgres, authenticated, service_role | Utworzenie lub aktualizacja pozycji katalogu |
| `charge_country` | `(p_country_id uuid, p_item shop_items, p_qty integer) → void` | postgres, service_role | Wewnętrzny helper obciążenia; bez EXECUTE dla authenticated |

### Potwierdzone zachowanie

- `purchase_aa` sprawdza blokadę rozgrywki, zakres ilości 1–1000, `assert_can_manage`, blokuje region `FOR UPDATE`, sprawdza jego przynależność do państwa, pobiera aktywny produkt `aa`, wywołuje `charge_country`, zwiększa `regions.aa_defense` i zapisuje transakcję.
- `admin_toggle_shop_item` i `admin_upsert_shop_item` sprawdzają blokadę i `is_admin(auth.uid())`, a następnie zapisują zdarzenie w `admin_actions`.
- `admin_upsert_shop_item` mapuje pola JSON na kolumny katalogu i wykonuje UPSERT po `code`. Należy testować walidację typów, wartości ujemnych i zakresów numerycznych; sama tabela nie ma CHECK chroniących ceny i ilości przed wartościami ujemnymi.
- Trigger katalogu rejestruje INSERT/UPDATE/DELETE w `app_update_log`, zapisując stare i nowe wartości jako JSONB. Przy aktualizacji bez zmiany rekordu zwraca bez logowania.

## Kontrakt procesu zakupu

```text
Frontend
  -> RPC purchase_*
      -> weryfikacja auth.uid() / assert_can_manage
      -> weryfikacja gameplay lock
      -> odczyt aktywnej ceny z shop_items
      -> blokada wiersza państwa / regionu
      -> economy.charge_country(...)
      -> aktualizacja właściwego agregatu (region / jednostki)
      -> INSERT transactions
      -> COMMIT
```

Nie wolno ufać cenie przesłanej przez frontend. Cena musi być pobrana z `shop_items` po stronie bazy. Zmiana salda, dodanie jednostki/budynku/OPL i wpis księgowy muszą zostać zatwierdzone albo wycofane razem.

## Bezpieczeństwo i ryzyka

1. `shop_items` jest czytelne dla każdego zalogowanego użytkownika. To akceptowalne dla publicznego katalogu, ale nie ujawniać przez ten SELECT danych administracyjnych.
2. `purchase_aa` i `purchase_unit` mają EXECUTE dla authenticated i są `SECURITY DEFINER`; należy przejrzeć pełne definicje, ACL, blokady, wszystkie walidacje oraz testy równoległych zakupów.
3. `admin_upsert_shop_item` przyjmuje JSONB. Sprawdzić walidację każdego pola i odrzucanie cen/produkcji poniżej zera.
4. `charge_country` jest poprawnie ograniczone ACL do postgres/service_role w odczycie. Zachować jako helper wewnętrzny, nie wystawiać go klientowi.
5. Trigger logujący zapisuje pełne stare/nowe wiersze produktu w `app_update_log`. Ograniczyć dostęp do logów i uważać na przyszłe dodanie pól wrażliwych do katalogu.
6. Dla każdej operacji zakupowej zweryfikować ochronę przed podwójnym kliknięciem/ponowieniem i wyścigami; jeżeli brak klucza idempotencji, udokumentować, dlaczego transakcja i blokada wystarczają.
7. Brak CHECK na kosztach i ilościach katalogu jest ryzykiem integralności danych. Nie dodawać constraintów przed audytem istniejących rekordów i migracji.

## Zależności

- `economy`: wyliczanie i atomowe obciążenie zasobów.
- `territory`: zakup budynków i OPL przypisanych do regionu.
- `military`: zakup jednostek i zasobów wojskowych.
- `administration`: zarządzanie katalogiem i audyt zmian.
- `events`: osobny sklep wydarzenia korzysta z osobnego portfela i tabel; nie mieszać go z `shop_items`.

## Status weryfikacji

Kolumny, typy, indeks, constraints, RLS i trigger tabeli odczytano z katalogu produkcyjnego. Odczytano ACL i definicje `purchase_aa`, `charge_country`, funkcji administracyjnych oraz zakupów Winter Fest. Pełne definicje `purchase_unit`, pełna walidacja katalogu i testy współbieżności pozostają do dalszej weryfikacji. Nie wykonano zmian w bazie.
