import { Suspense, lazy, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useSearchParams } from "react-router-dom";
import { useLibrary } from "../store/useLibrary";
import { parentalRules, useParental } from "../store/useParental";
import { useSettingsSheet } from "../store/useSettingsSheet";
import { useXtream } from "../store/useXtream";
import {
  XtreamError,
  addressHere,
  canPlayHere,
  channelUrl,
  fetchGuide,
  pageCanUse,
  serverLabel,
  type XtreamAccount,
  type XtreamChannel,
  type XtreamProgramme,
} from "../lib/xtream";
import { STALE_AFTER_MS, loadChannels, type ChannelList } from "../lib/xtreamCatalog";
import { searchList } from "../lib/xtreamMatch";
import { xtreamFailureText } from "../lib/xtreamText";
import { plural, scrollBehavior } from "../lib/format";
import { useVisibleInterval } from "../lib/useVisibleInterval";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { ExternalStage } from "../components/ExternalPlayers";
import { SearchBar } from "../components/SearchBar";
import { ChannelsIcon, GearIcon, RefreshIcon, StarIcon } from "../components/icons";
import type { MediaContent } from "../player/types";
import "../player/styles/player.css";
import { intlLocale, t } from "../lib/i18n";

// Il lettore pesa più di tutta la pagina: arriva al primo canale aperto, non a
// chi è qui per scorrere l'elenco o guarda in un'altra app.
const VideoPlayer = lazy(() => import("../player/components/VideoPlayer"));

/**
 * I canali dell'abbonamento Xtream collegato nelle Impostazioni.
 *
 * L'elenco è quello del server, con le sue categorie e il suo ordine: CineMate
 * non ne aggiunge, non ne suggerisce e non ne tiene uno suo.
 */
export function Channels() {
  const account = useXtream((s) => s.account);
  const rules = parentalRules(useParental());
  const openSettings = useSettingsSheet((s) => s.open);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 px-[var(--gutter)] py-6 sm:py-10">
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="t-display text-text">{t("nav.channels")}</h1>
          {account && <p className="mt-1 truncate font-mono text-sm text-text-muted">{serverLabel(account.server)}</p>}
        </div>
        {account && (
          <button
            type="button"
            onClick={() => openSettings("xtream")}
            aria-label={t("Channels.impostazioni_xtream")}
            title={t("Channels.impostazioni_xtream")}
            className="icon-btn"
          >
            <GearIcon size={18} />
          </button>
        )}
      </header>

      {!account ? (
        <EmptyState
          icon={<ChannelsIcon size={24} />}
          title={t("Channels.nessun_account")}
          description={t("Channels.collega_il_tuo_abbonamento")}
          action={
            <button type="button" onClick={() => openSettings("xtream")} className="btn btn-primary">
              {t("Player.collega_xtream")}
            </button>
          }
        />
      ) : rules.enabled && !rules.allowUnrated ? (
        // Un canale non ha una classificazione: vale la regola che chi ha
        // acceso il controllo ha scelto per tutto quello che non ce l'ha.
        <EmptyState
          icon={<ChannelsIcon size={24} />}
          title={t("Channels.canali_nascosti")}
          description={t("Channels.il_controllo_genitori")}
          action={
            <button type="button" onClick={() => openSettings("genitori")} className="btn btn-secondary">
              {t("Channels.apri_il_controllo")}
            </button>
          }
        />
      ) : (
        <Guide key={account.id} account={account} hideAdult={rules.enabled} />
      )}
    </div>
  );
}

