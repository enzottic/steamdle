<script lang="ts">
    import type { SteamGame } from "$lib/types";
    import { Image } from "@unpic/svelte";

    interface Props {
        game: SteamGame;
        option: string;
        isRevealed: boolean;
    }

    let { game, option, isRevealed }: Props = $props();

    // Prefer the real header image captured during enrichment. Fall back to the
    // legacy appid-based path for entries that have not been enriched yet.
    const imageSrc = $derived(
        game.imageUrl ||
            `https://cdn.akamai.steamstatic.com/steam/apps/${game.appid}/header.jpg`,
    );
</script>

<div>
    <img
        src={imageSrc}
        alt={game.name}
        width={460}
        height={215}
    />
    <p>{game.name}</p>

    {#if option === "one" || (option === "two" && isRevealed)}
        <p>{game.ccu.toLocaleString()}</p>
    {/if}
</div>
