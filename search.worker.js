// Fehlertolerante Haltestellensuche, läuft im Web Worker, damit Tippen nie blockiert.
//
// Datenstruktur:
//  - vocab:    alle vorkommenden Wörter, sortiert. Mit lcp[] (Länge des gemeinsamen
//              Präfixes mit dem Vorgänger) verhält sich die Liste wie ein Trie, braucht
//              aber nur flache Arrays. Teilbäume lassen sich per lcp überspringen.
//  - postings: je Wort die Haltestellen, in denen es vorkommt (invertierter Index).
//
// Format der stations.txt: siehe tools/build_stations.py
// Bei geänderter stations.txt die Version erhöhen, sonst bleibt die alte Liste im Cache.
const DATA_URL = "stations.txt?v=3";
const CACHE = "pendelstein-stations";
const MAX_RESULTS = 30;
const MAX_WORDS = 6;
const EARTH_DEGREE = 111195; // Meter je Breitengrad

const SYNONYMS = {
    hbf: "hauptbahnhof", hauptbahnhof: "hbf",
    bf: "bahnhof", bahnhof: "bf",
    st: "sankt", sankt: "st",
};

let ids, names, targets, importance, lat, lon, mergedIds, count, vocab, lcp, codes, codeStart, blob, postStart, postings, rank, firstWord;
let costs, matched, mask, score;

function fold(text) {
    return text.toLowerCase().replace(/ß/g, "ss").replace(/ø/g, "o")
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

async function loadText() {
    let cache = null;
    try {
        cache = await caches.open(CACHE);
        const hit = await cache.match(DATA_URL);
        if (hit) return await hit.text();
    } catch (e) { /* Cache nicht verfügbar: normal laden */ }

    const response = await fetch(DATA_URL);
    if (!response.ok) throw new Error("HTTP " + response.status);
    const copy = cache && response.clone();
    const text = await response.text();
    if (cache) {
        try {
            for (const old of await cache.keys()) await cache.delete(old);
            await cache.put(DATA_URL, copy);
        } catch (e) { /* z.B. Speicher voll: Suche geht trotzdem */ }
    }
    return text;
}

function build(text) {
    const lines = text.split("\n");
    count = lines.length;
    ids = new Array(count);
    names = new Array(count);
    targets = new Int32Array(count); // Zeile der Haupthaltestelle, meist die eigene
    lat = new Float32Array(count);
    lon = new Float32Array(count);
    mergedIds = new Map();           // Zeile -> weitere Nummern derselben Haltestelle
    importance = new Uint8Array(count);
    const lineOfId = new Map();
    for (let s = 0; s < count; s++) {
        const [id, name, weight, place, merged] = lines[s].split("\t");
        ids[s] = id;
        names[s] = name;
        importance[s] = weight;
        const comma = place.indexOf(",");
        lat[s] = place.slice(0, comma) / 10000;
        lon[s] = place.slice(comma + 1) / 10000;
        if (merged) mergedIds.set(s, merged);
        if (id[0] !== "=") lineOfId.set(id, s);
    }
    for (let s = 0; s < count; s++) {
        targets[s] = ids[s][0] === "=" ? lineOfId.get(ids[s].slice(1)) : s;
    }

    rank = new Uint16Array(count);
    firstWord = new Uint32Array(count);

    const wordIds = new Map();
    const pairWord = [], pairStation = [];
    const add = (word, station) => {
        let id = wordIds.get(word);
        if (id === undefined) wordIds.set(word, id = wordIds.size);
        pairWord.push(id);
        pairStation.push(station);
    };

    const folded = fold(names.join("\n")).split("\n");
    for (let s = 0; s < count; s++) {
        const name = folded[s];
        const rail = ids[s].length === 7 && ids[s][0] !== "=";
        // Reihenfolge bei gleich guten Treffern: wichtige Haltestellen, dann kurze Namen
        rank[s] = (75 - Math.min(importance[targets[s]], 75)) * 12 + Math.min(name.length, 99);
        const firstPair = pairWord.length;

        for (const group of name.split(/[^a-z0-9-]+/)) {
            const parts = group.split("-").filter(Boolean);
            for (const part of parts) {
                const word = part.endsWith("str") ? part + "asse" : part;
                add(word, s);
                if (Object.hasOwn(SYNONYMS, word)) add(SYNONYMS[word], s);
            }
            if (parts.length > 1) add(parts.join(""), s); // "Willy-Brandt" auch als "willybrandt"
        }
        firstWord[s] = pairWord[firstPair];

        // Bahnhöfe heißen nur "Lehrte", gesucht wird aber oft "Lehrte Bahnhof"
        if (rail) { add("bahnhof", s); add("bf", s); }
    }

    vocab = [...wordIds.keys()].sort();
    const size = vocab.length;
    const sortedId = new Uint32Array(size);
    lcp = new Uint8Array(size);
    codeStart = new Uint32Array(size + 1);
    for (let w = 0; w < size; w++) {
        const word = vocab[w];
        sortedId[wordIds.get(word)] = w;
        codeStart[w + 1] = codeStart[w] + word.length + 1;
        if (w > 0) {
            const prev = vocab[w - 1];
            let l = 0;
            while (l < prev.length && l < word.length && l < 255 && prev[l] === word[l]) l++;
            lcp[w] = l;
        }
    }
    blob = vocab.join("\n") + "\n";
    codes = new Uint8Array(blob.length); // nach fold() und split() reines ASCII
    for (let i = 0; i < blob.length; i++) codes[i] = blob.charCodeAt(i);

    for (let s = 0; s < count; s++) firstWord[s] = sortedId[firstWord[s]];

    postStart = new Uint32Array(size + 1);
    for (const id of pairWord) postStart[sortedId[id] + 1]++;
    for (let w = 0; w < size; w++) postStart[w + 1] += postStart[w];
    const next = postStart.slice();
    postings = new Uint32Array(pairWord.length);
    for (let i = 0; i < pairWord.length; i++) postings[next[sortedId[pairWord[i]]]++] = pairStation[i];

    costs = new Uint8Array(size);
    matched = new Uint8Array(size);
    mask = new Uint8Array(count);
    score = new Uint16Array(count);
}

const COST_PREFIX = 1, COST_SUBSTRING = 3, COST_EDIT = 5, COST_NONE = 255;

function lower(w, cost) {
    if (cost < costs[w]) costs[w] = cost;
}

function matchPrefix(q, cost) {
    let lo = 0, hi = vocab.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (vocab[mid] < q) lo = mid + 1; else hi = mid;
    }
    for (let w = lo; w < vocab.length && vocab[w].startsWith(q); w++) {
        lower(w, vocab[w].length === q.length ? 0 : cost);
    }
}

