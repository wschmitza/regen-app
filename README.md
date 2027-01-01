# Regenzeit – Regen auf die Minute

Minimalistische Regen-Web-App fürs iPhone (PWA) mit zwei Bildschirmen: **Jetzt** (wann beginnt der Regen, wie lange dauert er) und **Radar**.

## Datenquelle
- **DWD-Radar, RV-Produkt** (1 km Auflösung, 5-Minuten-Takt, Vorhersage bis +2 Std), abgerufen über die freie API von [Bright Sky](https://brightsky.dev/docs/#/operations/getRadar). Ein API-Key ist nicht nötig.
- Prognose für den Standort: Radarwert dort (über 3×3 km geglättet), linear auf Minuten interpoliert. Als Regen gilt alles ab 0,1 mm/h.
- Radarkarte: Die Rasterdaten werden im Browser aus der DWD-Projektion (polarstereographisch) exakt nach Web-Mercator umgerechnet. Alle Bilder werden vor dem Anzeigen vollständig geladen. Der Umkreis-Knopf links schaltet die Karte zwischen 5, 60, 100 und 200 km um den Ort um (Standard 60 km); Play: erster Druck startet, zweiter hält an, dritter springt auf „Jetzt“.
- Karte: © OpenStreetMap (ohne API-Schlüssel) · Ortssuche: Open-Meteo · Ortsname: BigDataCloud.
- Abdeckung: Deutschland und Grenzregionen.
- Datenschutz: Der GPS-Standort wird auf dem Gerät auf 0,01° (≈ 1 km) gerundet, bevor er an Radar-, Ortsnamen- oder Push-Dienst geht. Die Prognose verliert dadurch nichts (Radarauflösung 1 km, Mittelung über 3×3 km). Die genaue Position bleibt auf dem Gerät und setzt nur den Punkt auf der Radarkarte.

## Aufs iPhone bringen
1. Ordner per HTTPS hosten, z. B. mit GitHub Pages (Settings → Pages → Branch wählen). Die App liegt dann unter `https://wschmitza.github.io/regen-app/`.
2. In Safari öffnen → Teilen → „Zum Home-Bildschirm“.
3. Standort erlauben, optional in den Einstellungen (Zahnrad unten in der Leiste) den „Regen-Alarm“ einschalten.

## Regen-Alarm
- **Mit Push-Server** (`push-worker/`, Cloudflare Worker, kostenlos): Warnung ca. 15 Min vor dem Regen, auch bei geschlossener App. Einrichtung: [push-worker/ANLEITUNG.md](push-worker/ANLEITUNG.md), danach die Worker-Adresse in `app.js` bei `PUSH_URL` eintragen.
- **Ohne Push-Server**: Warnung nur, solange die App geöffnet ist.
- **Ort des Alarms**: immer der letzte GPS-Standort, auch wenn auf „Jetzt“ gerade ein Favorit oder Suchort angezeigt wird, nach einem Neustart und im Hintergrund (der Push-Server kennt nur diesen Ort). Nur wenn es nie einen GPS-Standort gab, gilt der in den Einstellungen gewählte Ort. Regel: `alarm-ort.js`, Prüfung: `node --test tests/*.test.mjs` (Node 22, keine Abhängigkeiten).

## Gestaltung
- Angelehnt an Apples eigene Apps: Systemschrift (SF Pro), iOS-Systemfarben, Hell/Dunkel automatisch, Dynamic Type (Textgröße aus den iPhone-Einstellungen), Uhrzeiten mit Ziffern gleicher Breite.
- Farbe nur als Information: Grundzustand neutral, Blau erscheint nur bei Regen.
- Die Uhrzeit ist die Hauptinformation („Kein Regen bis mindestens 23:40“, „Regen ab 21:55“ – bewusst nicht „trocken“, weil das Radar feinen Niesel und hohe Luftfeuchte nicht erfasst). Bei Trockenheit zeigt die Zeitleiste nur eine graue Linie, die Kurve erscheint erst bei Regen; ihre Höhe zeigt die Stärke, beschriftet mit leicht – mäßig – stark – heftig (eine Farbe, keine Farblegende).

## Bedienung
- Aktualisieren: Jetzt-Seite nach unten ziehen. Unter dem Graphen steht, wie alt das Radarbild ist (z. B. „Radarinfo vor 6 Min.“) (der DWD liefert alle 5 Minuten ein neues); die App aktualisiert außerdem regelmäßig und beim Zurückkehren von selbst.
- Wichtige Fehler (z. B. Aktualisieren fehlgeschlagen, Standort nicht freigegeben) erscheinen als Banner, das stehen bleibt, bis das Problem behoben ist oder es geschlossen wird.

## Wettersymbol
- Oben hinter dem Ortsnamen (eigener Schalter): Symbol der aktuellen Lage mit Temperatur (Bright Sky): Sonne, Sonne mit Wolke, Wolke, Nebel, Regen, Schnee, Gewitter. Nachts Sterne (die Mondgrafik ist im Code erhalten und abschaltbar, `showMoon`). VoiceOver liest die Lage mit vor.
- Schnee und Schneeregen: Das Radar misst nur die Menge. Die Art kommt aus der stündlichen DWD-Vorhersage (MOSMIX über Bright Sky, `condition`), ohne Angabe aus der Temperatur (≤ 0 °C Schnee, ≤ 2 °C Schneeregen). Ansage („Leichter Schneefall ab …“, „Schneeregen bis …“), Kurvenfarbe und Niederschlagswort in der Überschrift (Schnee Pink, Schneeregen Violett; Radarkarte bleibt bei der Mengenskala), Wettersymbol und Regen-Alarm (lokal und Push-Server) folgen ihr.
- Scheiben-Animation bei Schnee: Flocken fallen in mehreren Tiefen, einige bleiben an der Scheibe haften und schmelzen nach einigen Sekunden zu einem Tropfen. Schneeregen mischt Flocken und Tropfen. Test: `?art=snow` bzw. `?art=sleet` (mit `?regen=2`).
- Sprüche (`sprueche.js`) passen zu Tageszeit, Temperatur (`minT`/`maxT`) und Niederschlagsart (`p`). „Bleibt trocken“-Sprüche (`lang`) entfallen, wenn die DWD-Vorhersage später am Tag (2–10 Std) Niederschlag erwartet; in einer Pause zwischen zwei Schauern (Radar: Niederschlag in den letzten 30 Min) kommen passende Sprüche statt „Wäsche raus“ (`nass`).
- Glätte-Warnungen des DWD (Glätte, Glatteis, gefrierender Regen) erscheinen schon ab Stufe 1 (gelb) als Banner; übrige gelbe Warnungen nur im Info-Fenster.
- Regen/Schnee im Symbol richtet sich nach dem Radar am Standort: Die Station meldet leichten Regen oft nicht (Messschwelle, Entfernung, bis 30 Min alt). Regnet es laut Radar, zeigt das Symbol Regen (≤ 2 °C Schneeregen, ≤ 0 °C Schnee); meldet die Station Regen, ist es am Standort laut Radar aber trocken, zeigt es bewölkt.
- Untere Leiste, nur Symbole: Jetzt, Radar (gewählte Ansicht hervorgehoben), Hell/Dunkel, Einstellungen. Oben steht nur der Ort, auf „Jetzt“ mit Wetter und Temperatur dahinter; auf dem Radar nur der Ort.
- Orte blättern: Mit mindestens einem Favoriten wischt man auf „Jetzt“ waagerecht zwischen „Mein Standort“ (GPS) und den Favoriten; Punkte über der Leiste zeigen die Position (Pfeil = Standort, Ring = gewählter Ort ohne Stern) und lassen sich antippen. Auf der Verlaufskurve wechselt Wischen den Ort nicht (dort liest man die Zeit ab).
- Regen-Alarm hängt fest am GPS-Standort (ohne GPS: am in den Einstellungen gewählten Ort), nicht am gerade angesehenen Ort; der Standort wird im Hintergrund aufgefrischt, wenn die Freigabe schon besteht.
- Hell/Dunkel: Symbol in der unteren Leiste (Kreis mit gefüllter Hälfte, bewusst keine Sonne). Standard: folgt dem System; ein Tipp wechselt sofort, wer wieder auf die Systemdarstellung schaltet, folgt ihr wieder automatisch.
- Tipp auf den Ortsnamen öffnet ein Fenster in voller Höhe: aktuelle Lage, darunter ein kurzer Satz für den Rest des Tages („Überwiegend bewölkt“, „Bewölkt, später Regen“, aus den Stundensymbolen und der Niederschlagsart der DWD-Vorhersage) mit Höchst- und Tiefstwert von heute („H: 9° T: 1°“), Vorhersage für die nächsten drei Tage (Symbol, Höchst- und Tiefstwert, Regenwahrscheinlichkeit in Blau = höchster Stundenwert des Tages; DWD-MOSMIX über Bright Sky), UV-Index (aktuell und Tageshöchstwert), Luftfeuchtigkeit mit Taupunkt, Sonnen- und Mondauf- und -untergang sowie die aktuelle Mondphase (Grafik, Beleuchtung, nächster Vollmond). Ort wechseln: Zahnrad → Einstellungen. UV-Index vorläufig von Open-Meteo (nur beim Öffnen abgefragt, frei nur für nicht-kommerzielle Nutzung; für den Store ist Apple WeatherKit vorgesehen). Quellen und Berechnungshinweise stehen in den Einstellungen unter „Datenquellen“.
- Unwetterwarnungen: amtliche DWD-Warnungen für die Gemeinde (Bright Sky `/alerts`), im Info-Fenster ganz oben mit Zeitraum, Beschreibung und Verhaltenshinweis (antippen zum Aufklappen); Farbpunkt in den DWD-Stufen gelb/orange/rot/violett. Ab Stufe „markant“ erscheint zusätzlich ein Banner auf dem Jetzt-Bildschirm; weggeklickt (oder über „Details“ geöffnet) bleibt es für diese Warnung aus, bis eine neue kommt.
- Pollenflug: Pollenflug-Gefahrenindex des DWD (Datei für ganz Deutschland, ohne Standort über den Cloudflare-Worker `/pollen` abgerufen, weil der DWD-Server keinen Browser-Abruf erlaubt; 1 h zwischengespeichert), Teilregion nach Bundesland und nächstem Bezugspunkt (`pollen.js`). Angezeigt werden nur belastende Pollenarten mit Stufe heute und morgen; außerhalb Deutschlands entfällt der Abschnitt.

## Windrose
- Ohne Niederschlag zeigt der Graph eine Windrose mit aktueller Windrichtung (Pfeil = wohin der Wind weht) und Windgeschwindigkeit (Bright Sky). Der Zeiger pendelt sanft um seine Achse. Solange es leicht bis mäßig regnet (Höchstwert im Vorhersagezeitraum unter 10 mm/h), bleibt die Rose blass im Hintergrund, die Regentropfen laufen über ihre Linien; hat der Regen aufgehört oder kommt er erst, steht sie wieder in voller Stärke. Ist starker Regen in Sicht, blendet sie aus.
- Einstellung „Windrose nach Norden ausrichten“ (Standard aus): Die Rose dreht sich mit dem Kompass des iPhones, N zeigt nach Norden und der Pfeil in die echte Windrichtung. Braucht die Freigabe „Bewegung und Ausrichtung“; magnetisch Nord, Genauigkeit des iPhone-Kompasses (oft ±5–15°).

## Einstellungen
Vollbild-Seite hinter dem Zahnrad in der unteren Leiste: Ort (GPS oder Suche; darunter Favoriten per Stern, max. 10, und die 3 zuletzt verwendeten Orte, nur auf dem Gerät gespeichert), Regen-Alarm, Sprüche ein/aus (Standard: an), Regenanimation, Flamingo bei Trockenheit, Windrose nach Norden ausrichten sowie „Datenschutz & Impressum“ (Kurzhinweise, darunter die ausführliche Datenschutzerklärung und das Impressum als eigene Blätter) und Datenquellen. Name, Anschrift und E-Mail sind dort als markierte Platzhalter (`<mark class="ph">` in `index.html`) eingetragen, weil das Repo öffentlich ist; vor einer Veröffentlichung im Store ausfüllen.

## Flamingo
- Bei Trockenheit (kein Niederschlag im Vorhersagezeitraum) steht ab und zu ein kleiner Pixel-Art-Flamingo auf der Zeitachse, im Schnitt bei jedem dritten Öffnen, nie zweimal direkt hintereinander. Antippen: Er fliegt weg und kommt erst bei einem späteren Öffnen wieder. Zieht Niederschlag auf, fliegt er von selbst weg; von 22 bis 6 Uhr schläft er. Solange er da ist, ist die Beschriftung „Kein Niederschlag · Wind …“ über der Linie ausgeblendet.
- Code: `flamingo.js` (Canvas 2D, keine externen Bibliotheken). Rein dekorativ, für VoiceOver unsichtbar; „Bewegung reduzieren“ zeigt ein Standbild.
- Ein-/Ausschalten: Einstellungen → „Flamingo bei Trockenheit“ (Standard: an). Vorschau bei jedem Öffnen: `?flamingo=1`.

## Regenanimation
- Bei Regen erscheinen Tropfen auf einer Glasscheibe, die haften, zusammenlaufen und mit Spur abperlen. Anzahl und Größe folgen der aktuellen Regenintensität (mm/h). Code: `window-rain.js` (Canvas 2D, keine externen Bibliotheken).
- Ein-/Ausschalten: Zahnrad unten → Einstellungen → „Regenanimation“. Standard: an. Die Wahl wird auf dem Gerät gespeichert.
- Vorschau ohne echten Regen: `?regen=<mm/h>` an die Adresse hängen, z. B. `…/regen-app/?regen=1` (leicht), `?regen=8` (mäßig), `?regen=40` (heftig).
