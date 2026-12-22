#!/usr/bin/env python3
"""Erzeugt stations.txt aus dem npm-Paket db-hafas-stations.

    npm pack db-hafas-stations && tar xzf db-hafas-stations-*.tgz
    python3 tools/build_stations.py package/full.ndjson stations.txt

Danach DATA_URL in search.worker.js und LIST_VERSION in index.html erhöhen.

Zeilenformat, durch Tabs getrennt:
    Nummer  Name  Bedeutung  Breite,Länge  [zusammengefasste Nummern]
    =Hauptnummer  weiterer Name  0  Breite,Länge  [zusammengefasste Nummern]

Koordinaten in 1/10000 Grad (etwa 10 m genau).

Viele Einträge der Quelle sind nur einzelne Masten oder Bahnsteige und verweisen über
"station" auf die eigentliche Haltestelle. Sie werden auf diese zurückgeführt, außer sie
sind wichtiger als diese. Einträge
ohne jedes Verkehrsmittel werden nicht mehr bedient und entfallen.
"""
import json
import math
import sys
from collections import defaultdict

MAX_DISTANCE = 500  # Meter; weiter entfernte Untereinträge mit eigenem Namen bleiben eigenständig


def distance(a, b):
    a, b = a["location"], b["location"]
    dy = (a["latitude"] - b["latitude"]) * 111_000
    dx = (a["longitude"] - b["longitude"]) * 111_000 * math.cos(math.radians(a["latitude"]))
    return math.hypot(dx, dy)


def name(stop):
    return " ".join(stop["name"].split())


def served(stop):
    return any(stop["products"].values())


def independent(child, parent):
    """Bahnhöfe wie Lehrte hängen teils unter einer unwichtigeren Nebenstelle."""
    return name(child) != name(parent) and child["weight"] > parent["weight"]


def main(source, target):
    with open(source, encoding="utf-8") as f:
        stops = {s["id"]: s for s in map(json.loads, f)}

    children = defaultdict(list)
    for s in stops.values():
        parent = s.get("station")
        if parent and parent["id"] in stops and parent["id"] != s["id"] \
                and not independent(s, stops[parent["id"]]):
            children[parent["id"]].append(s)
    child_ids = {c["id"] for group in children.values() for c in group}

    lines = []

    def emit(ident, label, weight, place, merged):
        importance = max(0, round(10 * math.log10(max(weight, 0.1) / 0.1)))
        fields = [ident, label, str(importance),
                  ",".join(str(round(place["location"][k] * 10_000)) for k in ("latitude", "longitude"))]
        if merged:
            fields.append(",".join(sorted(merged)))
        lines.append("\t".join(fields))

    for s in stops.values():
        if s["id"] in child_ids and s["id"] not in children:
            continue  # wird unten bei der Haupthaltestelle behandelt
        own = children.get(s["id"], [])
        if not served(s) and not any(map(served, own)):
            continue

        by_name = defaultdict(list)
        for c in own:
            by_name[name(c)].append(c)
        same = by_name.pop(name(s), [])
        emit(s["id"], name(s), s["weight"], s, [c["id"] for c in same])

        for label, group in by_name.items():
            group = [c for c in group if c["id"] not in children]
            if not any(map(served, group)):
                continue
            if min(distance(c, s) for c in group) <= MAX_DISTANCE:
                emit("=" + s["id"], label, 0, min(group, key=lambda c: distance(c, s)), [c["id"] for c in group])
            else:
                best = max(group, key=lambda c: (served(c), c["weight"]))
                emit(best["id"], label, best["weight"], best, [c["id"] for c in group if c is not best])

    with open(target, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines))
    print(f"{len(stops)} Einträge gelesen, {len(lines)} Zeilen geschrieben")


if __name__ == "__main__":
    main(*sys.argv[1:3])
