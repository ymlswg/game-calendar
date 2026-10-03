import { dateKey, isSameDay } from "../../utils/date";

interface CalendarCellProps {
  date: Date;
  today: Date;
  selectedDate: Date;
  onSelect(date: Date): void;
}

export function CalendarCell({
  date,
  today,
  selectedDate,
  onSelect
}: CalendarCellProps) {
  const isToday = isSameDay(date, today);
  const isSelected = isSameDay(date, selectedDate);

  return (
    <button
      aria-label={dateKey(date)}
      className={`calendar-cell ${isToday ? "is-today" : ""} ${
        isSelected ? "is-selected" : ""
      }`}
      onClick={() => onSelect(date)}
    >
      <span className="date-number">{date.getDate() === 1 ? `${date.getMonth() + 1}/1` : date.getDate()}</span>
    </button>
  );
}