function matchSubstring(q) {
    let w = 0;
    for (let pos = blob.indexOf(q); pos !== -1; pos = blob.indexOf(q, codeStart[w + 1])) {
        let lo = w, hi = vocab.length - 1;
        while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if (codeStart[mid] <= pos) lo = mid; else hi = mid - 1;
        }
        w = lo;
        lower(w, COST_SUBSTRING);
    }
}

// Damerau-Levenshtein gegen alle Wortanfänge. Zeile d der Matrix gehört zu den ersten
// d Buchstaben des Wortes und wird für alle Wörter mit gleichem Anfang wiederverwendet.
function matchFuzzy(q, maxEdits) {
    const m = q.length, width = m + 1, maxDepth = m + maxEdits;
    const rows = new Uint8Array((maxDepth + 1) * width);
    const best = new Uint8Array(maxDepth + 1); // kleinster Abstand eines Präfixes bis Tiefe d
    const query = Uint8Array.from(q, c => c.charCodeAt(0));
    for (let j = 0; j <= m; j++) rows[j] = j;
    best[0] = m;

    let dead = Infinity; // Tiefe, ab der der aktuelle Teilbaum nichts mehr liefern kann
    for (let w = 0; w < vocab.length; w++) {
        if (lcp[w] >= dead) {
            if (best[dead - 1] <= maxEdits) lower(w, best[dead - 1] * COST_EDIT + 1);
            continue;
        }
        dead = Infinity;
        const start = codeStart[w];
        const length = codeStart[w + 1] - start - 1;
        const end = Math.min(length, maxDepth);
        let d = Math.min(lcp[w], maxDepth);
        while (d < end) {
            d++;
            const c = codes[start + d - 1], before = d > 1 ? codes[start + d - 2] : 0;
            const row = d * width, up = row - width;
            let min = rows[row] = d;
            for (let j = 1; j <= m; j++) {
                let v = rows[up + j - 1] + (query[j - 1] === c ? 0 : 1);
                if (rows[up + j] + 1 < v) v = rows[up + j] + 1;
                if (rows[row + j - 1] + 1 < v) v = rows[row + j - 1] + 1;
                if (d > 1 && j > 1 && query[j - 1] === before && query[j - 2] === c
                    && rows[up - width + j - 2] + 1 < v) v = rows[up - width + j - 2] + 1;
                rows[row + j] = v;
                if (v < min) min = v;
            }
            best[d] = Math.min(best[d - 1], rows[row + m]);
            if (min > maxEdits) { dead = d; break; }
        }
        const distance = best[d];
        if (distance > maxEdits) continue;
        lower(w, distance * COST_EDIT + 1);
        if (d === length) {
            const whole = rows[d * width + m];
            if (whole <= maxEdits) lower(w, whole * COST_EDIT);
        }
    }
}

// Entfernung in Metern; auf diese Strecken genügt die ebene Näherung
function distanceFrom([lat0, lon0]) {
    const scale = Math.cos(lat0 * Math.PI / 180);
    return s => EARTH_DEGREE * Math.hypot(lat[s] - lat0, (lon[s] - lon0) * scale);
}

// Auf 10 m gerundet, wie in der Quelldatei
const place = s => [lat[s], lon[s]].map(v => Math.round(v * 10000) / 10000);

