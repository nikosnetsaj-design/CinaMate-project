import { Suspense, lazy, useEffect, useRef, useState } from "react";
import type { ClipboardEvent, FormEvent, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useLibrary } from "../store/useLibrary";
import { useSettings } from "../store/useSettings";
import { useSettingsSheet } from "../store/useSettingsSheet";
import { useXtream } from "../store/useXtream";
import { deviceKind } from "../lib/externalPlayer";
import {
  XtreamError,
  canPlayHere,
  connectXtream,
  fetchProfile,
  pageCanUse,
  parseXtreamAddress,
  playlistUrl,
  serverLabel,
  type ConnectInput,
  type Connection,
  type XtreamAccount,
  type XtreamLogin,
  type XtreamVia,
} from "../lib/xtream";
import { forgetCatalog, loadCatalog, loadChannels, saveFileCatalog } from "../lib/xtreamCatalog";
import { readPlaylistFile, type PlaylistFile } from "../lib/xtreamFile";
import { longDate, xtreamFailureText } from "../lib/xtreamText";
import { intlLocale, t } from "../lib/i18n";
import { DownloadIcon, InfoIcon, LinkIcon, RefreshIcon, UploadIcon, WarningIcon } from "./icons";

const PageReaderRecipe = lazy(() => import("./PageReaderRecipe"));

/**
 * L'account Xtream nelle Impostazioni: collegarlo, vedere se funziona,
 * decidere cosa ne fa «Riproduci», scollegarlo.
 *
 * Collegarsi porta ai canali: è la prima cosa che si vuole vedere, ed è anche
 * la prova che l'indirizzo è quello giusto.
 */
export function XtreamSettings() {
  const account = useXtream((s) => s.account);
  return (
    <div className="flex flex-col gap-4">
      {account ? <ConnectedAccount key={account.id} account={account} /> : <ConnectForm />}
      <Notices />
    </div>
  );
}

/** Un id a caso: è la chiave degli elenchi salvati, e non deve dire di chi sono. */
function newAccountId(): string {
  return `xtream-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Cosa succede quando si entra: si salva, si prendono gli elenchi, si va ai canali. */
function useEnter() {
  const connect = useXtream((s) => s.connect);
  const close = useSettingsSheet((s) => s.close);
  const pushToast = useLibrary((s) => s.pushToast);
  const navigate = useNavigate();

  function openChannels() {
    close();
    navigate("/canali");
  }

  return {
    openChannels,

    withServer({ login, profile, via }: Connection, message: string) {
      const account: XtreamAccount = { ...login, id: newAccountId(), via };
      // Quelli di prima sono di un altro account, o di un file: si rifanno.
      forgetCatalog();
      connect(account, profile);
      void loadCatalog(account);
      pushToast("success", message);
      openChannels();
    },

    /** `typed` è l'indirizzo scritto a mano, quando ce n'è uno. */
    async withFile(file: PlaylistFile, typed: string) {
      const account: XtreamAccount = { ...file.login, server: serverOf(file.login, typed), id: newAccountId(), via: "file" };
      forgetCatalog();
      // Prima gli elenchi e poi l'account: da un canale si passa subito a Safari o
      // a VLC, e se questa pagina si chiude l'account da solo non serve a niente.
      const kept = await saveFileCatalog(account, file);
      connect(account, null);
      if (kept) pushToast("success", t("XtreamSettings.elenco_letto"));
      else pushToast("info", t("XtreamSettings.elenco_non_conservato"));
      if (file.live.channels.length) openChannels();
    },
  };
}

/**
 * Nel file gli indirizzi sono spesso in `http` anche quando il server ha
 * l'`https`: se è così che è stato scritto, vale quello, e i video partono qui.
 */
function serverOf(login: XtreamLogin, typed: string): string {
  const written = parseXtreamAddress(typed);
  if (written?.scheme !== "https" || written.host !== parseXtreamAddress(login.server)?.host) return login.server;
  return `https://${written.host}${written.port ? `:${written.port}` : ""}${written.path}`;
}

function asXtreamError(error: unknown): XtreamError {
  return error instanceof XtreamError ? error : new XtreamError("non-raggiungibile");
}

const LABEL = "text-sm font-medium text-text-muted";

