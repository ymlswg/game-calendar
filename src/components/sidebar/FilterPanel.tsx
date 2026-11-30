import { CalendarEventCategory } from "../../domain/event/event.types";
import { eventCategoryMeta } from "../../utils/color";

interface FilterPanelProps {
  filters: Record<CalendarEventCategory, boolean>;
  onToggleFilter(category: CalendarEventCategory): void;
}

const categories: CalendarEventCategory[] = ["work", "game"];

export function FilterPanel({ filters, onToggleFilter }: FilterPanelProps) {
  return (
    <section className="sidebar-section filter-panel" aria-label="显示类别">
      <div className="filter-list">
        {categories.map((category) => (
          <button
            key={category}
            aria-pressed={filters[category]}
            className={`filter-toggle ${filters[category] ? "is-on" : ""} ${eventCategoryMeta[category].className}`}
            onClick={() => onToggleFilter(category)}
          >
            <span className="toggle-dot" />
            <span>{eventCategoryMeta[category].label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
