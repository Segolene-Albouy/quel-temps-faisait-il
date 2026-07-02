<script>
    import {
        searchCommunes, nearestStation, fetchHistory, summarize,
        cumuls, inRange, fr, HOURLY_MAX_DAYS
    } from "$lib/api.js";
    import Chart from "$lib/Chart.svelte";

    export let start, end, onperiod, onremove, removable = false;

    let query = "", matches = [], place = null, station = null;
    let result = null, summary = null, selStats = null, selRange = null;
    let loading = false, error = "", timer, lastKey;

    const onInput = () => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
            try {
                matches = await searchCommunes(query);
            } catch (e) {
                error = e.message;
            }
        }, 250);
    };

    const pick = (m) => {
        place = m;
        query = `${m.name} (${m.dep})`;
        matches = [];
    };

    const run = async () => {
        loading = true;
        error = "";
        selStats = selRange = null;
        try {
            const days = (new Date(end) - new Date(start)) / 864e5;
            const freq = days > HOURLY_MAX_DAYS ? "quotidienne" : "horaire";
            station = await nearestStation(place, freq);
            result = await fetchHistory({station: station.id, start, end});
            summary = summarize(result.rows, result.daily);
        } catch (e) {
            error = e.message;
            result = summary = null;
        } finally {
            loading = false;
        }
    };

    $: {
        const k = place && `${place.lat},${place.lon},${start},${end}`;
        if (k && k !== lastKey) {
            lastKey = k;
            run();
        }
    }

    const onselect = (range) => {
        selRange = range;
        selStats = range ? summarize(inRange(result.rows, range), result.daily) : null;
    };
    const fmtD = (d) => d.toISOString().slice(0, 10);
    const onzoom = (d0, d1) => onperiod(fmtD(d0), fmtD(d1));

    $: cum = result && cumuls(selRange ? inRange(result.rows, selRange) : result.rows, result.daily);
    $: span = result && (new Date(end) - new Date(start)) / 864e5;
</script>

