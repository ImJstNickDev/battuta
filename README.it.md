# Battuta

Una webapp da installare sul proprio server che insegna a scrivere senza guardare la tastiera.

[Read in English](README.md)

> **Siamo all'inizio.** Ci sono le fondamenta: server, build, prove, immagini. Le lezioni non ci sono ancora. Oggi funziona una pagina con una riga da scrivere. Il [piano](docs/roadmap.md) dice che cosa arriva dopo.

## Che cosa sarà

- **Guidata.** Ogni giorno trovi pronta una sessione di dodici minuti, costruita su come scrivi tu.
- **Onesta.** Un progresso si annuncia solo quando supera il rumore. Due scale restano separate: quanto ti sei allenato e quanto sei capace.
- **Veloce.** Tra il tasto e lo schermo non ci sono né rete né framework. I calcoli si fanno nel browser; il server conserva soltanto i dati.
- **Leggera.** Una prima visita scarica meno di 180 KB, caratteri compresi, e il server intero sta in 30 MB.
- **Privata.** I tempi dei tuoi tasti sono tuoi: puoi scaricarli o cancellarli quando vuoi. Nell'app gli admin non li vedono mai. Nessuna telemetria.
- **In italiano e in inglese**, per l'interfaccia e per le parole da scrivere, con due impostazioni separate. Per [aggiungere una lingua](docs/translate.md) non serve scrivere codice.

Ogni scelta ha le sue ragioni e le sue fonti in [docs/research](docs/research/README.md) (in inglese).

## Installarla

Servono Docker, un dominio con HTTPS e un reverse proxy come Nginx Proxy Manager.

```sh
curl -O https://raw.githubusercontent.com/ImJstNickDev/battuta/main/compose.yml
curl -o .env https://raw.githubusercontent.com/ImJstNickDev/battuta/main/.env.example
# modifica .env, poi:
docker compose up -d
```

Un solo container serve la webapp e l'API sulla porta 8080, raggiungibile soltanto dal proxy. I dettagli sono in [docs/install.md](docs/install.md) (in inglese).

## Lavorarci

```sh
docker compose -f compose.dev.yml up --build                    # l'immagine vera, su http://localhost:8420
docker compose -f compose.dev.yml up --build --watch web server # si ricarica a ogni modifica
```

Senza Docker servono [pnpm](https://pnpm.io) e [Rust](https://rustup.rs). Il resto è in [CONTRIBUTING.md](CONTRIBUTING.md) (in inglese).

## Licenza

Il codice è sotto [AGPL-3.0](LICENSE): se modifichi Battuta e la fai usare ad altri in rete, condividi con loro le modifiche. Parole e frasi mantengono la licenza delle loro fonti, indicata accanto a ogni file in `content/`.

Battuta parte dalle idee di due progetti: [keyflow](https://github.com/Dinoopdas/keyflow) e [touch-typing-tutor](https://github.com/khangtu22/touch-typing-tutor). Non contiene codice di nessuno dei due.
