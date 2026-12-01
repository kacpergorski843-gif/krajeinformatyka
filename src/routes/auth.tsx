import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Eye, EyeOff, Snowflake, ArrowLeft } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): { mode?: "signup" | "login" } => ({
    mode: search.mode === "signup" ? "signup" : "login",
  }),
  head: () => ({ meta: [
    { title: "Logowanie — Kraje Informatyka" },
    { name: "description", content: "Zaloguj się lub utwórz konto, aby przejąć dowodzenie nad swoim państwem." },
    { property: "og:title", content: "Kraje Informatyka — panel dowodzenia" },
    { property: "og:description", content: "Wejdź do panelu dowodzenia swojego państwa." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ]}),
  component: AuthPage,
});

const EMAIL_DOMAIN = "kbcofzdboyzgsquvtzfq.supabase.co";
const LEGACY_EMAIL_DOMAIN = "nationdynamics.internal";

function normalizeUsername(raw: string) { return raw.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "-").replace(/^[.\-_]+|[.\-_]+$/g, ""); }

function AuthPage() {
  const router = useRouter();
  const search = Route.useSearch();
  const [mode, setMode] = useState<"login" | "signup">(search.mode ?? "login");
  const [username, setUsername] = useState(""); const [password, setPassword] = useState(""); const [showPassword, setShowPassword] = useState(false); const [busy, setBusy] = useState(false); const usernameRef = useRef<HTMLInputElement>(null);
  function goNext() {
    const next = new URLSearchParams(window.location.search).get("next");
    if (
      next &&
      next.startsWith("/") &&
      !next.startsWith("//") &&
      !next.startsWith("/\\") &&
      !/[\u0000-\u001f\u007f]/.test(next)
    ) {
      try {
        const target = new URL(next, window.location.origin);
        if (target.origin === window.location.origin) {
          window.location.replace(target.href);
          return;
        }
      } catch {
        // Fall back to the default route for malformed targets.
      }
    }
    router.navigate({ to: "/panstwo" });
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); const formData = new FormData(e.currentTarget as HTMLFormElement); const enteredUsername = String(formData.get("username") ?? username); const enteredPassword = String(formData.get("password") ?? password); setUsername(enteredUsername); setPassword(enteredPassword); const clean = normalizeUsername(enteredUsername); if (clean.length < 3) { toast.error("Nazwa użytkownika musi mieć co najmniej 3 znaki (litery, cyfry, . _ -)"); usernameRef.current?.focus(); return; }
    const email = `${clean}@${EMAIL_DOMAIN}`; const legacyEmail = `${clean}@${LEGACY_EMAIL_DOMAIN}`; setBusy(true);
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      if (mode === "login") { let { error } = await supabase.auth.signInWithPassword({ email, password: enteredPassword }); if (error) { const legacy = await supabase.auth.signInWithPassword({ email: legacyEmail, password: enteredPassword }); error = legacy.error; } if (error) throw new Error(error.message.toLowerCase().includes("invalid login") ? "Nieprawidłowa nazwa użytkownika lub hasło" : error.message); toast.success("Zalogowano"); goNext(); }
      else { const { data: taken } = await supabase.rpc("username_taken", { p_username: clean }); if (taken) throw new Error("Ta nazwa użytkownika jest już zajęta"); const { error } = await supabase.auth.signUp({ email, password: enteredPassword, options: { data: { username: clean, display_name: enteredUsername.trim() || clean } } }); if (error) { const msg = error.message.toLowerCase(); throw new Error(msg.includes("already registered") || msg.includes("already been registered") ? "Ta nazwa użytkownika jest już zajęta" : error.message); } const { error: signInError } = await supabase.auth.signInWithPassword({ email, password: enteredPassword }); if (signInError) throw signInError; toast.success("Konto utworzone"); goNext(); }
    } catch (err) { toast.error(err instanceof Error ? err.message : "Nie udało się wykonać operacji"); } finally { setBusy(false); }
  }
  const isLogin = mode === "login";
  const inputClass = "h-12 rounded-xl border border-border/80 bg-background/60 px-4 shadow-sm transition-colors placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20";
  return (
    <div className="holiday-auth auth-screen tactical-bg flex min-h-screen items-center justify-center px-4 py-10 sm:px-6">
      <div className="holiday-auth-glow" aria-hidden="true" />
      <main className="holiday-auth-wrap relative z-10 w-full max-w-md">
        <a href="/" className="holiday-auth-back mb-7 inline-flex items-center gap-2 text-xs font-medium transition-colors">
          <ArrowLeft className="size-3.5" /> Strona główna
        </a>
        <section className="holiday-auth-card rounded-2xl p-6 sm:p-8">
          <div className="holiday-auth-top mb-7 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="holiday-auth-emblem grid size-11 place-items-center rounded-xl">
                <span className="font-display text-base font-bold">KI</span>
              </div>
              <div>
                <p className="holiday-auth-brand text-xs font-bold tracking-[0.13em]">KRAJE INFORMATYKA</p>
                <p className="holiday-auth-muted mt-1 text-[11px]">Panel dowodzenia</p>
              </div>
            </div>
            <div className="holiday-auth-snow grid size-9 place-items-center rounded-full"><Snowflake className="size-4" /></div>
          </div>
          <div className="holiday-auth-rule mb-7" />
          <p className="holiday-auth-kicker mb-2">{isLogin ? "WITAJ PONOWNIE" : "NOWY ROZDZIAŁ"}</p>
          <h1 className="holiday-auth-title font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            {isLogin ? "Wróć do swojego państwa" : "Stwórz swoje państwo"}
          </h1>
          <p className="holiday-auth-muted mt-2 mb-7 text-sm leading-6">
            {isLogin ? "Zaloguj się, aby kontynuować rozgrywkę." : "Utwórz konto i rozpocznij budowę własnego państwa."}
          </p>
          <form onSubmit={submit} autoComplete="on" className="space-y-4">
            <label htmlFor="username" className="holiday-auth-label block text-xs font-medium">Nazwa użytkownika</label>
            <Input ref={usernameRef} id="username" name="username" type="text" required minLength={3} autoComplete="username" autoCorrect="off" autoCapitalize="none" inputMode="text" enterKeyHint="next" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Wpisz nazwę użytkownika" aria-label="Nazwa użytkownika" disabled={busy} className={inputClass} />
            <div className="relative">
              <label htmlFor="password" className="holiday-auth-label mb-2 block text-xs font-medium">Hasło</label>
              <Input id="password" name="password" type={showPassword ? "text" : "password"} required minLength={6} autoComplete={isLogin ? "current-password" : "new-password"} autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="go" value={password} onChange={(e) => setPassword(e.target.value)} className={`${inputClass} pr-12`} placeholder="Wpisz hasło" aria-label="Hasło" disabled={busy} />
              <button type="button" onClick={() => setShowPassword((value) => !value)} disabled={busy} aria-label={showPassword ? "Ukryj hasło" : "Pokaż hasło"} className="text-muted-foreground hover:text-foreground absolute bottom-0 right-0 flex h-12 w-10 items-center justify-center transition-colors"><span className="sr-only">Pokaż lub ukryj hasło</span>{showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>
            </div>
            <Button type="submit" disabled={busy} className="holiday-auth-submit min-h-12 w-full rounded-xl font-semibold">
              {busy ? (isLogin ? "Logowanie…" : "Tworzenie…") : (isLogin ? "Zaloguj się" : "Utwórz konto")}
            </Button>
          </form>
          <div className="holiday-auth-switch mt-6 text-center text-sm">
            <span className="holiday-auth-muted">{isLogin ? "Nie masz jeszcze konta?" : "Masz już konto?"}</span>
            <button type="button" onClick={() => setMode(isLogin ? "signup" : "login")} disabled={busy} className="holiday-auth-switch-button ml-1 font-semibold transition-colors disabled:opacity-50">
              {isLogin ? "Utwórz konto" : "Zaloguj się"}
            </button>
          </div>
        </section>
        <p className="holiday-auth-foot mt-5 text-center text-[10px] tracking-[0.12em]">ZIMOWY SEZON <span>✦</span> KRAJE INFORMATYKA</p>
      </main>
    </div>
  );
}
