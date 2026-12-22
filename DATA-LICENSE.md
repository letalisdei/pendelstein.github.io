# Herkunft und Lizenz der Daten

Die MIT-Lizenz in `LICENSE` gilt nur für den Programmcode, nicht für die Daten.

## Haltestellen (`stations.txt`)

Quelle ist das npm-Paket [db-hafas-stations](https://github.com/derhuerst/db-hafas-stations), Version 2.0.0. Es enthält Daten von:

- DB InfraGO ([RIS::Stations](https://developers.deutschebahn.com/db-api-marketplace/apis/product/ris-stations) und [StaDa](https://developers.deutschebahn.com/db-api-marketplace/apis/product/stada)), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- [OpenStreetMap-Mitwirkenden](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)

Die Daten wurden mit `tools/build_stations.py` bearbeitet: Untereinträge sind mit ihrer Haupthaltestelle zusammengefasst, Einträge ohne Verkehrsmittel entfernt, Koordinaten gerundet und nicht benötigte Angaben weggelassen.

`stations.txt` wird als abgeleitete Datenbank unter der [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) weitergegeben. Die Namensnennung nach CC BY 4.0 für die Daten von DB InfraGO bleibt erforderlich.

## Abfahrten

Abfahrten werden zur Laufzeit von [Transitous](https://transitous.org/) abgerufen und nicht in diesem Repository gespeichert. Quellen und Lizenzen: <https://transitous.org/sources/>
