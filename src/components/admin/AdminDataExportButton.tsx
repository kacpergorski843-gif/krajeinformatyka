import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { FileDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { exportApplicationData } from "@/lib/admin-export.functions";
import type { ApplicationExport } from "@/lib/admin-types";

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function AdminDataExportButton() {
  const exportData = useServerFn(exportApplicationData);
  const [pending, setPending] = useState<"json" | "csv" | null>(null);

  const getExport = async () => await exportData() as ApplicationExport;
  const reportRows = (data: ApplicationExport) => {
    const headers = [
      "Państwo", "Saldo KR", "Węgiel", "Ropa", "Miedź", "Żelazo", "Uran",
      "Liczba regionów", "Liczba budynków", "Budynki (typ: liczba)",
    ];
    const rows = data.summary.countries.map((country) => [
      country.country,
      country.balance_kr,
      country.coal,
      country.oil,
      country.copper,
      country.iron,
      country.uranium,
      String(country.regions_count),
      String(country.buildings_count),
      JSON.stringify(country.buildings),
    ]);
    const csvCell = (value: string) => `"${value.replace(/"/g, '""')}"`;
    return [
      ["Podsumowanie globalne"],
      ["Liczba państw", String(data.summary.countries_count)],
      ["Łączne saldo KR", data.summary.total_balance_kr],
      ["Liczba regionów", String(data.summary.regions_count)],
      ["Liczba budynków", String(data.summary.buildings_count)],
      ["Zasoby łącznie", JSON.stringify(data.summary.total_resources)],
      ["Budynki według typu", JSON.stringify(data.summary.buildings_by_type)],
      [],
      headers,
      ...rows,
    ].map((row) => row.map((value) => csvCell(String(value ?? ""))).join(";")).join("\r\n");
  };

  const handleExport = async (format: "json" | "csv") => {
    setPending(format);
    try {
      const data = await getExport();
      const date = new Date().toISOString().slice(0, 10);
      if (format === "json") {
        const blob = new Blob([JSON.stringify(data, null, 2)], {
          type: "application/json;charset=utf-8",
        });
        downloadBlob(blob, `nation-dynamics-pelny-eksport-${date}.json`);
      } else {
        const blob = new Blob(["\\uFEFF", reportRows(data)], {
          type: "text/csv;charset=utf-8",
        });
        downloadBlob(blob, `nation-dynamics-zestawienie-krajow-${date}.csv`);
      }

      if (data.errors.length) {
        toast.error(`Eksport zawiera braki. Problemy: ${data.errors.map((item) => item.table).join(", ")}`);
      } else if (format === "json") {
        const rows = Object.values(data.tables).reduce((total, table) => total + table.length, 0);
        toast.success(`Pobrano ${rows} rekordów z ${Object.keys(data.tables).length} tabel.`);
      } else {
        toast.success(`Pobrano zestawienie: ${data.summary.countries_count} państw, ${data.summary.regions_count} regionów i ${data.summary.buildings_count} budynków.`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nie udało się przygotować eksportu danych");
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="label-hud">KOPIA DANYCH APLIKACJI</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Pełny JSON bazy lub zestawienie CSV: KR, zasoby, regiony i budynki każdego państwa.
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Button variant="outline" onClick={() => void handleExport("csv")} disabled={pending !== null}>
          <FileDown />
          {pending === "csv" ? "Pobieranie…" : "Zestawienie CSV"}
        </Button>
        <Button onClick={() => void handleExport("json")} disabled={pending !== null}>
          <FileDown />
          {pending === "json" ? "Pobieranie…" : "Wszystkie dane JSON"}
        </Button>
      </div>
    </div>
  );
}
