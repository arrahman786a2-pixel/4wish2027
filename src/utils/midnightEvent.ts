export const MIDNIGHT_EVENT_URL = 'https://4wish2027.vercel.app';
export const TARGET_2027_LOCAL_MS = new Date(2027, 0, 1, 0, 0, 0, 0).getTime();

export interface MidnightCountdown {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  formatted: string;
  isMidnightReached: boolean;
}

export function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

export function getMidnightCountdown(): MidnightCountdown {
  const diff = TARGET_2027_LOCAL_MS - Date.now();
  if (diff <= 0) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      formatted: '00 : 00 : 00 : 00',
      isMidnightReached: true,
    };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    days,
    hours,
    minutes,
    seconds,
    formatted: `${padTwo(days)} : ${padTwo(hours)} : ${padTwo(minutes)} : ${padTwo(seconds)}`,
    isMidnightReached: false,
  };
}

export function getLocalTimeZoneName(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz ? tz.replace(/_/g, ' ') : 'Local Time';
  } catch {
    return 'Local Time';
  }
}

function formatUtcStamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = padTwo(date.getUTCMonth() + 1);
  const d = padTwo(date.getUTCDate());
  const hh = padTwo(date.getUTCHours());
  const mm = padTwo(date.getUTCMinutes());
  const ss = padTwo(date.getUTCSeconds());
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

export function buildMidnightIcsContent(): string {
  const dtStamp = formatUtcStamp(new Date());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//4wish2027//Global Midnight Launch//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    'UID:4wish2027-global-midnight-launch-20270101@4wish2027.vercel.app',
    `DTSTAMP:${dtStamp}`,
    'DTSTART:20270101T000000',
    'DTEND:20270101T003000',
    'SUMMARY:🌍 Global Midnight Launch — 4wish2027',
    'DESCRIPTION:Join players worldwide live on https://4wish2027.vercel.app to launch your 4 New Year 2027 wish bubbles!',
    `URL:${MIDNIGHT_EVENT_URL}`,
    `LOCATION:${MIDNIGHT_EVENT_URL}`,
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    'TRIGGER:-PT10M',
    'ACTION:DISPLAY',
    'DESCRIPTION:10 minutes until the 4wish2027 Global Midnight Launch! Join live at https://4wish2027.vercel.app',
    'END:VALARM',
    'BEGIN:VALARM',
    'TRIGGER:PT0S',
    'ACTION:DISPLAY',
    'DESCRIPTION:Happy New Year 2027! Launch your 4 wish bubbles live on https://4wish2027.vercel.app',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];
  return lines.join('\r\n');
}

export function downloadMidnightCalendarInvite(): void {
  const icsContent = buildMidnightIcsContent();
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = '4wish2027-Midnight-Launch.ics';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 1500);
}

const MIDNIGHT_SHARE_TEXT_ONLY =
  '🌍 Join me LIVE on Jan 1, 2027 at 00:00:00 for the 4wish2027 Global Midnight Launch! ✨ Launch 4 New Year 2027 wish bubbles into the shared sky, protect yours from popping, and beat the Black Hole 4 Challenge together:';

export const MIDNIGHT_WHATSAPP_MESSAGE = `${MIDNIGHT_SHARE_TEXT_ONLY} ${MIDNIGHT_EVENT_URL}`;

export const MIDNIGHT_WHATSAPP_URL = `https://api.whatsapp.com/send?text=${encodeURIComponent(
  MIDNIGHT_WHATSAPP_MESSAGE
)}`;

export async function shareMidnightInvite(): Promise<'native' | 'whatsapp' | 'cancelled'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: '🌍 Global Midnight Launch — Jan 1, 2027 at 00:00:00',
        text: MIDNIGHT_SHARE_TEXT_ONLY,
        url: MIDNIGHT_EVENT_URL,
      });
      return 'native';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to WhatsApp if native share is unavailable in iframe/desktop
    }
  }

  const link = document.createElement('a');
  link.href = MIDNIGHT_WHATSAPP_URL;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return 'whatsapp';
}
