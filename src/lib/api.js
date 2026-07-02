import {API_BASE} from "./config.js";

const ADR = "https://api-adresse.data.gouv.fr/search/?type=municipality&limit=8&q=";
export const HOURLY_MAX_DAYS = 14;

const cache = new Map();
const memo = async (key, fn) => {
    if (!cache.has(key)) cache.set(key, fn());
    return cache.get(key);
};

export const searchCommunes = async (q) => {
    if (q.length < 2) return [];
    const r = await fetch(ADR + encodeURIComponent(q));
    if (!r.ok) throw new Error("Géocodage indisponible");
    return (await r.json()).features.map((f) => ({
        name: f.properties.city,
        context: f.properties.context,
        dep: f.properties.citycode.slice(0, 2),
        lat: f.geometry.coordinates[1],
        lon: f.geometry.coordinates[0],
    }));
};

const km = (a, b) => {
    const dx = (a.lon - b.lon) * 111 * Math.cos((a.lat * Math.PI) / 180);
    const dy = (a.lat - b.lat) * 111;
    return Math.hypot(dx, dy);
};

export const nearestStation = async (place, freq) => {
    const list = await memo(`st:${place.dep}:${freq}`, async () => {
        const r = await fetch(`${API_BASE}/stations?dep=${place.dep}&freq=${freq}`);
        if (!r.ok) throw new Error("Stations indisponibles");
        return r.json();
    });
    const open = list.filter((s) => s.posteOuvert ?? true);
    const best = (open.length ? open : list).reduce((a, b) =>
        km(place, b) < km(place, a) ? b : a
    );
    return {...best, dist: km(place, best)};
};

const num = (v) => (v == null || v === "" ? null : +String(v).replace(",", "."));
const pick = (d, ...ks) => ks.map((k) => d[k]).find((v) => v != null);
const iso = (s) =>
    s.length > 8
        ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(8, 10)}:00`
        : `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;

export const fetchHistory = async ({station, start, end}) => {
    const daily = (new Date(end) - new Date(start)) / 864e5 > HOURLY_MAX_DAYS;
    const freq = daily ? "quotidienne" : "horaire";
    const u = `${API_BASE}/climato?station=${station}&freq=${freq}&start=${start}T00:00:00Z&end=${end}T23:59:59Z`;
    const r = await fetch(u);
    const raw = await r.json();
    if (raw.error) throw new Error(raw.error);
    const rows = raw
        .map((d) => {
            const date = pick(d, "DATE", "AAAAMMJJHH", "AAAAMMJJ");
            if (!date) return null;
            return daily
                ? {time: iso(date), tn: num(d.TN), tx: num(d.TX), tm: num(d.TM), rr: num(d.RR)}
                : {time: iso(date), t: num(d.T), rr: num(d.RR1), n: num(d.N), ins: num(d.INS)};
        })
        .filter(Boolean);
    return {daily, rows};
};

export const inRange = (rows, [d0, d1]) =>
    rows.filter((r) => {
        const t = new Date(r.time);
        return t >= d0 && t <= d1;
    });

export const summarize = (rows, daily) => {
    let tmin = Infinity, tmax = -Infinity, tminAt, tmaxAt;
    let rain = 0, rrmax = 0, rrmaxAt, sum = 0, n = 0;
    for (const r of rows) {
        const lo = daily ? r.tn : r.t, hi = daily ? r.tx : r.t;
        if (lo != null && lo < tmin) {
            tmin = lo;
            tminAt = r.time;
        }
        if (hi != null && hi > tmax) {
            tmax = hi;
            tmaxAt = r.time;
        }
        const m = daily ? r.tm ?? r.tx : r.t;
        if (m != null) {
            sum += m;
            n++;
        }
        if (r.rr != null) {
            rain += r.rr;
            if (r.rr > rrmax) {
                rrmax = r.rr;
                rrmaxAt = r.time;
            }
        }
    }
    return n ? {tmin, tmax, tminAt, tmaxAt, tmean: sum / n, rain, rrmax, rrmaxAt} : null;
};

const monday = (t) => {
    const d = new Date(t.slice(0, 10) + "T00:00Z");
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
};

// cumuls / min / max par tranche, grain adapté à la durée
export const cumuls = (rows, daily) => {
    if (!rows.length) return null;
    const span = (new Date(rows.at(-1).time) - new Date(rows[0].time)) / 864e5;
    const [unit, key] =
        span <= 2 && !daily ? ["heure", (t) => t.slice(0, 13).replace("T", " ") + " h"]
            : span <= 45 ? ["jour", (t) => t.slice(0, 10)]
                : span <= 200 ? ["semaine du", monday]
                    : span <= 1100 ? ["mois", (t) => t.slice(0, 7)]
                        : ["année", (t) => t.slice(0, 4)];
    const map = new Map();
    for (const r of rows) {
        const k = key(r.time);
        const b = map.get(k) ?? {rr: 0, tmin: Infinity, tmax: -Infinity};
        if (r.rr != null) b.rr += r.rr;
        const lo = daily ? r.tn : r.t, hi = daily ? r.tx : r.t;
        if (lo != null) b.tmin = Math.min(b.tmin, lo);
        if (hi != null) b.tmax = Math.max(b.tmax, hi);
        map.set(k, b);
    }
    return {unit, buckets: [...map.entries()].map(([k, b]) => ({k, ...b}))};
};

const solarElev = (d, lat, lon) => {
    const rad = Math.PI / 180;
    const doy = (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5;
    const decl = -23.44 * Math.cos(rad * (360 / 365) * (doy + 10));
    const ha = (d.getUTCHours() + d.getUTCMinutes() / 60 + lon / 15 - 12) * 15;
    const s =
        Math.sin(rad * lat) * Math.sin(rad * decl) +
        Math.cos(rad * lat) * Math.cos(rad * decl) * Math.cos(rad * ha);
    return Math.asin(s) / rad;
};

// heuristique de condition météo (données horaires MF : RR1, N octas, INS min/h)
export const icon = (r, lat, lon) => {
    if (r.rr >= 0.4) return "🌧";
    const night = solarElev(new Date(r.time + "Z"), lat, lon) < -2;
    if (night) return "🌙";
    if (r.n != null) return r.n <= 2 ? "☀️" : r.n <= 6 ? "⛅" : "☁️";
    if (r.ins != null) return r.ins >= 40 ? "☀️" : r.ins >= 10 ? "⛅" : "☁️";
    return "☁️";
};

export const fr = (v, d = 1) =>
    v == null || !isFinite(v) ? "–" : v.toLocaleString("fr-FR", {maximumFractionDigits: d});
