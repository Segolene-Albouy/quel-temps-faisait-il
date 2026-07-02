<script>
    import Dashboard from "$lib/Dashboard.svelte";

    let start = "2025-06-01", end = "2025-06-30";
    let boards = [0], nextId = 1;

    const onperiod = (s, e) => {
        start = s;
        end = e;
    };
    const remove = (id) => (boards = boards.filter((b) => b !== id));
</script>

<main>
    <header>
        <h1>Météo passée</h1>
        <p>Relevés des stations Météo-France, commune par commune</p>
    </header>

    <section class="dates">
        <label>Du <input type="date" bind:value={start} min="1900-01-01"/></label>
        <label>au <input type="date" bind:value={end} min="1900-01-01"/></label>
        <span class="note">≤ 14 jours : pas horaire + conditions · au-delà : quotidien (min/max)</span>
    </section>

    {#each boards as id (id)}
        <Dashboard {start} {end} {onperiod} removable={boards.length > 1} onremove={() => remove(id)}/>
    {/each}

    <button class="add" on:click={() => (boards = [...boards, nextId++])}>
        ＋ Comparer une autre ville
    </button>
</main>

<style>
    :global(body) {
        margin: 0;
        background: #101012;
        color: #f2f2f7;
        font-family: ui-sans-serif, system-ui, sans-serif;
    }

    main {
        max-width: 920px;
        margin: 0 auto;
        padding: 2rem 1.2rem 4rem;
    }

    header h1 {
        font-size: 1.9rem;
        margin: 0 0 .25rem;
        letter-spacing: -.02em;
    }

    header p {
        margin: 0 0 1.6rem;
        color: #98989f;
    }

    .dates {
        display: flex;
        flex-wrap: wrap;
        gap: .8rem;
        align-items: center;
    }

    label {
        display: flex;
        gap: .4rem;
        align-items: center;
        font-size: .85rem;
        color: #98989f;
    }

    input {
        padding: .45rem .55rem;
        border: 1px solid #3a3a3c;
        border-radius: 6px;
        background: #1c1c1e;
        color: inherit;
        color-scheme: dark;
    }

    .note {
        font-size: .75rem;
        color: #636366;
    }

    .add {
        margin-top: 1.2rem;
        background: #2c2c2e;
        color: #f2f2f7;
        border: 0;
        padding: .6rem 1.1rem;
        border-radius: 8px;
        cursor: pointer;
        font-size: .9rem;
    }

    .add:hover {
        background: #3a3a3c;
    }
</style>
