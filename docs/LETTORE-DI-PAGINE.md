# Il lettore di pagine, e il ponte per Xtream

Un programma solo, `ponte/worker.js`, da mettere in un account Cloudflare tuo. Fa
due cose:

- **legge le pagine** che un browser non può leggere: serve a «Estrai il flusso»,
  a «Pagina letta» e alla ricerca sui Siti;
- **fa da ponte per Xtream**: porta elenchi e video di un server che parla solo
  `http`, così canali e film partono dentro CineMate.

---

## Come si mette

**La strada breve è dentro l'app**, in due punti che aprono la stessa ricetta:

- *Impostazioni → Xtream*, quando il server non si lascia chiamare: **«Con un
  ponte tuo» → «Come si prepara»**;
- *Impostazioni → Indirizzi delle tue sorgenti → Lettore di pagine*: **«Non ne ho
  uno: come me lo faccio?»**.

Sono tre passi:

1. **Copia la parola segreta.** La genera CineMate, diversa per ogni dispositivo.
2. **Apri Cloudflare.** Il pulsante porta alla loro pagina di installazione: si
   entra o ci si iscrive, si collega GitHub, si incolla la parola nel campo
   `SEGRETO` e si conferma. Cloudflare mette una copia del programma nel tuo GitHub
   e lo accende nel tuo account.
3. **Incolla l'indirizzo che ti dà**, `cinemate-ponte.tuonome.workers.dev`. Il
   resto lo scrive l'app.

**Senza GitHub** si fa a mano, meglio da un computer: la ricetta ha il codice con
la parola già dentro. Su [dash.cloudflare.com](https://dash.cloudflare.com),
*Workers & Pages → Create application*, metti online il modello più semplice; poi
*Edit code*, cancella tutto, incolla e premi *Deploy*.

**Su un altro dispositivo** non serve un altro ponte: copia l'indirizzo intero
dalla casella *Lettore di pagine* del primo, parola compresa, e incollalo nella
ricetta del secondo.

La forma completa dell'indirizzo, per chi vuole scriverla:

```
https://cinemate-ponte.tuonome.workers.dev/?key=PAROLA&pass={url}
```

I due nomi non sono a caso. Cloudflare può tenere un registro degli indirizzi
ricevuti, e lì dentro ci sarebbero anche le credenziali Xtream; ma copre il valore
dei parametri il cui nome contiene `key` o `pass`
([Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/)).
Con il pulsante il registro parte già spento (`ponte/wrangler.jsonc`).
Gli indirizzi salvati con i nomi di prima, `k` e `u`, funzionano ancora.

---

## Perché serve

**I due muri non li alza il sito: li alza il browser che stai usando.**

- **CORS.** CineMate chiede la pagina, il sito risponde — spesso perfettamente,
  `200` e l'HTML intero. È il *tuo* browser che, arrivata la risposta, si rifiuta
  di consegnarla al codice della pagina, perché il sito non ha scritto
  `Access-Control-Allow-Origin`.
- **`X-Frame-Options`.** Idem: la pagina arriva, e il browser si rifiuta di
  disegnarla in un riquadro perché il sito ha scritto «non incorniciarmi».

Fingersi un altro browser da qui non si può — `User-Agent` è un *forbidden
header* — e non servirebbe: la serratura è sul lato interno della porta di casa
nostra. Un programma su Cloudflare non è un browser, e quei muri non li ha.
Ai siti si presenta come chi sta guardando: passa il suo `User-Agent`, perché
molti servono una pagina diversa a chi non sembra una persona.

**Con Xtream il muro è un altro.** CineMate è una pagina `https`, e da lì un
browser non chiama un server `http`: né per gli elenchi né per i video. Il ponte
parla `https` con CineMate e `http` con il server.

---

## Cosa cambia, e cosa no

**Comincia a funzionare:**

- «Estrai il flusso» e «Pagina letta», anche sui siti che prima rispondevano «non
  lascia leggere il sorgente», e la ricerca automatica sui **Siti**.
- **Xtream su un server solo `http`**, o che non dà il permesso ai siti: elenchi,
  guida, canali, film e serie, tutto dentro CineMate.

**Non cambia:**

- **Il video trovato su un sito.** Il lettore serve a *trovare* l'indirizzo: il
  flusso lo chiede il browser direttamente all'host, e se quell'host non dà il
  permesso il film non parte. I video passano dal ponte solo con Xtream, dove il
  server è uno ed è il tuo.
- **Le pagine costruite da JavaScript.** Il lettore consegna l'HTML così come il
  server lo manda. Se il player del sito si monta dopo, da uno script, quello che
  cerchi non è nel sorgente.
- **Un audio che il browser non sa leggere.** Il ponte porta i byte, non li
  converte: per AC-3 e DTS resta «Apri in un'altra app».

---

## Da sapere prima

1. **Vede tutto quello che gli passi.** Uno tuo è una cosa fra te e il tuo
   account. Un servizio pubblico di terzi è una persona in mezzo che legge la tua
   navigazione, e con Xtream anche utente e password: è il motivo per cui CineMate
   non ne propone nessuno e la casella parte vuota.
2. **Senza la parola segreta non risponde a nessuno.** È voluto: un ponte aperto
   lo può usare chiunque trovi l'indirizzo, e le richieste risultano fatte da te.
3. **Il piano gratuito ha un tetto**: 100.000 richieste al giorno
   ([limiti](https://developers.cloudflare.com/workers/platform/limits/)). Una
   diretta ne fa due ogni pochi secondi, un film molte meno.
4. **Le regole di Cloudflare sui video non sono chiare.** Per video e file grandi
   chiedono un servizio a pagamento adatto, e fra gli esempi mettono la piattaforma
   per sviluppatori, di cui i Workers fanno parte
   ([condizioni](https://www.cloudflare.com/service-specific-terms-application-services/)).
   Di un programma che porta video di altri server non parlano, e quando hanno
   cambiato le regole hanno scritto che i video ospitati altrove restano limitati
   ([annuncio](https://blog.cloudflare.com/updated-tos/)). Potrebbero fermarlo:
   meglio saperlo prima.
5. **Un fornitore può rifiutare la rete di Cloudflare.** In quel caso resta l'altra
   strada: gli elenchi dal file `.m3u`, e i video in Safari o in VLC.
6. **Quello che guardi resta una tua responsabilità.** CineMate non ospita, non
   fornisce e non conosce alcun contenuto.

---

## Per chi ci mette le mani

- Un server Xtream rimanda spesso il video a un indirizzo di soli numeri, dove
  `fetch` da un Worker non può andare
  ([problemi noti](https://developers.cloudflare.com/workers/platform/known-issues/)).
  Per questo i rimandi si seguono uno alla volta, e verso un numero la richiesta si
  scrive a mano su un socket, in HTTP/1.0 perché la risposta arrivi tutta di fila.
- Una playlist torna riscritta: ogni indirizzo che contiene ripassa dal ponte.
- L'intestazione `x-cinemate-ponte` dice a CineMate con chi sta parlando: `ok` se
  la risposta è del server, `parola` se la parola segreta è sbagliata, `muto` se il
  server non risponde. Un lettore che non la manda è uno di quelli che portano solo
  le pagine, e i video non glieli si affida.
- Le prove sono in `scripts/tests/ponte.test.ts` e in `e2e/xtream.spec.ts`. Per
  accenderlo in casa: `cd ponte && echo "SEGRETO=prova" > .dev.vars && npx wrangler dev`.