function ConnectForm() {
  const enter = useEnter();
  const [address, setAddress] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<XtreamError | null>(null);
  /** Il server non si lascia chiamare da una pagina: restano il file e il ponte. */
  const [unreachable, setUnreachable] = useState(false);
  const attempt = useRef<AbortController | null>(null);
  const input = { address, username, password };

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

  async function tryConnect() {
    attempt.current?.abort();
    const controller = new AbortController();
    attempt.current = controller;
    setBusy(true);
    setError(null);
    setUnreachable(false);
    try {
      enter.withServer(await connectXtream(input, { viaReader: false, signal: controller.signal }), t("XtreamSettings.collegato"));
    } catch (e) {
      if (controller.signal.aborted) return;
      const reason = asXtreamError(e);
      setError(reason);
      setUnreachable(reason.failure === "solo-http" || reason.failure === "non-leggibile");
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void tryConnect();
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
          placeholder="http://server.tld:8080"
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

      {error && <ConnectError error={error} />}
      {unreachable && (
        <div className="flex flex-col gap-4 rounded-md bg-surface-2 p-4">
          <p className="text-sm text-text">{t("XtreamSettings.restano_due_strade")}</p>
          <FileWay
            link={playlistUrl(input)}
            playsHere={pageCanUse(parseXtreamAddress(address)?.scheme === "https" ? "https:" : "http:")}
            onRead={(file) => enter.withFile(file, address)}
          />
          <div className="pt-4 shadow-[inset_0_1px_0_var(--separator)]">
            <BridgeWay input={input} />
          </div>
        </div>
      )}
    </form>
  );
}

function ConnectError({ error }: { error: XtreamError }) {
  const { title, hint } = xtreamFailureText(error.failure, error.expiresAt);
  return (
    <div role="alert" className="rounded-md bg-surface-2 p-4">
      <p className="flex items-center gap-2 text-sm font-medium text-text">
        <span aria-hidden="true" style={{ color: "var(--warning)" }}>
          <WarningIcon size={16} />
        </span>
        {title}
      </p>
      <p className="mt-1 text-sm text-text-muted">{hint}</p>
    </div>
  );
}

/** Lo stesso, dentro un riquadro che c'è già. */
function Problem({ error }: { error: XtreamError }) {
  const { title, hint } = xtreamFailureText(error.failure, error.expiresAt);
  return (
    <p role="alert" className="text-sm text-text-muted">
      <span className="font-medium text-text">{title}</span> {hint}
    </p>
  );
}

function Way({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="flex flex-col items-start gap-3">
      <div>
        <h4 className="text-sm font-semibold text-text">{title}</h4>
        <p className="mt-1 text-sm text-text-muted">{text}</p>
      </div>
      {children}
    </section>
  );
}

/**
 * La strada corta: gli elenchi da un file che il browser scarica in una pagina a
 * parte, dove un server senza `https` si può aprire.
 */
function FileWay({ link, playsHere, onRead }: { link: string | null; playsHere: boolean; onRead: (file: PlaylistFile) => Promise<void> }) {
  const outside = deviceKind() === "ios" ? t("XtreamSettings.in_safari_o_in_vlc") : t("XtreamSettings.per_esempio_in_vlc");
  return (
    <Way
      title={t("XtreamSettings.con_il_file")}
      text={playsHere ? t("XtreamSettings.con_il_file_https") : t("XtreamSettings.con_il_file_testo", { v0: outside })}
    >
      <PlaylistFileSteps link={link} onRead={onRead} />
    </Way>
  );
}

function PlaylistFileSteps({ link, onRead }: { link: string | null; onRead: (file: PlaylistFile) => Promise<void> }) {
  const pushToast = useLibrary((s) => s.pushToast);
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const [progress, setProgress] = useState<number | null>(null);
  const [failure, setFailure] = useState<XtreamError | null>(null);
  const ios = deviceKind() === "ios";

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function read(file: File) {
    setFailure(null);
    setProgress(0);
    try {
      const list = await readPlaylistFile(file, (done) => mounted.current && setProgress(done));
      // Chi ha chiuso il foglio a metà ha cambiato idea.
      if (mounted.current) await onRead(list);
    } catch (e) {
      if (mounted.current) setFailure(e instanceof XtreamError ? e : new XtreamError("file-non-valido"));
    }
    if (mounted.current) setProgress(null);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link ?? "");
      pushToast("success", t("XtreamSettings.link_copiato"));
    } catch {
      pushToast("error", t("ExternalPlayers.il_browser_non_ha"));
    }
  }

  return (
    <ol className="flex w-full flex-col gap-4">
      {link && (
        <li className="flex flex-col items-start gap-2">
          <div className="flex flex-wrap gap-2">
            <a href={link} target="_blank" rel="noreferrer" className="btn btn-primary btn-sm">
              <DownloadIcon size={16} />
              {t("XtreamSettings.scarica_l_elenco")}
            </a>
            <button type="button" onClick={() => void copy()} className="btn btn-plain btn-sm">
              <LinkIcon size={16} />
              {t("XtreamSettings.copia_il_link")}
            </button>
          </div>
          <p className="text-xs text-text-muted">{ios ? t("XtreamSettings.scaricalo_ios") : t("XtreamSettings.scaricalo_altri")}</p>
        </li>
      )}
      <li className="flex flex-col items-start gap-2">
        <button type="button" disabled={progress !== null} onClick={() => input.current?.click()} className="btn btn-primary btn-sm">
          <UploadIcon size={16} />
          {progress === null ? t("XtreamSettings.scegli_il_file") : t("XtreamSettings.leggo_l_elenco", { v0: Math.round(progress * 100) })}
        </button>
        {/* Senza `accept`: iPhone non conosce i file .m3u e li mostrerebbe spenti. */}
        <input
          ref={input}
          type="file"
          className="sr-only"
          tabIndex={-1}
          aria-label={t("XtreamSettings.file_dell_elenco")}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void read(file);
          }}
        />
        <p className="text-xs text-text-muted">{ios ? t("XtreamSettings.poi_sceglilo_ios") : t("XtreamSettings.poi_sceglilo_altri")}</p>
        {failure && <Problem error={failure} />}
      </li>
    </ol>
  );
}

