<script lang="ts">
    import type { PageProps } from "./$types";
    import Game from "./(components)/Game.svelte";

    let { data }: PageProps = $props();
</script>

<header class="site-header">
    <h1 class="brand">Steamdle</h1>
    <p class="tagline">Daily Steam higher or lower guessing game</p>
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
        margin: 0;
    }

    .tagline {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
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