<article class="board">
    <div class="head">
        <div class="search">
            <input placeholder="Commune (ex. Nantes)" bind:value={query}
                   on:input={onInput} autocomplete="off"/>
            {#if matches.length}
                <ul class="suggest">
                    {#each matches as m}
                        <li>
                            <button on:click={() => pick(m)}>
                                {m.name}<span>{m.context}</span>
                            </button>
                        </li>
                    {/each}
                </ul>
            {/if}
        </div>
        {#if station}
            <p class="station">Station {station.nom?.toLowerCase()} · à {fr(station.dist, 0)} km</p>
        {/if}
        {#if removable}
            <button class="rm" on:click={onremove} title="Retirer cette ville">✕</button>
        {/if}
    </div>

    {#if error}<p class="error">{error}</p>{/if}
    {#if loading}<p class="muted">Chargement…</p>{/if}

    {#if summary}
        <div class="cards">
            <div>
                <span class="k">Température</span>
                <span class="v">{fr(summary.tmin)} / {fr(summary.tmax)} °C</span>
                <span class="s">moyenne {fr(summary.tmean)} °C</span>
            </div>
            <div>
                <span class="k">Précipitations</span>
                <span class="v">{fr(summary.rain, 0)} mm</span>
                <span class="s">cumul · max {fr(summary.rrmax)} mm {result.daily ? "/ jour" : "/ h"}</span>
            </div>
            {#if selStats}
                <div class="hl">
                    <span class="k">Sélection</span>
                    <span class="v">{fr(selStats.tmin)} / {fr(selStats.tmax)} °C</span>
                    <span class="s">{fr(selStats.rain, 0)} mm cumulés</span>
                </div>
            {/if}
        </div>
    {/if}

    {#if result}
        <div class="viz">
            <Chart rows={result.rows} daily={result.daily}
                   lat={place.lat} lon={place.lon}
                   extremes={summary} showExtremes={span > 300}
                   {onselect} {onzoom}/>
            <p class="hint">Cliquer-glisser pour sélectionner une période</p>
        </div>

        {#if cum && cum.buckets.length > 1}
            <details open={cum.buckets.length <= 32}>
                <summary>Détail par {cum.unit} ({cum.buckets.length})</summary>
                <div class="tbl">
                    <table>
                        <thead>
                        <tr>
                            <th>{cum.unit}</th>
                            <th>Cumul pluie</th>
                            <th>T min</th>
                            <th>T max</th>
                        </tr>
                        </thead>
                        <tbody>
                        {#each cum.buckets as b}
                            <tr>
                                <td>{b.k}</td>
                                <td>{fr(b.rr)} mm</td>
                                <td>{fr(b.tmin)} °C</td>
                                <td>{fr(b.tmax)} °C</td>
                            </tr>
                        {/each}
                        </tbody>
                    </table>
                </div>
            </details>
        {/if}
    {/if}
</article>

<style>
    .board {
        background: #1c1c1e;
        color: #f2f2f7;
        border-radius: 12px;
        padding: 1.1rem 1.2rem;
        margin-top: 1.2rem;
    }

    .head {
        display: flex;
        gap: 1rem;
        align-items: center;
    }

    .search {
        position: relative;
        flex: 0 1 280px;
    }

    input {
        padding: .5rem .6rem;
        border: 1px solid #3a3a3c;
        border-radius: 6px;
        font-size: .95rem;
        width: 100%;
        box-sizing: border-box;
        background: #2c2c2e;
        color: inherit;
    }

    .station {
        margin: 0;
        font-size: .8rem;
        color: #98989f;
        text-transform: capitalize;
    }

    .rm {
        margin-left: auto;
        background: none;
        border: 0;
        color: #98989f;
        cursor: pointer;
        font-size: 1rem;
    }

    .suggest {
        position: absolute;
        z-index: 5;
        left: 0;
        right: 0;
        margin: .2rem 0 0;
        padding: 0;
        list-style: none;
        background: #2c2c2e;
        border: 1px solid #3a3a3c;
        border-radius: 6px;
        overflow: hidden;
    }

    .suggest button {
        width: 100%;
        text-align: left;
        background: none;
        border: 0;
        color: inherit;
        padding: .5rem .6rem;
        cursor: pointer;
        display: flex;
        justify-content: space-between;
        gap: .8rem;
    }

    .suggest button:hover {
        background: #3a3a3c;
    }

    .suggest span {
        color: #98989f;
        font-size: .78rem;
    }

    .error {
        color: #ff6961;
    }

    .muted {
        color: #98989f;
    }

    .cards {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: .7rem;
        margin: 1rem 0;
    }

    .cards div {
        background: #2c2c2e;
        border-radius: 8px;
        padding: .8rem;
        display: flex;
        flex-direction: column;
        gap: .1rem;
    }

    .cards .hl {
        outline: 1px solid #5ac8fa;
    }

    .k {
        font-size: .72rem;
        text-transform: uppercase;
        letter-spacing: .05em;
        color: #98989f;
    }

    .v {
        font-size: 1.3rem;
        font-weight: 600;
    }

    .s {
        font-size: .76rem;
        color: #98989f;
    }

    .hint {
        font-size: .72rem;
        color: #636366;
        margin: .3rem 0 0;
    }

    details {
        margin-top: .8rem;
    }

    summary {
        cursor: pointer;
        font-size: .85rem;
        color: #98989f;
    }

    .tbl {
        max-height: 300px;
        overflow-y: auto;
        margin-top: .5rem;
    }

    table {
        width: 100%;
        border-collapse: collapse;
        font-size: .84rem;
    }

    th, td {
        text-align: left;
        padding: .3rem .5rem;
        border-bottom: 1px solid #2c2c2e;
    }

    th {
        color: #98989f;
        font-weight: 500;
        position: sticky;
        top: 0;
        background: #1c1c1e;
    }
</style>
