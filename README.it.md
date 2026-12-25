# Battuta

Battuta insegna a scrivere senza guardare la tastiera, giocando: una pallina rimbalza sulle parole e sale una scala di gradini. Funziona nel browser, in italiano e in inglese, e si installa sul proprio server.

[Read in English](README.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/pictures/it/path-dark.webp">
  <img src="docs/pictures/it/path.webp" alt="Il percorso: una scala, con un gradino per ogni esercizio. La pallina è sul prossimo, che ha un pulsante per cominciare." width="100%">
</picture>

## Che cosa c’è

- **Il percorso**: 70 unità, da F e J fino a testi interi, in tappe da uno a tre minuti. Se sai già un’unità, vinci la sua sfida e la salti.
- **I rami dopo il percorso**: dattilografia, codice in nove linguaggi, libri interi, ufficio, numeri, scioglilingua, terminale, nomi e luoghi.
- **Punti e negozio**: palline, metronomi, colori, suoni e caratteri, che compri con i punti degli esercizi. Non si paga niente.
- **Prove ufficiali**: due minuti su un testo che non hai mai scritto. Danno un grado, da Largo a Prestissimo, e ogni tre mesi comincia una nuova stagione.
- **Gli altri sul tuo server**: sfide a distanza, gare dal vivo fino a otto persone, classifiche per chi vuole entrarci.
- **Libero**: test di velocità, tre giochi, codice e testi tuoi.
- **I tuoi numeri**: velocità, lettere giuste su 100, coppie di lettere lente, e dove perdi tempo.
- **Le tue dita**: puoi dire che ne usi meno di dieci, o una mano sola. Il percorso e le mani disegnate si adattano.
- **Nove tastiere**: italiana, britannica, americana e US International, una per ogni sistema in cui cambiano.

Il percorso funziona anche offline. Per cominciare a scrivere bastano meno di 180 KB.

| Una lezione | La fine di una tappa |
| --- | --- |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/it/lesson-dark.webp"><img src="docs/pictures/it/lesson.webp" alt="Una lezione: la riga da scrivere, la pallina sulla prossima lettera, e due mani che mostrano il dito da usare."></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/it/end-dark.webp"><img src="docs/pictures/it/end.webp" alt="La fine di una tappa: tre gradini con una stella ciascuno, e i punti dentro la pallina."></picture> |

| Un grado | Una gara dal vivo |
| --- | --- |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/it/rank-dark.webp"><img src="docs/pictures/it/rank.webp" alt="I gradi: ogni gradino ha un emblema e le parole al minuto che servono."></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/it/race-dark.webp"><img src="docs/pictures/it/race.webp" alt="Una gara dal vivo: quattro persone scrivono lo stesso testo, e una pallina per ognuna mostra a che punto è."></picture> |

## Provarla

Con Docker, sul tuo computer:

```sh
docker run --rm -p 8420:8080 -e BATTUTA_URL=http://localhost:8420 -v battuta:/data ghcr.io/imjstnickdev/battuta:latest
```

Poi apri <http://localhost:8420>: la pagina chiede un token, che trovi nel terminale. Quello che fai resta nel volume `battuta`.

Per costruirla da te, clona questa repository e lancia `docker compose -f compose.dev.yml up --build`. La prima volta ci mette qualche minuto.

## Installarla

Servono un piccolo server con Docker, un dominio e un reverse proxy con HTTPS, come Nginx Proxy Manager. Battuta è un solo container, 10 MB da scaricare, con un volume per i dati.

[La guida](docs/install.md) (in inglese) va da una cartella vuota al primo invito. Poi spiega backup, aggiornamenti e cambio di indirizzo.

**Che cosa salva.** I tuoi esercizi, con il momento in cui premi ogni tasto, restano sul tuo server. Puoi scaricarli o cancellarli. In Battuta gli admin non vedono che cosa scrivono gli altri, né come, ma chi ha accesso al server può aprirne i file. Non ci sono telemetria né e-mail. Solo i promemoria usano un servizio esterno, quello del tuo browser, e solo se li chiedi. Se la installi per altri, c’è un’[informativa sulla privacy](docs/privacy.md#linformativa-in-italiano) da compilare.

## Cambiarla

Queste pagine sono in inglese.

| Se vuoi | Leggi |
| --- | --- |
| correggere una frase, o il codice | [CONTRIBUTING.md](CONTRIBUTING.md) |
| aggiungere una lingua o una tastiera, senza scrivere codice | [docs/translate.md](docs/translate.md) |
| sapere com’è fatta | [docs/architecture.md](docs/architecture.md) |
| sapere perché insegna così, con le fonti | [docs/research](docs/research/README.md) |
| sapere che cosa è stato controllato per l’accessibilità | [docs/accessibility.md](docs/accessibility.md) |
| sapere che cosa manca | [docs/roadmap.md](docs/roadmap.md) |
| segnalare un problema di sicurezza | [SECURITY.md](SECURITY.md) |

Il server è scritto in Rust con SQLite, l’app in TypeScript con Svelte.

## Licenza

Il codice è sotto [AGPL-3.0](LICENSE): se modifichi Battuta e la fai usare ad altri in rete, condividi con loro le modifiche. Parole, frasi e libri mantengono la licenza delle loro fonti, scritta accanto a ogni file in `content/`.

Battuta parte dalle idee di due progetti: [keyflow](https://github.com/Dinoopdas/keyflow) e [touch-typing-tutor](https://github.com/khangtu22/touch-typing-tutor). Non contiene codice di nessuno dei due.
