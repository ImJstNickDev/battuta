/** Words and sentences for the stops that have no text of their own, written for this prototype. */

const WORDS = `
a ai al alla alle allora alto amica amico amore anche ancora andare anima anno aprire aria arrivo
asta attesa avere bacio bagno balcone bambina bambino banca barca basta battuta bello bene bianco
bosco bravo buio buono caldo calma campo cane canto capire cappello carta casa cena centro cercare
che chi chiaro chiave cielo cinque colore come con correre corsa cosa cotone cucina cuore da
dado dare data del delta dente dentro di dieci diritto dito dolce domani donna dopo dormire dove
due e entrare erba esame esatto esiste essere est estate fame famiglia farina fatto felice ferro
festa figlio filo fine finestra fiore fiume foglia forma forno forse forte forza foto freddo fresco
fretta fuoco fuori gatto gelato gente gioco giorno giro gita giusto gomma grande grano grazie
gruppo guida gusto hotel idea ieri il in inizio inverno io isola lago latte lavoro legge leggere
legno lento letto libro limone lingua lontano luce luna lungo luogo ma maestra maestro magia mai
mamma mano mare marmo massa mattina matita me medio mela meno mente mercato mese metro mettere mia
miele minuto mio moda molto momento mondo monte morire mosca motore musica nave nebbia nemico neve
niente nome non nonna nord notte nove nube numero nuotare nuovo nuvola o oggi ogni olio ombra onda
opera ora orario orto osso otto ovest pace padre paese pagina pane panino pari parlare parola parte
passo pasta patente penna pensare per pera perdere pesce pezzo piano pianta piatto piazza piccolo
piede pieno pietra pioggia poco poi ponte porta posto potere prato premio prendere presto prima
pronto prova punto quadro quale quando quasi quattro questo quindi radio ragazza ragazzo ramo rana
regalo remo resto rete ridere riso ritmo riva rosa rosso rumore sabato sabbia sale salire salto
sangue sapere sasso scala scarpa scatola schiena scienza scrivere scuola se secondo sedia segno
segreto sei semi sempre sentire sera sereno sette settimana si siamo siete silenzio sistema sito
sole solo sonno sopra sorriso sotto spazio specchio sperare spesa spesso spiaggia stagione stanza
stare stella stesso storia strada strano studio subito succo sud sugo suo suono superare tasca
tasto tavolo tazza te teatro tema tempo tenere tenda terra testa testo tetto topo torre torta tra
tre treno triste trovare tutto uno uomo uovo usare uscire uva valle vaso vecchio vedere veloce
vento verde vero verso vestito vetro via viaggio vicino vino viola vita vivere voce volare volta
volto zaino zampa zero zio zona zucca zucchero
città perché più così però già giù metà caffè lunedì venerdì virtù verità andrò
jazz jeans kiwi koala taxi web weekend whisky xilofono yoga yogurt hockey
`
  .trim()
  .split(/\s+/u);

const SENTENCES = [
  "mario ama roma e roma ama mario",
  "marta sorrise a tre maestre attese",
  "stasera siamo tristi e stremati",
  "siamo rimasti tre ore a roma",
  "ieri sera tre sorsi e tre risate",
  "matteo somma tre e sette",
  "ti piace stare a casa",
  "pietro porta tre casse a casa",
  "compro sei torte a roma",
  "ieri pioveva e sono rimasto in casa",
  "non trovo niente in cantina",
  "ottavio racconta storie vere ai nipoti",
  "domani la nonna prepara la torta di mele",
  "il treno per torino parte alle nove",
  "le strade del centro sono piene di vetrine",
  "il cane dorme vicino alla porta",
  "dopo cena mio padre lava i piatti",
  "gli occhi del bambino brillano",
  "la barca torna in porto dopo la nebbia",
  "sabato abbiamo mangiato pane e olive",
  "il libro che ho letto era bellissimo",
  "anche oggi la biblioteca chiude tardi",
  "il profumo del pane riempie la piazza",
  "la famiglia di franco abita a firenze",
  "fuori fa freddo e il fuoco scalda la stanza",
  "la zuppa di zucca profuma di zenzero",
  "la città di notte è quieta",
  "questa è la verità e quella è una bugia",
  "quando arriva la primavera qui è una festa",
  "perché non resti qui fino a venerdì",
  "lunedì partirò presto e viaggerò da solo",
  "così la gioventù canterà fino al mattino",
  "il weekend giochiamo a hockey",
  "un taxi giallo corre per new york",
  "lo yogurt al kiwi piace a jack",
];

/** The same choice every time: a page must not change when it is opened again. */
function shuffled<Item>(items: readonly Item[], seed: number): Item[] {
  let state = seed + 1;
  const next = () => (state = (state * 48271) % 2147483647);
  return items
    .map((item) => [next(), item] as const)
    .toSorted(([a], [b]) => a - b)
    .map(([, item]) => item);
}

const writable = (text: string, letters: ReadonlySet<string>) =>
  Array.from(text).every((character) => character === " " || letters.has(character));

const has = (text: string, letters: string) =>
  Array.from(letters).some((letter) => text.includes(letter));

/** Words that these letters can write, the ones with the new letters first. */
export function wordsWith(letters: ReadonlySet<string>, fresh: string, seed: number): string[] {
  const all = shuffled(
    WORDS.filter((word) => word.length > 1 && writable(word, letters)),
    seed,
  );
  return [...all.filter((word) => has(word, fresh)), ...all.filter((word) => !has(word, fresh))];
}

/** Sentences with the new letters, then the others from the latest: they come in the order of the path. */
export function sentencesWith(letters: ReadonlySet<string>, fresh: string): string[] {
  const all = SENTENCES.filter((sentence) => writable(sentence, letters)).toReversed();
  return [...all.filter((each) => has(each, fresh)), ...all.filter((each) => !has(each, fresh))];
}

/** Lines as long as those of a book, made of words. */
export function linesOf(words: readonly string[], count: number, room = 52): string[] {
  const lines: string[] = [""];
  for (const word of words) {
    const line = lines.at(-1) ?? "";
    if (line.length + word.length + 1 <= room) lines[lines.length - 1] = `${line} ${word}`.trim();
    else if (lines.length < count) lines.push(word);
    else break;
  }
  return lines;
}
