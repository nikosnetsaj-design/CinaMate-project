import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import bridgeSource from "../../ponte/worker.js?raw";
import { useLibrary } from "../store/useLibrary";
import { useSettings } from "../store/useSettings";
import { BRIDGE_DEPLOY_URL, bridgeCode, makeReaderSecret, readerTemplateFor } from "../lib/pageReader";
import { t } from "../lib/i18n";
import { ExternalIcon, LinkIcon } from "./icons";

/**
 * Come farsi un lettore di pagine: si installa su Cloudflare con un pulsante, e
 * qui torna l'indirizzo che Cloudflare dà in cambio.
 *
 * Sta qui dentro e non solo in `docs/` perché il momento in cui serve è *questo*:
 * una casella vuota davanti, o un server che non si lascia chiamare. Mandare a
 * leggere un file su GitHub da un telefono, mentre stai cercando di far partire
 * un film, è il modo migliore per non farlo fare a nessuno. Per lo stesso motivo
 * il codice da incollare è la seconda scelta: in un editor, da un telefono, non
 * si incolla.
 *
 * Il programma è uno solo, `ponte/worker.js`: legge le pagine per «Estrai il
 * flusso» e porta elenchi e video per Xtream.
 */
export default function PageReaderRecipe({ done }: { /** Cosa fare adesso, quando l'indirizzo è a posto. */ done: string }) {
  const secret = useSettings((s) => s.readerSecret);
  const setReaderSecret = useSettings((s) => s.setReaderSecret);
  const setPageReader = useSettings((s) => s.setPageReader);
  const pushToast = useLibrary((s) => s.pushToast);
  const [byHand, setByHand] = useState(false);
  const [workerAddress, setWorkerAddress] = useState("");
  const template = readerTemplateFor(workerAddress, secret);
  const code = bridgeCode(bridgeSource, secret);

  // La parola segreta si genera alla prima apertura della ricetta e poi resta:
  // deve essere la stessa su Cloudflare e nell'indirizzo scritto qui, o il
  // lettore risponde «no» a tutto.
  useEffect(() => {
    if (!useSettings.getState().readerSecret) setReaderSecret(makeReaderSecret());
  }, [setReaderSecret]);

  async function copy(text: string, message: string) {
    try {
      await navigator.clipboard.writeText(text);
      pushToast("success", message);
    } catch {
      pushToast("error", t("PageReaderRecipe.copia_a_mano"));
    }
  }

  /** Dall'indirizzo che dà Cloudflare al modello completo, senza scriverlo. */
  function applyWorkerAddress(raw: string) {
    setWorkerAddress(raw);
    const complete = readerTemplateFor(raw, secret);
    if (complete) setPageReader(complete);
  }

  return (
    <ol className="flex flex-col gap-5 text-sm text-text-muted">
      <Step title={t("PageReaderRecipe.la_parola")} text={t("PageReaderRecipe.la_parola_testo")}>
        <p className="select-all break-all font-mono text-text">{secret}</p>
        <button
          type="button"
          onClick={() => void copy(secret, t("PageReaderRecipe.parola_copiata"))}
          className="btn btn-primary btn-sm"
        >
          <LinkIcon size={16} />
          {t("PageReaderRecipe.copia_la_parola")}
        </button>
      </Step>

      <Step title={t("PageReaderRecipe.su_cloudflare")} text={t("PageReaderRecipe.su_cloudflare_testo")}>
        <div className="flex flex-wrap gap-2">
          <a href={BRIDGE_DEPLOY_URL} target="_blank" rel="noreferrer" className="btn btn-primary btn-sm">
            <ExternalIcon size={16} />
            {t("PageReaderRecipe.apri_cloudflare")}
          </a>
          <button type="button" aria-expanded={byHand} onClick={() => setByHand((v) => !v)} className="btn btn-plain btn-sm">
            {t("PageReaderRecipe.a_mano")}
          </button>
        </div>
        {byHand && (
          <>
            <p>{t("PageReaderRecipe.a_mano_testo")}</p>
            <pre className="max-h-52 w-full overflow-auto rounded-sm bg-surface p-3 font-mono text-xs leading-relaxed">{code}</pre>
            <button
              type="button"
              onClick={() => void copy(code, t("PageReaderRecipe.codice_copiato"))}
              className="btn btn-primary btn-sm"
            >
              <LinkIcon size={16} />
              {t("PageReaderRecipe.copia_il_codice")}
            </button>
          </>
        )}
      </Step>

      <Step title={t("PageReaderRecipe.l_indirizzo")} text={t("PageReaderRecipe.l_indirizzo_testo")}>
        <input
          value={workerAddress}
          onChange={(e) => applyWorkerAddress(e.target.value)}
          inputMode="url"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label={t("PageReaderRecipe.indirizzo_di_cloudflare")}
          placeholder={t("PageReaderRecipe.indirizzo_esempio")}
          className="field w-full font-mono"
        />
        {workerAddress.trim() && <p role="status">{template ? done : t("PageReaderRecipe.indirizzo_non_si_capisce")}</p>}
      </Step>
    </ol>
  );
}

function Step({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <li className="flex flex-col items-start gap-2">
      <p className="font-medium text-text">{title}</p>
      <p>{text}</p>
      {children}
    </li>
  );
}
