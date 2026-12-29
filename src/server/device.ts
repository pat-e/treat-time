/**
 * Names a device for the household admin page. Shared with the client, because iPads introduce
 * themselves as Macs and only the browser itself can tell them apart (by their touch points).
 */
export function describeDevice(userAgent: string, touchPoints = 0, installed = false): string {
  const has = (pattern: RegExp): boolean => pattern.test(userAgent);
  const ipad = has(/iPad/) || (has(/Macintosh/) && touchPoints > 1);
  const system = ipad
    ? 'iPad'
    : has(/iPhone/)
      ? 'iPhone'
      : has(/Android/)
        ? 'Android'
        : has(/Macintosh/)
          ? 'Mac'
          : has(/Windows/)
            ? 'Windows'
            : has(/CrOS/)
              ? 'Chromebook'
              : has(/Linux/)
                ? 'Linux'
                : 'Unknown device';
  // The order matters: Edge and Chrome also claim to be Safari.
  const browser = installed
    ? 'app'
    : has(/Edg(e|A|iOS)?\//)
      ? 'Edge'
      : has(/Firefox\/|FxiOS\//)
        ? 'Firefox'
        : has(/Chrome\/|CriOS\//)
          ? 'Chrome'
          : has(/Safari\//)
            ? 'Safari'
            : '';
  return browser ? `${system} · ${browser}` : system;
}
