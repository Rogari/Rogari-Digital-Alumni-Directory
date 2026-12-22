import type { CalendarEvent } from './types'
import { plainText } from './richtext'

function stamp(iso: string) {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

function esc(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\;')
}

/** 일정 파일(.ics)을 내려받아 구글, 애플 캘린더에 넣을 수 있게 합니다. */
export function downloadIcs(e: CalendarEvent) {
  const end = e.ends_at ?? new Date(new Date(e.starts_at).getTime() + 2 * 3600_000).toISOString()
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//alumni-directory//KO', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:event-${e.id}@alumni-directory`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(e.starts_at)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(e.title)}`,
    e.location ? `LOCATION:${esc(e.location)}` : '',
    e.description ? `DESCRIPTION:${esc(plainText(e.description))}` : '',
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean)
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${e.title}.ics`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
