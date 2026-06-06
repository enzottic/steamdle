<script lang="ts">
    import type { SteamGame } from "$lib/types";
    import { Tween } from "svelte/motion";
    import { cubicOut } from "svelte/easing";

    interface Props {
        game: SteamGame;
        showCount: boolean;
        animate?: boolean;
        clickable?: boolean;
        disabled?: boolean;
        onSelect?: () => void;
    }

    let {
        game,
        showCount,
        animate = false,
        clickable = false,
        disabled = false,
        onSelect,
    }: Props = $props();

    // Prefer the real header image captured during enrichment. Fall back to the
    // legacy appid-based path for entries that have not been enriched yet.
    const imageSrc = $derived(
        game.imageUrl ||
            `https://cdn.akamai.steamstatic.com/steam/apps/${game.appid}/header.jpg`,
    );

    // Animate the player count up to its real value only when this card is
    // revealing a new count. Cards whose count is always visible (e.g. the left
    // card in endless mode) snap to the value instead of counting up.
    const ANIMATION_MS = 1200;
    const displayCount = new Tween(0, { duration: ANIMATION_MS, easing: cubicOut });

    $effect(() => {
        if (!showCount) {
            displayCount.set(0, { duration: 0 });
            return;
        }

        displayCount.set(game.ccu, { duration: animate ? ANIMATION_MS : 0 });
    });
</script>

<svelte:element
    this={clickable ? "button" : "div"}
    class="card"
    class:clickable
    type={clickable ? "button" : undefined}
    disabled={clickable ? disabled : undefined}
    onclick={clickable ? onSelect : undefined}
>
    <div class="image-wrap">
        <img src={imageSrc} alt={game.name} width={460} height={215} />
    </div>
    <div class="info">
        <p class="name">{game.name}</p>
        <p class="count" class:hidden={!showCount}>
            {showCount
                ? Math.round(displayCount.current).toLocaleString()
                : "???"}
        </p>
        <p class="label">concurrent players</p>
    </div>
</svelte:element>

<style>
    .card {
        display: flex;
        flex-direction: column;
        width: 440px;
        max-width: 90vw;
        margin: 0;
        padding: 0;
        background-color: #1b2838;
        border: 1px solid #000000;
        border-radius: 12px;
        overflow: hidden;
        color: inherit;
        font-family: inherit;
        text-align: center;
    }

    .clickable {
        cursor: pointer;
        transition:
            transform 0.12s ease,
            border-color 0.12s ease;
    }

    @media (hover: hover) {
        .clickable:hover:not(:disabled) {
            transform: translateY(-4px);
            border-color: #66c0f4;
        }
    }

    .clickable:disabled {
        cursor: default;
    }

    .image-wrap {
        width: 100%;
        aspect-ratio: 460 / 215;
        background-color: #0e1722;
    }

    .image-wrap img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }

    .info {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.4rem;
        flex: 1;
        padding: 1.5rem 1rem;
    }

    .name {
        margin: 0;
        font-size: 1.4rem;
        font-weight: 600;
        color: #ffffff;
    }

    .count {
        margin: 0;
        font-size: 2.4rem;
        font-weight: 700;
        color: #66c0f4;
    }

    .count.hidden {
        color: #8f98a0;
    }

    .label {
        margin: 0;
        font-size: 0.95rem;
        color: #8f98a0;
    }

    @media (max-width: 970px) {
        .card {
            flex: 1 1 0;
            width: auto;
            min-width: 0;
            max-width: none;
            border-radius: 8px;
        }

        .info {
            gap: 0.25rem;
            padding: 0.75rem 0.5rem;
        }

        .name {
            font-size: 0.95rem;
        }

        .count {
            font-size: 1.5rem;
        }

        .label {
            font-size: 0.75rem;
        }
    }
</style>
