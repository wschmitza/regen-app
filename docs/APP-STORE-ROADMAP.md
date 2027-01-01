# Regenzeit – Weg in den App Store

Zentrales Arbeitsdokument für den Weg von der PWA zur nativen iOS-App (TestFlight → App Store).
Jede Sitzung setzt hier an und hält den Stand aktuell.

**Stand:** 2026-12-19 · **Phase:** Vorbereitung (noch kein nativer Code im Repository)

Legende: ✅ erledigt · 🔄 in Arbeit · ⬜ offen · ❓ Entscheidung des Nutzers nötig · ⚠️ Risiko

---

## 1. Ausgangslage (erledigt)

| | Punkt | Fundstelle |
|---|---|---|
| 2026-12-09 | Jetzt-Bildschirm: zwischen Standort und Favoriten waagerecht wischen, Seitenpunkte über der Leiste; Regen-Alarm fest am GPS-Standort (v78). |
| 2026-12-09 | Einstellungen → Ort: Favoriten (Stern) und die 3 zuletzt verwendeten Orte (v77). |
| 2026-12-09 | Infofenster: kurzer Satz zum Rest des Tages sowie Höchst- und Tiefstwert von heute unter der aktuellen Lage (v76). |
| 2026-12-09 | Navigation aufgeräumt: untere Leiste nur mit Symbolen (Jetzt, Radar, Hell/Dunkel, Einstellungen), oben nur der Ort (auf „Jetzt“ mit Wetter); Schalter „Pur“ wieder entfernt (v75). |
| ✅ | PWA läuft auf dem iPhone (GitHub Pages, „Zum Home-Bildschirm“) | `README.md` |
| ✅ | Datenquellen ohne API-Schlüssel: DWD-Radar, Temperatur, Wind, Wetterlage über Bright Sky; OSM-Karte; Open-Meteo (Ortssuche); BigDataCloud (Ortsname) | `app.js` |
| ✅ | Datenschutz durch Technik: GPS wird auf dem Gerät auf 0,01° (≈ 1 km) gerundet, bevor es das Gerät verlässt | `app.js`, `README.md` |
| ✅ | Design nach Apple HIG: Kontrast, Dynamic Type, Tap-Targets, Reduce Motion, Tab-Leiste, Einstellungen als Sheet (PR 13/14) | `styles.css`, `index.html` |
| ✅ | Regenanimation „Fenster“, abschaltbar; Lagesensor optional | `window-rain.js` |
| ✅ | Regen-Alarm per Web-Push über Cloudflare Worker | `push-worker/` |
| ✅ | Bewusste HIG-Abweichung: eigener Schalter Hell/Dunkel/Auto bleibt (Wunsch des Nutzers) | – |

## 2. Offene Entscheidungen des Nutzers ❓

| # | Entscheidung | Optionen / Hinweise |
|---|---|---|
| E1 | **Apple Developer Program** (99 USD/Jahr) | Als Privatperson oder als Organisation (D-U-N-S-Nummer nötig). Der gewählte Name erscheint im Store als Anbieter. |
| E2 | **Bundle-ID** | Endgültig, nach dem ersten Upload nicht mehr änderbar. Vorschlag: `io.github.wschmitza.regenzeit` oder eine eigene Domain. |
| E3 | **Datenschutz-URL** | Pflicht für TestFlight (externe Tester) und App Store. Naheliegend: `datenschutz.html` auf GitHub Pages. Hinweis: Das Repo muss dafür öffentlich bleiben (GitHub Pages bei kostenlosem Konto nur für öffentliche Repos). |
| E4 | **Händlerstatus nach EU-DSA** | Apple fragt beim Veröffentlichen in der EU ab, ob der Anbieter „Trader“ ist. Wenn ja: Anschrift, Telefon, E-Mail werden im Store öffentlich angezeigt. |
| E5 | **Preis / Monetarisierung** | Ziel des Nutzers: kommerzielle Nutzung. Kaufpreis, Abo oder Werbung machen Open-Meteo kostenpflichtig (siehe R3); kostenlos ohne Werbung, ggf. mit Spende, wäre dort kostenfrei. |
| E6 | **Name im Store** | „Regenzeit“ auf Verfügbarkeit im App Store prüfen; Untertitel z. B. „Regen auf die Minute“. |

## 3. Technische Schritte

