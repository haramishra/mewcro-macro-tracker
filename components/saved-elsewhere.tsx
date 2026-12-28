import { shortDate } from "@/lib/dates";
import { HereLink } from "./here-link";

/** Says where a meal went when that isn't the day on screen. */
export function SavedElsewhere({ date, today }: { date: string; today: string }) {
  return (
    <>
      Saved to {shortDate(date)}.{" "}
      <HereLink className="underline" href={date === today ? "/" : `/?date=${date}`}>
        See that day
      </HereLink>
    </>
  );
}