/**
 * La strada lunga, che porta più lontano: con un ponte i video partono qui.
 *
 * È un programma che vede utente e password, quindi si propone solo quando il
 * browser da solo non ce la fa, e parte solo da un pulsante.
 */
function BridgeWay({ input, current }: { input: ConnectInput; /** Da dove passa adesso, se è già collegato. */ current?: XtreamVia }) {
  const enter = useEnter();
  const ready = useSettings((s) => s.pageReader.trim() !== "");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<XtreamError | null>(null);
  /** Il lettore risponde, ma i video non li porta: è come prima. */
  const [outdated, setOutdated] = useState(false);
  const attempt = useRef<AbortController | null>(null);

  useEffect(() => () => attempt.current?.abort(), []);

  async function passThrough() {
    const controller = new AbortController();
    attempt.current = controller;
    setBusy(true);
    setFailure(null);
    setOutdated(false);
    try {
      const found = await connectXtream(input, { viaReader: true, signal: controller.signal });
      if (found.via !== current) {
        enter.withServer(found, found.via === "ponte" ? t("XtreamSettings.ponte_collegato") : t("XtreamSettings.solo_gli_elenchi"));
        return;
      }
      setOutdated(true);
    } catch (e) {
      if (controller.signal.aborted) return;
      setFailure(asXtreamError(e));
    }
    setBusy(false);
  }

  return (
    <Way title={t("XtreamSettings.con_un_ponte")} text={t("XtreamSettings.con_un_ponte_testo")}>
      {ready && (
        <button type="button" disabled={busy} onClick={() => void passThrough()} className="btn btn-primary btn-sm">
          {busy ? t("XtreamSettings.provo_a_entrare") : t("XtreamSettings.collega_con_il_ponte")}
        </button>
      )}
      {failure && <Problem error={failure} />}
      {outdated && (
        <p role="alert" className="text-sm text-text">
          {t("XtreamSettings.ponte_vecchio")}
        </p>
      )}
      {/* Il margine toglie quello del pulsante: la scritta sta in riga con il testo. */}
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="btn btn-plain btn-sm -ml-3">
        {open ? t("XtreamSettings.nascondi_come") : t("XtreamSettings.come_si_prepara")}
      </button>
      {open && (
        <div className="flex w-full flex-col gap-4">
          <p className="text-sm text-text-muted">{t("XtreamSettings.ponte_da_sapere")}</p>
          <Suspense fallback={<div className="skeleton h-72 rounded-md" aria-hidden="true" />}>
            <PageReaderRecipe done={t("XtreamSettings.ponte_pronto")} />
          </Suspense>
        </div>
      )}
    </Way>
  );
}

