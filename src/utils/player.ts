import { sanitizeExternalUrl } from './settings';

export function convertSrtToVtt(srtText: string): string {
  const stripped = srtText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!stripped) return 'WEBVTT\n\n';
  if (stripped.startsWith('WEBVTT')) return stripped;

  // Convert SRT timestamp commas (00:01:23,456 --> 00:01:25,789) to WebVTT dots
  const converted = stripped.replace(
    /(\d{2}:\d{2}:\d{2}),(\d{3})(\s*-->\s*\d{2}:\d{2}:\d{2}),(\d{3})/g,
    '$1.$2$3.$4'
  );

  return `WEBVTT\n\n${converted}\n`;
}

export function isHlsUrl(url: string): boolean {
  const trimmed = url.trim().toLowerCase();
  try {
    const parsed = new URL(trimmed);
    return parsed.pathname.endsWith('.m3u8');
  } catch {
    return trimmed.includes('.m3u8');
  }
}

export function validateDirectVideoUrl(raw: string): string | null {
  return sanitizeExternalUrl(raw);
}

export function formatPlayerTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}
