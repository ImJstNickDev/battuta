/** Every character of the Italian Windows keyboard, inside real sentences. */
const SENTENCES = [
  "Perché il gatto dorme già così tanto? Sarà l'età, o forse è più furbo di noi: chissà!",
  'Scrivi a "info@esempio.it" entro le 18:30; il biglietto #42 costa 7,50€ (-20% con lo sconto).',
  "Lunedì andrò a Forlì, giovedì no. Però là c'è un caffè che fa 3 dolci al giorno & 1 torta.",
  "Il codice usa {chiavi}, [liste], a+b=c, x<y, y>z, 2*3, 1/2, C:\\dati, ^, |, _, £9, §4 e 21°.",
  "La façade è vecchia, ma Zoe, Kurt, Wanda, Yuri, Jacopo, Quinto e Xenia vivono lì da anni.",
];

export function benchText(length: number): string {
  let text = "";
  while (text.length < length) text += `${SENTENCES.join(" ")} `;
  return text.slice(0, length).trimEnd();
}
