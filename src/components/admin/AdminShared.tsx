/**
 * Wspólne, prezentacyjne elementy panelu administratora.
 *
 * Komponenty nie wykonują zapytań ani mutacji — logika operacji pozostaje
 * w odpowiednich zakładkach, a ten moduł odpowiada wyłącznie za UI.
 */
import type { ReactNode } from "react";
import { fmtKR, fmtNum } from "@/lib/format";
import { Panel } from "@/components/stat";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function parseWholeNumber(value: string): bigint | null {
  const raw = value.trim();
  if (!/^\\d+$/.test(raw)) return null;
  try {
    return BigInt(raw);
  } catch {
    return null;
  }
}

/** Podgląd wartości przed i po zmianie, bez wykonywania mutacji. */
export function ChangePreview({
  label,
  current,
  next,
  currency,
}: {
  label: string;
  current: string;
  next: string;
  currency: boolean;
}) {
  const format = (value: string) =>
    currency ? fmtKR(value) : parseWholeNumber(value) !== null ? fmtNum(value) : value;
  const currentValue = parseWholeNumber(current);
  const nextValue = parseWholeNumber(next);
  const difference =
    currentValue !== null && nextValue !== null ? nextValue - currentValue : 0n;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border border-border bg-secondary/30 p-2">
      <span className="truncate text-xs text-muted-foreground">{label}</span>
      <span className="num text-right text-xs">
        <span className="text-inactive">{format(current)}</span>
        <span className="mx-2">→</span>
        <span
          className={
            difference < 0n
              ? "text-destructive"
              : difference > 0n
                ? "text-success"
                : "text-foreground"
          }
        >
          {format(next)}
        </span>
      </span>
    </div>
  );
}

/** Standardowy dialog potwierdzenia akcji administracyjnej. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive = false,
  pending = false,
  disabled = false,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  pending?: boolean;
  disabled?: boolean;
  onConfirm: () => void;
  children?: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="admin-dialog w-[calc(100%-1rem)] max-w-lg sm:w-[calc(100%-2rem)]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Anuluj
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={pending || disabled}
            onClick={onConfirm}
          >
            {pending ? "Przetwarzanie…" : confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Nagłówek sekcji panelu z ikoną, tytułem i krótkim opisem. */
export function SectionHeading({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span className="grid size-9 shrink-0 place-items-center border border-primary/30 bg-primary/10 text-primary [&_svg]:size-4">
        {icon}
      </span>
      <div className="min-w-0">
        <h3 className="font-display truncate text-sm font-semibold uppercase">{title}</h3>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

/** Mała karta statystyczna używana w zakładkach administratora. */
export function MiniStat({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "success" | "primary";
}) {
  return (
    <Panel className="min-w-0 p-3">
      <p className="label-hud truncate">{label}</p>
      <p
        className={`num mt-1 break-words text-sm ${
          tone === "success" ? "text-success" : tone === "primary" ? "text-primary" : ""
        }`}
      >
        {value}
      </p>
    </Panel>
  );
}

/** Etykieta pola formularza zgodna ze stylem panelu administratora. */
export function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`min-w-0 space-y-1.5 ${className}`}>
      <Label className="label-hud">{label}</Label>
      {children}
    </div>
  );
}

/** Placeholder ładowania list i sekcji panelu administratora. */
export function LoadingRows() {
  return (
    <Panel className="space-y-3 p-4" aria-label="Ładowanie">
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-4/5" />
    </Panel>
  );
}

/** Komunikat dla pustych list w panelu administratora. */
export function EmptyLine({ text }: { text: string }) {
  return <p className="p-4 text-center text-sm text-muted-foreground">{text}</p>;
}

/** Wyzwalacz zakładki w panelu administratora. */
export function AdminTab({ value, icon, children }: { value: string; icon: ReactNode; children: ReactNode }) {
  return (
    <TabsTrigger value={value} className="gap-2 rounded-sm py-2.5 data-[state=active]:bg-secondary data-[state=active]:text-primary [&_svg]:size-4">
      {icon}{children}
    </TabsTrigger>
  );
}

/** Karta KPI używana w nagłówkach panelu administracyjnego. */
export function Kpi({ icon, label, value, hint, loading }: { icon: ReactNode; label: string; value: string; hint: string; loading: boolean }) {
  return (
    <Panel className="min-w-0 p-3 sm:p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="label-hud truncate">{label}</p>
          {loading ? <Skeleton className="mt-2 h-7 w-24" /> : <p className="num mt-1 truncate text-xl text-primary sm:text-2xl">{value}</p>}
          <p className="mt-1 truncate text-[11px] text-muted-foreground">{hint}</p>
        </div>
        <span className="grid size-9 shrink-0 place-items-center border border-primary/30 bg-primary/10 text-primary [&_svg]:size-4">{icon}</span>
      </div>
    </Panel>
  );
}

/** Stan pusty lub informacyjny w stylistyce HUD. */
export function HudState({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children?: ReactNode }) {
  return (
    <Panel className="flex min-h-48 flex-col items-center justify-center p-6 text-center">
      <span className="mb-3 grid size-11 place-items-center border border-primary/30 text-primary [&_svg]:size-5">{icon}</span>
      <h2 className="font-display text-base font-semibold">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>
      {children ? <div className="mt-4">{children}</div> : null}
    </Panel>
  );
}
