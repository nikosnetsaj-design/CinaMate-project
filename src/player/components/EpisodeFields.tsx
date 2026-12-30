import { usePlayerSources } from "../../store/usePlayerSources";
import { chosenPosition, defaultPosition } from "../../lib/linkHost";
import type { Item } from "../../types";
import { t } from "../../lib/i18n";

/**
 * Quale puntata cercare, corretta a mano.
 *
 * Il registro propone la prossima da vedere, ma chi guarda una serie anche
 * altrove è più avanti di quello che la libreria sa. Quello che si scrive qui
 * resta nella scheda del titolo e vince sul registro.
 */
export function EpisodeFields({ item }: { item: Item }) {
  const source = usePlayerSources((s) => s.sources[item.id]);
  const patch = usePlayerSources((s) => s.patch);
  const position = chosenPosition(item, source);
  const fallback = defaultPosition(item);
  const overridden = source?.searchSeason !== undefined || source?.searchEpisode !== undefined;

  return (
    <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
      <label className="pv-field" style={{ padding: 0, maxWidth: 110 }}>
        <span>{t("player_LinkHostPanel.stagione")}</span>
        <input
          type="number"
          min={1}
          value={position.season}
          onChange={(e) => patch(item.id, { searchSeason: Math.max(1, Number(e.target.value) || 1) })}
        />
      </label>
      <label className="pv-field" style={{ padding: 0, maxWidth: 110 }}>
        <span>{t("player_LinkHostPanel.episodio")}</span>
        <input
          type="number"
          min={1}
          value={position.episode}
          onChange={(e) => patch(item.id, { searchEpisode: Math.max(1, Number(e.target.value) || 1) })}
        />
      </label>
      {overridden && (
        <button
          type="button"
          className="pv-btn-tiny"
          onClick={() => patch(item.id, { searchSeason: undefined, searchEpisode: undefined })}
        >
          {t("player_LinkHostPanel.torna_a_s")}{String(fallback.season).padStart(2, "0")}E
          {String(fallback.episode).padStart(2, "0")}
        </button>
      )}
    </div>
  );
}