function Guide({ account, hideAdult }: { account: XtreamAccount; hideAdult: boolean }) {
  const favourites = useXtream((s) => s.favourites);
  const pushToast = useLibrary((s) => s.pushToast);
  const openSettings = useSettingsSheet((s) => s.open);
  const fromFile = account.via === "file";
  const [params, setParams] = useSearchParams();
  const [list, setList] = useState<ChannelList | null>(null);
  const [failure, setFailure] = useState<XtreamError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [onlyFavourites, setOnlyFavourites] = useState(false);

  // La copia salvata si mostra subito, anche se è di ieri: intanto si chiede
  // quella nuova, e l'elenco si aggiorna da solo quando arriva.
  useEffect(() => {
    let cancelled = false;
    setFailure(null);
    async function load() {
      const saved = await loadChannels(account, Infinity);
      if (cancelled) return;
      setList(saved.data);
      if (Date.now() - saved.at < STALE_AFTER_MS) return;
      const recent = await loadChannels(account);
      if (!cancelled) setList(recent.data);
    }
    load().catch((error: unknown) => {
      if (!cancelled) setFailure(error instanceof XtreamError ? error : new XtreamError("non-raggiungibile"));
    });
    return () => {
      cancelled = true;
    };
  }, [account, attempt]);

  async function refresh() {
    const asked = Date.now();
    setRefreshing(true);
    // Senza risposta torna l'elenco di prima, e chi ha premuto lo deve sapere.
    const answer = await loadChannels(account, 0).catch(() => null);
    const updated = answer !== null && answer.at >= asked;
    if (updated) setList(answer.data);
    pushToast(updated ? "success" : "error", updated ? t("Channels.elenco_aggiornato") : t("Channels.elenco_non_aggiornato"));
    setRefreshing(false);
  }

  const channels = useMemo(() => {
    const all = list?.channels ?? [];
    return hideAdult ? all.filter((c) => !c.adult) : all;
  }, [list, hideAdult]);
  const categories = useMemo(() => {
    const used = new Set(channels.flatMap((c) => c.categories));
    return (list?.categories ?? []).filter((c) => used.has(c.id));
  }, [list, channels]);

  const wanted = useDeferredValue(query.trim());
  const favouriteIds = useMemo(() => new Set(favourites), [favourites]);
  const shown = useMemo(() => {
    const rows = channels.filter(
      (c) => (!onlyFavourites || favouriteIds.has(c.id)) && (!category || c.categories.includes(category)),
    );
    return wanted ? searchList(wanted, rows) : rows;
  }, [channels, onlyFavourites, favouriteIds, category, wanted]);

  // Il canale aperto sta nell'indirizzo: «indietro» lo chiude, come ci si aspetta.
  const openId = params.get("canale");
  const open = channels.find((c) => c.id === openId) ?? null;

  function play(channel: XtreamChannel) {
    setParams({ canale: channel.id }, { replace: open !== null });
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  }

  if (failure && !list) {
    const { title, hint } = xtreamFailureText(failure.failure, failure.expiresAt);
    if (failure.failure !== "elenco-mancante") {
      return <ErrorState title={title} description={hint} onRetry={() => setAttempt((n) => n + 1)} />;
    }
    // Riprovare non lo fa tornare: va scelto di nuovo il file.
    return (
      <EmptyState
        icon={<ChannelsIcon size={24} />}
        title={title}
        description={hint}
        action={
          <button type="button" onClick={() => openSettings("xtream")} className="btn btn-primary">
            {t("Channels.apri_le_impostazioni")}
          </button>
        }
      />
    );
  }
  if (!list) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="text-sm text-text-muted">{t("Channels.carico_i_canali")}</p>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skeleton h-14 rounded-md" aria-hidden="true" />
        ))}
      </div>
    );
  }
  if (!channels.length) {
    return (
      <EmptyState
        icon={<ChannelsIcon size={24} />}
        title={t("Channels.questo_account_non_ha")}
        description={fromFile ? t("Channels.il_file_non_ha_canali") : t("Channels.il_server_ha_risposto")}
      />
    );
  }

  return (
    <>
      {open && <Stage account={account} channel={open} onClose={() => setParams({}, { replace: true })} />}

      <section aria-label={t("Channels.elenco")} className="flex flex-col gap-4">
        <SearchBar
          value={query}
          onChange={setQuery}
          placeholder={t("Channels.cerca_un_canale")}
          label={t("Channels.cerca_un_canale")}
        />
        {/* Sul telefono la categoria va su una riga sua: i nomi sono lunghi. */}
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label={t("Channels.quali_mostrare")} className="segmented">
            <button type="button" aria-pressed={!onlyFavourites} onClick={() => setOnlyFavourites(false)}>
              {t("Channels.tutti")}
            </button>
            <button type="button" aria-pressed={onlyFavourites} onClick={() => setOnlyFavourites(true)}>
              {t("Channels.preferiti")}
            </button>
          </div>
          {categories.length > 0 && (
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label={t("Channels.categoria")}
              className="field field-sm order-last w-full sm:order-none sm:w-auto sm:min-w-0 sm:flex-1"
            >
              <option value="">{t("Channels.tutte_le_categorie")}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          {!fromFile && (
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing}
              aria-label={t("Channels.aggiorna_l_elenco")}
              title={t("Channels.aggiorna_l_elenco")}
              className="icon-btn ml-auto"
            >
              <span className={refreshing ? "animate-spin" : undefined}>
                <RefreshIcon size={18} />
              </span>
            </button>
          )}
        </div>

        <p role="status" className="text-xs text-text-muted">
          {plural(shown.length, t("Channels.canale"), t("Channels.canali"))}
        </p>

        {shown.length ? (
          // Una chiave per ogni filtro: cambiandolo si riparte dalla cima.
          <Rows
            key={`${onlyFavourites}|${category}|${wanted}`}
            channels={shown}
            categoryNames={list.categories}
            favourites={favouriteIds}
            openId={open?.id ?? null}
            onPlay={play}
          />
        ) : onlyFavourites && !wanted && !category ? (
          <EmptyState
            icon={<StarIcon size={24} />}
            title={t("Channels.nessun_preferito")}
            description={t("Channels.tocca_la_stella")}
          />
        ) : (
          <EmptyState
            icon={<ChannelsIcon size={24} />}
            title={t("Channels.nessun_canale")}
            description={t("Channels.prova_con_un_altro")}
            action={
              (category || onlyFavourites) && (
                <button
                  type="button"
                  onClick={() => {
                    setCategory("");
                    setOnlyFavourites(false);
                  }}
                  className="btn btn-secondary btn-sm"
                >
                  {t("Channels.cerca_fra_tutti")}
                </button>
              )
            }
          />
        )}
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------
// L'elenco
// ---------------------------------------------------------------------------

/** Quante righe si disegnano per volta: un abbonamento può avere diecimila canali. */
const PAGE = 100;

function Rows({
  channels,
  categoryNames,
  favourites,
  openId,
  onPlay,
}: {
  channels: XtreamChannel[];
  categoryNames: ChannelList["categories"];
  favourites: Set<string>;
  openId: string | null;
  onPlay: (channel: XtreamChannel) => void;
}) {
  const toggleFavourite = useXtream((s) => s.toggleFavourite);
  const [count, setCount] = useState(PAGE);
  const more = useRef<HTMLButtonElement>(null);
  const names = useMemo(() => new Map(categoryNames.map((c) => [c.id, c.name])), [categoryNames]);

  // Il pulsante in fondo si preme da solo quando sta per comparire.
  useEffect(() => {
    if (!more.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setCount((n) => n + PAGE);
      },
      { rootMargin: "800px" },
    );
    observer.observe(more.current);
    return () => observer.disconnect();
  }, [count, channels.length]);

  return (
    <div className="flex flex-col items-center gap-4">
      <ul className="list-group w-full" style={{ "--row-inset": "84px" } as CSSProperties}>
        {channels.slice(0, count).map((channel) => {
          const favourite = favourites.has(channel.id);
          const playing = channel.id === openId;
          return (
            <li key={channel.id}>
              <div className="list-row py-0 pl-0 pr-2">
                <button
                  type="button"
                  onClick={() => onPlay(channel)}
                  aria-current={playing ? "true" : undefined}
                  className="flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2 pl-4 text-left"
                >
                  <Logo channel={channel} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-text">{channel.name}</span>
                    <span className={`block truncate text-xs ${playing ? "text-accent-text" : "text-text-muted"}`}>
                      {playing ? t("Channels.in_onda_qui") : channel.categories.map((id) => names.get(id)).filter(Boolean).join(", ")}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  aria-pressed={favourite}
                  aria-label={t("Channels.nei_preferiti", { v0: channel.name })}
                  title={favourite ? t("Channels.togli_dai_preferiti") : t("Channels.aggiungi_ai_preferiti")}
                  onClick={() => toggleFavourite(channel.id)}
                  className={`icon-btn shrink-0 ${favourite ? "text-accent-text" : ""}`}
                >
                  <StarIcon size={18} filled={favourite} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {count < channels.length && (
        <button ref={more} type="button" onClick={() => setCount((n) => n + PAGE)} className="btn btn-secondary btn-sm">
          {t("Channels.mostra_altri")}
        </button>
      )}
    </div>
  );
}

/**
 * Il fondo è scuro anche con il tema chiaro: i loghi dei canali sono disegnati
 * per uno schermo televisivo, e molti sono bianchi.
 */
function Logo({ channel }: { channel: XtreamChannel }) {
  const [broken, setBroken] = useState(false);
  return (
    <span
      aria-hidden="true"
      className="grid h-10 w-14 shrink-0 place-items-center overflow-hidden rounded-[10px] p-1"
      style={{ background: "#262422", color: "#f3efe7" }}
    >
      {channel.logo && !broken ? (
        <img
          src={channel.logo}
          alt=""
          loading="lazy"
          decoding="async"
          // Chi ospita i loghi non deve sapere da dove si guarda.
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="max-h-8 max-w-full object-contain"
        />
      ) : (
        <span className="text-xs font-semibold">{channel.name.replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 3)}</span>
      )}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Il canale aperto
// ---------------------------------------------------------------------------

const ANY_FORMAT: string[] = [];

function Stage({ account, channel, onClose }: { account: XtreamAccount; channel: XtreamChannel; onClose: () => void }) {
  const openOutside = useXtream((s) => s.openOutside);
  const formats = useXtream((s) => s.profile?.formats ?? ANY_FORMAT);
  /** Quello che si è deciso per questo canale soltanto, contro l'impostazione. */
  const [place, setPlace] = useState<{ id: string; outside: boolean } | null>(null);

  // Un server che non dichiara i formati di solito li ha tutti e due.
  const gives = (format: string) => !formats.length || formats.includes(format);
  const secure = canPlayHere(account);
  const playsHere = secure && gives("m3u8");
  const outside = !playsHere || (place?.id === channel.id ? place.outside : openOutside);

  const content = useMemo<MediaContent>(
    () => ({
      id: `xtream-live-${channel.id}`,
      type: "movie",
      title: channel.name,
      posterUrl: channel.logo,
      backdropUrl: "",
      durationSec: 0,
      manifestUrl: addressHere(account, channelUrl(account, channel.id)),
      format: "hls",
      live: true,
      audioTracks: [],
      subtitleTracks: [],
      skipMarkers: [],
    }),
    [account, channel],
  );

  return (
    <section aria-label={channel.name} className="flex flex-col gap-4">
      {outside ? (
        <ExternalStage
          // Le altre app reggono meglio il flusso continuo, che parte prima.
          url={channelUrl(account, channel.id, gives("ts") ? "ts" : "m3u8")}
          tabUrl={gives("m3u8") && !pageCanUse(account.server) ? channelUrl(account, channel.id) : undefined}
          title={channel.name}
          text={
            !secure
              ? t("Channels.questo_server_non_ha")
              : playsHere
                ? t("Channels.aprilo_nell_app")
                : t("Channels.questo_server_da_i_canali")
          }
        >
          {playsHere && (
            <button type="button" onClick={() => setPlace({ id: channel.id, outside: false })} className="btn btn-plain btn-sm">
              {t("Player.riproduci_qui")}
            </button>
          )}
          <button type="button" onClick={onClose} className="btn btn-plain btn-sm">
            {t("Channels.chiudi")}
          </button>
        </ExternalStage>
      ) : (
        <div className="pv-app">
          <Suspense fallback={<div className="skeleton aspect-video w-full rounded-lg" aria-hidden="true" />}>
            <VideoPlayer
              content={content}
              onSelectContent={() => {}}
              onOpenElsewhere={() => setPlace({ id: channel.id, outside: true })}
              onClose={onClose}
            />
          </Suspense>
        </div>
      )}
      {account.via !== "file" && <NowAndNext key={channel.id} account={account} channel={channel} />}
    </section>
  );
}

const GUIDE_REFRESH_MS = 10 * 60 * 1000;

/** Cosa c'è adesso e cosa viene dopo, se il server lo sa. */
function NowAndNext({ account, channel }: { account: XtreamAccount; channel: XtreamChannel }) {
  const [programmes, setProgrammes] = useState<XtreamProgramme[] | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [round, setRound] = useState(0);
  useVisibleInterval(() => setNow(Date.now()), 30_000);
  useVisibleInterval(() => setRound((n) => n + 1), GUIDE_REFRESH_MS);

  useEffect(() => {
    const controller = new AbortController();
    fetchGuide(account, channel.id, controller.signal)
      .then((answer) => {
        if (!controller.signal.aborted) setProgrammes(answer);
      })
      // La guida è un contorno: il canale si guarda anche senza.
      .catch(() => {
        if (!controller.signal.aborted) setProgrammes((known) => known ?? []);
      });
    return () => controller.abort();
  }, [account, channel.id, round]);

  if (!programmes) return <div className="skeleton h-10 rounded-md" aria-hidden="true" />;
  const current = programmes.find((p) => p.start <= now && now < p.end);
  const next = programmes.find((p) => p.start >= (current?.end ?? now));
  if (!current && !next) return <p className="text-sm text-text-muted">{t("Channels.il_server_non_ha_la_guida")}</p>;

  return (
    <div className="flex flex-col gap-3">
      {current && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="min-w-0 text-base font-semibold text-text">{current.title}</h2>
            <span className="shrink-0 text-xs tabular text-text-muted">
              {clock(current.start)}–{clock(current.end)}
            </span>
          </div>
          <div aria-hidden="true" className="h-1 overflow-hidden rounded-full" style={{ background: "var(--border)" }}>
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.round(((now - current.start) / (current.end - current.start)) * 100)}%`,
                background: "var(--accent)",
              }}
            />
          </div>
          {current.description && <p className="line-clamp-2 text-sm text-text-muted">{current.description}</p>}
        </div>
      )}
      {next && (
        <p className="text-sm text-text-muted">{t("Channels.dopo_alle", { v0: clock(next.start), v1: next.title })}</p>
      )}
    </div>
  );
}

function clock(at: number): string {
  return new Intl.DateTimeFormat(intlLocale(), { hour: "2-digit", minute: "2-digit" }).format(at);
}