### 3.1 Native Hülle (Capacitor)
| | Schritt | Bemerkung |
|---|---|---|
| ⬜ | Capacitor-Projekt anlegen (`@capacitor/core`, `@capacitor/ios`), Web-Dateien als `webDir` | Build lokal auf dem MacBook Air M4 mit Xcode |
| ✅ | Leaflet lokal eingebunden (`vendor/leaflet`, v90) statt `cdnjs.cloudflare.com` | Offline-Start, keine Fremdabfrage beim Start |
| ⬜ | Service Worker im nativen Build nicht registrieren | WKWebView unter `capacitor://` braucht ihn nicht |
| ⬜ | Erkennung „läuft nativ“ (`Capacitor.isNativePlatform()`) als Weiche für alle folgenden Punkte | |
| ⬜ | CORS der Datendienste mit Herkunft `capacitor://localhost` testen | Bright Sky, Open-Meteo, BigDataCloud, OSM-Kacheln |
| ⬜ | Ortssuche nativ über Apple MapKit (`MKLocalSearch`) statt Open-Meteo-Geocoding | Kostenlos, kein Schlüssel; beseitigt R3 für die Ortssuche. In der PWA bleibt Open-Meteo |
| ⬜ | Ortsname nativ über Apple (`CLGeocoder`) statt BigDataCloud | Kostenlos; erspart die Prüfung der BigDataCloud-Bedingungen (R6) |
| ⬜ | Layout unten im nativen Build prüfen | Die PWA startete hochkant um die Statusleistenhöhe zu kurz (black-translucent); seit v101 behoben durch `html, body { height: 100vh }` im installierten Modus. Nativ prüfen, ob Tab-Leiste und Graph gleich sitzen. Der Graph wächst automatisch mit (150–320 px, Windrose max. 230 px) – ggf. Obergrenzen und Abstand zur Tab-Leiste nachjustieren |

### 3.2 Gerätefunktionen
| | Schritt | Bemerkung |
|---|---|---|
| ⬜ | `@capacitor/geolocation` statt `navigator.geolocation` | Info.plist: `NSLocationWhenInUseUsageDescription` (deutscher Text) |
| ⬜ | Lagesensor und Kompass (Tropfen folgen der Neigung, Windrose nach Norden) im WKWebView prüfen | ggf. `NSMotionUsageDescription` mit deutschem Hinweistext; Kompasswert (`webkitCompassHeading`) im nativen Build testen |
| ⬜ | Hochformat sperren (Xcode: Supported Interface Orientations) | Wunsch des Nutzers |
| ⬜ | Schalter „Querformat“ in den Einstellungen (Standard aus) | Nur im nativen Build sichtbar; in der PWA nicht sperrbar |
| ⬜ | Regen-Alarm im nativen Build zunächst ausblenden | Web-Push funktioniert im WKWebView nicht |
| ⬜ | Später: Regen-Alarm über APNs (`@capacitor/push-notifications`), `push-worker` um APNs-Versand erweitern | Eigenes Paket nach dem ersten TestFlight-Build |

### 3.3 Pflichtangaben für Apple
| | Schritt | Bemerkung |
|---|---|---|
| ⬜ | `ITSAppUsesNonExemptEncryption = NO` in Info.plist | Nur HTTPS, keine eigene Verschlüsselung → Exportkontrolle entfällt |
| ⬜ | `PrivacyInfo.xcprivacy` (Privacy Manifest) | Kein Tracking; „Required Reason APIs“ der verwendeten Plugins prüfen |
| ✅ | App-Icon 1024×1024 (ohne Transparenz) | `icons/icon-1024.png` (Wolke mit Tropfen auf Blau, randlos; iOS rundet selbst ab), daraus 180/192/512 |
| ⬜ | Startbildschirm (Launch Screen) passend zu Hell/Dunkel | |