// Mehrere Zeilen können zur selben Haltestelle führen: nur der beste Treffer zählt
function collect(sorted, distance) {
    const results = new Map();
    for (const s of sorted) {
        const t = targets[s];
        if (results.has(t)) continue;
        results.set(t, {
            id: ids[t], name: names[t], via: s === t ? "" : names[s],
            distance: distance ? distance(s) : null, position: place(t),
        });
        if (results.size === MAX_RESULTS) break;
    }
    return [...results.values()];
}

function nearest(position) {
    const distance = distanceFrom(position);
    const all = new Float32Array(count);
    for (let s = 0; s < count; s++) all[s] = distance(s);
    // Umkreis verdoppeln, bis genug Haltestellen darin liegen
    for (let radius = 1000; ; radius *= 2) {
        const near = [];
        for (let s = 0; s < count; s++) if (all[s] <= radius) near.push(s);
        if (near.length < MAX_RESULTS * 4 && radius < 2e7) continue;
        return collect(near.sort((a, b) => all[a] - all[b]), distance);
    }
}

function search(text, position, byDistance) {
    const words = fold(text).split(/[^a-z0-9]+/).filter(Boolean).slice(0, MAX_WORDS);
    if (!words.length) return [];
    mask.fill(0);
    matched.fill(0);
    score.fill(0);

    // Bei "ha" ist eher Hamburg gemeint als eine Haltestelle mit dem Kürzel "Ha"
    const prefixCost = words.length === 1 && words[0].length <= 3 ? 0 : COST_PREFIX;

    words.forEach((word, t) => {
        word = word.slice(0, 40);
        costs.fill(COST_NONE);
        // "Kroepcke" soll wie "Kröpcke" gefunden werden
        for (const q of new Set([word, word.replace(/([aou])e/g, "$1")])) {
            matchPrefix(q, prefixCost);
            if (q.length >= 3) matchSubstring(q);
            if (q.length >= 4) matchFuzzy(q, q.length >= 8 ? 2 : 1);
        }
        const byCost = [];
        for (let w = 0; w < costs.length; w++) {
            if (costs[w] === COST_NONE) continue;
            matched[w] = 1;
            (byCost[costs[w]] ||= []).push(w);
        }
        // günstigste zuerst: der erste Treffer je Haltestelle ist damit der beste
        const bit = 1 << t;
        byCost.forEach((ids, cost) => {
            for (const w of ids) {
                for (let p = postStart[w]; p < postStart[w + 1]; p++) {
                    const s = postings[p];
                    if (!(mask[s] & bit)) { mask[s] |= bit; score[s] += cost; }
                }
            }
        });
    });

    // Möglichst alle Wörter müssen passen; sonst die Haltestellen mit den meisten Treffern
    const bits = new Uint8Array(1 << words.length);
    for (let i = 1; i < bits.length; i++) bits[i] = bits[i >> 1] + (i & 1);
    let most = 1;
    for (let s = 0; s < count; s++) if (bits[mask[s]] > most) most = bits[mask[s]];

    const hits = [];
    for (let s = 0; s < count; s++) {
        if (bits[mask[s]] !== most) continue;
        if (!matched[firstWord[s]]) score[s]++; // Namen, die mit einem Suchwort beginnen, zuerst
        hits.push(s);
    }

    const distance = position && distanceFrom(position);
    const keys = new Float64Array(hits.length);
    for (let i = 0; i < hits.length; i++) {
        const s = hits[i];
        // Nahe Treffer zuerst, aber "Hamburg" meint eher Hamburg Hbf als die nächste
        // Hamburger Straße: Textübereinstimmung und Bedeutung zählen daher mit
        keys[i] = byDistance && distance
            ? score[s] * 10 + 20 * Math.log10(distance(s) + 300) - importance[targets[s]] / 3
            : score[s] * 1024 + rank[s];
    }
    if (!hits.length) return [];
    // Nur die Spitze wirklich sortieren
    const limit = keys.slice().sort()[Math.min(keys.length, MAX_RESULTS * 5) - 1];
    const top = [];
    for (let i = 0; i < hits.length; i++) if (keys[i] <= limit) top.push(i);
    top.sort((a, b) => keys[a] - keys[b] || a - b);
    return collect(top.map(i => hits[i]), distance);
}

// Ordnet früher gespeicherte Nummern der heutigen Haupthaltestelle zu
function resolve(wanted) {
    const open = new Set(wanted);
    const found = {};
    for (let s = 0; s < count && open.size; s++) {
        const all = mergedIds.has(s) ? mergedIds.get(s).split(",") : [];
        all.push(ids[s]);
        for (const id of all) {
            if (open.delete(id)) {
                const t = targets[s];
                found[id] = { id: ids[t], name: names[t], position: place(t) };
            }
        }
    }
    return found;
}

const ready = loadText().then(build);
ready.then(() => postMessage({ type: "ready" }),
           () => postMessage({ type: "error" }));

onmessage = async ({ data }) => {
    try { await ready; } catch (e) { return; }
    if (data.resolve) postMessage({ type: "resolved", found: resolve(data.resolve) });
    else postMessage({
        type: "results", key: data.key,
        results: data.query ? search(data.query, data.position, data.byDistance) : nearest(data.position),
    });
};
