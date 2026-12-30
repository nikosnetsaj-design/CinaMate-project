# CineMate — specifica di prodotto

Documento di lavoro: cosa costruiamo, in che ordine, e perché.
Ogni voce dichiara **problema → beneficio → priorità** (Essenziale / Utile / Futura).

---

## 1. Cos'è CineMate

Un **compagno di visione personale**: tiene il diario di cosa hai visto, ti dice
cosa guardare stasera e **dove guardarlo legalmente** fra i servizi a cui sei
già abbonato.

Per i titoli sotto licenza ti porta con un tocco dove la licenza sta — Netflix,
Prime Video, Disney+, RaiPlay, Sky, cinema. Per le tue sorgenti c'è un player
interno (§3.6), e per chi ha un account Xtream i suoi film, le sue serie e i suoi
canali in diretta (§3.6-bis).

---

## 2. Confronto con i migliori, e cosa prendiamo

| App | Il punto forte da rubare | Il difetto da evitare |
|---|---|---|
| **Netflix** | "Continua a guardare" come prima riga assoluta | Righe infinite senza gerarchia; non sai mai *perché* ti consiglia una cosa |
| **Spotify** | Wrapped: i tuoi dati diventano un racconto | Home ormai illeggibile, tutto è un carosello |
| **YouTube** | Ripresa esatta al secondo su ogni dispositivo | Ottimizzata per trattenerti, non per farti scegliere |
| **Plex** | Il tuo archivio, tuo davvero | Onboarding da sistemista |
| **IMDb** | Profondità dei dati | UI densa, piena di pubblicità |
| **Letterboxd** | Il diario come oggetto affettivo; le liste | Lento su mobile, niente "dove guardarlo" |
| **JustWatch** | Disponibilità per servizio e per Paese | Nessuna memoria di chi sei |
| **Stremio** | Un'unica riga di ricerca per tutto | Ecosistema di addon che spinge alla pirateria |

**La sintesi che nessuno fa oggi:** il diario affettivo di Letterboxd + il
"dove guardarlo" di JustWatch + il racconto annuale di Spotify, in un'app che
resta tua e non ti vende niente.

---

## 3. Funzionalità

### 3.1 Home — Essenziale

