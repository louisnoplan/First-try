/**
 * GET /.well-known/assetlinks.json (per Rewrite) – Digital Asset Links für die
 * Play-Store-App (TWA). Ohne passende Einträge zeigt die Android-App eine
 * Adressleiste. Werte kommen aus Vercel:
 *   TWA_PACKAGE_NAME          z. B. app.vercel.karteikarten.twa
 *   TWA_SHA256_FINGERPRINTS   SHA-256-Fingerabdrücke, mit Komma getrennt
 *                             (Upload-Schlüssel und App-Signaturschlüssel aus der Play Console)
 */
const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

export function assetLinks(env: Record<string, string | undefined> = process.env) {
  const pkg = env.TWA_PACKAGE_NAME?.trim();
  const prints = [...new Set((env.TWA_SHA256_FINGERPRINTS ?? '')
    .split(/[,\s]+/)
    .map((s) => s.trim().toUpperCase())
    .filter((s) => FINGERPRINT.test(s)))];
  if (!pkg || !/^[a-zA-Z][\w]*(\.[a-zA-Z][\w]*)+$/.test(pkg) || !prints.length) return [];
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: prints },
    },
  ];
}

export function GET(): Response {
  return new Response(JSON.stringify(assetLinks()), {
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300' },
  });
}
