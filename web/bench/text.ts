/** Every character of the Italian Windows keyboard, inside real sentences. */
const SENTENCES = [
  "Perché il gatto dorme già così tanto? Sarà l'età, o forse è più furbo di noi: chissà!",
  'Scrivi a "info@esempio.it" entro le 18:30; il biglietto #42 costa 7,50€ (-20% con lo sconto).',
  "Lunedì andrò a Forlì, giovedì no. Però là c'è un caffè che fa 3 dolci al giorno & 1 torta.",
  "Il codice usa {chiavi}, [liste], a+b=c, x<y, y>z, 2*3, 1/2, C:\\dati, ^, |, _, £9, §4 e 21°.",
  "La façade è vecchia, ma Zoe, Kurt, Wanda, Yuri, Jacopo, Quinto e Xenia vivono lì da anni.",
];

export const TEXT = SENTENCES.join(" ").slice(0, 300).trimEnd();

/** Code as it is typed: Enter at the end of a line, and an indentation that comes by itself. */
export const CODE = Array.from(
  { length: 12 },
  (_, at) => `if (a[${at}] > 2) {\n  b = "x" + 5;\n}`,
).join("\n");
