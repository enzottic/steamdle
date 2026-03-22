<script lang="ts">
    import type { SteamGame } from "$lib/types";
    import { Image } from "@unpic/svelte";

    interface Props {
        game: SteamGame;
        option: string;
        isRevealed: boolean;
    }

    let { game, option, isRevealed }: Props = $props();
</script>

<div>
    <img
        src={`https://cdn.akamai.steamstatic.com/steam/apps/${game.appid}/header.jpg`}
        alt={game.name}
        width={460}
        height={215}
    />
    <p>{game.name} (appid: {game.appid})</p>

    {#if option === "one" || (option === "two" && isRevealed)}
        <p>{game.ccu.toLocaleString()}</p>
    {/if}
</div>
