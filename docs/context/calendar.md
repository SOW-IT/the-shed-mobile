# Calendar

One calendar of everything SOW has on: attendance events, approved event
requests and calendar entries, mirrored to a shared Google Calendar. This
context owns calendar entries and how things are categorised; the events
themselves belong to [Attendance](./attendance.md) and
[Event Requests](./event-requests.md).

## Language

**Calendar entry**:
Something on the Calendar that doesn't take attendance, like a marketing
schedule: a name, a time and optional notes, with no campus. It runs from a
start to an end, or is a deadline. Switching one to take attendance makes it an
attendance event.
_Avoid_: event (for an entry), reminder

**Deadline**:
A calendar entry for one moment rather than a span, like applications closing.
It is due on a day, or at a time on that day, and has no end.
_Avoid_: task, due date, reminder

**Calendar category**:
How the Calendar colours and filters something, worked out and never picked:
TWIG, PPN, Weekly, Campus event or SOW event for an attendance event, and Event
or Deadline for a calendar entry.
_Avoid_: event type, calendar tag

**Shared calendar**:
The Google Calendar the app keeps in step with the Calendar, so people can
subscribe in their own calendar app. The app writes to it and never reads it
back.
