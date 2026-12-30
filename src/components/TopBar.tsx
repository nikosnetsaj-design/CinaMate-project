import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useLibrary } from "../store/useLibrary";
import { useAddSheet } from "../store/useAddSheet";
import { useLinkHosts } from "../store/useLinkHosts";
import { useSettingsSheet } from "../store/useSettingsSheet";
import { useSelectedItem } from "../store/useSelectedItem";
import { useTheme } from "../store/useTheme";
import { useWebViewer } from "../store/useWebViewer";
import { useXtream } from "../store/useXtream";
import { useVisibleItems } from "../lib/useVisibleItems";
import { useUpcoming } from "../lib/useUpcoming";
import { effectiveUrl, hostLabel, withProtocol } from "../lib/linkHost";
import { clearTmdbCaches } from "../lib/tmdb";
import { countdown, dayLabel } from "../lib/format";
import { BellIcon, ChannelsIcon, ChevronRightIcon, DotsIcon, GearIcon, GlobeIcon, LinkIcon, MoonIcon, PeopleIcon, PersonIcon, ServicesIcon, PlusIcon, PulseIcon, RefreshIcon, SunIcon } from "./icons";
import { statusLabel, t } from "../lib/i18n";

/**
 * I tre controlli in cima: i generi, le novità, il menu.
 *
 * Sono le tre cose che un'app di questo tipo tiene sempre a portata di pollice
 * e che qui stavano ognuna in fondo a una pagina diversa: filtrare per genere
 * voleva dire aprire Libreria e poi i filtri, sapere cosa esce voleva dire
 * andare in Scopri, e il Link Host stava tre tocchi dentro le Impostazioni.
 * Nessuna funzione nuova: le stesse, dove si cercano.
 */

/* I menu sono superfici sollevate: ombra e un filo, nessuna cornice. */
const PANEL =
  "absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-md bg-surface shadow-[var(--shadow-md),0_0_0_1px_var(--separator)]";
const ROUND = "icon-btn relative";

/**
 * Lo sfondo invisibile che chiude il menu al primo tocco fuori — e Esc, che è
 * il modo in cui un menu si chiude da tastiera in qualunque programma.
 */
