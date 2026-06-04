<script lang="ts">
    import { onMount } from "svelte";
    import type {
        SteamGame,
        GamesList,
        DailyGame,
        GameMode,
        EndlessGameState,
        DailyGameState,
    } from "$lib/types";
    import GameCard from "./GameCard.svelte";

    interface Props {
        games: GamesList;
        dailyGame: DailyGame;
    }

    let { games, dailyGame }: Props = $props();

    const MODE_STORAGE_KEY = "steamdle-mode";
    const ENDLESS_STORAGE_KEY = "steamdle-endless-state";
    const DAILY_STORAGE_KEY = "steamdle-daily-state";

    const DAILY_DATE_STAMP = new Date().toISOString().slice(0, 10);

    let gameMode = $state<GameMode>("daily");
    let gameOne = $state<SteamGame | null>(null);
    let gameTwo = $state<SteamGame | null>(null);
    let dailyRoundIndex = $state<number>(0);
    let dailyCompleted = $state<boolean>(false);
    let dailyRoundResults = $state<boolean[]>([]);
    let currentScore = $state<number>(0);
    let resultText = $state<string>("");
    let isRevealed = $state<boolean>(false);
    let guessing = $state(true);

    onMount(() => {
        hydrateGameState();
    });

    const getRandomGame = (): SteamGame => {
        const values = Object.values(games);
        const idx = Math.floor(Math.random() * values.length);
        return values[idx];
    };

    const getDistinctRandomGame = (compareAppid: number): SteamGame => {
        let candidate = getRandomGame();
        while (candidate.appid === compareAppid) {
            candidate = getRandomGame();
        }
        return candidate;
    };

    const getGameByAppId = (appid: number): SteamGame | null => {
        return Object.values(games).find((game) => game.appid === appid) ?? null;
    };

    const saveMode = (mode: GameMode) => {
        localStorage.setItem(MODE_STORAGE_KEY, mode);
    };

    const parseStoredState = <T>(value: string | null): T | null => {
        if (!value) return null;

        try {
            return JSON.parse(value) as T;
        } catch {
            return null;
        }
    };

    const saveEndlessState = () => {
        if (!gameOne || !gameTwo) return;

        const state: EndlessGameState = {
            mode: "endless",
            score: currentScore,
            gameOneAppid: gameOne.appid,
            gameTwoAppid: gameTwo.appid,
        };

        localStorage.setItem(ENDLESS_STORAGE_KEY, JSON.stringify(state));
    };

    const saveDailyState = () => {
        const state: DailyGameState = {
            mode: "daily",
            date: DAILY_DATE_STAMP,
            score: currentScore,
            roundIndex: dailyRoundIndex,
            completed: dailyCompleted,
            roundResults: dailyRoundResults,
        };

        localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(state));
    };

    const startEndlessGame = () => {
        gameMode = "endless";
        saveMode("endless");
        isRevealed = false;
        resultText = "";
        guessing = true;
        currentScore = 0;
        dailyRoundIndex = 0;
        dailyCompleted = false;
        gameOne = getRandomGame();
        gameTwo = getDistinctRandomGame(gameOne.appid);
        saveEndlessState();
    };

    const restoreEndlessState = (state: EndlessGameState): boolean => {
        const restoredGameOne = getGameByAppId(state.gameOneAppid);
        const restoredGameTwo = getGameByAppId(state.gameTwoAppid);
        if (!restoredGameOne || !restoredGameTwo) {
            return false;
        }

        gameMode = "endless";
        saveMode("endless");
        gameOne = restoredGameOne;
        gameTwo = restoredGameTwo;
        currentScore = state.score;
        resultText = "";
        isRevealed = false;
        guessing = true;
        dailyRoundIndex = 0;
        dailyCompleted = false;
        return true;
    };

    const applyDailyRound = () => {
        if (dailyRoundIndex >= dailyGame.length) {
            gameOne = null;
            gameTwo = null;
            dailyCompleted = true;
            guessing = false;
            resultText = `Daily complete! Final score: ${currentScore}/${dailyGame.length}`;
            return;
        }

        const round = dailyGame[dailyRoundIndex];
        gameOne = round.gameOne;
        gameTwo = round.gameTwo;
        isRevealed = false;
        guessing = !dailyCompleted;
    };

    const startDailyGame = () => {
        gameMode = "daily";
        saveMode("daily");
        currentScore = 0;
        dailyRoundIndex = 0;
        dailyCompleted = false;
        dailyRoundResults = [];
        resultText = "";
        applyDailyRound();
        saveDailyState();
    };

    const restoreDailyState = (state: DailyGameState): boolean => {
        if (state.date !== DAILY_DATE_STAMP) {
            return false;
        }

        gameMode = "daily";
        saveMode("daily");
        currentScore = state.score;
        dailyRoundIndex = state.roundIndex;
        dailyCompleted = state.completed;
        dailyRoundResults = state.roundResults ?? [];
        resultText = state.completed
            ? `Daily complete! Final score: ${state.score}/${dailyGame.length}`
            : "";
        applyDailyRound();
        return true;
    };

    const advanceDailyRound = async (wasCorrect: boolean) => {
        const nextRoundResults = [...dailyRoundResults, wasCorrect];
        const nextRoundIndex = dailyRoundIndex + 1;

        await new Promise((resolve) => setTimeout(resolve, 2000));

        dailyRoundResults = nextRoundResults;
        dailyRoundIndex = nextRoundIndex;

        if (dailyRoundIndex >= dailyGame.length) {
            dailyCompleted = true;
            guessing = false;
            resultText = `Daily complete! Final score: ${currentScore}/${dailyGame.length}`;
            saveDailyState();
            return;
        }

        isRevealed = false;
        resultText = "";
        applyDailyRound();
        saveDailyState();
    };

    const tryRestoreState = (mode: GameMode): boolean => {
        if (mode === "daily") {
            const savedDailyState = localStorage.getItem(DAILY_STORAGE_KEY);
            const parsedDailyState = parseStoredState<DailyGameState>(
                savedDailyState,
            );
            return parsedDailyState ? restoreDailyState(parsedDailyState) : false;
        }

        const savedEndlessState = localStorage.getItem(ENDLESS_STORAGE_KEY);
        const parsedEndlessState = parseStoredState<EndlessGameState>(
            savedEndlessState,
        );
        return parsedEndlessState ? restoreEndlessState(parsedEndlessState) : false;
    };

    const hydrateGameState = () => {
        const savedMode = localStorage.getItem(MODE_STORAGE_KEY);

        if (savedMode === "daily") {
            if (tryRestoreState("daily")) {
                return;
            }
            startDailyGame();
            return;
        }

        if (tryRestoreState("endless")) {
            return;
        }

        startEndlessGame();
    };

    const switchMode = (mode: GameMode) => {
        if (mode === gameMode) return;

        if (mode === "daily") {
            if (tryRestoreState("daily")) {
                return;
            }
            startDailyGame();
            return;
        }

        if (tryRestoreState("endless")) {
            return;
        }
        startEndlessGame();
    };

    const handleGuess = async (guessHigher: boolean) => {
        if (!guessing || !gameOne || !gameTwo) return;

        guessing = false;
        isRevealed = true;

        const wasCorrect = guessHigher
            ? gameTwo.ccu >= gameOne.ccu
            : gameTwo.ccu <= gameOne.ccu;

        if (wasCorrect) {
            currentScore += 1;
            resultText = "Correct!";

            if (gameMode === "endless") {
                const newGame = getDistinctRandomGame(gameTwo.appid);

                await new Promise((resolve) => setTimeout(resolve, 2000));

                isRevealed = false;
                gameOne = gameTwo;
                gameTwo = newGame;
                saveEndlessState();
            } else {
                await advanceDailyRound(true);
                return;
            }
        } else {
            resultText = "Incorrect!";

            if (gameMode === "daily") {
                await advanceDailyRound(false);
                return;
            }

            await new Promise((resolve) => setTimeout(resolve, 2000));

            startEndlessGame();
            return;
        }

        resultText = "";
        guessing = true;
    };
</script>

<div class="game">
    <h1>{gameMode === "daily" ? "Daily Steamdle" : "Endless Steamdle"}</h1>
    <div class="mode-picker">
        <button
            class:selected={gameMode === "daily"}
            onclick={() => switchMode("daily")}
            disabled={!dailyGame.length}
        >
            Daily
        </button>
        <button
            class:selected={gameMode === "endless"}
            onclick={() => switchMode("endless")}
        >
            Endless
        </button>
    </div>
    <h2>Current Score: {currentScore}</h2>

    {#if gameMode === "daily"}
        <div class="progress">
            {#each dailyGame as _, i}
                <span
                    class="pip"
                    class:correct={dailyRoundResults[i] === true}
                    class:incorrect={dailyRoundResults[i] === false}
                    class:current={i === dailyRoundIndex && !dailyCompleted}
                ></span>
            {/each}
        </div>
    {/if}

    {#if !gameOne || !gameTwo}
        <p>{dailyCompleted && gameMode === "daily" ? "Daily game complete." : "Loading..."}</p>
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
