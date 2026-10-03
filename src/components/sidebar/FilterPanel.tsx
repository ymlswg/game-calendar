import { CalendarEventCategory } from "../../domain/event/event.types";
import { eventCategoryMeta } from "../../utils/color";

interface FilterPanelProps {
  filters: Record<CalendarEventCategory, boolean>;
  onToggleFilter(category: CalendarEventCategory): void;
}

const categories: CalendarEventCategory[] = ["work", "game"];

export function FilterPanel({ filters, onToggleFilter }: FilterPanelProps) {
  return (
    <section className="sidebar-section filter-panel">
      <div className="legend-label">显示</div>
      <div className="filter-list">
        {categories.map((category) => (
          <button
            key={category}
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
