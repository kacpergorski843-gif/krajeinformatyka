function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char] ?? char);
}

function redactSecrets(value: string): string {
  return value
    .replace(/Bearer\s+[^\s]+/gi, "Bearer [UKRYTO]")
    .replace(/sb_(?:secret|publishable)_[A-Za-z0-9_]+/g, "[KLUCZ SUPABASE UKRYTY]")
    .replace(/([?&](?:access_token|refresh_token|apikey|api_key|token|code)=)[^&\s]+/gi, "$1[UKRYTO]")
    .slice(0, 12000);
}

export function renderErrorPage(diagnostic = "Nie udało się przechwycić szczegółów błędu. Sprawdź logi serwera."): string {
  const safeDiagnostic = escapeHtml(redactSecrets(diagnostic));
  return `<!doctype html>
<html lang="pl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>Błąd aplikacji</title>
    <style>
      * { box-sizing: border-box; }
      body { font: 14px/1.5 system-ui, -apple-system, sans-serif; background: #0b1020; color: #f8fafc; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.25rem; }
      .card { max-width: 56rem; width: 100%; }
      h1 { font-size: 1.25rem; margin: 0 0 .5rem; }
      p { color: #aab4c5; margin: 0 0 1rem; }
      details { border: 1px solid #7f1d1d; border-radius: .75rem; background: #111827; overflow: hidden; }
      summary { cursor: pointer; padding: .8rem 1rem; color: #fca5a5; font-weight: 600; }
      pre { margin: 0; padding: 1rem; max-height: 60vh; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; color: #e5e7eb; font: 12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; }
      .actions { display: flex; gap: .5rem; margin-top: 1rem; flex-wrap: wrap; }
      a, button { padding: .6rem 1rem; border-radius: .5rem; font: inherit; cursor: pointer; text-decoration: none; border: 1px solid #374151; background: #111827; color: #f8fafc; }
      .primary { background: #f8fafc; color: #111827; border-color: #f8fafc; }
    </style>
  </head>
  <body>
    <main class="card">
      <h1>Nie udało się wczytać strony</h1>
      <p>Wystąpił błąd podczas renderowania strony. Poniżej znajduje się szczegółowy komunikat diagnostyczny.</p>
      <details open>
        <summary>Szczegóły błędu</summary>
        <pre id="diagnostic">${safeDiagnostic}</pre>
      </details>
      <div class="actions">
        <button class="primary" onclick="location.reload()">Spróbuj ponownie</button>
        <button onclick="navigator.clipboard?.writeText(document.getElementById('diagnostic').innerText)">Kopiuj błąd</button>
        <a href="/">Strona główna</a>
      </div>
    </main>
  </body>
</html>`;
}
