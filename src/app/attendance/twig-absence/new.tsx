import { Redirect } from "expo-router";

// The form is a pop-up on Attendance now: open it there.
export default function NewTwigAbsenceRedirect() {
  return <Redirect href="/attendance?absences=new" />;
}
