// Wienerische Sprüche mit Schmäh (Einstellung „Mundart: Wienerisch“).
//
// ENTWURF – vor der Freigabe von Muttersprachlern prüfen lassen. Wienerisch hat keine einheitliche
// Rechtschreibung; der Schmäh lebt von Ironie und gepflegtem Grant.
// In Klammern hinter jedem Spruch steht die Bedeutung auf Hochdeutsch, für die Prüfer.
//
// Gleiche Felder und Kategorien wie in sprueche.js. Passt kein wienerischer Spruch, kommt der hochdeutsche.

const A = ['abend'];
const N = ['nacht'];
const MT = ['morgen', 'tag'];
const TA = ['tag', 'abend'];
const AN = ['abend', 'nacht'];
const MTA = ['morgen', 'tag', 'abend'];
const R = ['rain'];
const RS = ['rain', 'sleet'];
const SN = ['snow'];

export const WIENERISCH = {
  dry: [
    { t: 'Schirm bleibt daham.' },                                              // Schirm bleibt zu Hause.
    { t: 'Passt eh.' },                                                         // Passt doch.
    { t: 'Ka Regen weit und breit.', lang: true },                              // Kein Regen weit und breit.
    { t: 'Schanigartenwetter.', z: TA, minT: 14 },                              // Wetter für den Gastgarten.
    { t: 'A Melange im Schanigarten.', z: MT, minT: 14 },                       // Ein Milchkaffee im Gastgarten.
    { t: 'Heurigenwetter.', z: A, minT: 16, lang: true },                       // Wetter für den Heurigen.
    { t: 'Schlaf guat, der Regen schlaft a.', z: N, lang: true },               // Schlaf gut, der Regen schläft auch.
    { t: 'Trocken – wird eh ned lang halten.', nass: true },                    // Trocken – wird ohnehin nicht lange halten.
    { t: 'Kalt is’, oba trocken.', maxT: 3 },                                   // Kalt ist es, aber trocken.
    { t: 'Haubn auf!', z: MTA, maxT: 3 },                                       // Mütze auf!
    { t: 'Es gfriert. Obacht.', z: MTA, maxT: 0, nass: true },                  // Es friert. Vorsicht.
  ],

  comingSoon: [
    { t: 'Jetzt oba schnö!' },                                                  // Jetzt aber schnell!
    { t: 'Fenster zua!', nass: false },                                         // Fenster zu!
    { t: 'Wäsch eina – oba schnö!', z: MTA, nass: false, minT: 3 },             // Wäsche herein – aber schnell!
    { t: 'Glei schneibt’s.', p: SN },                                           // Gleich schneit es.
  ],

  comingLater: [
    { t: 'Ka Stress. No ned.' },                                                // Kein Stress. Noch nicht.
    { t: 'Schirm einpacken. Sicher is sicher.', z: MTA, p: RS },                // Schirm einpacken. Sicher ist sicher.
    { t: 'A Melange geht si no aus.', z: MT },                                  // Ein Milchkaffee geht sich noch aus (reicht noch).
  ],

  heavyComing: [
    { t: 'Bleib daham. Ehrlich.' },                                             // Bleib zu Hause. Ehrlich.
    { t: 'Heut is ka Tag für draußen.', z: MTA },                               // Heute ist kein Tag für draußen.
  ],

  light: [
    { t: 'Wird scho ned so schlimm sein.' },                                    // Wird schon nicht so schlimm sein.
    { t: 'Is eh nur a Nieseln.', p: R },                                        // Ist ohnehin nur Nieseln.
    { t: 'Mir san ja ned aus Zucker.', p: RS },                                 // Wir sind ja nicht aus Zucker.
    { t: 'A paar Flankerl.', p: SN },                                           // Ein paar Schneeflocken.
  ],

  moderate: [
    { t: 'Grauslich.' },                                                        // Scheußlich.
    { t: 'Kaffeehauswetter.', z: TA },                                          // Kaffeehauswetter.
    { t: 'Des wird nass.', p: RS },                                             // Das wird nass.
    { t: 'Gemütlich daham.', z: AN },                                           // Gemütlich zu Hause.
    { t: 'Es schneibt.', p: SN },                                               // Es schneit.
  ],

  heavy: [
    { t: 'Weltuntergang. Nur nasser.' },                                        // Weltuntergang. Nur nasser.
    { t: 'Es schütt wia aus Kübeln.', p: R },                                   // Es schüttet wie aus Kübeln.
    { t: 'Da gehst ned freiwillig ausse.', z: MTA },                            // Da gehst du nicht freiwillig hinaus.
  ],

  extreme: [
    { t: 'Nix wie eine ins Trockene!' },                                        // Nichts wie hinein ins Trockene!
  ],

  long: [
    { t: 'Der bleibt jetzt. Wie die Verwandtschaft.' },                         // Der (Regen) bleibt jetzt. Wie die Verwandtschaft.
    { t: 'Heut wird’s nix mehr.', z: TA },                                      // Heute wird es nichts mehr.
    { t: 'Wenigstens regnet’s gleichmäßig.', p: R },                            // Wenigstens regnet es gleichmäßig.
  ],
};
