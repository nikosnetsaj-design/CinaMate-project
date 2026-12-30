import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useXtream, type XtreamPick } from "../../store/useXtream";
import { parentalRules, useParental } from "../../store/useParental";
import { usePlayerSources } from "../../store/usePlayerSources";
import { useSettingsSheet } from "../../store/useSettingsSheet";
import { episodeLabel, sameEpisode, type EpisodeRef } from "../../lib/episodes";
import { chosenPosition } from "../../lib/linkHost";
import { XtreamError, type XtreamAccount, type XtreamFailure, type XtreamMovie, type XtreamSeries } from "../../lib/xtream";
import { loadMovies, loadSeries, type Snapshot } from "../../lib/xtreamCatalog";
import { searchList } from "../../lib/xtreamMatch";
import { xtreamFailureText } from "../../lib/xtreamText";
import { toPick, type XtreamOutcome } from "../findOnXtream";
import type { Item } from "../../types";
import { EpisodeFields } from "./EpisodeFields";
import { t } from "../../lib/i18n";

/**
 * Il pannello «Xtream» del player: quale voce del tuo elenco è questo titolo, e
 * come correggerlo.
 *
 * Sta fra gli attrezzi quando il video va, e al posto del video quando non c'è
 * niente da far partire: la domanda è la stessa, cambia quanto è urgente.
 */
export function XtreamPanel({
  item,
  account,
  outcome,
  busy,
  position,
  onSearch,
  onOpenElsewhere,
}: {
  item: Item;
  account: XtreamAccount;
  /** Assente mentre si cerca, e quando il titolo ha un indirizzo suo. */
  outcome: XtreamOutcome | undefined;
  busy: boolean;
  /** La puntata cercata. Assente per un film. */
  position: EpisodeRef | null;
  /** Rifà la ricerca; con `fresh` riscarica prima l'elenco. */
  onSearch: (fresh: boolean) => void;
  onOpenElsewhere?: () => void;
}) {
  const openSettings = useSettingsSheet((s) => s.open);
  const setPick = useXtream((s) => s.setPick);
  const picked = useXtream((s) => Boolean(s.picks[item.id]));
  const source = usePlayerSources((s) => s.sources[item.id]);
  // Il server non dice per che età è una voce: con il controllo genitori acceso,
  // quello che la libreria non ha già classificato non si propone.
  const rules = parentalRules(useParental());
  const knownOnly = rules.enabled && !rules.allowUnrated;

  function choose(entry: XtreamPick | null) {
    setPick(item.id, entry);
    onSearch(false);
  }

  // La puntata scritta qui sotto, quando non è quella già cercata.
  const written = position && chosenPosition(item, source);
  const other = position && written && !sameEpisode(position, written) ? written : null;

  return (
    <div className="pv-panel">
      <div className="pv-panel-header">
        <h3>Xtream</h3>
        <button type="button" className="pv-btn-secondary" onClick={() => openSettings("xtream")}>
          {t("player_LinkHostPanel.gestisci_in_impostazioni")}
        </button>
      </div>

      {busy ? (
        <p role="status">{t("player_XtreamPanel.cerco")}</p>
      ) : outcome ? (
        <Answer
          item={item}
          outcome={knownOnly && outcome.kind === "forse" ? { kind: "non-trovato" } : outcome}
          position={position}
          onChoose={choose}
          onRetry={() => onSearch(false)}
        />
      ) : (
        <p className="pv-dim">{t("player_XtreamPanel.ha_gia_un_indirizzo")}</p>
      )}

      {position && (
        <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
          <EpisodeFields item={item} />
          {other && (
            <button type="button" onClick={() => onSearch(false)}>
              {t("player_XtreamPanel.cerca_la_puntata", { v0: episodeLabel(other) })}
            </button>
          )}
        </div>
      )}

      {knownOnly ? (
        <p className="pv-dim">{t("player_XtreamPanel.controllo_genitori")}</p>
      ) : (
        <ManualSearch account={account} kind={position ? "serie" : "film"} hideAdult={rules.enabled} onChoose={choose} />
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {picked && (
          <button type="button" className="pv-btn-secondary" onClick={() => choose(null)}>
            {t("player_XtreamPanel.torna_alla_ricerca")}
          </button>
        )}
        {/* Un elenco letto da un file non si può richiedere: si cambia nelle impostazioni. */}
        {account.via !== "file" && (
          <button type="button" className="pv-btn-secondary" disabled={busy} onClick={() => onSearch(true)}>
            {t("player_XtreamPanel.aggiorna_l_elenco")}
          </button>
        )}
        {onOpenElsewhere && (
          <button type="button" className="pv-btn-secondary" onClick={onOpenElsewhere}>
            {t("player_Overlays.apri_in_un_altra_app")}
          </button>
        )}
      </div>
    </div>
  );
}

function Answer({
  item,
  outcome,
  position,
  onChoose,
  onRetry,
}: {
  item: Item;
  outcome: XtreamOutcome;
  position: EpisodeRef | null;
  onChoose: (entry: XtreamPick) => void;
  onRetry: () => void;
}) {
  const expiresAt = useXtream((s) => s.profile?.expiresAt ?? null);
  switch (outcome.kind) {
    case "trovato":
      return (
        <>
          <div className="pv-choice pv-choice--current">
            <Entry entry={outcome.entry} />
            <span className="pv-badge pv-badge-active">{t("player_XtreamPanel.in_uso")}</span>
          </div>
          {!outcome.certain && <p role="status">{t("player_XtreamPanel.controlla_che_sia")}</p>}
          {outcome.others.length > 0 && (
            <>
              <p className="pv-dim">{t("player_XtreamPanel.altre_versioni")}</p>
              <Choices entries={outcome.others} onChoose={onChoose} />
            </>
          )}
        </>
      );
    case "forse":
      return (
        <>
          <p role="status">{t("player_XtreamPanel.e_una_di_queste", { v0: item.title })}</p>
          <Choices entries={outcome.entries} onChoose={onChoose} />
        </>
      );
    case "episodio-mancante":
      return (
        <>
          <p role="status">
            {t("player_XtreamPanel.la_puntata_manca", { v0: outcome.entry.name, v1: position ? episodeLabel(position) : "" })}
          </p>
          {outcome.others.length > 0 && (
            <>
              <p className="pv-dim">{t("player_XtreamPanel.altre_versioni")}</p>
              <Choices entries={outcome.others} onChoose={onChoose} />
            </>
          )}
        </>
      );
    case "non-trovato":
      return <p role="status">{t("player_XtreamPanel.non_e_nel_tuo_elenco", { v0: item.title })}</p>;
    case "errore": {
      const { title, hint } = xtreamFailureText(outcome.failure, expiresAt);
      return (
        <div role="alert" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 10 }}>
          <p>{title}</p>
          <p className="pv-dim">{hint}</p>
          <button type="button" onClick={onRetry}>
            {t("player_XtreamPanel.riprova")}
          </button>
        </div>
      );
    }
  }
}

