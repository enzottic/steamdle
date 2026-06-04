<script lang="ts">
    import type { PageProps } from "./$types";
    import Game from "./(components)/Game.svelte";

    let { data }: PageProps = $props();
</script>

<header class="site-header">
    <span class="brand">Steamdle</span>
</header>

<main>
    <Game
        games={data.games}
        dailyGame={data.dailyGame}
        dailyNumber={data.dailyNumber}
    />
</main>

<footer class="site-footer">
    <p>
        Made by <a href="https://enzottic.me" target="_blank" rel="noopener noreferrer"
            >Enzo</a> &middot;
        Steam is a property of Valve Corporation. 
    </p>
</footer>

<style>
    .site-header {
        display: flex;
        align-items: center;
        padding: 1rem 1.5rem;
    }

    .brand {
        font-size: 1.5rem;
        font-weight: 700;
        color: #ffffff;
    }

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

    .site-footer a {
        color: #66c0f4;
        text-decoration: none;
    }

    .site-footer a:hover {
        text-decoration: underline;
    }
</style>
