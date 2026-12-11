# Mundart-Sprüche (geparkt)

Stand 11.12.2026: Die Einstellung „Mundart“ ist aus der App genommen (App-Version 82). Die Idee ist
nicht verworfen, sondern geparkt – die Sprüche liegen hier, falls sie später wieder kommen.

## Inhalt

| Datei | Inhalt |
|---|---|
| `sprueche-platt.js` | 37 plattdeutsche Sprüche (Nordniedersächsisch) |
| `sprueche-bairisch.js` | 33 bairische Sprüche (Oberbayern, München) |
| `sprueche-wienerisch.js` | 31 wienerische Sprüche mit Schmäh |
| `sprueche-schwyzerdeutsch.js` | 33 schweizerdeutsche Sprüche (Zürichdeutsch) |
| `MUNDART-SPRUECHE.md` | Alle 153 Sprüche als Liste mit Übersetzung, Wetterlage und Bedingungen |

Alle Sprüche sind ein **Entwurf** und wurden nie von Muttersprachlern geprüft.

## Wieder einbauen

Der letzte Stand mit eingebauter Mundart ist Commit `2d7b45a` auf `main` (App-Version 81; eingeführt
in PR 56–58). Am einfachsten diesen Stand als Vorlage nehmen:

1. Die vier `sprueche-*.js` zurück ins Hauptverzeichnis legen und in `sw.js` in die `SHELL`-Liste aufnehmen.
2. In `sprueche.js` die Dateien importieren, eine Tabelle `MUNDARTEN` anlegen und `spruch()` um den
   Parameter `mundart` erweitern: erst passende Sprüche der Mundart, sonst die hochdeutschen.
3. In `app.js` `tagFor` um `mundart: store.get('mundart', '')` ergänzen, dazu Auswahl und Speichern
   (Schlüssel `rainradar.mundart`); in `index.html` die Zeile „Mundart“ mit Auswahlliste unter „Sprüche“.
4. Cache-Version in `sw.js` und `APP_VERSION` in `app.js` erhöhen.

`git show 2d7b45a:app.js` (bzw. `index.html`, `sprueche.js`, `styles.css` für `.picker`) zeigt den alten Code.