| Sezione | Problema che risolve | Beneficio | Priorità |
|---|---|---|---|
| **In vetrina** | Si apre l'app e si guarda una griglia, non una proposta | Un titolo solo, grande, con Riproduci e La mia lista — e sotto sempre un fatto: una data, i minuti che restano | Essenziale ✅ |
| **Continua a guardare** | "A che punto ero?" | Schede larghe come una scena: fotogramma, S·E, minuti che restano e avanzamento sul bordo; un tocco riparte dal secondo esatto, scheda e altre azioni sull'immagine | Essenziale ✅ |
| **Perché hai guardato X** | Un consiglio senza radice è pubblicità | Somiglianze con l'ultimo titolo finito: il perché è il titolo stesso della riga | Utile ✅ |
| **Pastiglie sulle copertine** | "Nuova stagione" lo scopri per caso | Al massimo una per copertina, e solo con un fatto dietro: una data in arrivo, o un titolo entrato da pochi giorni | Utile ✅ |
| **Il Nastro** | I dati personali sono tabelle morte | La tua visione come oggetto visivo | Essenziale ✅ |
| **La finestra del Nastro è quella dichiarata** | La pagina Dati scriveva «un filo per ogni sessione del 2026» sopra un nastro lungo 365 giorni — a febbraio, per tre quarti il 2025 — accanto a un riquadro che contava l'anno solare | Il nastro segue l'anno scelto nella tendina: stessa finestra, stessi numeri, una sola etichetta | Essenziale ✅ |
| **Pastiglie di scorciatoia e menu in cima** | Filtrare per genere voleva dire aprire Libreria e poi i filtri; le uscite stavano in Scopri; il Link Host tre tocchi dentro le Impostazioni | Sopra la vetrina, una fila che scorre: Serie TV · Film · Da vedere · Generi ⌄, ognuna porta in Libreria col filtro acceso. In barra restano le cose che riguardano *l'app*: campanella e tre puntini (Link Host, Web Viewer, Aggiorna contenuti) | Utile ✅ |
| **Cosa guardo stasera** | Paralisi da scelta davanti a 200 titoli | Una proposta sola, rilanciabile | Essenziale ✅ |
| **In arrivo** | Perdi le uscite delle serie che segui | Conto alla rovescia per episodio | Essenziale ✅ |
| **Continua la saga** | Ti fermi al capitolo tre e non riparti | Il prossimo capitolo, già scelto | Essenziale ✅ |
| **Maratona in corso** | Una saga guardata in tre settimane sembra tre cose | Una sola corsa, con il segnalibro | Utile ✅ |
| **Per te** | I consigli generici non ti somigliano | Suggerimenti dal *tuo* storico, con motivazione | Utile ✅ |
| **Stasera in due** | Scegliere in due vuol dire leggersi a voce le watchlist | Pagina `/stasera-in-due`: la tua lista «Da vedere» diventa un QR e un link che portano solo gli id TMDB, nell'ordine del tuo palato — niente nomi, voti o diario. Chi lo apre vede i titoli in comune ordinati per compatibilità (quanto stanno in alto in tutte e due le liste), ognuno con il suo perché, e una ruota pesata sulla compatibilità. La lista ricevuta vive solo nella sessione e il codice si toglie subito dalla barra degli indirizzi | Utile ✅ |
| **Quale abbonamento conviene** | «Mi conviene Netflix o MUBI?» si decideva a memoria | Pagina Abbonamenti: per ogni titolo «Da vedere» TMDB dice dove sta in abbonamento nel *tuo paese* (scelto lì, l'Italia finché non lo cambi; vale per tutta l'app). Servizi ordinati per titoli e per «solo qui», varianti con pubblicità e canali Amazon/Apple contati come un servizio; il consiglio scritto con il conto («con Netflix vedi 3 dei tuoi 5; aggiungendo MUBI arrivi a 5»); le uscite in arrivo sul servizio dove stanno; i tuoi abbonamenti segnati e il filtro «solo sui miei abbonamenti» (più i gratuiti) | Utile ✅ |
| **Calendario .ics** | Le uscite vivevano solo dentro l'app, che non manda notifiche se non la apri | «Aggiungi al calendario» in Prossimamente: un file .ics con eventi di un giorno intero (TMDB dà il giorno, non l'ora), UID stabili così reimportarlo aggiorna invece di doppiare, e l'avviso alle 9 solo sulle uscite con la campanella. Sul telefono passa dal foglio di condivisione | Utile ✅ |
| **Questo o quello** | Il voto da 1 a 10 si dà un titolo alla volta, a mesi di distanza, e scivola | Due titoli visti alla volta (frecce ← → sulla tastiera, ↓ per «non saprei»): punteggio Elo con coppie scelte fra i meno confrontati e i più vicini, film con film e serie con serie. Ne esce una classifica personale, e i voti che non le somigliano vengono proposti nella tua scala — «gli hai dato 6, nei confronti sta fra i tuoi 9» — con «Metti 9» e «Lascia 6». Mai una modifica automatica. Tu → Gusti, nel backup | Utile ✅ |
| **Il tuo palato** | «Cosa mi piace?» non aveva una risposta scritta, e i consigli guardavano solo genere, regia e cast | Calcolato in locale dai voti (`lib/palate.ts`), ogni voto pesato per quanto si scosta dalla *tua* media: generi che premi e che punisci, decennio, registi, durata dei film, paesi, e il confronto con il voto di TMDB. Scheda in cima a Tu → Gusti, con media e numero di titoli per riga; sotto i 5 voti dice quanti ne mancano. Le stesse cifre muovono *Per te*, che cita la riga da cui viene il consiglio («Perché gli anni '90 sono il tuo decennio») | Utile ✅ |
| **Tendenze / Più votati / Nuove uscite** | Scoperta oltre la propria bolla | Cataloghi TMDB curati | Utile ✅ |
| **In uscita al cinema** | Scopri i film quando sono già usciti | Anticipo sulle uscite | Utile ✅ |
| **Collezioni** | Le saghe si perdono in ordine sparso | "Il Padrino 1‑2‑3" come un blocco | Utile ✅ |
| **Più visti / Ultimi aggiunti** | "Dove sono finite le mie ore?" e "cos'è entrato ieri?" | Due domande diverse, due righe | Utile ✅ |
| **Home su misura** | Sei righe fisse non sono le stesse per tutti | Riordini e spegni le righe in Impostazioni; il tetto di sei resta | Utile ✅ |
| **Importa da un'altra app** | Anni di storia su Letterboxd, Trakt, IMDb o TV Time restavano là: ricominciare da zero è il motivo per cui non si cambia app | I file dell'esportazione — CSV, JSON o lo ZIP così com'è — letti nel browser. Abbinamento su TMDB: esatto con l'id (Trakt, IMDb, TheTVDB), per titolo originale o italiano + anno (± 1) altrimenti; i casi dubbi in una schermata di revisione con il più probabile già indicato. Nessun doppione: un titolo già in libreria riceve solo voto, episodi e visioni che gli mancano, e «In pausa» o «Abbandonato» non vengono scavalcati. Voti portati su 10, diario con le date vere (mai una data inventata), resoconto finale: aggiunti, completati, lasciati fuori | Utile ✅ |
| **Liste personali** | Watchlist unica troppo grezza | "Da vedere col partner", "Horror di ottobre": liste a mano, rinominabili, riordinabili, con copertina a mosaico; e **liste intelligenti**, cioè una ricerca della Libreria salvata con un nome che si aggiorna da sola e dice a parole cosa tiene. Si condividono con il link e il QR di sempre, stanno nel backup | Utile ✅ |

> **Regola anti‑Netflix:** massimo 6 righe in Home. Ogni riga deve dichiarare
> *perché* è lì ("Perché hai messo 9 a Dark"). Niente caroselli senza motivo.
> La vetrina non è un'eccezione ma il caso limite: è la riga che occupa più
> spazio di tutte, quindi è quella che deve dire il perché nel modo più
> verificabile — e non ruota a caso a ogni apertura, perché una vetrina che
> cambia da sola insegna a ignorarla.

### 3.1-bis Scheda del titolo — Essenziale

| Funzione | Problema | Beneficio | Priorità |
|---|---|---|---|
| **Intestazione larga con Riproduci** | La scheda si apriva su una fascia di dati e il "guarda" stava sotto le note | Copertina orizzontale con il play al centro, riga dei fatti (anno · classificazione · stagioni · durata · qualità) e un solo pulsante pieno | Essenziale ✅ |
| **Cinque azioni tonde** | Le stesse cose erano sparse fra pastiglie di stato e pulsanti in fondo | Preferito, Voto, Guardato, Liste, Condividi: tutte reversibili e tutte con un effetto visibile | Utile ✅ |
| **Voto con un tocco** | «Voto» apriva il modulo intero di modifica, e il voto stava in fondo, sotto genere, durata e piattaforma | Un foglio solo per il voto: scala da 1 a 10 colorata da freddo a caldo, che si tocca o si trascina col dito (uno scatto a ogni gradino dove il telefono lo fa), il numero grande e la parola («Ottimo») che cambiano mentre scorri; alzando il dito è salvato e il foglio si chiude. Si apre dalla stella, dal numero sull'immagine, da «Dai un voto», e da solo quando segni come visto un titolo senza voto. Per un film non ancora visto c'è «Segnalo anche come visto», già acceso. Da tastiera è uno slider vero (frecce, numeri, Canc) | Essenziale ✅ |
| **Trailer dentro l'app** | Il trailer apriva YouTube in un'altra scheda, e al ritorno la scheda del titolo non c'era più | Un pulsante «Trailer» sull'immagine larga apre il video qui dentro (`youtube-nocookie`); dove il browser ha la Document Picture-in-Picture API una finestrella resta sopra le altre e riparte dal secondo in cui eri. Dove l'API non c'è il pulsante non compare | Utile ✅ |
| **Schede invece di una colonna** | La scheda era lunga quanto tre schermate | Episodi · Dettagli · Saga · Simili: si apre su ciò che serve, e per una serie è l'elenco delle puntate | Utile ✅ |
| **Episodi per stagione** | La libreria sapeva *quanti* episodi avevi visto, non quali | Un registro per titolo — stagione, episodio, data — al posto del contatore (`seen` resta come valore derivato). La griglia delle stagioni funziona anche senza TMDB: tocco = visto, pressione lunga (o Maiuscolo + clic) = visto fino a lì. Con TMDB, titolo, durata, voto, trama e miniatura di ogni puntata. Il prossimo episodio, la ricerca sui siti, i modelli d'indirizzo e il lettore leggono stagione ed episodio veri | Utile ✅ |
| **Episodi dentro il lettore** | Il pannello «Episodi» elencava gli altri titoli dello scaffale: la risposta giusta a una domanda che non si fa mentre si guarda una serie a metà stagione | Le puntate vere della stagione in onda — fotogramma, durata, trama, tendina delle stagioni, quella in corso evidenziata — e un tocco riparte da lì. Gli altri titoli restano, nella seconda scheda | Utile ✅ |
| **Riproduci quella puntata** | La stagione era fissa a 1 e l'episodio era «visti + 1» | Il play su una riga scrive stagione ed episodio nelle sorgenti del titolo: gli indirizzi costruiti diventano `…/s02e07.m3u8` e la ricerca sui siti chiede quella puntata | Utile ✅ |
| **Cast con foto e personaggio** | Un attore si riconosce in faccia, non dal nome anagrafico | Cerchi con foto, nome e ruolo, «mostra tutti»; senza TMDB restano le pastiglie con i nomi | Utile ✅ |
| **Voto TMDB** | Il voto del pubblico non si vedeva da nessuna parte | Sotto la trama, lontano dal tuo voto: sono due giudizi diversi e affiancarli suggerirebbe un confronto che non interessa | Utile ✅ |
| **Scarica dalla scheda** | I download vivevano solo dentro il player, cioè dove arrivi quando hai già deciso di guardare *adesso* | Scelta della qualità e download avviato dalla scheda, con l'indirizzo risolto prima di partire | Utile ✅ |
| **Logo del titolo** | Il nome nel font dell'app è una didascalia, non una locandina | Il lettering disegnato da TMDB in vetrina e in cima alla scheda, con il titolo scritto come ripiego | Utile ✅ |
| **Play sempre visibile sulla puntata** | Il play compariva passando il puntatore sulla miniatura: su un telefono, dove la lista si usa, era invisibile | Pulsante in fondo alla riga, grande da premere col dito; le puntate viste hanno la miniatura spenta e il segno verde | Utile ✅ |
| **Regia e troupe** | Un solo nome scritto in una pastiglia, senza faccia e senza mestiere | Le carte di regia, sceneggiatura, musiche, fotografia e produzione (chi l'ha ideata per le serie), che aprono la scheda della persona | Utile ✅ |
| **Dati finanziari** | Budget e incassi non c'erano, e affiancati sarebbero una divisione da fare a mente | Le due cifre a confronto e il verdetto scritto — «ha incassato 2,6× il budget» — in dollari come li pubblica TMDB. Solo film | Utile ✅ |
| **Studi di produzione** | La libreria teneva il nome del primo studio e basta | I marchi, su una piastra chiara perché i loghi di TMDB sono inchiostro nero su trasparente e sul fondo scuro sparirebbero | Utile ✅ |
| **Colonna sonora su Spotify** | Del film si vedeva tutto tranne la musica | La ricerca Spotify già scritta, col compositore quando lo conosciamo: «Dune Hans Zimmer» trova l'album, «Dune soundtrack» trova venti raccolte di terzi | Utile ✅ |
| **Media (Video · Poster · Sfondi)** | Del titolo si vedeva una sola locandina e un solo trailer, che portava fuori dal sito | Trailer, scene e speciali dentro l'app (`youtube-nocookie`), locandine e sfondi alternativi ingranditi a schermo intero | Utile ✅ |
| **Prequel & Sequel** | La striscia diceva *quanto* della saga avevi visto, non *dove eri* | La fila dei capitoli in ordine con anno, numero grande dietro e «SEI QUI» sotto quello aperto; si porta da sola sul corrente e i capitoli mancanti si aggiungono da lì | Utile ✅ |
| **Film correlati** | Tre titoli come stringhe, salvati all'aggiunta e mai più aggiornati | Venti locandine da TMDB al momento dell'apertura; i posseduti portano il segno e si aprono, gli altri si aggiungono | Utile ✅ |

---

### 3.2 Ricerca — Essenziale

| Funzione | Problema | Beneficio | Priorità |
|---|---|---|---|
| **Risultati mentre scrivi** | Cercare era: scrivi tutto, premi, aspetta | I titoli compaiono digitando; ogni tasto annulla la richiesta precedente, così una risposta lenta non copre mai quella giusta | Essenziale ✅ |
| **Errori di battitura perdonati anche su TMDB** | Una lettera sbagliata dava «nessun titolo trovato» | TMDB cerca per sottostringa e non ha nulla di tollerante: quando la parola esatta fallisce la si accorcia — una lettera sbagliata in fondo smette di contare — e i risultati si riordinano per somiglianza, dichiarati come «forse cercavi» | Essenziale ✅ |
| **Dettagli senza salvare, ovunque** | Per leggere una trama bisognava prima aggiungere il titolo, cioè decidere prima di avere in mano le cose su cui si decide; in Scopri, nella ricerca a parole e nelle saghe un tocco apriva ancora il modulo di aggiunta | Ogni locandina del catalogo — ricerca, Scopri, ricerca a parole, foglio di aggiunta, saghe, correlati, filmografie — apre la scheda intera del titolo che non hai, senza metterlo in libreria. Il foglio di aggiunta resta sotto con la tua ricerca, la saga pure: «indietro» ci torna | Essenziale ✅ |
| **Aggiungere senza modulo** | Aggiungere era: anteprima, «Aggiungi», poi un modulo già compilato da confermare | Nella scheda tre pulsanti dicono a che punto sei — «Aggiungi a Da vedere», «L'ho visto» (che chiede subito il voto), «Sto guardando» — e il resto lo sa già TMDB. Sulle locandine un «+» nell'angolo aggiunge al volo e diventa una spunta. L'avviso porta «Annulla». Il modulo resta per chi vuole («Aggiungi con più dettagli…») | Essenziale ✅ |
| **Il foglio «Aggiungi»** | Un campo, righe di testo, un'anteprima e un secondo modulo: sembrava di compilare una pratica | Una ricerca grande e tonda, risultati come locandine con filtro Film/Serie, «già nella tua libreria» in alto, e a foglio vuoto i film e le serie di tendenza della settimana. L'inserimento a mano è un link in fondo, con il titolo già scritto | Essenziale ✅ |
| **Il modulo, essenziale** | Per un titolo a mano (o una modifica) c'era un muro di campi tutti uguali | In alto la locandina che si disegna dal titolo mentre lo scrivi, tipo a segmenti, anno e durata, lo stato con i suoi colori, il voto sulla stessa scala del foglio del voto, il preferito; genere, dove, qualità, note, link e avvertenze in «Più dettagli». Il pulsante per salvare resta sempre in vista | Utile ✅ |
| **«Ce l'hai già»** | Si ri-aggiungeva quello che si possedeva | I titoli della libreria che somigliano a ciò che scrivi compaiono per primi, senza chiave API e senza rete | Utile ✅ |
| **Cerca come destinazione** | La ricerca viveva nella palette dei comandi: ottima da tastiera, introvabile su un telefono | Una pagina con la casella appesa in alto, due schede (Film & TV, Persone) e la griglia dei risultati; a casella vuota propone cosa riprendere invece di una pagina bianca | Essenziale ✅ |
| **Persone come risultato** | Un attore si cercava solo dai crediti di un titolo che avevi già | La scheda Persone interroga TMDB per nome e apre la scheda della persona | Utile ✅ |
| **Risultati ordinati per rilevanza** | `/search/multi` cerca per sottostringa: «Ns» tornava *Ded@ns*, *Käpt'ns Dinner* e una serie olandese del 1981 | Prima la corrispondenza col titolo scritto, poi la popolarità; le schede senza locandina restano fuori quando c'è di meglio, e sotto le tre lettere l'app lo dice invece di riempire la griglia | Essenziale ✅ |
| **Casella tutta toccabile** | Il bersaglio era la sola riga di testo: un tocco sulla lente o sul bordo non apriva niente | La pastiglia intera dà il fuoco al campo; tastiera con tasto «cerca», niente maiuscole automatiche, e nessun fuoco finto su telefono | Essenziale ✅ |

| Funzione | Problema | Beneficio | Priorità |
|---|---|---|---|
| Ricerca istantanea | Aspettare i risultati | Filtra mentre digiti | Essenziale ✅ |
| Per titolo/regista/genere/attore | Ricordi l'attore, non il titolo | Trovi da qualsiasi appiglio | Essenziale ✅ |
| **Risultati raggruppati** | "nolan" è insieme un uomo e sei film | Titoli, saghe e persone come decisioni separate, non una zuppa ordinata | Essenziale ✅ |
| Filtri avanzati (tipo, stato, genere, studio, paese, audio, qualità, durata, anno, voto tuo e TMDB, sottotitoli) | 500 titoli, ne cerchi uno | Restringi in due tocchi, con le opzioni prese dal *tuo* scaffale | Essenziale ✅ |
| **Ricerca in linguaggio naturale** | "Fantascienza anni '90 sotto le 2 ore" non è una query | Claude la traduce in filtri, TMDB risponde | Utile ✅ |
| **Correzione errori di battitura** | Una lettera sbagliata e non trovi niente | Trova lo stesso, e propone il titolo giusto | Utile ✅ |
| Ricerca vocale | Mani occupate, mobile | Web Speech API, zero costi | Utile |
| Ricerca per immagine | Locandina fotografata | Riconoscimento visivo | **Futura** — costo alto, uso raro |

### 3.3 Dove guardarlo — Essenziale

| Funzione | Problema | Beneficio | Priorità |
|---|---|---|---|
| Provider legali per l'Italia | "Ce l'ho su Netflix o devo noleggiarlo?" | Risposta immediata, dati JustWatch | Essenziale ✅ |
| **Abbonamento, gratis, noleggio, acquisto** | Un elenco unico faceva sembrare compreso ciò che va pagato a parte | Quattro file separate con le icone dei servizi: si vede in un colpo d'occhio se ce l'hai già o se costa | Essenziale ✅ |
| **Apri sul servizio** | Cercare di nuovo dentro l'app del servizio | L'icona del provider è un collegamento: apre il servizio con la ricerca già scritta, e su telefono apre l'app | Essenziale ✅ |
| **I miei abbonamenti** | Ti propongono cose che non puoi vedere | Filtro "solo ciò che ho già" | Utile |
| Avviso "in scadenza" | I titoli lasciano i cataloghi in silenzio | "Esce da Netflix il 30" | Utile |
| Link personali (2 per titolo) | Vuoi salvare un tuo riferimento | Segnalibri liberi | Essenziale ✅ |
| **Link Host** | Un sito che conosci tu, e ogni volta la stessa ricerca da riscrivere a mano | I metadati del titolo diventano la ricerca del sito, la pagina che risponde viene letta e l'`.m3u8` finisce nel lettore. §3.3.1 | Essenziale ✅ |

Questa sezione si intitolava *"sostituisce il Link Host"*: la posizione era che
i provider legali e il collegamento a JustWatch occupassero quel posto per
intero. Non è più così — il Link Host è stato costruito, sta in §3.3.1 — ma la
riga di sopra resta quella predefinita e quella che risponde per prima. Un
titolo sotto licenza continua a portare al servizio che ce l'ha.

#### 3.3.1 Link Host — Essenziale ✅

| Funzione | Problema | Beneficio |
|---|---|---|
| **Concatenazione dei metadati** | Riscrivere «Breaking Bad 2008 S02E05» nella casella del sito, ogni volta | Titolo, anno, stagione ed episodio diventano una domanda sola, con quattro ricette per decidere quanto metterci |
| **Ricerca automatica sul sito** | Il sito ha la sua rotta e non te la ricordi | Due famiglie provate in ordine: la ricerca (`/?s=`…), che perdona uno slug approssimativo, e i percorsi diretti (`/film/interstellar-2014/`, `/serie/the-boys/stagione-3/episodio-1/`), che saltano la pagina dei risultati quando indovinano. Tre codifiche della domanda perché i siti non concordano su come si scrive uno spazio |
| **Quale episodio** | «Visti: 27» non dice se sei a S02E03 o S03E01 | Predefinito onesto — S01E{visti+1} — e due caselle nel pannello Siti per correggerlo. Sono ciò che rende raggiungibili i percorsi annidati per stagione |
| **Estrazione del flusso** | Il player della pagina è sepolto sotto la pagina | L'`.m3u8` viene isolato dal sorgente e mandato al lettore proprio. Il master firmato batte la variante 720p; i manifest di reti pubblicitarie note sono scartati; gli indirizzi senza estensione che promettono una playlist si confermano dal MIME type o dal `#EXTM3U` |
| **Più siti insieme** | Tre mirror lenti sono tre timeout sommati | Ricerca in parallelo, e fra le risposte vince la migliore invece della prima: si legge il master di ognuna e la risoluzione pesa più della latenza |
| **Web Viewer con ad-block** | Quei siti sono inguardabili | `<iframe sandbox>` a permessi zero: niente script, quindi niente overlay, pop-under o redirect al terzo clic. `allow-popups`, `allow-top-navigation` e `allow-modals` non si concedono a nessun livello |
| **«Pagina letta»** | Metà di quei siti rifiuta di stare in un riquadro (`X-Frame-Options`), e il Web Viewer restava un rettangolo bianco senza rimedio | La pagina non viene incorniciata ma **ridisegnata qui**, dentro un documento nostro con un `<base>` che punta al sito: un divieto di incorniciare non è un divieto di leggere. Permessi azzerati per forza — in un `srcdoc` `allow-same-origin` sarebbe la *nostra* origine — e i collegamenti della pagina che somigliano al titolo cercato diventano pulsanti del viewer |
| **Lettore di pagine** | Leggere il sorgente di un sito che non manda CORS è impossibile da un browser, e da lì dipendevano sia l'estrazione sia «Pagina letta» | L'indirizzo di un servizio tuo che scarica la pagina al posto del browser (il programma di `ponte/` su Cloudflare, o un `cors-anywhere` in casa). Ogni lettura prova prima da sola e poi attraverso di lui. Nessuno è precaricato, e l'interfaccia dice che il lettore vede gli indirizzi che gli passi. Non fa passare il *video* di un sito: quello resta un muro dell'host. Con Xtream sì (§3.6-bis) |
| **Redirect tracking** | Il sito trasloca e l'indirizzo salvato è morto | Il redirect viene seguito e il nuovo dominio **proposto**, mai applicato da solo. Quando è sparito del tutto, lo stesso nome si cerca sotto altre estensioni: prima al DNS, poi si bussa solo a chi risolve |
| **DNS: diagnosi, non solo scheda** | Un host muto può essere spento *o* avere un nome che non si traduce, e sono due rimedi diversi | Cloudflare e Google servono il resolver in JSON con CORS aperto, quindi l'app li interroga davvero: «il nome non esiste», «esiste ma il server tace», «risponde ma non si lascia leggere». Più la scheda su DoH/DoT e i resolver pubblici |

**Tre vincoli, che sono la funzione tanto quanto le righe qui sopra.**

1. *Nessun indirizzo nel codice.* La lista parte vuota. CineMate non conosce e
   non propone alcun sito; quello che ci scrivi resta su questo dispositivo.
2. *I siti sono l'ultimo passo.* Si interrogano solo dopo che l'indirizzo del
   titolo, i link personali, i modelli, gli host e l'indice delle cartelle hanno
   dato niente. Ciò che sta su un server tuo non tocca mai un sito terzo.
3. *Il limite si dichiara.* Siamo in un browser: leggere il sorgente di un altro
   dominio dipende dai suoi header CORS, che i siti di terzi quasi mai mandano.
   Un fallimento dice quale dei due è — "non trovato" o "il browser non mi ha
   lasciato leggere" — perché le due strade che restano sono diverse: la seconda
   si risolve con un lettore di pagine tuo, o col Web Viewer a mano. Le
   tecniche che richiederebbero una WebView nativa (intercettare le richieste di
   un iframe, iniettarvi script, impostare `Referer` e `Cookie`, un proxy locale)
   sono elencate una per una nel README invece di essere lasciate implicite: ogni
   voce poggia su un permesso che una pagina web non ha per costruzione.
4. *Il DoH è diagnosi, non instradamento.* L'app interroga un resolver pubblico
   per capire se un host muto sia spento o abbia un nome che non si traduce.
   Non cambia — e non potrebbe — come il browser risolve i nomi.

**Perché la ricerca e non la scheda del film.** L'indirizzo interno che Netflix o
Disney+ usano per un titolo non è in nessun catalogo pubblico, TMDB compreso:
JustWatch quegli indirizzi li ha perché li raccoglie servizio per servizio, e non
li presta. Quello che si può costruire onestamente è la ricerca del servizio già
compilata col titolo — un tocco invece di dieci — e l'interfaccia lo dichiara con
una riga, invece di far finta che sia un salto esatto. Restano collegamenti
`https://`, mai schemi tipo `nflx://`: sul telefono un indirizzo del sito apre già
l'app quando è installata, mentre uno schema proprio, se l'app non c'è, lascia il
browser su una navigazione morta.

**Perché solo otto servizi.** Netflix, Prime Video, Disney+, Apple TV+,
Paramount+, Crunchyroll, RaiPlay e MUBI hanno una rotta di ricerca verificata.
Sky / NOW, HBO Max e Mediaset Infinity no: indovinarla significa mandare la gente
su un 404, quindi le loro pastiglie restano etichette e la strada è il
collegamento a JustWatch, meno diretto ma vero. Vale anche in senso opposto: la
piattaforma che hai scritto tu sulla scheda diventa un "Apri su Netflix" anche
senza chiave TMDB e anche per un titolo mai collegato al catalogo, perché quel
dato l'app ce l'ha già.

### 3.4 Saghe, universi e ordine di visione — Essenziale

Il pezzo che nessun tracker fa bene e nessuna piattaforma fa affatto: una saga è
un oggetto solo, con un ordine e un avanzamento suoi.

| Funzione | Problema | Beneficio | Priorità |
|---|---|---|---|
| **Saghe automatiche** | Sei capitoli sparsi in una lista alfabetica | Le collezioni TMDB diventano un blocco con copertina, elenco numerato e % di completamento | Essenziale ✅ |
| **Ordine di uscita** | — | Il dato che TMDB già conosce | Essenziale ✅ |
| **Ordine cronologico** | Tokyo Drift è il terzo uscito e il sesto della storia | Claude lo calcola una volta per saga e resta salvato | Utile ✅ |
| **Ordine consigliato** | "Da dove comincio?" non ha una risposta ovvia | L'ordine migliore alla prima visione, con una riga che spiega la differenza | Utile ✅ |
| **Guarda tutta la saga** | Una saga si abbandona al capitolo tre | Coda con segnalibro persistente, riprende da dove sei | Utile ✅ |
| **Continua la storia** | Finisci un film e la scelta ricomincia da zero | Il capitolo successivo proposto subito | Essenziale ✅ |
| **Universi + timeline** | MCU e Wizarding World non sono una collezione sola | Costruiti dalle keyword TMDB, visibili come linea temporale | Utile ✅ |

**Perché le keyword e non una lista di id.** Un universo non esiste come entità
su TMDB: quello che tiene insieme i film è una keyword condivisa. Risolverla a
runtime evita di spedire una lista di id che invecchia alla prossima uscita, e un
universo la cui keyword non risponde più viene nascosto invece che mostrato monco.

**Perché l'ordine cronologico lo chiede a Claude.** L'ordine di uscita è un fatto
in catalogo; l'ordine della storia è un giudizio editoriale che nessun catalogo
contiene. Chiederlo una volta e salvarlo è più onesto — e più aggiornabile — che
codificare a mano una tabella di saghe famose.

### 3.5 Persone — Utile ✅

Attori e registi sono destinazioni, non didascalie: ogni nome nella scheda di un
titolo apre la sua pagina, con la filmografia da TMDB e in evidenza ciò che hai
già in libreria. Senza chiave TMDB la pagina mostra comunque cosa quella persona
ha fatto sul *tuo* scaffale, che è il motivo per cui hai toccato il nome.

I **personaggi** restano fuori: TMDB non ha un indice dei personaggi su cui
cercare, solo il ruolo dentro ai crediti di ogni titolo.

### 3.6 Player ✅

Decisione rivista: prima questa sezione diceva "solo trailer" e rimandava tutto
il resto al servizio che ha la licenza.

| Funzione | Problema | Beneficio | Priorità |
|---|---|---|---|
| **Player HLS** | Hai una sorgente tua (un NAS, un tuo CDN) e ti serve un lettore | Qualità adattiva, selezione manuale, ripresa al secondo, velocità, PiP, mini player, schermo intero | Utile ✅ |
| **Sottotitoli** | I sottotitoli nativi non si possono davvero impostare | Renderer proprio: dimensione, colore, sfondo, posizione, sincronizzazione | Utile ✅ |
| **Tracce e ritardo per serie** | Con una preferenza sola, l'anime in giapponese e la serie doppiata si rubavano la lingua a ogni cambio | Lingua dell'audio, sottotitoli (anche «spenti») e ritardo dei sottotitoli ricordati per titolo — per una serie, per tutta la serie — e preferiti alla scelta generale, che resta il punto di partenza per i titoli mai toccati. Ritardo regolabile a decimi di secondo con −/+ e detto a parole («anticipati di 0,3 s»). I marcatori di sigla, riepilogo e titoli di coda, scritti a mano nel pannello Sorgente, valgono già per tutta la serie | Utile ✅ |
| **Salto intro/recap/crediti** | Riavvolgere a mano ogni episodio | Marker segnati dal punto in cui sei, con un tocco — o saltati da soli, se lo chiedi | Utile ✅ |
| **Preferenze che restano** | Rimettere lingua, volume e velocità a ogni episodio | Volume, muto, velocità, lingua di audio e sottotitoli, stile dei sottotitoli e tetto di qualità valgono per ogni titolo che apri | Essenziale ✅ |
| **Controlli di sistema** | Il telefono in tasca non si mette in pausa | Titolo, copertina e comandi sulla schermata di blocco, nelle notifiche e sui tasti multimediali (Media Session) | Essenziale ✅ |
| **Schermo che non si spegne** | Il telefono si oscura dopo trenta secondi di film | Wake Lock tenuto solo mentre scorre il video, mai in pausa | Essenziale ✅ |
| **Errori che dicono il rimedio** | «Impossibile riprodurre il contenuto» non è una diagnosi | 404, CORS, accesso negato, codec, playlist non valida: ognuno con la sua causa e cosa fare — e «Riprova» solo dove aspettare può servire. Vale anche per il film che va ma è muto: l'audio in AC-3 o DTS quasi nessun browser lo legge, e lo si dice invece di lasciar cercare il guasto nel volume | Essenziale ✅ |
| **Ritorno dalla rete** | Un tunnel chiude la serata | Riparte da solo quando la connessione torna, senza toccare niente | Essenziale ✅ |
| **Ripresa dichiarata** | Un salto silenzioso a 1:12:40 sembra un guasto | Dice da dove ha ripreso e offre «ricomincia da capo» | Utile ✅ |
| **Spegnimento automatico** | Ci si addormenta e partono altri quattro episodi | 15/30/60 minuti o «fine episodio», con l'indicatore sempre visibile | Utile ✅ |
| **Scorciatoie complete** | Dodici tasti che nessuno può scoprire | Set alla YouTube (spazio, frecce, J/L, 0–9, M, F, C, P, `<`/`>`, N) e l'elenco su `?` | Utile ✅ |
| **Anteprime sulla timeline** | Cercare una scena al buio | Il fotogramma del punto, non solo il minutaggio | Utile ✅ |
| **Autoplay nell'ordine della saga** | Il "prossimo" contraddice l'ordine che hai scelto | Stessa coda della pagina Saghe, §3.4 | Utile ✅ |
| **Consigli di fine visione** | Finisce un film e la scelta ricomincia da zero | Presi dal *tuo* scaffale, ognuno con il suo perché (regola 2) | Utile ✅ |
| **Gesture** | Sul telefono i controlli sono più piccoli del dito | Scorri per avanzare, alza e abbassa volume e luminosità, doppio tocco per ±10s | Utile ✅ |
| **Scena in tre fasce** | Undici comandi in fila sono undici bersagli da sbagliare | Titolo e voto in alto, ±10s e play grandi al centro, avanzamento e azioni in fondo; la luminosità ha la sua colonna a sinistra | Essenziale ✅ |
| **Le tre fasce su un telefono** | Un 16/9 largo quanto un telefono è alto 180px, non 470: le tre fasce si accavallavano — il cartello sul play, la fila delle azioni a due righe su metà film — e il riquadro in orizzontale era più alto dello schermo | Le misure discendono dall'altezza *della scena* (`@container`, non `@media`: la finestra è alta 800 anche quando la scena è alta 180). Pastiglie e cartello in una colonna sola che non può accavallarsi; sotto i 380px le fasce si stringono; il riquadro non supera i tre quarti dello schermo | Essenziale ✅ |
| **Voto in tre gesti** | A metà film non si sceglie fra 7 e 8 | Pollice giù / su / doppio: scrive il voto della libreria, non un giudizio parallelo (`lib/reactions.ts`) | Utile ✅ |
| **Blocco comandi** | Il telefono in mano riceve tocchi che nessuno voleva | Un lucchetto e la scena smette di rispondere — tocco e tastiera assieme — finché non si sblocca | Utile ✅ |
| **Azioni con l'etichetta scritta** | Un fumetto lo riconosce solo chi già sa cos'è | Ritaglia · Velocità · Episodi · Audio e sottotitoli · Pross. ep., a parole; solo sul telefono restano le sole icone | Utile ✅ |
| **Episodi dentro la scena** | La scelta del titolo stava in una fila di pastiglie fuori dal player, invisibile a schermo intero | Foglio laterale con copertina, posizione e "in riproduzione" | Utile ✅ |
| **Ritaglia** | Condividere un momento significa oggi girare un video allo schermo | Un collegamento che apre quel secondo: il video non viene copiato né caricato, e il foglio lo dice | Utile ✅ |
| **Cartello della classificazione** | Non sai per chi è ciò che hai appena avviato | Nei primi secondi, sigla e avvertenze scritte da te nella scheda; se la sigla manca, il cartello non compare | Utile ✅ |
| **Schermata di fine** | Il prossimo episodio parte da solo e non sai come fermarlo | «Guarda i titoli di coda» e «Prossimo episodio», con il conto alla rovescia dentro il pulsante | Utile ✅ |
| **Buffer intelligente** | Un buffer fisso è sbagliato in entrambe le direzioni | Si dimensiona sulla rete misurata: rete debole, buffer *più* grande | Utile ✅ |
| **Chromecast / AirPlay** | Guardare dal telefono su un televisore | Passaggio di dispositivo dal secondo esatto | Utile ✅ |
| **Watch Party** | Guardare assieme a distanza | Stanza, play/pausa sincronizzati, chat, reazioni | Utile ✅ (fra dispositivi serve un relay tuo) |
| **Download offline** | Guardare senza rete | Segmenti letti dalla playlist e salvati su IndexedDB, riproducibili offline. Nessun backend | Utile ✅ |
| **Host** | Aggiungere un host non serviva a niente per guardare | Un host è un indirizzo dove cercare i titoli, come le caselle in Impostazioni; e resta il cambio host senza interrompere la riproduzione quando un mirror cade | Utile ✅ |
| **Host: velocità, priorità automatica, bilanciamento** | Con più mirror, "quale uso?" non ha una risposta a mano | Test di banda vero, punteggio 0–100, e tre modi di scegliere: ordine tuo, punteggio, o carico distribuito | Utile ✅ |
| **Maratona della saga** | — | La stessa maratona del §3.4, non una seconda coda che vuol dire un'altra cosa: copre la saga di ciò che stai guardando e sparisce per un titolo standalone | Utile ✅ |
| **Il diario si aggiorna da sé** | Guardi qui e la libreria non se ne accorge | Finito un titolo diventa "Visto", con voce nel diario e traguardi | Essenziale ✅ |

**Come arriva una sorgente.** L'indirizzo del tuo server, scritto una volta sola
in Impostazioni (tre caselle) o aggiunto come host nel pannello Host: sono la
stessa cosa e vengono provati nello stesso ordine, prima le caselle e poi gli
host per priorità. In alternativa un indirizzo per il singolo titolo (pannello
Sorgenti, o fra i *link personali* del §3.3), che ha sempre la precedenza.

**Trovare il file senza saperlo a memoria.** Un indirizzo può essere scritto con
un segnaposto al posto del titolo (`https://mio-server/film/{slug}.m3u8`) e
allora è esatto. Ma può anche essere l'indirizzo nudo del server, e questo è il
caso normale: chiedere un modello significa chiedere all'utente come si chiamano
i file sul *suo* server, che è la cosa che nessuno ricorda. Da un indirizzo nudo
il player costruisce i percorsi soliti per quel titolo — `/il-padrino.m3u8`,
`/film/il-padrino/index.m3u8`, `/breaking-bad/s01e04.m3u8` — e li prova a gruppi
finché uno risponde; se non risponde nessuno legge l'indice della cartella e
prende il file il cui nome corrisponde al titolo (`Il.Padrino.1972.1080p.m3u8`).
Il perimetro non cambia: si guarda solo dentro un host che hai indicato tu, e
non si interroga nessun catalogo.

**Perché la configurazione per titolo sta nel player e non nell'`Item`.** Il
record di libreria è quello che esporta/importa gira e che ogni pagina legge, e a
nessuna di quelle serve sapere dove sta un file `.vtt`. Sorgenti, marker e sprite
vivono in uno store separato (`usePlayerSources`): la libreria resta quello che
era anche per chi non usa mai il player.

**Perché uno solo player e non "il player del servizio".** Per Netflix, Prime e
Disney+ vale ancora esattamente quanto diceva la versione precedente di questa
sezione: hanno il loro, con la licenza, e meglio. Questo player non è per loro —
è per il caso che quelli non coprono, cioè una sorgente che è già tua.

### 3.6-bis Xtream — Utile ✅

Chi ha un account su un server Xtream ha già un elenco di film, serie e canali,
ma in un'altra app, che della libreria non sa niente. Qui si scrive una volta in
**Impostazioni → Xtream**, e da lì in poi «Guarda» sa dove cercare.

| Funzione | Problema | Beneficio |
|---|---|---|
| **Collegare l'account** | Tre dati da ricopiare, e se non va nessuno dice perché | Indirizzo, utente e password; incollando il link della playlist si riempiono da soli. Si prova subito, e un no è uno di questi: password sbagliata, abbonamento scaduto, server senza `https`, server che non si lascia leggere da un sito, nessuna risposta. Quando va, si apre la pagina dei canali: è la prova migliore |
| **«Guarda» cerca nel tuo elenco** | La libreria dice «Il padrino - Parte II», il server `\|IT\| Il Padrino 2 (1974) FHD` | Si toglie quello che descrive il file e si confronta il resto: titolo, titolo originale, anno, codice TMDB quando c'è. Fra più versioni vince la tua lingua, poi il formato che un browser apre e la qualità; le altre restano nel pannello Xtream |
| **La puntata giusta** | Una serie sono centinaia di file | Parte quella scelta nella scheda, o la prossima del registro. Alla fine parte la successiva, se il server ce l'ha; ogni puntata riprende dal suo minuto e si segna vista da sola |
| **Quando non c'è, si dice** | «Non trovato» e basta è un vicolo cieco | Quello che somiglia si propone, si può cercare a mano con le parole del fornitore, e la scelta si ricorda per quel titolo |
| **Canali in diretta** | Migliaia di canali in un elenco solo | Una pagina con ricerca, categorie e preferiti; sotto il canale aperto, cosa c'è adesso e cosa viene dopo. Un canale spento lo dice, invece di restare nero |
| **Il server che parla solo `http`** | È il caso più comune, e da una pagina `https` il browser non lo lascia chiamare | Si cerca prima un suo indirizzo `https`. Se non c'è, due strade: il file dell'elenco, scaricato in una scheda a parte, con i video che si aprono in Safari, nel browser o in VLC; oppure un ponte su Cloudflare che si installa con un pulsante, e allora parte tutto qui |
| **Apri in un'altra app** | Il browser non riproduce tutto: server senza `https`, audio in AC-3 o DTS, canali che escono solo in `ts` | VLC e Infuse su iPhone e iPad, VLC o l'app che vuoi su Android, Infuse su Mac; su computer e Android anche un file `.m3u`, e ovunque l'indirizzo da copiare. Si può scegliere una volta per tutte |

**Quattro vincoli.**

1. *Il film sbagliato è peggio di nessun film.* Un titolo parte da solo quando il
   nome è lo stesso e l'anno non lo smentisce. Due *Aladdin* senza un anno per
   distinguerli sono una domanda, non un tiro a sorte.
2. *Nessun server nel codice.* È la regola 5 (§7): si cerca solo nell'elenco del
   server che hai scritto tu, e l'app non ne conosce e non ne propone altri.
3. *Utente e password non escono dal dispositivo*, se non verso quel server. Non
   sono nel backup, nel registro degli errori, nelle condivisioni o nei download.
   In un indirizzo Xtream le credenziali ci sono sempre, quindi gli indirizzi non
   si salvano: di una versione scelta a mano si ricorda il numero.
4. *Il limite si dichiara.* CineMate è una pagina `https`, e un browser da lì non
   carica video `http`, né elenchi di un server che non dà il permesso (CORS).
   Nessuna modifica all'app lo toglie. Le strade che restano si mostrano insieme,
   con quello che costano: il file porta i video fuori da qui, il ponte vede le
   credenziali e dipende dalle regole di Cloudflare, che sui video non sono
   chiare. Il ponte è di chi guarda, nel suo account: l'app non ne offre uno suo.

**Perché dopo i tuoi indirizzi e prima di quelli costruiti.** Un indirizzo
scritto per quel titolo è una scelta, e vince. Quelli costruiti dal nome (§3.6)
sono tentativi, venti richieste per scoprire se un file c'è; l'elenco Xtream lo
sa già. E se il server Xtream è spento, i tentativi si fanno lo stesso.

**Con il controllo genitori.** Un server non dice per che età è una voce. Quelle
nelle categorie per adulti spariscono sempre; canali e ricerca a mano restano
nascosti finché i titoli non classificati lo sono (§3.9).

### 3.7 Profilo, dati, IA

| Funzione | Problema | Beneficio | Priorità |
|---|---|---|---|
| Diario cronologico | "Quando l'ho visto?" | Storia consultabile | Essenziale ✅ |
| **Diario: l'anno a quadretti, un anno fa, con chi e dove** | Il diario era un elenco: si leggeva, non si guardava, e non ricordava niente da solo | Mappa annuale stile GitHub (settimane da lunedì, cinque gradini di visioni, riassunta in una frase per chi non vede i quadretti; un tocco porta a quel giorno); «Un anno fa, oggi, guardavi…» — lo stesso giorno o il più vicino entro tre; e per ogni visione, facoltativi, *con chi* e *dove*, scritti da te con i valori già usati come suggerimenti. Le note stanno nel diario, quindi nel backup | Utile ✅ |
| **Profilo** | Le statistiche stanno in una pagina di analisi, non dove sei tu | Ore totali, livello, record e classifica serie in un posto solo | Essenziale ✅ |
| **Grafico attività** | "Guardo davvero tutte le sere?" | Minuti per giorno, con vista settimana / mese / anno | Essenziale ✅ |
| **Livello e record personale** | Contare le ore non è un traguardo | Un livello che cresce con le ore e il giorno record, con la striscia di giorni di fila | Utile ✅ |
| Statistiche + anno in rassegna | I numeri non raccontano | Il tuo anno come storia, anno per anno | Essenziale ✅ |
| **App installata: scorciatoie, condivisione, numero sull'icona** | Installata, CineMate si apriva sempre dalla Home e non compariva fra le app a cui mandare un link | Pressione lunga sull'icona: «Continua a guardare» (la scheda del titolo a metà), «Aggiungi titolo», «Cerca». Nel foglio «Condividi» di Android: un link di TMDB apre la scheda esatta, IMDb passa dall'id, Letterboxd e JustWatch diventano una ricerca, un link di CineMate si apre com'è, il testo si cerca per aggiungerlo. Il numero sull'icona (Badging API) conta le uscite di oggi dei titoli che segui. Il manifest non blocca più l'orientamento, così tablet e televisori ruotano | Utile ✅ |
| **L'anno come immagine** | L'anno in rassegna restava dentro l'app | In Tu → Gusti, «Condividi come immagine»: una storia 9:16 o un post 1:1 disegnati su canvas nel browser (titoli completati, ore, episodi, mese più pieno, genere dell'anno e, nella storia, i tuoi tre titoli con le locandine), condivisi con il foglio di sistema (Web Share API) o scaricati in PNG. Niente server che la generi | Utile ✅ |
| Attori e registi più visti | "Chi guardo davvero?" | Classifica dal tuo storico, ogni nome apre la sua pagina | Utile ✅ |
| Traguardi | Nessun ritorno emotivo | Riconoscimento delle abitudini, saghe e generi inclusi | Utile ✅ |
| **Obiettivi personali** | I traguardi li decide l'app | Quelli che scegli tu, misurati sul diario e non sullo scaffale | Utile ✅ |
| **Promemoria uscite** | Un episodio esce e non lo sai | Notifica locale il giorno stesso | Utile ✅ |
| Esporta / importa | I dati locali si perdono | Backup e cambio dispositivo, comprese le sorgenti del player e gli host | Essenziale ✅ |
| **Nelle puntate precedenti** | Riprendi una serie dopo 8 mesi | Il riassunto si ferma alla fine dell'ultimo episodio del registro, detto per stagione, numero e titolo — non «ha visto 14 episodi», che lascerebbe al modello il conto. Le sinossi TMDB della stagione arrivano al modello solo fino a quel confine. Tre livelli (breve, normale, dettagliato); una volta pagato resta in memoria per quel confine e quel livello. In cima alla scheda Episodi, cioè dove si è prima di riprendere | Utile ✅ |
| Assistente / critico | Consigli generici | Conosce i tuoi voti | Essenziale ✅ |
| Sync cloud multi‑dispositivo | Telefono e PC separati | Una libreria sola | **Futura** — richiede backend e account |

### 3.8 Download

**Metadati e copertine** per la consultazione offline: la libreria resta
sfogliabile in aereo. → Utile ✅

Fatto con un service worker scritto a mano, con una regola per tipo di
richiesta: la pagina dalla rete con la copia in cache come rete di sicurezza,
i file del build dalla cache (l'hash *è* la versione, quindi non può essere
quella sbagliata), le copertine TMDB dalla cache con un tetto di 400. Fuori
restano il JSON di TMDB e le chiamate all'IA — una risposta vecchia lì sarebbe
peggio di un errore onesto — e i segmenti video, che hanno già il loro gestore
di download su IndexedDB e riempirebbero il telefono di nascosto.

Gli aggiornamenti si offrono, non si applicano: un ricaricamento deciso
dall'app può cadere in mezzo a una recensione o a un film.

Per i titoli con una sorgente propria c'è anche il download del video, dentro il
player (§3.6): coda, pausa/ripresa, gestione dello spazio, riproduzione offline e
— se lo accendi — eliminazione automatica dopo la visione. Per i contenuti sotto
licenza resta valido quanto detto prima: lo offrono già le app dei servizi.

L'eliminazione automatica è **spenta di default** e guarda *quando* hai finito il
titolo, non solo *se*: la visione è registrata per titolo, non per download, così
"visto" da solo comprende anche un film finito l'anno scorso e scaricato adesso —
che è esattamente il caso in cui cancellare sarebbe sbagliato.

### 3.9 Condivisione, controllo genitori, diagnostica — Utile ✅

| Funzione | Problema | Beneficio | Priorità |
|---|---|---|---|
| **Condividi un titolo o una lista** | "Guarda questo" finisce in un messaggio che nessuno ritrova | Un link che apre il titolo, o la lista che hai davanti — filtri e ricerca compresi | Utile ✅ |
| **Codice QR** | Il telefono in mano e il televisore dall'altra parte della stanza non si passano un indirizzo | Inquadri e si apre | Utile ✅ |
| **Controllo genitori** | Uno scaffale è di chi lo tiene, non di chi lo apre | Filtro per età sulla classificazione reale, con PIN | Utile ✅ |
| **Diagnostica** | Senza telemetria, un guasto non lascia traccia | Test, salute degli host e log errori, tutto sul dispositivo | Utile ✅ |

**Perché il link *è* la lista.** Non c'è un server dove depositarla, quindi tutto
quello che serve viaggia dentro il frammento dell'indirizzo — la sola parte che
il browser non manda mai a nessuno. Il prezzo è un tetto: oltre un certo numero
di titoli il link non sta più in un codice QR, e il foglio lo dice invece di
generarne uno che non si legge. Niente si aggiunge da solo: un link che ti
scrivesse venti titoli in libreria sarebbe uno sconosciuto che ti modifica il
diario.

**Perché i non classificati sono nascosti di default.** Un titolo che TMDB non ha
classificato non è un titolo sicuro: è un titolo di cui non si sa nulla.
Mostrarli è esattamente il buco che rende inutile un filtro del genere. Sui
limiti veri del PIN, vedi §6-bis.

**Perché la diagnostica esiste.** L'app non raccoglie niente e non manda niente
da nessuna parte, il che significa che un errore normalmente sparisce con il
messaggio che l'ha annunciato. Il log è un anello di dimensione fissa: illimitato
finirebbe per mangiarsi la stessa quota dove vive la libreria, che è la cosa che
vale la pena tenere.

### 3.9-bis Accessibilità — Essenziale ✅

- **Verificata con axe-core** (WCAG 2.1 A/AA e buone pratiche) su dodici pagine,
  la scheda di un titolo, il menu e le impostazioni, nei due temi: nessuna
  violazione. Ogni pagina ha il suo `h1` (la Home lo ha per i lettori di
  schermo), i titoli scendono di un livello alla volta anche dentro i fogli.
- **Contrasto WCAG AA** su 246 coppie testo/sfondo, controllato in CI
  (`npm run contrast`).
- **Fogli e pannelli modali**: tutti trattengono il fuoco e si chiudono con Esc,
  e quando uno sta sopra un altro (il trailer sopra la scheda, l'importazione
  sopra le impostazioni) Esc e Tab arrivano solo a quello in cima. Il Web
  Viewer, il trailer e l'ingrandimento delle immagini ora sono dialoghi veri.
- **Menu della barra** con le voci annunciate come tali, frecce, Inizio/Fine,
  Esc che riporta al pulsante.
- **Meno movimento**: rispettato da CSS, framer-motion e dagli scorrimenti
  scritti in JavaScript.
- Le conferme in linea («Svuotare la libreria?») si annunciano da sole.

**Stati coerenti.** Tre componenti per tre situazioni, in tutte le pagine:
`EmptyState` (non c'è ancora niente: cosa fare), gli scheletri nella forma di
ciò che arriva (caricamento), `ErrorState` (non è arrivato: cosa resta in
piedi, e «Riprova»; in versione compatta per una sola riga). Una risposta che
non arriva non viene più spacciata per una risposta vuota: una ricerca fallita
non dice «nessun risultato», una riga di Scopri non sparisce, «Dove guardarlo»
non dice «non disponibile» quando è TMDB a non aver risposto — e un errore di
rete non resta più in cache per ventiquattro ore come «da nessuna parte».

### 3.9-ter Lingue — Utile ✅

Italiano predefinito, inglese a scelta in **Impostazioni → Aspetto → Lingua**.
Tutta l'app è tradotta: cornice, pagine, fogli, lettore, stati vuoti ed
errori, motivi dei consigli, guide (DNS, Link Host), traguardi, file del
calendario, immagine dell'anno. Le risposte dell'IA — critico, ricerca a
parole, riassunti, ordini delle saghe — escono nella lingua scelta, e i
riassunti in inglese hanno la loro memoria. In inglese i generi sono quelli di
TMDB in `en-US` e la griglia del primo avvio usa i titoli inglesi.

Come è fatto: i testi stanno in `src/locales/` — la cornice in `it.ts`/`en.ts`,
le frasi dei componenti in `it.ui.ts`/`en.ui.ts` (≈2000 chiavi «File.parole»),
estratte dal codice con `scripts/i18n-extract.cjs`, che usa il parser di
TypeScript e lascia stare i valori (stati salvati, chiavi, CSS). L'inglese è
tipizzato sulle chiavi dell'italiano: una frase dimenticata non compila, e un
test controlla che i segnaposto coincidano. I dizionari non entrano interi
nel bundle: il plugin `scripts/vite-i18n.ts` fa registrare a ogni modulo solo
le frasi che nomina, così il primo caricamento resta sotto i 200 KB e la
pagina del lettore porta i testi del lettore. Cambiare lingua ricarica l'app e
svuota la cache di TMDB; date, mesi e migliaia seguono la stessa scelta, e
`<html lang>` è giusto dal primo pixel. Restano in italiano, per scelta, i
valori salvati (gli stati «Da vedere», «Visto»… nei backup, mostrati tradotti).

### 3.10 Prestazioni e batteria — Utile ✅

- **Immagini alla misura giusta.** TMDB ricodifica ogni larghezza a parte, quindi
  un `srcset` non è la stessa immagine rimpicciolita dal browser: una copertina
  da 96px su uno schermo 1× scarica ~6 KB invece dei ~40 KB di prima.
- **Precaricamento all'intenzione.** Il chunk del player parte quando il
  puntatore arriva sul link, non quando l'app è ferma: scaricare 600 KB "per
  ogni evenienza" è precisamente ciò che svuota la batteria in mobilità.
- **Primo caricamento sotto i 200 KB gzip** (era 285, oggi 191,5 con tutta l'app in due lingue), controllato in
  CI da `npm run budget`: si scaricano all'avvio solo la Home e l'ossatura. Le
  altre pagine arrivano quando le apri; i fogli — scheda del titolo,
  impostazioni, aggiunta, Web Viewer, tavolozza — la prima volta che si aprono
  (`DeferredPortals`); il motore delle animazioni dopo l'avvio (`LazyMotion`
  con i componenti `m.*`).
- **Il primo pixel subito.** `index.html` imposta il tema prima che arrivi il
  CSS (niente più lampo scuro per chi usa il chiaro) e disegna un'ossatura
  statica nei colori dell'app mentre il codice si scarica; React la toglie al
  primo render. Al **primo avvio** l'HTML disegna già il foglio di benvenuto,
  con le classi e i testi dell'app (un test li tiene allineati al dizionario):
  la prima schermata vera arriva con la prima pittura, e il componente React
  la sostituisce nello stesso fotogramma, senza animazione. I precaricamenti
  del pezzo dell'app partono dopo la prima pittura grande, non come sessanta
  `<link>` davanti al CSS; il primo render di React è una transizione, a
  fette, invece di un blocco unico del thread.
  Lighthouse sulla build di produzione servita compressa e in HTTP/2 come da
  GitHub Pages: telefono simulato (4G lento, CPU ×4) **95–98** · 100 · 100
  (Performance, Accessibilità, Best Practices; prima 80–86), con prima pittura
  1,4 s, LCP 2,3 s, TBT 80–190 ms, CLS 0; desktop 100.
- **Sonno in secondo piano.** I controlli periodici si fermano a pagina nascosta
  e ripartono al ritorno. Su un telefono l'app è quasi sempre nascosta e quasi
  mai chiusa, quindi "nessuno sta guardando" è lo stato normale.

### 3.11 Televisore e telecomando — Utile ✅

CineMate è una pagina installabile, quindi il browser di una smart TV, di un
Fire TV o di un Chromecast la apre già. Quello che non sapeva fare era *usarla*
senza puntatore.

| Funzione | Problema | Beneficio | Priorità |
|---|---|---|---|
| **Frecce che spostano il fuoco** | Col telecomando le frecce scorrevano la pagina, e Tab in una griglia di copertine segue una serpentina | Navigazione direzionale geometrica: → va alla copertina a destra, ↓ a quella sotto | Utile ✅ |
| **Bordo di selezione da lontano** | Il fuoco si perdeva a tre metri | Anello spesso, e su `:focus` invece che solo `:focus-visible` | Utile ✅ |
| **Scala da salotto** | Testo pensato per cinquanta centimetri | La radice passa a 18px: tutto è in rem, quindi cresce insieme senza toccare i layout | Utile ✅ |
| **Interruttore a tre stati** | Riconoscere un televisore non è mai certo | Automatica / sempre / mai, con scritto cosa ha riconosciuto | Utile ✅ |

**Perché la riga si deve sentire al bordo.** Premendo → sull'ultima copertina di
un carosello non succede niente, invece di saltare a una scheda di un'altra riga
che in linea d'aria è la più vicina. In verticale, al contrario, il salto
disallineato è permesso: sotto una griglia c'è spesso un pulsante che non è
incolonnato con nulla, e ↓ deve arrivarci. Sono due regole diverse perché sono
due aspettative diverse, non per simmetria.

**Perché il player resta fuori.** Là dentro le frecce sono già avanti, indietro e
volume — il primo comando che si cerca col telecomando in mano. Sovrascriverle
avrebbe rotto l'unico punto dell'app in cui la croce direzionale funzionava già.

**Come si riconosce un televisore.** Due indizi, nessuno dei due certo: i nomi
che le TV si danno (`Tizen`, `webOS`, gli `AFT…` dei Fire TV, `CrKey`) e la
dichiarazione `pointer: none`, cioè nessun dispositivo di puntamento, né mouse né
dito. Per questo la preferenza ha tre stati e le impostazioni dicono cosa ha
riconosciuto: quando un'app si comporta in modo strano, la prima cosa utile è
sapere cosa crede di essere.

---

## 4. Design system

Identità **"Sala buia"** (già in produzione).

Sostituisce *Velluto e Technicolor*, che era bello come tessuto e faticoso come
interfaccia: il fondo melanzana `#1B1221` e i grigi lillà facevano tirare al
rosa ogni testo secondario, e su quel fondo non si staccavano da niente — il
testo «grigio» non si distingueva né dallo sfondo né dall'accento. Il nero fa
due cose che il velluto non faceva: alza il contrasto di tutto ciò che gli sta
sopra, e lascia che l'unico colore acceso dello schermo sia quello che si vuole
guardare, cioè le locandine.

- **Base**: nero neutro `#0A0A0B`, superfici `#141416` / `#1A1A1D`
- **Testo**: bianco, e due grigi *neutri* — `#B6B6BD` e `#8B8B93`
- **Accento**: verde `#22C55E` (`#4ADE80` come testo), il predefinito; gli altri
  cinque restano scegliibili in Impostazioni → Aspetto
- **Voti**: freddo → caldo, blu → verde → giallo → rosso. Prima la scala andava
  dal ciano al magenta: due colori soli e sei rosa in mezzo, e nel Nastro — dove
  le sessioni stanno una accanto all'altra — un 6 e un 9 erano la stessa striscia
- **Tipografia**: Bricolage Grotesque (display) · Instrument Sans (testo) · IBM Plex Mono (**ogni cifra**)
- **Firma**: Il Nastro — una sessione, un filo; tinta dal voto, larghezza dai minuti

**Comportamento nativo:** viewport `viewport-fit=cover` e altezze in `dvh`;
variabili `--safe-*` dagli `env(safe-area-inset-*)`; `overscroll-behavior-y:
none`, `-webkit-touch-callout: none`, `-webkit-user-drag: none` e selezione del
testo spenta *sui comandi* ma viva su trame e note; `touch-action:
manipulation` sugli interattivi (via i 300 ms del doppio tap) e riscontro
immediato con `:active`; area di tocco portata a 44px sui comandi isolati che
stavano sotto, con `.tap-target` che allarga il bersaglio senza allargare il
disegno. Le transizioni fra viste usano la **View Transitions API** nativa —
`document.startViewTransition` per i fogli, `viewTransition` di React Router per
le rotte — quindi GPU, zero libreria, e niente movimento con
`prefers-reduced-motion`.

Due direttive della ricetta «app nativa» restano **non applicate, di proposito**:
`user-scalable=no` (toglie l'ingrandimento a chi ne ha bisogno: WCAG 1.4.4) e
`skipWaiting()` automatico del service worker (una SPA che scambia il worker a
metà sessione serve mezza release vecchia e mezza nuova; qui l'aggiornamento si
offre e si accetta — vedi `components/UpdatePrompt`).

**Movimento:** un solo momento curato (il Nastro che si srotola). Niente
micro‑animazioni ovunque: rispetto di `prefers-reduced-motion` sempre.

**Vetro e sfocatura:** solo dove separano davvero due piani (barre fisse,
fogli modali). Mai come decorazione.

**Impostazioni a due livelli:** un indice di righe raggruppate (icona, titolo,
sottotitolo, freccia) e una schermata per volta. Le sezioni sono le stesse di
prima; quello che cambia è che per cambiare accento non si passa più davanti a
due chiavi API e al controllo genitori.

**Accessibilità:** ogni coppia testo/sfondo ≥ WCAG AA, verificata da script —
oggi **136 coppie, zero fallimenti**, con `npm run contrast`. Lo script legge i
valori veri da `src/index.css`, compone le trasparenze sul fondo giusto e
fallisce con codice 1 se qualcosa scende sotto soglia: prima la riga qui sopra
era una promessa sulla parola, ed è il tipo di promessa che si rompe per prima
quando il tema cambia — è successo con i grigi lillà del vecchio fondo, che
erano leggibili sulla carta e no sullo schermo. Alla prima esecuzione ha
trovato sette coppie fuori norma, tutte corrette.

Focus ring visibile, navigazione da tastiera, `aria-label` su ogni controllo.
L'anello di fuoco sta sulla forma che si tocca: un campo dentro un contenitore
che lo mostra per lui (la pillola della ricerca) non disegna anche il proprio,
o si vedrebbero due bordi uno dentro l'altro.

Il player ha una **palette propria** (§3.6) e quindi coppie proprie, tenute allo
stesso standard: il rosso di errore è sdoppiato in `--pv-accent-2` per bordi e
riempimenti e `--pv-accent-2-text` per ciò che si legge, perché il primo si ferma
a 3.41:1 — abbastanza per un bordo, non per del testo. Vale anche il resto della
regola: comandi da tastiera completi (spazio, frecce, `m`, `f`, `c`), `Esc` e
focus trap sul menu impostazioni come su ogni altro foglio, e la barra di
avanzamento esposta come `slider` con la posizione leggibile.

---

## 5. Architettura

```
src/
  components/     UI riusabile (Nastro, PosterArt, sheet, saghe, timeline,
                  maratona, prossimo capitolo, persone, filtri, condivisione,
                  QR, obiettivi, controllo genitori)
  pages/          Home · Libreria · Saghe · Scopri · Dati · Critico · Player ·
                  Canali · Diagnostica
  store/          Zustand: libreria, saghe, maratona, promemoria, obiettivi,
                  layout della Home, controllo genitori, account Xtream,
                  impostazioni, UI
  lib/            tmdb · sagas · universes · upcoming · anthropic · backup ·
                  search · filters · recommend · goals · parental · accents ·
                  share · stats · achievements · notify · errorLog · selfTest ·
                  xtream · externalPlayer
  player/         modulo autonomo: hooks · services · components · styles
ponte/            il programma per Cloudflare: lettore di pagine e ponte Xtream
docs/             questa specifica
```

**Scelte e motivo**

- **Client‑only, dati sul dispositivo** — nessun server significa nessuna
  raccolta dati, nessun costo, nessun account. Il prezzo è la sincronizzazione,
  risolta per ora con esporta/importa.
- **Libreria, diario e cronologia del lettore su IndexedDB** (`lib/durable.ts`),
  con una copia in memoria caricata prima che l'app parta: gli store leggono in
  modo sincrono come quando stavano in `localStorage`, ma senza il suo tetto di
  circa 5 MB e senza serializzare tutto a ogni scrittura. Il passaggio è
  automatico al primo avvio e ripetibile: si copia, si rilegge, si confronta, e
  solo allora l'originale diventa una copia di sicurezza (`cinemate:pre-idb:*`)
  che si cancella da sola dopo cinque avvii senza errori e una settimana. Fino
  ad allora la Diagnostica la mostra e la sa ripristinare. Senza IndexedDB si
  resta su `localStorage`; se i dati erano su IndexedDB e un avvio non lo apre,
  l'app non scrive niente invece di ripartire da una libreria vuota.
  Impostazioni, chiavi e preferenze — pochi byte — restano in `localStorage`.
- **Chiavi API personali dell'utente**, salvate solo sul dispositivo.
- **TMDB** come unica fonte di catalogo (+ JustWatch per la disponibilità).
- **Zustand** invece di Redux: lo stato è piccolo, la cerimonia non serve.
- **Cache**: i dati TMDB per titolo cambiano di rado → cache in memoria con TTL
  (6h per le date di uscita) e nessuna richiesta ripetuta a ogni render. Saghe e
  universi vanno oltre e si salvano su `localStorage` (7 giorni per gli universi,
  senza scadenza per le collezioni), così la pagina Saghe funziona anche senza
  rete e senza chiave: la chiave serve a *scoprire* saghe nuove, non a leggere lo
  scaffale. Le sinossi dei singoli capitoli non entrano nella cache — non sono
  mai mostrate e occuperebbero spazio che serve alla libreria.
- **Un solo punto per il filtro genitori.** Ogni superficie di navigazione legge
  `useVisibleItems`, non la libreria grezza. Statistiche, diario ed
  esporta/importa restano volutamente sulla lista intera: un export filtrato
  toglierebbe metà libreria dal file, che è una perdita di dati travestita da
  controllo genitori.
- **Il player è un modulo separato** (`src/player/`) con tipi propri e chiavi
  `localStorage` proprie (prefisso `ppv:`): non scrive nella libreria né nel
  diario, e l'unico punto di contatto è `fromLibrary.ts`, che traduce un titolo
  in contenuto riproducibile. Così una funzione grossa e opzionale non si
  intreccia con il cuore dell'app, e la sua palette scura non contamina il tema.
  Corollario pratico: `hls.js` da solo pesa più di tutto il resto dell'app, per
  cui la rotta è a caricamento differito e l'avvio di chi non apre il player
  resta identico a prima.
- **Gli elenchi Xtream si scaricano interi e si tengono.** Il protocollo non sa
  cercare: o tutto o niente, e tutto sono decine di migliaia di voci. Si scaricano
  uno alla volta e stanno su IndexedDB per una settimana. Passato un giorno, i
  canali si aggiornano quando apri la pagina, e film e serie quando ne cerchi uno
  che nella copia non c'è. Quelli letti da un file restano finché non se ne carica
  un altro. Il codice che parla con il server arriva solo al primo uso: chi non ha
  un account non lo scarica.
- **Due passate di sincronizzazione**, entrambe in background e una alla volta:
  la prima collega i titoli a TMDB, la seconda chiede a quale collezione
  appartiene ogni film e scarica la collezione una volta sola. Un film che
  risulta standalone viene scritto come `collectionId: null`, ed è questo che
  impedisce di richiederlo per sempre.

**Se un giorno servisse il multi‑dispositivo:** Supabase con Row Level Security,
un record per utente, sincronizzazione a livello di evento del diario (non di
libreria intera) per evitare conflitti.

---

## 6. Roadmap

**Fatto** ✅ — libreria, diario, traguardi, anno in rassegna, Nastro, roulette,
in arrivo, copertine e dati TMDB automatici, provider legali, esporta/importa,
identità visiva, pubblicazione web installabile, pagina **Scopri**, **saghe e
collezioni** con i tre ordini di visione, **maratona**, **continua la storia**,
**universi e timeline**, **pagine di attori e registi**, **calendario
Prossimamente** con promemoria ed **esportazione .ics**, **ricerca raggruppata**, statistiche su attori e
registi, badge di saga e di genere, **player per le sorgenti proprie** (§3.6),
**filtri avanzati** (studio, paese, audio, qualità, durata, voti), **correzione
degli errori di battitura**, **ricerca in linguaggio naturale**, **riassunto
senza spoiler**, **traduzione della sinossi**, righe **Per te / Più visti /
Ultimi aggiunti / Simili sul tuo scaffale**, **obiettivi personali**, **tinte
d'accento e Home riordinabile**, **condivisione di liste e codice QR**, **liste personali e intelligenti**,
**importazione da Letterboxd, Trakt, IMDb e TV Time**, **riassunto «Nelle
puntate precedenti»**, **il tuo palato**, **stasera in due**, **questo o quello**, **quale abbonamento
conviene**, **diario a quadretti con «un anno fa» e con chi/dove**, **l'anno come immagine 9:16 e 1:1**, **scorciatoie, condivisione verso l'app e numero sull'icona**, **tracce e ritardo dei sottotitoli per serie**,
**controllo genitori**, **diagnostica con test e log errori**, **Xtream: «Guarda»
che cerca nel tuo elenco, e i canali in diretta** (§3.6-bis), **apri sul
servizio**, **navigazione da telecomando** e **copertina larga nella scheda**, e
nel player **gesture**, **buffer adattivo** e **host con test
velocità, priorità automatica e bilanciamento**.

**Prossimo (Essenziale)** — niente. Con "apri sul servizio" l'ultima voce
essenziale è chiusa: quello che resta qui sotto è utile, non necessario, e
nessuna delle tre è un buco che si sente usando l'app.

**Poi (Utile)**
1. Universi costruiti a mano dall'utente, oltre a quelli da keyword
2. Dieci proposte da scegliere, con costo, rischio e regole: [`docs/IDEE.md`](IDEE.md)

**Futuro**
5. Sync cloud con account
6. Ricerca per immagine

---

## 6-bis. Fuori perimetro, e perché

Richieste ricorrenti che restano deliberatamente fuori. Non sono "non fatte":
sono decise.

| Richiesta | Perché no |
|---|---|
| Account, profili multipli, sync fra dispositivi, logout remoto | Presuppongono un backend. Oggi non c'è server, quindi non c'è raccolta dati, nessun costo e nessun account: il prezzo è la sincronizzazione, risolta con esporta/importa — e, per un titolo o una lista, con un link o un codice QR (§3.9). Vedi §5 per come si farebbe se servisse |
| **Controllo genitori a prova di ragazzino** | Il filtro per età c'è (§3.9) e fa il suo lavoro, ma vive in `localStorage` sul dispositivo che il ragazzino ha in mano: chi sa aprire gli strumenti per sviluppatori lo azzera. Il PIN è salato e hashato, quindi non è *leggibile*, ma è una serratura da armadietto. Renderla una cassaforte è la stessa richiesta della riga sopra: serve un account e un server |
| **Scorciatoie Siri, app per Apple Watch, luminosità dello schermo** | Non sono decisioni di prodotto, sono confini della piattaforma. CineMate è una pagina web installabile: Siri e watchOS richiedono un'app nativa firmata e distribuita sull'App Store, e nessuna API del browser tocca la retroilluminazione (una pagina che potesse abbassarti lo schermo potrebbe anche nascondersi). La gesture della luminosità nel player agisce sull'immagine, e lo dice |
| Recensioni pubbliche, follow, classifiche fra utenti | Stessa ragione: richiedono un servizio condiviso. Il diario resta privato per scelta |
| Ricerca per personaggio | TMDB non espone un indice dei personaggi: esistono solo come ruolo dentro ai crediti di un titolo |

---

## 7. Regole di prodotto

1. **Nessuna funzione perché va di moda.** Se non risolve un problema reale,
   finisce in "Futura" o non esiste.
2. **Ogni consiglio dichiara il perché.** Un suggerimento senza motivazione è
   pubblicità.
3. **Niente pattern che trattengono.** L'app deve farti *scegliere in fretta*,
   non farti restare.
4. **I dati sono dell'utente.** Esportabili in un file leggibile, sempre.
5. **Il player riproduce, non procura.** Le sorgenti le indichi tu; quello che
   ci metti dentro è una tua scelta, esattamente come per un lettore installato
   sul computer. Il Link Host (§3.3.1) non è un'eccezione ma la stessa regola
   spostata di un passo: cerca *solo* sui siti che hai scritto tu, e solo dopo
   che le tue sorgenti hanno dato niente. Xtream (§3.6-bis) pure: cerca solo
   nell'elenco del server che hai scritto tu, con il tuo account. L'app non
   contiene, non propone e non scopre alcun indirizzo per conto suo.
