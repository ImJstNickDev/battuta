# Battuta

Una webapp da installare sul proprio server che insegna a scrivere senza guardare la tastiera, giocando: una pallina rimbalza sulle parole e sale una scala di gradini.

[Read in English](README.md)

![Il percorso: un gradino per ogni esercizio, e la pallina su quello di oggi](docs/pictures/path.png)

- **Un percorso lungo, a passi piccoli.** Da F e J a pagine intere, in tappe da uno a tre minuti. Premi spazio e comincia la prossima. Chi sa già una parte fa la sua sfida e la salta.
- **Poi si dirama.** Dattilografia, codice, libri, ufficio, numeri, scioglilingua, terminale, nomi e luoghi.
- **Un gioco fino in fondo.** Stelle, punti, negozio, giorni di fila, gradi e stagioni, sfide con gli amici, gare dal vivo. Niente costa soldi veri, mai.
- **Onesta.** Quanto ti sei allenato e quanto sei capace sono due scale separate, e un progresso si annuncia solo quando supera il rumore.
- **Veloce e leggera.** Tra il tasto e lo schermo non ci sono né rete né framework. La prima visita scarica meno di 180 KB, e funziona anche senza rete.
- **Privata.** I tempi dei tuoi tasti sono tuoi: puoi scaricarli o cancellarli quando vuoi. Nell’app gli admin non li vedono mai. Nessuna telemetria, e nessun servizio esterno finché qualcuno non chiede un promemoria.
- **In italiano e in inglese**, per l’interfaccia e per le parole da scrivere, con due impostazioni separate. Per [aggiungere una lingua](docs/translate.md) non serve scrivere codice.

Ogni scelta ha le sue ragioni e le sue fonti in [docs/research](docs/research/README.md) (in inglese).

## Installarla

Servono un piccolo server con Docker, un dominio e un reverse proxy con HTTPS come Nginx Proxy Manager. È un solo container da circa 20 MB, con i dati in una sola cartella: nessun altro database, niente e-mail.

[La guida](docs/install.md) (in inglese) porta da una cartella vuota al primo invito, e poi spiega backup, aggiornamenti e ripristini.

Per darle un’occhiata sul tuo computer, clona il repository, lancia questo comando e apri <http://localhost:8420>:

```sh
docker compose -f compose.dev.yml up --build
```

## Lavorarci

```sh
docker compose -f compose.dev.yml up --build --watch web server # si ricarica a ogni modifica
```

Senza Docker servono [pnpm](https://pnpm.io) e [Rust](https://rustup.rs). Il resto è in [CONTRIBUTING.md](CONTRIBUTING.md) (in inglese).

## Licenza

Il codice è sotto [AGPL-3.0](LICENSE): se modifichi Battuta e la fai usare ad altri in rete, condividi con loro le modifiche. Parole e frasi mantengono la licenza delle loro fonti, indicata accanto a ogni file in `content/`.

Battuta parte dalle idee di due progetti: [keyflow](https://github.com/Dinoopdas/keyflow) e [touch-typing-tutor](https://github.com/khangtu22/touch-typing-tutor). Non contiene codice di nessuno dei due.
