import { useEffect, useRef, useState } from "react";
import type { ClipboardEvent, FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useLibrary } from "../store/useLibrary";
import { useSettingsSheet } from "../store/useSettingsSheet";
import { useXtream } from "../store/useXtream";
import { hasPageReader } from "../lib/pageReader";
import {
  XtreamError,
  canPlayHere,
  connectXtream,
  fetchProfile,
  parseXtreamAddress,
  serverLabel,
  type XtreamAccount,
} from "../lib/xtream";
import { forgetCatalog, loadCatalog } from "../lib/xtreamCatalog";
import { longDate, xtreamFailureText } from "../lib/xtreamText";
import { intlLocale, t } from "../lib/i18n";
import { InfoIcon, RefreshIcon, WarningIcon } from "./icons";

/**
 * L'account Xtream nelle Impostazioni: collegarlo, vedere se funziona,
 * decidere cosa ne fa «Riproduci», scollegarlo.
 *
 * Collegarsi porta ai canali: è la prima cosa che si vuole vedere, ed è anche
 * la prova che l'indirizzo è quello giusto.
 */
export function XtreamSettings({ onOpenReader }: { onOpenReader: () => void }) {
  const account = useXtream((s) => s.account);
  return (
    <div className="flex flex-col gap-4">
      {account ? <ConnectedAccount account={account} /> : <ConnectForm onOpenReader={onOpenReader} />}
      <Notices />
    </div>
  );
}

const LABEL = "text-sm font-medium text-text-muted";

