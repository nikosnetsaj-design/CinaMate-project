import type { XtreamFailure } from "./xtream";
import { intlLocale, t } from "./i18n";

/**
 * Cosa dire quando Xtream non risponde come dovrebbe.
 *
 * In un posto solo perché lo stesso motivo si può incontrare collegando
 * l'account, premendo «Riproduci» o aprendo i canali, e chi legge deve
 * ritrovare la stessa frase. Ogni motivo dice cosa è successo e cosa fare.
 */

export interface FailureText {
  title: string;
  hint: string;
}

const TEXTS: Record<XtreamFailure, FailureText> = {
  indirizzo: { title: t("xtreamText.indirizzo"), hint: t("xtreamText.indirizzo_aiuto") },
  credenziali: { title: t("xtreamText.credenziali"), hint: t("xtreamText.credenziali_aiuto") },
  scaduto: { title: t("xtreamText.scaduto"), hint: t("xtreamText.scaduto_aiuto") },
  sospeso: { title: t("xtreamText.sospeso"), hint: t("xtreamText.sospeso_aiuto") },
  rifiutato: { title: t("xtreamText.rifiutato"), hint: t("xtreamText.rifiutato_aiuto") },
  occupato: { title: t("xtreamText.occupato"), hint: t("xtreamText.occupato_aiuto") },
  "non-xtream": { title: t("xtreamText.non_xtream"), hint: t("xtreamText.non_xtream_aiuto") },
  "solo-http": { title: t("xtreamText.solo_http"), hint: t("xtreamText.solo_http_aiuto") },
  "non-leggibile": { title: t("xtreamText.non_leggibile"), hint: t("xtreamText.non_leggibile_aiuto") },
  "lettore-mancante": { title: t("xtreamText.lettore_mancante"), hint: t("xtreamText.lettore_mancante_aiuto") },
  "ponte-muto": { title: t("xtreamText.ponte_muto"), hint: t("xtreamText.ponte_muto_aiuto") },
  "ponte-chiuso": { title: t("xtreamText.ponte_chiuso"), hint: t("xtreamText.ponte_chiuso_aiuto") },
  "elenco-mancante": { title: t("xtreamText.elenco_mancante"), hint: t("xtreamText.elenco_mancante_aiuto") },
  "file-non-valido": { title: t("xtreamText.file_non_valido"), hint: t("xtreamText.file_non_valido_aiuto") },
  "file-vuoto": { title: t("xtreamText.file_vuoto"), hint: t("xtreamText.file_vuoto_aiuto") },
  "troppo-tempo": { title: t("xtreamText.troppo_tempo"), hint: t("xtreamText.troppo_tempo_aiuto") },
  "non-raggiungibile": { title: t("xtreamText.non_raggiungibile"), hint: t("xtreamText.non_raggiungibile_aiuto") },
};

export function xtreamFailureText(failure: XtreamFailure, expiresAt: number | null = null): FailureText {
  if (failure === "scaduto" && expiresAt) {
    return { title: t("xtreamText.scaduto_il", { v0: longDate(expiresAt) }), hint: TEXTS.scaduto.hint };
  }
  return TEXTS[failure];
}

export function longDate(at: number): string {
  return new Intl.DateTimeFormat(intlLocale(), { day: "numeric", month: "long", year: "numeric" }).format(at);
}
