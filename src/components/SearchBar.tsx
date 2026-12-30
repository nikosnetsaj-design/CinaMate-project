import { CloseIcon, SearchIcon } from "./icons";
import { t } from "../lib/i18n";

export function SearchBar({
  value,
  onChange,
  placeholder = t("SearchBar.cerca_per_titolo_o"),
  label = t("SearchBar.cerca_nella_libreria"),
  autoFocus = false,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Il nome del campo per chi non lo vede: cosa si sta cercando. */
  label?: string;
  autoFocus?: boolean;
  id?: string;
}) {
  return (
    <div className="relative flex flex-1 items-center">
      <span className="pointer-events-none absolute left-4 text-text-faint">
        <SearchIcon size={18} />
      </span>
      <input
        id={id}
        type="search"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="field h-11 w-full rounded-full pl-11 pr-12"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={t("SearchBar.cancella_ricerca")}
          className="icon-btn icon-btn-sm absolute right-1.5"
        >
          <CloseIcon size={16} />
        </button>
      )}
    </div>
  );
}
