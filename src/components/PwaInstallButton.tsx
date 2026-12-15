import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export function PwaInstallButton() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      toast.success("COUNTRY RP zostało zainstalowane.");
    };
    setIsInstalled(
      window.matchMedia("(display-mode: standalone)").matches ||
      ("standalone" in navigator && (navigator as Navigator & { standalone?: boolean }).standalone === true)
    );
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function installApp() {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (choice.outcome === "accepted") setIsInstalled(true);
      return;
    }
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    toast.info("Jak zainstalować COUNTRY RP?", {
      description: isIos
        ? "W Safari wybierz Udostępnij, a następnie Dodaj do ekranu początkowego."
        : "Otwórz menu Chrome (⋮) i wybierz „Zainstaluj aplikację” lub „Dodaj do ekranu głównego”. Jeśli tej opcji nie ma, Chrome jeszcze nie udostępnił instalacji dla tej strony."
    });
  }

  if (isInstalled) return null;
  return (
    <button
      type="button"
      onClick={() => void installApp()}
      className="nav-item w-full"
      aria-label="Zainstaluj COUNTRY RP jako aplikację"
    >
      <Download className="size-[18px] shrink-0" />
      <span>Zainstaluj aplikację</span>
    </button>
  );
}
