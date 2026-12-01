import { createFileRoute, Link } from "@tanstack/react-router";
import { UserPlus, LogIn, Snowflake, ArrowUpRight } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Kraje Informatyka" },
    { name: "description", content: "Kraje Informatyka" },
    { property: "og:title", content: "Kraje Informatyka" },
    { property: "og:description", content: "Kraje Informatyka" },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ]}),
  component: Landing,
});

function Landing() {
  return (
    <div className="holiday-landing tactical-bg flex min-h-screen items-center justify-center overflow-hidden px-4 py-10 sm:px-6">
      <div className="holiday-landing-glow" aria-hidden="true" />
      <main className="holiday-landing-content relative z-10 w-full max-w-3xl text-center">
        <div className="holiday-season-mark mx-auto mb-8 inline-flex items-center gap-2 rounded-full px-4 py-2">
          <Snowflake className="size-3.5" strokeWidth={1.6} />
          <span>ZIMOWY SEZON</span>
          <span className="holiday-season-dot" />
          <span>2026</span>
        </div>
        <div className="holiday-brand-emblem mx-auto mb-7 grid size-16 place-items-center rounded-2xl">
          <span className="font-display text-2xl font-bold tracking-tight">KI</span>
          <span className="holiday-emblem-spark"><Snowflake className="size-4" /></span>
        </div>
        <p className="holiday-overline mb-4">STRATEGIA • PAŃSTWA • HISTORIA</p>
        <h1 className="holiday-title font-display text-4xl font-semibold tracking-tight sm:text-6xl">
          KRAJE <span>INFORMATYKA</span>
        </h1>
        <p className="holiday-description mx-auto mt-5 max-w-lg text-sm leading-7 sm:text-base">
          Zbuduj swoje państwo. Rozwijaj gospodarkę. Zapisz się na kartach historii.
        </p>
        <div className="holiday-landing-actions mt-9 flex flex-col justify-center gap-3 sm:flex-row">
          <a href="/auth?mode=signup" className="holiday-primary-action inline-flex min-h-13 items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-sm font-semibold transition-all">
            <UserPlus className="size-4" /> Utwórz konto <ArrowUpRight className="ml-1 size-4" />
          </a>
          <Link to="/auth" className="holiday-secondary-action inline-flex min-h-13 items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-sm font-semibold transition-all">
            <LogIn className="size-4" /> Zaloguj się
          </Link>
        </div>
        <div className="holiday-landing-footer mt-14 flex items-center justify-center gap-3 text-xs">
          <span className="holiday-footer-line" />
          <span>TWÓJ RUCH. TWOJE PAŃSTWO.</span>
          <span className="holiday-footer-line" />
        </div>
      </main>
      <div className="holiday-corner holiday-corner-left" aria-hidden="true" />
      <div className="holiday-corner holiday-corner-right" aria-hidden="true" />
    </div>
  );
}
