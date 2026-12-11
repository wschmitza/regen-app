// Plattdeutsche Sprüche (Einstellung „Mundart: Platt“).
//
// ENTWURF – vor der Freigabe von Muttersprachlern prüfen lassen. Schreibweise angelehnt an das
// Nordniedersächsische (Hamburg, Holstein, Ostfriesland); Platt hat keine einheitliche Rechtschreibung.
// In Klammern hinter jedem Spruch steht die Bedeutung auf Hochdeutsch, für die Prüfer.
//
// Gleiche Felder und Kategorien wie in sprueche.js. Bewusst weniger Sprüche als auf Hochdeutsch:
// Passt in einer Lage kein Platt-Spruch, nimmt die App den hochdeutschen.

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

export const PLATT = {
  dry: [
    { t: 'Allens dröög.' },                                                     // Alles trocken.
    { t: 'De Paraplü blifft to.' },                                             // Der Schirm bleibt zu.
    { t: 'Rut mit di!', z: MT, minT: 3 },                                       // Raus mit dir!
    { t: 'Wäsch kann rut.', z: MT, minT: 8, lang: true, nass: false },          // Wäsche kann raus.
    { t: 'Hüüt mit dat Fohrrad.', z: M, minT: 3, lang: true },                  // Heute mit dem Fahrrad.
    { t: 'Dröög na Huus.', z: AN },                                             // Trocken nach Hause.
    { t: 'Grill an, Lüüd!', z: A, minT: 16, lang: true },                       // Grill an, Leute!
    { t: 'Slaap goot – de Regen slöppt ok.', z: N, lang: true },                // Schlaf gut – der Regen schläft auch.
    { t: 'Eerst mol Pause dor baven.', nass: true },                            // Erst mal Pause da oben.
    { t: 'Kold, man dröög.', maxT: 3 },                                         // Kalt, aber trocken.
    { t: 'Mütz op!', z: MTA, maxT: 3 },                                         // Mütze auf!
    { t: 'Gröönkohlwedder.', z: TA, maxT: 3 },                                  // Grünkohlwetter.
    { t: 'Pass op, dat is glatt.', z: MTA, maxT: 0, nass: true },               // Pass auf, es ist glatt.
  ],

  comingSoon: [
    { t: 'Nu aber gau!' },                                                      // Jetzt aber schnell!
    { t: 'Finster to!', nass: false },                                          // Fenster zu!
    { t: 'Wäsch rin – aber gau!', z: MTA, nass: false, minT: 3 },               // Wäsche rein – aber schnell!
    { t: 'Gliek sneet dat.', p: SN },                                           // Gleich schneit es.
  ],

  comingLater: [
    { t: 'Keen Stress. Noch.' },                                                // Kein Stress. Noch.
    { t: 'Paraplü inpacken.', z: MTA, p: RS },                                  // Schirm einpacken.
    { t: 'Eerst mol Kaffe.', z: MT },                                           // Erst mal Kaffee.
  ],

  heavyComing: [
    { t: 'Bliev binnen. Würklich.' },                                           // Bleib drinnen. Wirklich.
    { t: 'Kellerfinster to.', p: R },                                           // Kellerfenster zu.
  ],

  light: [
    { t: 'Halv so wild.' },                                                     // Halb so wild.
    { t: 'Dat fisselt man blots.', p: R },                                      // Es nieselt nur.
    { t: 'Wi sünd ja nich ut Zucker.', p: RS },                                 // Wir sind ja nicht aus Zucker.
  ],

  moderate: [
    { t: 'Schietwedder.' },                                                     // Mistwetter.
    { t: 'Dat warrt natt.', p: RS },                                            // Das wird nass.
    { t: 'Gummistebelwedder.', z: MTA, p: RS },                                 // Gummistiefelwetter.
    { t: 'Tee mit Kluntjes.', z: AN },                                          // Tee mit Kandis.
    { t: 'Dat sneet.', p: SN },                                                 // Es schneit.
  ],

  heavy: [
    { t: 'Bi so’n Wedder jaagt man keen Hund rut.' },                           // Bei so einem Wetter jagt man keinen Hund raus.
    { t: 'Dat pladdert!', p: R },                                               // Es schüttet!
    { t: 'Land ünner.', p: R },                                                 // Land unter.
  ],

  extreme: [
    { t: 'Af in’t Dröge – nu!' },                                               // Ab ins Trockene – jetzt!
  ],

  long: [
    { t: 'Dat hett sik inricht.' },                                             // Es hat sich eingerichtet.
    { t: 'Dat warrt hüüt nix mehr.', z: TA },                                   // Das wird heute nichts mehr.
    { t: 'Keen slecht Wedder – blots verkehrt Tüüch.', p: RS },                 // Kein schlechtes Wetter – nur falsche Kleidung.
  ],
};
