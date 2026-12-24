/** What each simulated learner types. The two directions use the same texts. */
export const TEXTS = {
  // Only the six letters of the first day: i s a m e t.
  first: [
    "sette siamesi e sei matasse",
    "mamma mette a siesta i siamesi",
    "mamma sistema tasse e temi",
  ],
  // Sixteen letters, with "g" and "u" just arrived.
  twentieth: [
    "oggi il gatto grigio legge il giornale sul tappeto di nonna",
    "poi guarda la pioggia e gira la pagina con un colpo di coda",
    "a giugno la luna sorge tardi e gli alti pini sognano la neve",
    "ogni viaggio lungo comincia dal sentiero dietro la collina",
    "la nonna taglia il pane e mangia un grappolo di uva matura",
    "gli amici del paese vanno al mare e tornano a luglio passato",
  ],
  // Every letter, and sentences full of the pair of the day: "gl".
  finished: [
    "Meglio uno sbaglio oggi che un consiglio domani.",
    "La zia taglia la torta a metà e sceglie la metà migliore.",
    "Voglio quegli occhiali: con questi vedo solo bottiglie.",
    "Chi si sveglia alle 7 raccoglie l'aglio, gli altri l'odore.",
    "Perché togliere gli scogli? Così il mare non ha più appigli.",
    "Però il coniglio è saggio: se il figlio russa, lui veglia.",
  ],
} as const;
