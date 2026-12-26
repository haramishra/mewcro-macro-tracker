import Link from "next/link";
import { shortDate } from "@/lib/dates";

/** Says where a meal went when that isn't the day on screen. */
export function SavedElsewhere({ date, today }: { date: string; today: string }) {
  return (
    <>
      Saved to {shortDate(date)}.{" "}
      <Link className="underline" href={date === today ? "/" : `/?date=${date}`}>
        See that day
      </Link>
    </>
  );
}
