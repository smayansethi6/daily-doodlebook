import { streakDays, STREAK_WINDOW } from "@/lib/streaks";
import { formatNoteDate } from "@/lib/time";
import { cn } from "@/lib/utils";

/**
 * The last two weeks as a row of small squares, oldest on the left: inked for
 * a day answered, empty for a day missed, dashed for today while it is open.
 * Today, once answered, takes the red pen.
 */
export default function StreakStrip({ recent, className }: { recent: number; className?: string }) {
  const days = streakDays(recent);
  const answered = days.filter((day) => day.answered).length;

  return (
    <span
      role="img"
      aria-label={`Answered ${answered} of the last ${STREAK_WINDOW} days`}
      className={cn("inline-flex gap-1 align-middle", className)}
    >
      {days.map((day) => (
        <span
          key={day.key}
          title={`${formatNoteDate(day.key)}${day.answered ? "" : day.isToday ? " · not yet" : " · missed"}`}
          className={cn(
            "block h-2.5 w-2.5",
            day.answered
              ? day.isToday
                ? "bg-rubric"
                : "bg-ink"
              : day.isToday
                ? "border border-dashed border-ink/40"
                : "border border-ink/20"
          )}
        />
      ))}
    </span>
  );
}
