const BASE = "https://public-api.meteofrance.fr/public/DPClim/v1";
const CORS = {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,OPTIONS",
};

const cache = new Map();
const memo = async (key, ttl, fn) => {
    const hit = cache.get(key);
    if (hit && hit.exp > Date.now()) return hit.val;
    const val = await fn();
    cache.set(key, {val, exp: Date.now() + ttl});
    return val;
};

const mf = (path, apiKey) =>
    fetch(`${BASE}${path}`, { headers: { apikey: apiKey, accept: "*/*" } });

const parseCsv = (txt) => {
    const [head, ...rows] = txt.trim().split("\n");
    const cols = head.split(";").map((c) => c.trim());
    return rows.map((r) =>
        Object.fromEntries(r.split(";").map((v, i) => [cols[i], v.trim()]))
    );
};

const stations = (dep, freq, token) =>
    memo(`st:${dep}:${freq}`, 864e5, async () => {
        const r = await mf(`/liste-stations/${freq}?id-departement=${dep}`, token);
        if (!r.ok) throw new Error(`stations ${r.status}`);
        return r.json();
    });

const climato = ({station, freq, start, end}, token) =>
    memo(`d:${station}:${freq}:${start}:${end}`, 36e5, async () => {
        const cmd = await mf(
            `/commande-station/${freq}?id-station=${station}` +
            `&date-deb-periode=${start}&date-fin-periode=${end}`, token
        );
        if (!cmd.ok) throw new Error(`commande ${cmd.status}`);
        const body = await cmd.json();
        const id =
            body?.elaboreProduitAvecDemandeResponse?.return ?? body?.idCmde ?? body?.return;
        if (!id) throw new Error("id-cmde introuvable");

        for (let i = 0; i < 18; i++) {
            const f = await mf(`/commande/fichier?id-cmde=${id}`, token);
            if (f.status === 204) {
                await new Promise((s) => setTimeout(s, 1500));
                continue;
            }
            if (f.status === 201 || f.status === 200) return parseCsv(await f.text());
            throw new Error(`fichier ${f.status}`);
        }
        throw new Error("timeout");
    });

const json = (data, status = 200) =>
    new Response(JSON.stringify(data), {
        status, headers: {"content-type": "application/json", ...CORS},
    });

export default {
    async fetch(req, env) {
        if (req.method === "OPTIONS") return new Response(null, {headers: CORS});
        const u = new URL(req.url);
        const q = Object.fromEntries(u.searchParams);
        try {
            if (u.pathname === "/stations")
                return json(await stations(q.dep, q.freq ?? "quotidienne", env.MF_TOKEN));
            if (u.pathname === "/climato")
                return json(await climato(q, env.MF_TOKEN));
            return json({error: "not found"}, 404);
        } catch (e) {
            return json({error: e.message}, 502);
        }
    },
};
