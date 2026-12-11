// Bairische Sprüche (Einstellung „Mundart: Bairisch“).
//
// ENTWURF – vor der Freigabe von Muttersprachlern prüfen lassen. Schreibweise angelehnt an das
// Mittelbairische (Oberbayern, München); Bairisch hat keine einheitliche Rechtschreibung.
// In Klammern hinter jedem Spruch steht die Bedeutung auf Hochdeutsch, für die Prüfer.
//
// Gleiche Felder und Kategorien wie in sprueche.js. Passt kein bairischer Spruch, kommt der hochdeutsche.

const M = ['morgen'];
const A = ['abend'];
const N = ['nacht'];
const MT = ['morgen', 'tag'];
const TA = ['tag', 'abend'];
const AN = ['abend', 'nacht'];
const MTA = ['morgen', 'tag', 'abend'];
const R = ['rain'];
const RS = ['rain', 'sleet'];
const SN = ['snow'];

export const BAIRISCH = {
  dry: [
    { t: 'Da Schirm bleibt zua.' },                                             // Der Schirm bleibt zu.
    { t: 'Passt scho.' },                                                       // Passt schon.
    { t: 'Koa Regn in Sicht.', lang: true },                                    // Kein Regen in Sicht.
    { t: 'Naus mit dir!', z: MT, minT: 3 },                                     // Raus mit dir!
    { t: 'Heid mim Radl.', z: M, minT: 3, lang: true },                         // Heute mit dem Fahrrad.
    { t: 'Biergartenwetter!', z: TA, minT: 18, lang: true },                    // Biergartenwetter!
    { t: 'A Hoibe im Biergartn.', z: A, minT: 18 },                             // Eine Halbe (Bier) im Biergarten.
    { t: 'Schlaf guad – da Regn schlaft aa.', z: N, lang: true },               // Schlaf gut – der Regen schläft auch.
    { t: 'Pfiat di, Regn.', nass: true },                                       // Tschüss, Regen.
    { t: 'Kalt, aber trocka.', maxT: 3 },                                       // Kalt, aber trocken.
    { t: 'Haubn auf!', z: MTA, maxT: 3 },                                       // Mütze auf!
    { t: 'Saukalt heid.', z: MTA, maxT: -3 },                                   // Sehr kalt heute.
    { t: 'Obacht, glatt!', z: MTA, maxT: 0, nass: true },                       // Vorsicht, glatt!
  ],

  comingSoon: [
    { t: 'Jetz pressiert’s!' },                                                 // Jetzt eilt es!
    { t: 'Fenster zua!', nass: false },                                         // Fenster zu!
    { t: 'Wäsch rei – aber zackig!', z: MTA, nass: false, minT: 3 },            // Wäsche rein – aber schnell!
    { t: 'Glei schneibt’s.', p: SN },                                           // Gleich schneit es.
  ],

  comingLater: [
    { t: 'Koa Stress. No ned.' },                                               // Kein Stress. Noch nicht.
    { t: 'Schirm eipacka.', z: MTA, p: RS },                                    // Schirm einpacken.
    { t: 'A Weißwurscht geht se no aus.', z: M },                               // Eine Weißwurst geht sich noch aus (reicht noch).
    { t: 'Erst amoi a Kaffee.', z: MT },                                        // Erst einmal ein Kaffee.
  ],

  heavyComing: [
    { t: 'Bleib dahoam. Ehrlich.' },                                            // Bleib zu Hause. Ehrlich.
    { t: 'Kellerfenster zua.', p: R },                                          // Kellerfenster zu.
  ],

  light: [
    { t: 'Hoib so wuid.' },                                                     // Halb so wild.
    { t: 'Bloß a bisserl feicht.', p: R },                                      // Nur ein bisschen feucht.
    { t: 'Mia san ned aus Zucker.', p: RS },                                    // Wir sind nicht aus Zucker.
    { t: 'A paar Flankerl.', p: SN },                                           // Ein paar Schneeflocken.
  ],

  moderate: [
    { t: 'Sauwetter.' },                                                        // Mistwetter.
    { t: 'Des werd nass.', p: RS },                                             // Das wird nass.
    { t: 'Wirtshauswetter.', z: TA },                                           // Wirtshauswetter.
    { t: 'Dahoam is’ am scheenstn.', z: AN },                                   // Daheim ist es am schönsten.
    { t: 'Es schneibt.', p: SN },                                               // Es schneit.
  ],

  heavy: [
    { t: 'Bei dem Wetter jagt ma koan Hund naus.' },                            // Bei dem Wetter jagt man keinen Hund raus.
    { t: 'Es schütt wia aus Kübeln.', p: R },                                   // Es schüttet wie aus Kübeln.
    { t: 'Bleib bloß dahoam.', z: MTA },                                        // Bleib bloß zu Hause.
  ],

  extreme: [
    { t: 'Nix wia nei ins Trockene!' },                                         // Nichts wie rein ins Trockene!
  ],

  long: [
    { t: 'Der hockt si fest.' },                                                // Der (Regen) setzt sich fest.
    { t: 'Des werd heid nix mehr.', z: TA },                                    // Das wird heute nichts mehr.
    { t: 'Koa schlechts Wetter – bloß ’s falsche Gwand.', p: RS },              // Kein schlechtes Wetter – nur die falsche Kleidung.
  ],
};
