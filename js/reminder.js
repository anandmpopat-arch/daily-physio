// The reminder is a normal repeating calendar event. The files in reminders/ are plain .ics files, one
// for each quarter of an hour, because the iPhone only offers "Add to Calendar" for a file that comes
// from a real web address, not for one made inside an app.
export function ics(time, url) {
  const [h, m] = time.split(':').map(Number);
  const end = h * 60 + m + 25, p = n => String(n).padStart(2, '0');
  const day = end >= 1440 ? '20261230' : '20261229';
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Daily Physio//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Daily Physio',
    'BEGIN:VEVENT', `UID:daily-physio-${p(h)}${p(m)}@daily-physio.app`, 'DTSTAMP:20261201T000000Z',
    `DTSTART:20261229T${p(h)}${p(m)}00`, `DTEND:${day}T${p(Math.floor(end / 60) % 24)}${p(end % 60)}00`,
    'RRULE:FREQ=DAILY', 'SUMMARY:Daily Physio', `DESCRIPTION:Time for today's exercises. Open Daily Physio from your Home Screen.\\n${url}`,
    `URL:${url}`, 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Time for Daily Physio', 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
export const TIMES = Array.from({ length: 96 }, (_, i) => `${String(i >> 2).padStart(2, '0')}:${String(i % 4 * 15).padStart(2, '0')}`);
export const fileFor = time => `reminders/${time.replace(':', '')}.ics`;