function Backdrop({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  // Chi apre il menu passa una funzione nuova a ogni render: tenuta qui,
  // l'effetto sotto gira una volta per apertura e non ruba il fuoco.
  const close = useRef(onClose);
  close.current = onClose;

  /*
   * Il menu da tastiera come in qualunque programma: all'apertura il fuoco va
   * sulla prima voce, le frecce scorrono le voci (Inizio e Fine vanno agli
   * estremi), Esc chiude e il fuoco torna sul pulsante che l'aveva aperto.
   * Il menu è il fratello che segue lo sfondo, in tutti e tre i menu.
   */
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const menu = ref.current?.nextElementSibling as HTMLElement | null;
    const items = () => Array.from(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    items()[0]?.focus();

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        close.current();
        return;
      }
      const list = items();
      if (list.length === 0) return;
      const at = list.indexOf(document.activeElement as HTMLElement);
      let next = -1;
      if (e.key === "ArrowDown") next = (at + 1) % list.length;
      else if (e.key === "ArrowUp") next = (at - 1 + list.length) % list.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = list.length - 1;
      else return;
      e.preventDefault();
      list[next].focus();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  return (
    <button ref={ref} type="button" tabIndex={-1} aria-label={t("menu.close")} className="fixed inset-0 z-40 cursor-default" onClick={() => close.current()} />
  );
}

function MenuItem({
  icon,
  label,
  hint,
  danger = false,
  onClick,
}: {
  icon?: ReactNode;
  label: string;
  hint?: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-surface-hover focus-visible:bg-surface-hover"
      style={danger ? { color: "var(--danger)" } : undefined}
    >
      {icon && <span className="shrink-0 text-text-faint">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-text" style={danger ? { color: "var(--danger)" } : undefined}>
          {label}
        </span>
        {hint && <span className="block truncate text-xs text-text-faint">{hint}</span>}
      </span>
    </button>
  );
}

/** La forma delle pastiglie della riga di scorciatoie: bordo sottile, testo pieno. */
const CHIP = "chip";

/**
 * I generi che hai davvero.
 *
 * L'elenco è preso dallo scaffale e non da una tabella di TMDB: una tendina che
 * offre «Western» a chi non possiede un western è un vicolo cieco con un nome
 * elegante. Porta in Libreria col filtro già messo, che è la pagina dove poi si
 * continua a restringere.
 */
function GenreMenu() {
  const items = useVisibleItems();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState({ top: 0, left: 0 });

  /*
   * Il pannello esce dalla pagina invece di stare sotto al pulsante.
   *
   * La fila delle pastiglie scorre in orizzontale, e un contenitore che scorre
   * *ritaglia* tutto quello che esce dai suoi bordi: il menu appariva mozzato
   * — una striscia chiara sotto le pastiglie — e le voci sotto il taglio non
   * si potevano toccare. Da qui il «non funziona». Portandolo in fondo alla
   * pagina non c'è più niente che lo ritagli; la posizione la si prende dal
   * pulsante, che è l'unica cosa che il portale non sa da sé.
   */
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const box = buttonRef.current?.getBoundingClientRect();
      if (box) setAt({ top: box.bottom + 8, left: box.left });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  const genres = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const genre = item.genre?.trim();
      if (genre) counts.set(genre, (counts.get(genre) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [items]);

  if (genres.length === 0) return null;

  return (
    <div className="relative">
      <button ref={buttonRef} type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu" className={CHIP}>
        {t("TopBar.generi")}
        <span aria-hidden="true" className="text-text-faint">
          ⌄
        </span>
      </button>

      {open &&
        createPortal(
          <>
            <Backdrop onClose={() => setOpen(false)} />
            <div
              className="fixed z-50 max-h-80 w-56 overflow-y-auto rounded-md bg-surface shadow-[var(--shadow-md),0_0_0_1px_var(--separator)]"
              style={{ top: at.top, left: at.left }}
              role="menu"
            >
            {genres.map(([genre, count]) => (
              <button
                key={genre}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  navigate(`/libreria?genere=${encodeURIComponent(genre)}`);
                }}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm text-text transition-colors hover:bg-surface-hover"
              >
                <span className="truncate">{genre}</span>
                <span className="font-mono tabular text-xs text-text-faint">{count}</span>
              </button>
            ))}
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}

/** Quanti giorni in avanti guarda la campanella: oltre, è un promemoria, non una novità. */
const ALERT_HORIZON_DAYS = 45;

/**
 * La campanella: cosa esce, di ciò che segui.
 *
 * Il pallino si accende solo quando c'è davvero una data entro un mese e mezzo.
 * Una campanella sempre accesa è una campanella che si smette di guardare dopo
 * due giorni.
 */
export function AlertsBell() {
  const upcoming = useUpcoming();
  const openItem = useSelectedItem((s) => s.open);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const soon = useMemo(
    () =>
      upcoming
        .filter((entry) => {
          const days = (new Date(`${entry.date}T00:00:00`).getTime() - Date.now()) / 86_400_000;
          return days >= -1 && days <= ALERT_HORIZON_DAYS;
        })
        .slice(0, 8),
    [upcoming],
  );

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={soon.length ? t("alerts.labelCount", { n: soon.length }) : t("alerts.label")}
        className={ROUND}
      >
        <BellIcon size={17} filled={soon.length > 0} />
        {soon.length > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2"
            style={{ background: "var(--accent)", borderColor: "var(--surface)" }}
          />
        )}
      </button>

      {open && (
        <>
          <Backdrop onClose={() => setOpen(false)} />
          <div className={`${PANEL} w-72`} role="menu">
            <p className="px-3.5 pb-1.5 pt-3 text-xs font-medium text-text-faint">
              {t("alerts.soon")}
            </p>
            {soon.length === 0 ? (
              <p className="px-3.5 py-3 text-xs leading-relaxed text-text-faint">
                {t("TopBar.niente_in_uscita_nelle")}
              </p>
            ) : (
              soon.map((entry) => (
                <button
                  key={`${entry.item.id}-${entry.date}`}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    openItem(entry.item);
                  }}
                  className="flex w-full items-baseline justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-surface-hover"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-text">{entry.item.title}</span>
                    <span className="block truncate text-xs text-text-faint">
                      {entry.season != null && entry.episode != null ? t("TopBar.s_e", { v0: entry.season, v1: entry.episode }) : ""}
                      {dayLabel(entry.date)}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono tabular text-xs" style={{ color: "var(--accent-text)" }}>
                    {countdown(entry.date)}
                  </span>
                </button>
              ))
            )}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate("/scopri");
              }}
              className="flex w-full items-center justify-between border-t border-border px-3.5 py-2.5 text-left text-xs font-medium"
              style={{ color: "var(--accent-text)" }}
            >
              {t("TopBar.apri_il_calendario")}
              <ChevronRightIcon size={14} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Il menu dei tre puntini: le cose che si fanno *all'app*, non a un titolo.
 *
 * «Aggiorna contenuti» butta via quello che TMDB ha lasciato in cache — fino a
 * sei ore per una stagione, tutta la sessione per una locandina — ed è l'unica
 * risposta onesta a «è uscito ieri e qui non lo vedo». La libreria non la tocca:
 * quella è tua e non si ricarica da nessuna parte.
 */
export function QuickMenu() {
  const [open, setOpen] = useState(false);
  const openSettings = useSettingsSheet((s) => s.open);
  const openViewer = useWebViewer((s) => s.open);
  const openAddSheet = useAddSheet((s) => s.open);
  const pushToast = useLibrary((s) => s.pushToast);
  const hosts = useLinkHosts((s) => s.hosts);
  const theme = useTheme((s) => s.theme);
  const toggleTheme = useTheme((s) => s.toggle);
  const hasChannels = useXtream((s) => s.account !== null);
  const navigate = useNavigate();

  const firstHost = hosts.find((h) => h.enabled && h.url.trim());

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t("nav.more")}
        className={ROUND}
      >
        <DotsIcon size={17} />
      </button>

      {open && (
        <>
          <Backdrop onClose={() => setOpen(false)} />
          <div className={PANEL} role="menu">
            <MenuItem
              icon={<PlusIcon size={16} />}
              label={t("nav.addTitle")}
              hint={t("menu.add.hint")}
              onClick={() => {
                setOpen(false);
                openAddSheet();
              }}
            />
            <div className="border-t border-border" />
            <MenuItem
              icon={<LinkIcon size={16} />}
              label={t("menu.linkHost")}
              hint={firstHost ? hostLabel(effectiveUrl(firstHost)) : t("menu.linkHost.none")}
              onClick={() => {
                setOpen(false);
                openSettings("linkhost");
              }}
            />
            <MenuItem
              icon={<GlobeIcon size={16} />}
              label={t("menu.viewer")}
              hint={firstHost ? t("menu.viewer.hint") : t("menu.viewer.needsHost")}
              onClick={() => {
                setOpen(false);
                if (firstHost) openViewer(withProtocol(effectiveUrl(firstHost)));
                else openSettings("linkhost");
              }}
            />
            <MenuItem
              icon={<RefreshIcon size={16} />}
              label={t("menu.refresh")}
              hint={t("menu.refresh.hint")}
              onClick={() => {
                clearTmdbCaches();
                setOpen(false);
                pushToast("success", t("menu.refresh.done"));
              }}
            />

            <div className="border-t border-border">
              {hasChannels && (
                <MenuItem
                  icon={<ChannelsIcon size={16} />}
                  label={t("nav.channels")}
                  hint={t("menu.channels.hint")}
                  onClick={() => {
                    setOpen(false);
                    navigate("/canali");
                  }}
                />
              )}
              <MenuItem
                icon={<PeopleIcon size={16} />}
                label={t("nav.duo")}
                hint={t("menu.duo.hint")}
                onClick={() => {
                  setOpen(false);
                  navigate("/stasera-in-due");
                }}
              />
              <MenuItem
                icon={<ServicesIcon size={16} />}
                label={t("nav.services")}
                hint={t("menu.services.hint")}
                onClick={() => {
                  setOpen(false);
                  navigate("/abbonamenti");
                }}
              />
              <MenuItem
                icon={<PersonIcon size={16} />}
                label={t("menu.profile")}
                onClick={() => {
                  setOpen(false);
                  navigate("/tu");
                }}
              />
              <MenuItem
                icon={theme === "dark" ? <SunIcon size={16} /> : <MoonIcon size={16} />}
                label={theme === "dark" ? t("menu.themeLight") : t("menu.themeDark")}
                onClick={() => {
                  toggleTheme();
                  setOpen(false);
                }}
              />
              <MenuItem
                icon={<PulseIcon size={16} />}
                label={t("menu.diagnostics")}
                onClick={() => {
                  setOpen(false);
                  navigate("/diagnostica");
                }}
              />
              <MenuItem
                icon={<GearIcon size={16} />}
                label={t("nav.settings")}
                onClick={() => {
                  setOpen(false);
                  openSettings();
                }}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * La riga delle scorciatoie, in cima alla Home: tipo, stato, generi.
 *
 * Stava in barra, accanto al logo, e lì era la cosa sbagliata nel posto
 * sbagliato: la barra è per ciò che riguarda *l'app* — le novità, le
 * impostazioni — mentre questo è un modo di guardare la libreria, cioè
 * contenuto. Sopra la vetrina, in una fila che scorre, è dove ogni app di
 * visione lo mette e dove il pollice arriva senza attraversare lo schermo.
 *
 * Ogni pastiglia porta in Libreria con un filtro già acceso: sono i tre tagli
 * che si fanno di continuo, e da lì il pannello dei filtri fa il resto.
 */
export function BrowseChips() {
  const items = useVisibleItems();
  const navigate = useNavigate();
  if (items.length === 0) return null;

  const has = (test: (i: (typeof items)[number]) => boolean) => items.some(test);
  const shortcuts = [
    { label: t("TopBar.serie_tv"), to: "/libreria?tipo=serie", show: has((i) => i.kind === "serie" || i.kind === "anime") },
    { label: t("TopBar.film"), to: "/libreria?tipo=film", show: has((i) => i.kind === "film") },
    { label: statusLabel("Da vedere"), to: "/libreria?stato=Da+vedere", show: has((i) => i.status === "Da vedere") },
  ].filter((s) => s.show);

  return (
    <div className="shelf gap-2">
      {shortcuts.map((s) => (
        <button key={s.to} type="button" onClick={() => navigate(s.to)} className={CHIP}>
          {s.label}
        </button>
      ))}
      <GenreMenu />
    </div>
  );
}