function ConnectForm({ onOpenReader }: { onOpenReader: () => void }) {
  const connect = useXtream((s) => s.connect);
  const close = useSettingsSheet((s) => s.close);
  const pushToast = useLibrary((s) => s.pushToast);
  const navigate = useNavigate();
  const [address, setAddress] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<XtreamError | null>(null);
  const attempt = useRef<AbortController | null>(null);

  useEffect(() => () => attempt.current?.abort(), []);

  /** Il link della playlist contiene già tutto: si divide nei tre campi. */
  function spread(raw: string): boolean {
    const parsed = parseXtreamAddress(raw);
    if (!parsed?.username || !parsed.password) return false;
    setAddress(`${parsed.scheme ? `${parsed.scheme}://` : ""}${parsed.host}${parsed.port ? `:${parsed.port}` : ""}${parsed.path}`);
    setUsername(parsed.username);
    setPassword(parsed.password);
    return true;
  }

  function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    if (spread(e.clipboardData.getData("text"))) e.preventDefault();
  }

  async function tryConnect(viaReader: boolean) {
    attempt.current?.abort();
    const controller = new AbortController();
    attempt.current = controller;
    setBusy(true);
    setError(null);
    try {
      const { login, profile } = await connectXtream({ address, username, password }, { viaReader, signal: controller.signal });
      // Un id a caso: è la chiave degli elenchi salvati, e non deve dire di chi sono.
      const id = `xtream-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const account: XtreamAccount = { ...login, id, viaReader };
      connect(account, profile);
      void loadCatalog(account);
      pushToast("success", t("XtreamSettings.collegato"));
      close();
      navigate("/canali");
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(e instanceof XtreamError ? e : new XtreamError("non-raggiungibile"));
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void tryConnect(false);
  }

  const complete =
    (address.trim() !== "" && username.trim() !== "" && password !== "") || Boolean(parseXtreamAddress(address)?.password);

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <p className="text-sm text-text-muted">{t("XtreamSettings.scrivi_i_dati_che")}</p>

      <label className="flex flex-col gap-1.5" htmlFor="xtream-address">
        <span className={LABEL}>{t("XtreamSettings.indirizzo_del_server")}</span>
        <input
          id="xtream-address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          onPaste={onPaste}
          onBlur={() => spread(address)}
          inputMode="url"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="https://server.tld:8080"
          className="field font-mono"
        />
      </label>

      <label className="flex flex-col gap-1.5" htmlFor="xtream-username">
        <span className={LABEL}>{t("XtreamSettings.utente")}</span>
        <input
          id="xtream-username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="field font-mono"
        />
      </label>

      <div className="flex flex-col gap-1.5">
        <label className={LABEL} htmlFor="xtream-password">
          {t("XtreamSettings.password")}
        </label>
        <div className="flex gap-2">
          <input
            id="xtream-password"
            type={reveal ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            className="field flex-1 font-mono"
          />
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            aria-label={reveal ? t("XtreamSettings.nascondi_la_password") : t("XtreamSettings.mostra_la_password")}
            className="btn btn-secondary btn-sm"
          >
            {reveal ? t("XtreamSettings.nascondi") : t("XtreamSettings.mostra")}
          </button>
        </div>
      </div>

      <button type="submit" disabled={busy || !complete} className="btn btn-primary">
        {busy ? t("XtreamSettings.provo_a_entrare") : t("XtreamSettings.collega")}
      </button>

      {error && (
        <ConnectError error={error} busy={busy} onUseReader={() => void tryConnect(true)} onOpenReader={onOpenReader} />
      )}
    </form>
  );
}

/**
 * Perché non si entra, e la strada che resta.
 *
 * Il lettore di pagine è l'unica via per un server che il browser non può
 * leggere, ma vede passare utente e password: si propone solo quando serve, e
 * parte solo dopo che si è letto cosa comporta.
 */
function ConnectError({
  error,
  busy,
  onUseReader,
  onOpenReader,
}: {
  error: XtreamError;
  busy: boolean;
  onUseReader: () => void;
  onOpenReader: () => void;
}) {
  const { title, hint } = xtreamFailureText(error.failure, error.expiresAt);
  const readerHelps = error.failure === "solo-http" || error.failure === "non-leggibile";
  const ready = hasPageReader();
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-md bg-surface-2 p-4">
      <div>
        <p className="flex items-center gap-2 text-sm font-medium text-text">
          <span aria-hidden="true" style={{ color: "var(--warning)" }}>
            <WarningIcon size={16} />
          </span>
          {title}
        </p>
        <p className="mt-1 text-sm text-text-muted">{hint}</p>
      </div>
      {readerHelps && (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-text-muted">
            {ready ? t("XtreamSettings.puoi_passare_dal_tuo") : t("XtreamSettings.serve_un_lettore_di")}
            {error.failure === "solo-http" ? ` ${t("XtreamSettings.i_video_si_apriranno")}` : ""}
          </p>
          <button type="button" disabled={busy} onClick={ready ? onUseReader : onOpenReader} className="btn btn-primary btn-sm">
            {ready ? t("XtreamSettings.usa_il_mio_lettore") : t("XtreamSettings.come_si_prepara")}
          </button>
        </div>
      )}
    </div>
  );
}

/** Quante voci ha ogni elenco: `undefined` finché non arriva, `null` se non arriva. */
type Counts = Partial<Record<"channels" | "movies" | "series", number | null>>;

function ConnectedAccount({ account }: { account: XtreamAccount }) {
  const profile = useXtream((s) => s.profile);
  const setProfile = useXtream((s) => s.setProfile);
  const searchOnPlay = useXtream((s) => s.searchOnPlay);
  const openOutside = useXtream((s) => s.openOutside);
  const setOptions = useXtream((s) => s.setOptions);
  const disconnect = useXtream((s) => s.disconnect);
  const close = useSettingsSheet((s) => s.close);
  const pushToast = useLibrary((s) => s.pushToast);
  const navigate = useNavigate();
  const [counts, setCounts] = useState<Counts>({});
  const [failure, setFailure] = useState<XtreamError | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const mounted = useRef(true);
  const playsHere = canPlayHere(account);

  // Chiudere il foglio non ferma lo scaricamento: smette solo di raccontarlo.
  const readCounts = (fresh: boolean) =>
    loadCatalog(account, {
      fresh,
      onCount: (list, count) => mounted.current && setCounts((c) => ({ ...c, [list]: count })),
    });

  useEffect(() => {
    mounted.current = true;
    void readCounts(false);
    return () => {
      mounted.current = false;
    };
    // Si rilegge per un account diverso, non per una funzione rinata a ogni render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account]);

  async function refresh() {
    setRefreshing(true);
    setFailure(null);
    try {
      setProfile(await fetchProfile(account));
      setCounts({});
      await readCounts(true);
    } catch (e) {
      setFailure(e instanceof XtreamError ? e : new XtreamError("non-raggiungibile"));
    }
    if (mounted.current) setRefreshing(false);
  }

  function remove() {
    forgetCatalog();
    disconnect();
    pushToast("info", t("XtreamSettings.account_scollegato"));
  }

  const problem = failure && xtreamFailureText(failure.failure, failure.expiresAt);
  const numbers = [
    { label: t("XtreamSettings.canali"), value: counts.channels },
    { label: t("XtreamSettings.film"), value: counts.movies },
    { label: t("XtreamSettings.serie"), value: counts.series },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-lg bg-surface-2 p-4">
        <div>
          <p className="truncate font-mono text-base text-text">{serverLabel(account.server)}</p>
          <p className="mt-0.5 text-sm text-text-muted">
            {profile?.expiresAt ? t("XtreamSettings.scade_il", { v0: longDate(profile.expiresAt) }) : t("XtreamSettings.nessuna_scadenza")}
            {profile?.maxConnections === 1 && ` · ${t("XtreamSettings.una_visione_alla_volta")}`}
            {(profile?.maxConnections ?? 0) > 1 && ` · ${t("XtreamSettings.visioni_insieme", { v0: profile?.maxConnections ?? 0 })}`}
          </p>
        </div>
        <dl className="grid grid-cols-3 gap-2">
          {numbers.map(({ label, value }) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-xs text-text-muted">{label}</dt>
              <dd className="t-figure tabular text-text">
                {value === undefined ? "…" : value === null ? "–" : value.toLocaleString(intlLocale())}
              </dd>
            </div>
          ))}
        </dl>
        {!refreshing && numbers.some((n) => n.value === null) && (
          <p className="text-sm text-text-muted">{t("XtreamSettings.qualche_elenco_manca")}</p>
        )}
        {problem && (
          <p role="alert" className="text-sm text-text-muted">
            <span className="font-medium text-text">{problem.title}</span> {problem.hint}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              close();
              navigate("/canali");
            }}
            className="btn btn-primary btn-sm"
          >
            {t("XtreamSettings.apri_i_canali")}
          </button>
          <button type="button" onClick={() => void refresh()} disabled={refreshing} className="btn btn-plain btn-sm">
            <RefreshIcon size={16} />
            {refreshing ? t("XtreamSettings.aggiorno") : t("XtreamSettings.aggiorna_gli_elenchi")}
          </button>
        </div>
      </div>

      <div className="list-group bg-surface-2 shadow-none" style={{ "--row-inset": "16px" } as React.CSSProperties}>
        <SwitchRow
          id="xtream-search"
          title={t("XtreamSettings.riproduci_cerca_anche_qui")}
          text={t("XtreamSettings.quando_apri_un_film")}
          checked={searchOnPlay}
          onChange={(on) => setOptions({ searchOnPlay: on })}
        />
        <SwitchRow
          id="xtream-outside"
          title={t("XtreamSettings.apri_in_un_altra")}
          text={playsHere ? t("XtreamSettings.i_video_partono_in") : t("XtreamSettings.questo_server_e_http")}
          checked={openOutside || !playsHere}
          disabled={!playsHere}
          onChange={(on) => setOptions({ openOutside: on })}
        />
      </div>

      {confirming ? (
        <div role="alert" className="rounded-md bg-surface-2 p-4">
          <p className="text-sm text-text">{t("XtreamSettings.cancello_da_questo_dispositivo")}</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={remove} className="btn btn-danger-fill btn-sm">
              {t("XtreamSettings.scollega")}
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="btn btn-plain btn-sm">
              {t("XtreamSettings.annulla")}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="btn btn-danger btn-sm self-start">
          {t("XtreamSettings.scollega_l_account")}
        </button>
      )}
    </div>
  );
}

function SwitchRow({
  id,
  title,
  text,
  checked,
  disabled = false,
  onChange,
}: {
  id: string;
  title: string;
  text: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="list-row items-start">
      <div className="min-w-0 flex-1">
        <p id={id} className="text-sm font-medium text-text">
          {title}
        </p>
        <p id={`${id}-text`} className="mt-0.5 text-xs text-text-muted">
          {text}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        aria-describedby={`${id}-text`}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="switch"
      />
    </div>
  );
}

function Notices() {
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-lg bg-surface-2 p-4">
        <h4 className="mb-2 flex items-center gap-2 text-base font-semibold text-text">
          <span aria-hidden="true" className="text-text-muted">
            <InfoIcon />
          </span>
          {t("XtreamSettings.dove_stanno_i_dati")}
        </h4>
        <p className="text-sm text-text-muted">{t("XtreamSettings.utente_e_password_restano")}</p>
      </div>
      <div className="rounded-lg bg-surface-2 p-4">
        <h4 className="mb-2 flex items-center gap-2 text-base font-semibold text-text">
          <span aria-hidden="true" style={{ color: "var(--warning)" }}>
            <WarningIcon />
          </span>
          {t("XtreamSettings.attenzione")}
        </h4>
        <p className="text-sm text-text-muted">{t("XtreamSettings.cinemate_non_fornisce_canali")}</p>
      </div>
    </div>
  );
}
