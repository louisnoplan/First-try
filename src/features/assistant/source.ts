/**
 * Unterlagen für den Assistenten vorbereiten – alles im Browser:
 * - PDFs: Text mit pdf.js auslesen (günstig: nur Text wird an die KI geschickt).
 *   Hat das PDF kaum Text (Scan), wird die Datei selbst geschickt, wenn sie klein genug ist.
 * - Bilder: verkleinern (max. 1568 px) und als JPEG schicken.
 */
import { FILE_MEDIA_TYPES, MAX_FILE_REQUEST_BYTES, MAX_SOURCE_TEXT_CHARS } from '../../../api/_lib/schemas';
import type { CardsFromSourceRequest } from '@/data/assistant';

export type SourcePayload = Pick<CardsFromSourceRequest, 'file' | 'text'>;

export class SourceError extends Error {}

/** Base64 wird ~4/3 so groß wie die Datei. */
export const MAX_UPLOAD_FILE_BYTES = Math.floor((MAX_FILE_REQUEST_BYTES * 3) / 4) - 10_000;
const MAX_PDF_PAGES_AS_FILE = 100;
/** Unter so vielen Zeichen pro Seite gilt ein PDF als Scan. */
const MIN_CHARS_PER_PAGE = 40;

export async function fileToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

// ─── PDF ────────────────────────────────────────────────────────────────────

export interface LoadedPdf {
  pages: number;
  /** Text der Seiten from…to (1-basiert, inklusive) */
  text(from: number, to: number): Promise<string>;
  destroy(): void;
}

export async function loadPdf(file: File): Promise<LoadedPdf> {
  // pdf.js ist groß – erst laden, wenn wirklich ein PDF gewählt wurde
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  } catch (e) {
    const name = e instanceof Error ? e.name : '';
    throw new SourceError(name === 'PasswordException' ? 'Das PDF ist passwortgeschützt.' : 'Das PDF konnte nicht gelesen werden.');
  }
  return {
    pages: doc.numPages,
    async text(from, to) {
      const out: string[] = [];
      for (let n = from; n <= to; n++) {
        const page = await doc.getPage(n);
        const content = await page.getTextContent();
        let line = '';
        const lines: string[] = [];
        for (const item of content.items) {
          if (!('str' in item)) continue;
          line += item.str;
          if (item.hasEOL) (lines.push(line), (line = ''));
          else if (item.str && !item.str.endsWith(' ')) line += ' ';
        }
        if (line.trim()) lines.push(line);
        const pageText = lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
        out.push(`--- Seite ${n} ---\n${pageText}`);
        page.cleanup();
      }
      return out.join('\n\n');
    },
    destroy: () => void doc.loadingTask.destroy(),
  };
}

/** Entscheidet, was vom PDF an die KI geht. */
export async function pdfPayload(file: File, pdf: LoadedPdf, from: number, to: number): Promise<SourcePayload> {
  const text = await pdf.text(from, to);
  const pages = to - from + 1;
  const letters = text.replace(/--- Seite \d+ ---/g, '').replace(/\s/g, '').length;
  if (letters >= pages * MIN_CHARS_PER_PAGE) {
    if (text.length > MAX_SOURCE_TEXT_CHARS) {
      throw new SourceError('Diese Seiten enthalten zu viel Text auf einmal. Wähle bitte einen kleineren Seitenbereich.');
    }
    return { text };
  }
  // Kaum Text ⇒ vermutlich eingescannt: das PDF selbst schicken (die KI liest dann die Seitenbilder)
  if (file.size > MAX_UPLOAD_FILE_BYTES || pdf.pages > MAX_PDF_PAGES_AS_FILE) {
    throw new SourceError(
      'Das PDF enthält kaum lesbaren Text (eingescannt?) und ist zu groß zum Hochladen. Mach am besten Fotos/Screenshots einzelner Seiten und lade sie als Bild hoch.',
    );
  }
  return { file: { mediaType: 'application/pdf', data: await fileToBase64(file), name: file.name } };
}

// ─── Bilder ─────────────────────────────────────────────────────────────────

const MAX_IMAGE_EDGE = 1568;

export async function imagePayload(file: File): Promise<SourcePayload> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new SourceError('Das Bild konnte nicht gelesen werden. Unterstützt werden JPG, PNG, WebP und GIF.');
  }
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new SourceError('Das Bild konnte nicht verarbeitet werden.');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
  if (!blob) throw new SourceError('Das Bild konnte nicht verarbeitet werden.');
  return { file: { mediaType: 'image/jpeg', data: await fileToBase64(blob), name: file.name } };
}

export const isPdf = (f: File) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
export const isImage = (f: File) => (FILE_MEDIA_TYPES as readonly string[]).includes(f.type) && f.type.startsWith('image/');