### 3.4 Native Mehrwerte (stärken die Prüfung, siehe Risiko R1)
| | Schritt | Bemerkung |
|---|---|---|
| ⬜ | Haptik (`@capacitor/haptics`) z. B. bei Regenbeginn in der Kurve | |
| ✅ | Haptik in der PWA: kurzer Tick beim Tippen auf die Tab-Leiste und den Hell/Dunkel-Knopf (unsichtbares Label über dem Knopf für ein iOS-Schalter-Kontrollkästchen, Android `navigator.vibrate`) | v97; im nativen Build durch `@capacitor/haptics` ersetzen |
| ⬜ | Pull-to-Refresh | |
| ⬜ | Banner statt Toast bei wichtigen Fehlern | |
| ⬜ | Radar-Tab-Icon ggf. durch SF Symbol ersetzen | |
| 🔄 | Detailfenster (Sheet in voller Höhe, Tipp auf den Ortsnamen) mit 3-Tage-Vorhersage, UV-Index, Luftfeuchte, Sonnenauf-/-untergang | In der PWA umgesetzt (2026-12-05). Luftfeuchte aus Bright Sky, Sonnenzeiten auf dem Gerät berechnet; UV-Index vorläufig Open-Meteo → im Store-Build auf Apple WeatherKit umstellen (R3) |
| 🔄 | Unwetterwarnungen (DWD, Banner ab Stufe „markant“) und Pollenflug (DWD-Gefahrenindex) im Info-Fenster | In der PWA umgesetzt (2026-12-07). DWD-Pollendatei wird über den Cloudflare-Worker (`/pollen`, 1 h Cache) abgerufen, da der DWD-Server keinen Browser-Abruf erlaubt; Warnungen sind amtliche DWD-Daten, Quellenangabe vorhanden |
| ⬜ | Später: Widget (WidgetKit, Swift) „Regen ab …“ | Größter Mehrwert gegenüber der PWA, eigener Swift-Aufwand |
| ⬜ | Idee zurückgestellt: animierte Amsel auf dem Jetzt-Bildschirm (nur in der App, nicht im Widget) | |

## 4. Rechtliches und Store-Angaben

| | Punkt | Bemerkung |
|---|---|---|
| 🔄 | **Datenschutzerklärung** (ausführlich, DSGVO) | In der App unter Einstellungen → Datenschutz & Impressum (v104), aus den tatsächlichen Datenflüssen im Code. Offen: Platzhalter für den Verantwortlichen ausfüllen (erst im Store-Build, da das Repo öffentlich ist); BigDataCloud (Australien, kein Angemessenheitsbeschluss) ersetzen oder Übermittlung absichern (siehe R6); eigene `datenschutz.html` als Datenschutz-URL (E3); im nativen Build an Apple-Dienste anpassen |
| ⬜ | **App-Datenschutzangaben** in App Store Connect („Nutzungsetikett“) | Voraussichtlich: Standort (ungefähr), nicht mit Identität verknüpft, kein Tracking |
| ⬜ | **Quellenangaben / Lizenzen** in der App | DWD (Nennung der Quelle), © OpenStreetMap-Mitwirkende, Bright Sky, Open-Meteo, Copernicus Atmosphere Monitoring Service (Luftqualität), Leaflet (BSD-2) |
| ⬜ | **Altersfreigabe**: Fragebogen in App Store Connect | Erwartet: 4+ |
| ⬜ | **Kontakt / Support-URL** | Pflichtfeld im Store |
| 🔄 | Impressum (§ 5 DDG) | Gerüst in der App; Name, Anschrift und E-Mail als markierte Platzhalter (v106), weil das Repo öffentlich ist. Echte Angaben erst im Store-Build eintragen |

## 5. Risiken ⚠️

| # | Risiko | Gegenmaßnahme |
|---|---|---|
| R1 | **Ablehnung nach Guideline 4.2 (Minimum Functionality)**: Apple lehnt Apps ab, die nur eine Website verpacken. | Native Funktionen nutzen (Standort nativ, Haptik, APNs-Alarm, mittelfristig Widget); App vollständig offline startfähig. |
| R2 | **OSM-Kachelserver** (`tile.openstreetmap.org`): Nutzungsrichtlinie der OSMF begrenzt die Nutzung durch Apps und verlangt u. a. korrekte Quellenangabe. | Richtlinie vor dem Store-Start prüfen; Alternative: Kachel-Anbieter mit klaren Bedingungen. |
| R3 | **Open-Meteo**: freie API nur für nicht-kommerzielle Nutzung. Kommerziell = Abo, Werbung, Kaufpreis, kommerzielle Produkte; Spenden sind erlaubt. Tarife (Stand 2026-12-05): Standard 29 USD/Monat (1 Mio. Abfragen, kommerzielle Lizenz), Professional 99 USD/Monat (5 Mio.); monatlich kündbar, Schweizer Recht, Quellenangabe CC BY 4.0 Pflicht. Genutzt für Ortssuche, UV-Index und (seit 2026-12-14) Luftqualität (EAQI aus CAMS über `air-quality-api.open-meteo.com`). Ersatzquelle für die Luftqualität im Store-Build noch offen. | **Empfehlung:** Open-Meteo im nativen Build ganz ersetzen – Ortssuche über Apple MapKit (3.1), zusätzliche Wetterwerte wie UV-Index über **Apple WeatherKit** (500.000 Abfragen/Monat im Developer Program enthalten; Apple-Quellenangabe und signierter Schlüssel nötig, ggf. über den Cloudflare Worker). Nur falls doch Open-Meteo: Tarif Standard reicht für ca. 6.500 täglich aktive Nutzer (bei 5 Öffnungen/Tag). |
| R4 | **Abhängigkeit von Bright Sky** (freier Dienst, keine Zusage zur Verfügbarkeit). | Fehlerzustand sauber anzeigen; langfristig DWD-Daten ggf. selbst aufbereiten. |
| R5 | **Web-Push entfällt im nativen Build** → Funktionsverlust bis APNs fertig. | In TestFlight bewusst ohne Alarm starten (siehe 3.2). |
| R6 | **BigDataCloud** (Ortsname aus GPS): Bedingungen für kommerzielle Nutzung noch nicht geprüft. | Im nativen Build durch Apple `CLGeocoder` ersetzen (3.1); sonst Bedingungen vor dem Store-Start prüfen. |

