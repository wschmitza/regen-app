// Schweizerdeutsche Sprüche (Einstellung „Mundart: Schwyzerdütsch“).
//
// ENTWURF – vor der Freigabe von Muttersprachlern prüfen lassen. Schreibweise angelehnt an das
// Zürichdeutsche (größte Sprechergruppe); Bern, Basel oder St. Gallen klingen teils anders
// (z. B. „nöd“ in Zürich, „nid“ in Bern). Schweizerdeutsch hat keine einheitliche Rechtschreibung.
// In Klammern hinter jedem Spruch steht die Bedeutung auf Hochdeutsch, für die Prüfer.
//
// Gleiche Felder und Kategorien wie in sprueche.js. Passt kein schweizerdeutscher Spruch, kommt der hochdeutsche.

const M = ['morgen'];
const T = ['tag'];
const A = ['abend'];
const N = ['nacht'];
const MT = ['morgen', 'tag'];
const TA = ['tag', 'abend'];
const AN = ['abend', 'nacht'];
const MTA = ['morgen', 'tag', 'abend'];
const R = ['rain'];
const RS = ['rain', 'sleet'];
const SN = ['snow'];

export const SCHWYZERDEUTSCH = {
  dry: [
    { t: 'De Schirm blibt zue.' },                                              // Der Schirm bleibt zu.
    { t: 'Chunnt guet.' },                                                      // Kommt gut (wird schon).
    { t: 'Kei Räge in Sicht.', lang: true },                                    // Kein Regen in Sicht.
    { t: 'Gang use!', z: MT, minT: 3 },                                         // Geh raus!
    { t: 'Hüt mit em Velo.', z: M, minT: 3, lang: true },                       // Heute mit dem Fahrrad.
    { t: 'Znüni dusse.', z: M, minT: 10 },                                      // Vormittagspause draußen.
    { t: 'Zvieri uf em Balkon.', z: T, minT: 14 },                              // Nachmittagsimbiss auf dem Balkon.
    { t: 'Badiwätter!', z: T, minT: 24, lang: true },                           // Freibadwetter!
    { t: 'Cervelat uf de Grill.', z: A, minT: 16, lang: true },                 // Grillwurst auf den Grill.
    { t: 'Apéro dusse.', z: A, minT: 16 },                                      // Aperitif draußen.
    { t: 'Schlaf guet – de Räge schlaft au.', z: N, lang: true },               // Schlaf gut – der Regen schläft auch.
    { t: 'Uf Widerluege, Räge.', nass: true },                                  // Auf Wiedersehen, Regen.
    { t: 'Chalt, aber troche.', maxT: 3 },                                      // Kalt, aber trocken.
    { t: 'Chappe aa!', z: MTA, maxT: 3 },                                       // Mütze auf!
    { t: 'Fonduewätter.', z: AN, maxT: 3 },                                     // Fonduewetter.
    { t: 'Uufpasse, s isch glatt.', z: MTA, maxT: 0, nass: true },              // Aufpassen, es ist glatt.
  ],

  comingSoon: [
    { t: 'Jetzt pressierts!' },                                                 // Jetzt eilt es!
    { t: 'Fänschter zue!', nass: false },                                       // Fenster zu!
    { t: 'D Wösch ine – aber gschwind!', z: MTA, nass: false, minT: 3 },        // Die Wäsche rein – aber schnell!
    { t: 'Gli schneits.', p: SN },                                              // Gleich schneit es.
  ],

  comingLater: [
    { t: 'Kei Stress. No nöd.' },                                               // Kein Stress. Noch nicht.
    { t: 'Schirm iipacke.', z: MTA, p: RS },                                    // Schirm einpacken.
    { t: 'Zersch no es Kafi.', z: MT },                                         // Zuerst noch ein Kaffee.
  ],

  heavyComing: [
    { t: 'Blib dihei. Ehrlich.' },                                              // Bleib daheim. Ehrlich.
    { t: 'Chällerfänschter zue.', p: R },                                       // Kellerfenster zu.
  ],

  light: [
    { t: 'Halb so schlimm.' },                                                  // Halb so schlimm.
    { t: 'Es tröpfelet nur.', p: R },                                           // Es tröpfelt nur.
    { t: 'Mir sind nöd us Zucker.', p: RS },                                    // Wir sind nicht aus Zucker.
    { t: 'Es schneielet.', p: SN },                                             // Es schneit leicht.
  ],

  moderate: [
    { t: 'Hudelwätter.' },                                                      // Mistwetter.
    { t: 'Es schiffet.', p: R },                                                // Es regnet (kräftig).
    { t: 'Gummistiifelwätter.', z: MTA, p: RS },                                // Gummistiefelwetter.
    { t: 'Raclette-Abig.', z: AN },                                             // Raclette-Abend.
    { t: 'Es schneit.', p: SN },                                                // Es schneit.
  ],

  heavy: [
    { t: 'Bi dem Wätter jagt mer kei Hund use.' },                              // Bei dem Wetter jagt man keinen Hund raus.
    { t: 'Es schiffet wie verruckt.', p: R },                                   // Es schüttet wie verrückt.
    { t: 'Blib bloss dinne.', z: MTA },                                         // Bleib bloß drinnen.
  ],

  extreme: [
    { t: 'Nüt wie ine is Troche!' },                                            // Nichts wie rein ins Trockene!
  ],

  long: [
    { t: 'De Räge hät sich iigrichtet.' },                                      // Der Regen hat sich eingerichtet.
    { t: 'Hüt wird das nüt meh.', z: TA },                                      // Heute wird das nichts mehr.
    { t: 'Kei schlächts Wätter – nur falschi Chleider.', p: RS },               // Kein schlechtes Wetter – nur falsche Kleider.
  ],
};
