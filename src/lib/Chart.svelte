<script>
    import {onMount} from "svelte";
    import * as d3 from "d3";
    import {icon, fr} from "$lib/api.js";

    export let rows = [], daily = false, lat = 47, lon = 0;
    export let extremes = null, showExtremes = false;
    export let onselect = () => {
    }, onzoom = () => {
    };

    let svgEl, wrap, width = 800;
    const H = 380, m = {top: 36, right: 46, bottom: 26, left: 40};

    // palette de température inspirée de l'app Météo iOS
    const tColor = d3.scaleLinear()
        .domain([-10, 0, 10, 20, 30, 40])
        .range(["#6ea8d8", "#5fc4bf", "#8fd08a", "#ecd25c", "#f2a53a", "#e2612f"])
        .clamp(true);

    let sel = null, tooltip = null;

    const draw = () => {
        if (!svgEl || !rows.length) return;
        sel = null;
        tooltip = null;
        const val = (d) => (daily ? d.tm ?? d.tx : d.t);
        const data = rows
            .filter((r) => val(r) != null || r.rr != null)
            .map((r) => ({...r, date: new Date(r.time)}));
        if (!data.length) return;

        const iw = width - m.left - m.right, ih = H - m.top - m.bottom;
        const x = d3.scaleTime(d3.extent(data, (d) => d.date), [0, iw]);
        const lo = d3.min(data, (d) => (daily ? d.tn : d.t));
        const hi = d3.max(data, (d) => (daily ? d.tx : d.t));
        const yT = d3.scaleLinear(
            [Math.floor((lo - 2) / 5) * 5, Math.ceil((hi + 2) / 5) * 5], [ih, 0]);
        const yP = d3.scaleLinear(
            [0, Math.max(1, d3.max(data, (d) => d.rr))], [ih, ih * 0.58]);

        const svg = d3.select(svgEl).attr("viewBox", `0 0 ${width} ${H}`);
        svg.selectAll("*").remove();

        const gid = "tg" + Math.random().toString(36).slice(2);
        const grad = svg.append("defs").append("linearGradient")
            .attr("id", gid).attr("gradientUnits", "userSpaceOnUse")
            .attr("x1", 0).attr("y1", 0).attr("x2", 0).attr("y2", ih);
        const [d1, d0] = [yT.domain()[1], yT.domain()[0]];
        for (let t = d1; t >= d0; t -= (d1 - d0) / 8)
            grad.append("stop").attr("offset", yT(t) / ih).attr("stop-color", tColor(t));

        const g = svg.append("g").attr("transform", `translate(${m.left},${m.top})`);

        g.append("g").attr("class", "ax").attr("transform", `translate(0,${ih})`)
            .call(d3.axisBottom(x).ticks(6));
        g.append("g").attr("class", "ax").call(d3.axisLeft(yT).ticks(6).tickFormat((v) => v + "°"));
        g.append("g").attr("class", "ax").attr("transform", `translate(${iw},0)`)
            .call(d3.axisRight(yP).ticks(3).tickFormat((v) => v + " mm"));

        const curve = d3.curveMonotoneX;
        const barW = Math.max(1, (iw / data.length) * 0.75);
        g.selectAll("rect.bar").data(data.filter((d) => d.rr > 0)).join("rect")
            .attr("class", "bar")
            .attr("x", (d) => x(d.date) - barW / 2).attr("width", barW)
            .attr("y", (d) => yP(d.rr)).attr("height", (d) => ih - yP(d.rr));

        if (daily) {
            g.append("path").datum(data.filter((d) => d.tn != null && d.tx != null))
                .attr("fill", `url(#${gid})`).attr("opacity", 0.35)
                .attr("d", d3.area().x((d) => x(d.date))
                    .y0((d) => yT(d.tn)).y1((d) => yT(d.tx)).curve(curve));
            for (const [k, w] of [["tx", 2], ["tn", 1.2]])
                g.append("path").datum(data.filter((d) => d[k] != null))
                    .attr("fill", "none").attr("stroke", `url(#${gid})`).attr("stroke-width", w)
                    .attr("d", d3.line().x((d) => x(d.date)).y((d) => yT(d[k])).curve(curve));
        } else {
            g.append("path").datum(data.filter((d) => d.t != null))
                .attr("fill", `url(#${gid})`).attr("opacity", 0.18)
                .attr("d", d3.area().x((d) => x(d.date))
                    .y0(ih).y1((d) => yT(d.t)).curve(curve));
            g.append("path").datum(data.filter((d) => d.t != null))
                .attr("fill", "none").attr("stroke", `url(#${gid})`).attr("stroke-width", 2.5)
                .attr("d", d3.line().x((d) => x(d.date)).y((d) => yT(d.t)).curve(curve));
            const step = Math.max(1, Math.ceil(data.length / Math.floor(iw / 30)));
            g.selectAll("text.ic").data(data.filter((_, i) => i % step === 0)).join("text")
                .attr("class", "ic").attr("x", (d) => x(d.date)).attr("y", -14)
                .text((d) => icon(d, lat, lon));
        }

        if (showExtremes && extremes) {
            const mark = (at, y, label, dy) => {
                const d = data.find((p) => p.time === at);
                if (!d) return;
                g.append("circle").attr("cx", x(d.date)).attr("cy", y).attr("r", 3.5)
                    .attr("fill", "#fff").attr("stroke", "#1a1a1a");
                g.append("text").attr("class", "mark")
                    .attr("x", x(d.date)).attr("y", y + dy).text(label);
            };
            mark(extremes.tmaxAt, yT(extremes.tmax), `${fr(extremes.tmax)} °C`, -9);
            mark(extremes.tminAt, yT(extremes.tmin), `${fr(extremes.tmin)} °C`, 16);
            if (extremes.rrmax > 0)
                mark(extremes.rrmaxAt, yP(extremes.rrmax), `${fr(extremes.rrmax)} mm`, -9);
        }

        const brush = d3.brushX().extent([[0, 0], [iw, ih]]).on("end", (e) => {
            if (!e.selection) {
                sel = null;
                onselect(null);
                return;
            }
            const [x0, x1] = e.selection;
            sel = {cx: m.left + (x0 + x1) / 2, d0: x.invert(x0), d1: x.invert(x1)};
            onselect([sel.d0, sel.d1]);
        });
        g.append("g").call(brush);

        const bisect = d3.bisector((d) => d.date).center;
        svg.on("mousemove", (e) => {
            const px = d3.pointer(e, g.node())[0];
            const d = data[bisect(data, x.invert(px))];
            if (d) tooltip = {x: x(d.date) + m.left, d};
        }).on("mouseleave", () => (tooltip = null));
    };

    onMount(() => {
        const ro = new ResizeObserver(([en]) => {
            width = en.contentRect.width;
            draw();
        });
        ro.observe(wrap);
        return () => ro.disconnect();
    });
    $: rows, daily, showExtremes, svgEl && draw();