## 6. Reihenfolge (Vorschlag)

1. **E1–E3 klären** (Developer Program, Bundle-ID, Datenschutz-URL) → blockiert alles Weitere.
2. **Capacitor-Hülle + Geolocation + Hochformat** → erster lokaler Build im Simulator / auf dem iPhone.
3. **Pflichtangaben** (Info.plist, Privacy Manifest, Icon, Datenschutzerklärung).
4. **TestFlight intern** (ohne Beta-Prüfung durch Apple).
5. **Native Mehrwerte** (Haptik, Pull-to-Refresh, Querformat-Schalter).
6. **TestFlight extern** (mit Beta-Prüfung) → Feedback der Testpersonen.
7. **APNs-Regen-Alarm**, danach **App-Store-Einreichung**.
8. Später: Widget.

## 7. Änderungsprotokoll

| Datum | Änderung |
|---|---|
| 2027-01-01 | Radar: Play-Knopf in drei Schritten: starten, anhalten, zurück auf „Jetzt“ (v122). |
| 2027-01-01 | Radar: Umkreis-Knopf (5, 60, 100, 200 km; Standard 60 km) und zweiter Druck auf Play springt zurück auf „Jetzt“, beides wie in der Miniregen-App (v121). |
| 2027-01-01 | Jetzt: Graph wieder mit Seitenrand wie in v118, randlose Fassung aus v119 zurückgenommen (v120). |
| 2027-01-01 | Jetzt: Regengraph und Zeitachse reichen im Hochformat bis an die Bildschirmränder, Beschriftungen bleiben eingerückt (v119). |
| 2027-01-01 | „Jetzt“: Tab-Leiste mit demselben durchscheinenden Glas wie auf dem Radar, Tropfen und Flocken sind dahinter zu sehen (v118). |
| 2027-01-01 | Radar: untere Leisten durchscheinender, Karte und Regen zeichnen sich dahinter ab; Schrift und Symbole dafür kräftiger (v117). |
| 2026-12-29 | Dunkelmodus: mehr Kontrast bei gleichem Hintergrund – Schrift, Trennlinien, Blau, Regenkurve und Windrose heller (v116). |
| 2026-12-29 | Dunkelmodus: Hintergrund `#22252d` aus der Miniregen-App übernommen, Karten, Linien und Glasflächen angepasst (v115). |
| 2026-12-27 | Kleiner Pixel-Art-Flamingo auf der Zeitachse bei Trockenheit: erscheint ab und zu, fliegt beim Antippen weg, abschaltbar (v114). |
| 2026-12-19 | Repo wieder öffentlich: Name, Anschrift und E-Mail in Impressum und Datenschutzerklärung wieder durch Platzhalter ersetzt (v106). |
| 2026-12-19 | Impressum und Datenschutzerklärung: Angaben des Verantwortlichen eingetragen, Platzhalter entfernt (v105). Repo auf privat gesetzt → GitHub Pages aus (siehe E3). |
| 2026-12-19 | Einstellungen: Abschnitt „Datenschutz & Impressum“ mit ausführlicher Datenschutzerklärung und Impressum als eigene Blätter; Platzhalter für Name/Anschrift markiert (v104). |
| 2026-12-15 | Haptik auch am Hell/Dunkel-Knopf oben rechts (v98). |
| 2026-12-15 | Haptik repariert: iOS tickt nur bei echtem Fingertipp auf den Schalter, nicht bei Skript-Klick – jetzt liegt ein unsichtbares Label über jedem Tab-Knopf (v97). |
| 2026-12-15 | Haptik nur noch an der Tab-Leiste (Jetzt, Radar, Info, Einstellungen), nicht mehr an den Schaltern der Einstellungen (Wunsch des Nutzers) (v96). |
| 2026-12-15 | Haptisches Feedback beim Umlegen der Schalter in den Einstellungen (v95). |
| 2026-12-14 | Luftqualität: Skala in sechs gleich breiten Stufen, „Gut“ beginnt bei 6 % – der Punkt klebt nicht mehr am linken Rand (v94). |
| 2026-12-14 | Infofenster: Pollenflug direkt unter der Luftqualität, danach Sonne und Mond (v93). |
| 2026-12-14 | Infofenster: lange Kachel „Luftqualität“ (Europäischer Luftqualitätsindex, CAMS über Open-Meteo) mit Farbskala, Vergleich zu gestern und maßgeblichem Schadstoff ab „Mäßig“ (v92). Fällt unter R3. |
| 2026-12-14 | Infofenster: Taupunkt in der Luftfeuchtigkeits-Kachel, neue Kachel „Gefühlte Temperatur“ (Steadman) (v91). |
| 2026-12-14 | Leaflet 1.9.4 liegt jetzt in der App (`vendor/leaflet`, im Offline-Speicher): Ein hängender cdnjs-Server hatte den Start blockiert (Bildschirm blieb bei „Standort … / Moment …“) (v90). |
| 2026-12-08 | Schnee pink, Schneeregen violett: Verlaufskurve und Wort in der Überschrift; Radarkarte unverändert (v73). |
| 2026-12-08 | Schnee-Animation auf der Scheibe (Flocken haften und schmelzen); Sprüche auf Uhrzeit, Temperatur, Niederschlagsart und Regenpausen geprüft, Wintersprüche ergänzt (v72). |
| 2026-12-08 | Winter: Niederschlagsart (Regen/Schneeregen/Schnee) aus DWD-Vorhersage in Ansage, Kurvenfarbe, Symbol und Regen-Alarm (Push-Server neu bereitgestellt); Glätte-Warnungen schon ab Stufe gelb als Banner. |
| 2026-12-08 | Service Worker fragt eigene Dateien stets beim Server nach (`cache: 'no-cache'`), damit neue Versionen sofort greifen; Versionsnummer unten in den Einstellungen. |
| 2026-12-08 | Windrose bleibt bei leichtem bis mäßigem Regen blass im Hintergrund sichtbar (dunkel etwas kräftiger); ohne aktuellen Regen wieder volle Stärke. |
| 2026-12-08 | Wettersymbol berücksichtigt das Radar am Standort (Station meldete leichten Regen als „bewölkt“). Hell/Dunkel-Schalter in der Kopfzeile statt in den Einstellungen. Radar-Farbskala kontrastreicher (leichter Regen kräftiger, starker Regen dunkler). Schalter „Sprüche“ in den Einstellungen. |
| 2026-12-07 | Pollenflug: Abruf über den Cloudflare-Worker (`/pollen`), da der DWD-Server den direkten Abruf blockiert (CORS). Worker neu bereitgestellt. |
| 2026-12-07 | Info-Fenster: amtliche Unwetterwarnungen (DWD über Bright Sky) mit wegklickbarem Banner ab Stufe „markant“ sowie Pollenflug (DWD-Gefahrenindex). |
| 2026-12-07 | Neues App-Icon (1024 px, randlos) – Punkt 3.3 erledigt. Detailfenster per Tipp auf den Ortsnamen, mit 3-Tage-Vorhersage (Bright Sky). |
| 2026-12-05 | Detailfenster als Prototyp in der PWA (UV-Index vorläufig über Open-Meteo). |
| 2026-12-05 | Open-Meteo-Kosten recherchiert (R3, E5); Ersatz durch Apple MapKit/WeatherKit empfohlen; neues Risiko R6 (BigDataCloud); Idee Detailfenster in 3.4. |
| 2026-12-04 | Kompass-Ausrichtung der Windrose: Bewegungsfreigabe im nativen Build mitprüfen. |
| 2026-12-03 | Hinweis: nativ mehr Platz unten als in der PWA (iOS-26-Fehler entfällt), Layout dann nachjustieren. |
| 2026-12-03 | Dokument angelegt; Stand aus CLAUDE.md, Projektnotizen und Git-Historie (bis PR 23) zusammengeführt. |
