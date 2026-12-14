/** Bietet eine Datei zum Speichern an. */
export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Teilen-Dialog des Systems (z. B. an Drive, Mail, WhatsApp), falls verfügbar. */
export function canShareFile(file: File): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
}

export async function shareFile(file: File, title: string): Promise<void> {
  try {
    await navigator.share({ files: [file], title });
  } catch (e) {
    // Abbruch durch den Nutzer ist kein Fehler
    if (e instanceof DOMException && e.name === 'AbortError') return;
    throw e;
  }
}
