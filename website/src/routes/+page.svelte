<script lang="ts">
    import type { PageProps } from "./$types";
    import Game from "./(components)/Game.svelte";

    let { data }: PageProps = $props();
</script>

<Game
    games={data.games}
    dailyGame={data.dailyGame}
    dailyNumber={data.dailyNumber}
/>

<footer class="site-footer">
    <p>
        Made by <a href="https://enzottic.me" target="_blank" rel="noopener noreferrer"
            >Enzo</a> &middot;
        Steam is a property of Valve Corporation.
    </p>
    <p class="credit">
        <a
            href="https://sketchfab.com/3d-models/steamhappy-c549b8e85e9a4360a695aded3366f4d9"
            target="_blank"
            rel="noopener noreferrer">SteamHappy</a
        >
        model by
        <a href="https://sketchfab.com/otsosol" target="_blank" rel="noopener noreferrer"
            >otsosol</a
        >,
        <a
            href="https://creativecommons.org/licenses/by-nc/4.0/"
            target="_blank"
            rel="noopener noreferrer">CC BY-NC 4.0</a
        >
    </p>
</footer>

<style>
    .site-footer {
        margin-top: auto;
        padding: 1.5rem;
        text-align: center;
        color: #8f98a0;
        font-size: 0.9rem;
    }

    .site-footer p {
        margin: 0;
    }

    .site-footer .credit {
        margin-top: 0.25rem;
        font-size: 0.8rem;
    }

    .site-footer a {
        color: #66c0f4;
        text-decoration: none;
    }

    .site-footer a:hover {
        text-decoration: underline;
    }
</style>