function Choices({ entries, onChoose }: { entries: XtreamPick[]; onChoose: (entry: XtreamPick) => void }) {
  return (
    <ul className="pv-choices">
      {entries.map((entry) => (
        <li key={entry.id}>
          <button type="button" className="pv-choice" onClick={() => onChoose(entry)}>
            <Entry entry={entry} />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Entry({ entry }: { entry: XtreamPick }) {
  const details = [entry.group, entry.ext].filter(Boolean).join(" · ");
  return (
    <span className="pv-choice-text">
      <span>{entry.name}</span>
      {details && <span className="pv-dim">{details}</span>}
    </span>
  );
}

/** Oltre, serve una parola in più, non una lista più lunga. */
const SHOWN = 12;

/** Quando il fornitore lo chiama in un altro modo, il nome lo sa solo chi guarda. */
function ManualSearch({
  account,
  kind,
  hideAdult,
  onChoose,
}: {
  account: XtreamAccount;
  kind: XtreamPick["kind"];
  hideAdult: boolean;
  onChoose: (entry: XtreamPick) => void;
}) {
  const [query, setQuery] = useState("");
  const [list, setList] = useState<(XtreamMovie | XtreamSeries)[] | null>(null);
  const [failure, setFailure] = useState<XtreamFailure | null>(null);
  const wanted = useDeferredValue(query.trim());
  const searching = wanted !== "";

  // L'elenco si carica alla prima lettera: chi non cerca a mano non lo aspetta.
  useEffect(() => {
    if (!searching || list) return;
    let cancelled = false;
    setFailure(null);
    const loading: Promise<Snapshot<(XtreamMovie | XtreamSeries)[]>> = kind === "film" ? loadMovies(account) : loadSeries(account);
    loading
      .then(({ data }) => {
        if (!cancelled) setList(data);
      })
      .catch((error: unknown) => {
        if (!cancelled) setFailure(error instanceof XtreamError ? error.failure : "non-raggiungibile");
      });
    return () => {
      cancelled = true;
    };
  }, [searching, list, kind, account]);

  const found = useMemo(() => {
    if (!list || !searching) return [];
    return searchList(wanted, hideAdult ? list.filter((e) => !e.adult) : list, SHOWN + 1);
  }, [list, searching, wanted, hideAdult]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <label className="pv-field" style={{ padding: 0 }}>
        <span>{t("player_XtreamPanel.cerca_nel_tuo_elenco")}</span>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("player_XtreamPanel.scrivi_un_titolo")}
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      {failure && <p role="alert">{xtreamFailureText(failure).title}</p>}
      {searching && !list && !failure && <p className="pv-dim" role="status">{t("player_XtreamPanel.carico_l_elenco")}</p>}
      {searching && list && !found.length && (
        <p className="pv-dim" role="status">{t("player_XtreamPanel.nessun_risultato", { v0: wanted })}</p>
      )}
      {found.length > 0 && (
        <Choices
          entries={found.slice(0, SHOWN).map((entry) => toPick(entry, kind))}
          onChoose={(entry) => {
            setQuery("");
            onChoose(entry);
          }}
        />
      )}
      {found.length > SHOWN && <p className="pv-dim">{t("player_XtreamPanel.mostro_i_primi", { v0: SHOWN })}</p>}
    </div>
  );
}
