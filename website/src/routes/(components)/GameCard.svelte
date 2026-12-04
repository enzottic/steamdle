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
        result?: "correct" | "incorrect" | null;
    }

    let {
        game,
        showCount,
        animate = false,
        clickable = false,
        disabled = false,
        onSelect,
        result = null,
    }: Props = $props();

    const imageSrc = $derived(
        game.imageUrl ||
            `https://cdn.akamai.steamstatic.com/steam/apps/${game.appid}/header.jpg`,
    );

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
    class:correct={result === "correct"}
    class:incorrect={result === "incorrect"}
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
        background-color: #233648;
        border: none;
        overflow: hidden;
        color: inherit;
        font-family: inherit;
        text-align: center;
    }

    .clickable {
        cursor: pointer;
        transition:
            transform 0.12s ease,
            background-color 0.12s ease;
    }

    .card.correct,
    .card.correct:disabled {
        background-color: #3b5a24;
    }

    .card.incorrect,
    .card.incorrect:disabled {
        background-color: #5e2a2a;
    }

    @media (hover: hover) {
        .clickable:hover:not(:disabled) {
            transform: translateY(-4px);
            background-color: #324b63;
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