</script>

<div class="chart" bind:this={wrap}>
    <svg bind:this={svgEl}></svg>
    {#if sel}
        <button class="loupe" style="left:{sel.cx}px" title="Zoomer sur la sélection"
                on:click={() => onzoom(sel.d0, sel.d1)}>🔍
        </button>
    {/if}
    {#if tooltip}
        <div class="tip" style="left:{tooltip.x}px">
            <strong>{new Date(tooltip.d.time).toLocaleString("fr-FR",
                daily ? {dateStyle: "medium"} : {dateStyle: "short", timeStyle: "short"})}</strong>
            {#if daily}
                <span>{fr(tooltip.d.tn)} / {fr(tooltip.d.tx)} °C</span>
            {:else}
                <span>{fr(tooltip.d.t)} °C</span>
            {/if}
            <span>{fr(tooltip.d.rr)} mm</span>
        </div>
    {/if}
</div>

<style>
    .chart {
        position: relative;
        width: 100%;
    }

    svg {
        width: 100%;
        height: auto;
        display: block;
    }

    :global(.bar) {
        fill: #5ac8fa;
        opacity: 0.8;
    }

    :global(.ax) {
        color: #98989f;
        font-size: 11px;
    }

    :global(.ax .domain) {
        display: none;
    }

    :global(text.ic) {
        font-size: 13px;
        text-anchor: middle;
    }

    :global(text.mark) {
        font-size: 11px;
        fill: #fff;
        text-anchor: middle;
        font-weight: 600;
        paint-order: stroke;
        stroke: #1c1c1e;
        stroke-width: 3px;
    }

    :global(.selection) {
        fill: #000;
        fill-opacity: 0.25;
        stroke: none;
    }

    .loupe {
        position: absolute;
        top: 40px;
        transform: translateX(-50%);
        background: #fff;
        border: 0;
        border-radius: 50%;
        width: 32px;
        height: 32px;
        cursor: pointer;
        box-shadow: 0 2px 8px rgba(0, 0, 0, .4);
        font-size: 15px;
    }

    .tip {
        position: absolute;
        top: 0;
        transform: translateX(-50%);
        background: #000;
        color: #fff;
        padding: 6px 9px;
        border-radius: 5px;
        font-size: 12px;
        pointer-events: none;
        white-space: nowrap;
        display: flex;
        flex-direction: column;
        gap: 2px;
        z-index: 3;
    }

    .tip span {
        opacity: 0.85;
    }
</style>
