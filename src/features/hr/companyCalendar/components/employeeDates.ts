import type { Employee } from '../../employee/types/types';
import type { CalendarEvent } from './AddEventModal';

const pad = (n: number) => String(n).padStart(2, '0');

/** The day in `year` on which a YYYY-MM-DD date recurs (29 Feb falls on 28 Feb in other years). */
const inYear = (iso: string, year: number) => {
  const [, month, day] = iso.split('-').map(Number);
  const last = new Date(year, month, 0).getDate();
  return `${year}-${pad(month)}-${pad(Math.min(day, last))}`;
};

/** Birthdays and joining dates of current employees, as read-only events for one year. */
export const employeeDateEvents = (employees: Employee[], year: number): CalendarEvent[] =>
  employees
    .filter((e) => !['left', 'completed', 'terminated', 'resigned'].includes(e.status))
    .flatMap((e) => {
      const events: CalendarEvent[] = [];
      const dob = e.dob?.slice(0, 10);
      if (dob && year >= Number(dob.slice(0, 4))) {
        events.push({
          id: `birthday-${e.id}`,
          date: inYear(dob, year),
          type: 'birthday',
          title: `🎂 ${e.name}`,
          description: `${e.name}'s birthday. Date of birth: ${dob.split('-').reverse().join('/')}`,
        });
      }
      const joined = e.joiningDate?.slice(0, 10);
      const years = joined ? year - Number(joined.slice(0, 4)) : -1;
      if (joined && years >= 0) {
        events.push({
          id: `joining-${e.id}`,
          date: inYear(joined, year),
          type: 'joining',
          title: years === 0 ? `🎉 ${e.name} joined` : `🎉 ${e.name} (${years} yr)`,
          description: `${years === 0 ? 'Joining date' : `${years} year work anniversary`}. Joined on ${joined.split('-').reverse().join('/')}`,
        });
      }
      return events;
    });
