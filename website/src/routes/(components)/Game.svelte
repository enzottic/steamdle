<script lang="ts">
    import { onMount } from "svelte";
    import type { SteamGame, GamesList, DailyGame } from "$lib/types";
    import GameCard from "./GameCard.svelte";

    interface Props {
        games: GamesList;
        dailyGame: DailyGame;
    }

    let { games, dailyGame }: Props = $props();

    let gameOne = $state<SteamGame | null>(null);
    let gameTwo = $state<SteamGame | null>(null);
    let currentScore = $state<number>(0);
    let resultText = $state<string>("");
    let isRevealed = $state<boolean>(false);
    let guessing = $state(true);

    // TODO: Do other initialization stuff here (loading best score from localStorage, etc.)
    onMount(() => {
        console.log(dailyGame);
        restartGame();
    });

    const getRandomGame = (): SteamGame => {
        const values = Object.values(games);
        const idx = Math.floor(Math.random() * values.length);
        return values[idx];
    };

    const restartGame = () => {
        isRevealed = false;
        currentScore = 0;
        gameOne = getRandomGame();
        gameTwo = getRandomGame();
        while (gameTwo.appid == gameOne.appid) {
            gameTwo = getRandomGame();
        }
    };

    const handleGuess = async (guessHigher: boolean) => {
        if (!guessing || !gameOne || !gameTwo) return;

        guessing = false;
        isRevealed = true;

        const wasCorrect = guessHigher
            ? gameTwo.ccu > gameOne.ccu
            : gameTwo.ccu < gameOne.ccu;

        if (wasCorrect) {
            currentScore += 1;
            resultText = "Correct!";

            const newGame = getRandomGame();

            await new Promise((resolve) => setTimeout(resolve, 5000));

            isRevealed = false;
            gameOne = gameTwo;
            gameTwo = newGame;
        } else {
            resultText = "Incorrect!";

            await new Promise((resolve) => setTimeout(resolve, 5000));

            restartGame();
        }

        resultText = "";
        guessing = true;
    };
</script>

<div class="game">
    <h1>Steamdle Mode!</h1>
    <h2>Current Score: {currentScore}</h2>

    {#if !gameOne || !gameTwo}
        <p>Loading...</p>
    {:else}
        <div class="games">
            <GameCard game={gameOne} option="one" {isRevealed} />
            <GameCard game={gameTwo} option="two" {isRevealed} />
        </div>
    {/if}

    <button onclick={() => handleGuess(true)} disabled={!guessing}
        >Higher</button
    >
    <button onclick={() => handleGuess(false)} disabled={!guessing}
        >Lower</button
    >

    <p>{resultText}</p>
</div>

<style>
    .game {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
    }

    .games {
        display: flex;
        flex-direction: row;
        gap: 2rem;
    }
</style>
