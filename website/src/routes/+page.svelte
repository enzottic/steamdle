<script lang="ts">
    import type { PageProps } from "./$types";
    import Game from "./(components)/Game.svelte";

    let { data }: PageProps = $props();
</script>

<main>
    <Game games={data.games} dailyGame={data.dailyGame} />
</main>
