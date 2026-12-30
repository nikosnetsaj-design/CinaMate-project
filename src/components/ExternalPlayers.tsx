import type { ReactNode } from "react";
import { useLibrary } from "../store/useLibrary";
import {
  deviceKind,
  externalPlayers,
  isSafari,
  opensInBrowser,
  playlistName,
  playlistText,
  type ExternalPlayer,
} from "../lib/externalPlayer";
import { downloadFile } from "../lib/format";
import { DownloadIcon, ExternalIcon, LinkIcon, PlayIcon } from "./icons";
import { t } from "../lib/i18n";

const LABELS: Record<ExternalPlayer["id"], string> = {
  vlc: t("ExternalPlayers.apri_in_vlc"),
  infuse: t("ExternalPlayers.apri_in_infuse"),
  scegli: t("ExternalPlayers.scegli_l_app"),
};

/**
 * I modi di aprire un video fuori da CineMate, quelli che valgono su questo
 * dispositivo. Sono collegamenti e non pulsanti: un'app si apre solo da un
 * tocco vero, e un collegamento è il tocco che ogni browser accetta.
 */
export function ExternalPlayers({ url, tabUrl, title }: { url: string; tabUrl?: string; title: string }) {
  const pushToast = useLibrary((s) => s.pushToast);
  const device = deviceKind();
  const apps = externalPlayers(url, title, device);
  const tab = tabUrl && opensInBrowser(tabUrl, device) ? tabUrl : null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      pushToast("success", t("ExternalPlayers.indirizzo_copiato"));
    } catch {
      pushToast("error", t("ExternalPlayers.il_browser_non_ha"));
    }
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap justify-center gap-2">
        {tab && (
          <a href={tab} target="_blank" rel="noreferrer" className="btn btn-primary btn-sm">
            <PlayIcon size={16} />
            {isSafari() ? t("ExternalPlayers.guarda_in_safari") : t("ExternalPlayers.guarda_nel_browser")}
          </a>
        )}
        {apps.map((app, i) => (
          <a key={app.id} href={app.href} className={`btn btn-sm ${i === 0 && !tab ? "btn-primary" : "btn-secondary"}`}>
            <ExternalIcon size={16} />
            {LABELS[app.id]}
          </a>
        ))}
        {/* Su iPhone un file .m3u non si apre da nessuna parte: lì bastano le app. */}
        {device !== "ios" && (
          <button
            type="button"
            onClick={() => downloadFile(new Blob([playlistText(url, title)], { type: "audio/x-mpegurl" }), playlistName(title))}
            className={`btn btn-sm ${apps.length || tab ? "btn-secondary" : "btn-primary"}`}
          >
            <DownloadIcon size={16} />
            {t("ExternalPlayers.scarica_il_file")}
          </button>
        )}
        <button type="button" onClick={() => void copy()} className="btn btn-secondary btn-sm">
          <LinkIcon size={16} />
          {t("ExternalPlayers.copia_l_indirizzo")}
        </button>
      </div>
      <p className="max-w-prose text-center text-xs text-text-muted">{t("ExternalPlayers.contiene_utente_e_password")}</p>
    </div>
  );
}

/** Il posto del video, quando il video parte altrove. */
export function ExternalStage({
  url,
  tabUrl,
  title,
  text,
  children,
}: {
  /** Vuoto finché l'indirizzo si sta cercando: allora c'è solo la spiegazione. */
  url: string;
  /**
   * Lo stesso video per una scheda del browser. Solo quando dentro la pagina non
   * può partire: se può, la scheda non aggiunge niente.
   */
  tabUrl?: string;
  title: string;
  /** Perché non è qui, o che cosa si sta aspettando. */
  text: string;
  /** Cos'altro si può fare da qui: riprodurlo nella pagina, segnarlo come visto. */
  children?: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="flex min-h-56 w-full flex-col items-center justify-center gap-5 rounded-lg bg-surface px-5 py-8 shadow-[var(--shadow-sm)] sm:aspect-video"
    >
      <div className="flex flex-col items-center gap-1.5 text-center">
        <h2 className="t-title text-text">{title}</h2>
        <p role="status" className="max-w-prose whitespace-pre-line text-sm text-text-muted">
          {text}
        </p>
      </div>
      {url && <ExternalPlayers url={url} tabUrl={tabUrl} title={title} />}
      {children && <div className="flex flex-wrap justify-center gap-2">{children}</div>}
    </section>
  );
}