/** Quante voci ha ogni elenco: `undefined` finché non arriva, `null` se non arriva. */
type Counts = Partial<Record<"channels" | "movies" | "series", number | null>>;

function ConnectedAccount({ account }: { account: XtreamAccount }) {
  const enter = useEnter();
  const profile = useXtream((s) => s.profile);
  const setProfile = useXtream((s) => s.setProfile);
  const searchOnPlay = useXtream((s) => s.searchOnPlay);
  const openOutside = useXtream((s) => s.openOutside);
  const setOptions = useXtream((s) => s.setOptions);
  const disconnect = useXtream((s) => s.disconnect);
  const pushToast = useLibrary((s) => s.pushToast);
  const [counts, setCounts] = useState<Counts>({});
  const [failure, setFailure] = useState<XtreamError | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  /** Quando è stato letto il file, se gli elenchi vengono da lì. */
  const [readAt, setReadAt] = useState<number | null>(null);
  const [replacing, setReplacing] = useState(false);
  const mounted = useRef(true);
  const fromFile = account.via === "file";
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
    if (fromFile) {
      loadChannels(account).then(
        (saved) => mounted.current && setReadAt(saved.at),
        () => mounted.current && setReplacing(true),
      );
    }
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
      setFailure(asXtreamError(e));
    }
    if (mounted.current) setRefreshing(false);
  }

  function remove() {
    forgetCatalog();
    disconnect();
    pushToast("info", t("XtreamSettings.account_scollegato"));
  }

  const { server: address, username, password } = account;
  const login: ConnectInput = { address, username, password };
  const views = profile?.maxConnections ?? 0;
  const facts = fromFile
    ? [readAt === null ? t("XtreamSettings.letto_dal_file") : t("XtreamSettings.elenco_del", { v0: longDate(readAt) })]
    : [
        profile?.expiresAt ? t("XtreamSettings.scade_il", { v0: longDate(profile.expiresAt) }) : t("XtreamSettings.nessuna_scadenza"),
        ...(views === 1 ? [t("XtreamSettings.una_visione_alla_volta")] : []),
        ...(views > 1 ? [t("XtreamSettings.visioni_insieme", { v0: views })] : []),
        ...(account.via === "ponte" ? [t("XtreamSettings.passa_dal_ponte")] : []),
      ];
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
          <p className="mt-0.5 text-sm text-text-muted">{facts.join(" · ")}</p>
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
          <p className="text-sm text-text-muted">
            {fromFile ? t("xtreamText.elenco_mancante") : t("XtreamSettings.qualche_elenco_manca")}
          </p>
        )}
        {failure && <Problem error={failure} />}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={enter.openChannels} className="btn btn-primary btn-sm">
            {t("XtreamSettings.apri_i_canali")}
          </button>
          {fromFile ? (
            <button
              type="button"
              aria-expanded={replacing}
              onClick={() => setReplacing((v) => !v)}
              className="btn btn-plain btn-sm"
            >
              <UploadIcon size={16} />
              {t("XtreamSettings.carica_un_elenco_nuovo")}
            </button>
          ) : (
            <button type="button" onClick={() => void refresh()} disabled={refreshing} className="btn btn-plain btn-sm">
              <RefreshIcon size={16} />
              {refreshing ? t("XtreamSettings.aggiorno") : t("XtreamSettings.aggiorna_gli_elenchi")}
            </button>
          )}
        </div>
        {fromFile && replacing && (
          <div className="pt-4 shadow-[inset_0_1px_0_var(--separator)]">
            <PlaylistFileSteps link={playlistUrl(login)} onRead={(file) => enter.withFile(file, address)} />
          </div>
        )}
      </div>

      {/* Con il ponte già in uso e funzionante non c'è altro da proporre. */}
      {(fromFile || account.via === "lettore" || !playsHere) && (
        <div className="rounded-lg bg-surface-2 p-4">
          <BridgeWay input={login} current={account.via} />
        </div>
      )}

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
