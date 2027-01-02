# Uwierzytelnianie i granice bezpieczeństwa

## Kluczowe pliki

- `src/integrations/supabase/client.ts` — singleton klienta przeglądarkowego, oparty na `VITE_SUPABASE_URL` i `VITE_SUPABASE_PUBLISHABLE_KEY`.
- `src/integrations/supabase/auth-middleware.ts` — middleware funkcji serwerowych; odczytuje token Bearer, weryfikuje claims przez Supabase Auth i przekazuje kontekst użytkownika.
- `src/routes/_authenticated/route.tsx` — kontrola sesji przed wejściem na chronione trasy.
- `src/lib/*.functions.ts` — funkcje serwerowe; ich autoryzacja musi być wykonywana po stronie serwera.
- `src/integrations/supabase/types.ts` — typy bazy używane przez klienta.

## Granice zaufania

1. Zmienne `VITE_*` są dostępne w bundlu przeglądarkowym. Umieszczać tam można wyłącznie klucz publishable i publiczną konfigurację.
2. Klucz Service Role / secret nie może trafić do komponentów, route'ów klienckich, logów ani zmiennych `VITE_*`.
3. Dane użytkownika i role z przeglądarki nie są dowodem uprawnień. Funkcje serwerowe muszą sprawdzać tożsamość i rolę na zaufanej granicy.
4. RLS pozostaje dodatkową granicą dostępu do danych.
5. Ukrywanie przycisków lub tras w UI nie zastępuje autoryzacji backendowej.

## Przepływ middleware

Middleware pobiera konfigurację z runtime env, sprawdza obecność nagłówka Authorization, waliduje format tokenu, tworzy klienta Supabase z tokenem użytkownika, wywołuje `auth.getClaims`, a następnie przekazuje `userId` i claims do kontekstu funkcji.

## Reguły zmian

- Nie przenoś middleware ani klienta serwerowego do modułów importowanych przez przeglądarkę.
- Nie loguj tokenów, kluczy ani pełnych nagłówków autoryzacji.
- Nie osłabiaj walidacji claims ani kontroli ról w imię uproszczenia.
- Każda zmiana uprawnień wymaga osobnego przeglądu RLS, RPC i funkcji serwerowych.
- Nie wykonuj migracji ani zapisów do produkcyjnego Supabase w ramach porządkowania kodu.
