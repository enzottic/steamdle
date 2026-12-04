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
    import { fade, fly } from "svelte/transition";
    import { cubicIn, cubicOut } from "svelte/easing";
    import { Canvas } from "@threlte/core/webgpu";
    import { NoToneMapping } from "three";
    import Scene from "./Scene.svelte";

    interface Props {
        games: GamesList;
        dailyGame: DailyGame;
        dailyNumber: number;
    }

    let { games, dailyGame, dailyNumber }: Props = $props();

    const MODE_STORAGE_KEY = "steamdle-mode";
    const ENDLESS_STORAGE_KEY = "steamdle-endless-state";
    const DAILY_STORAGE_KEY = "steamdle-daily-state";
    const BEST_SCORE_STORAGE_KEY = "steamdle-endless-best";

    const REVEAL_ANIMATION_MS = 1200;
    const SLIDE_OUT_MS = 300;
    const SLIDE_IN_MS = 400;
    const RESULT_PAUSE_MS = 1500;

    const DAILY_TIME_ZONE = "America/New_York";

    const easternDateStamp = (date = new Date()): string =>
        new Intl.DateTimeFormat("en-CA", {
            timeZone: DAILY_TIME_ZONE,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        }).format(date);

    const DAILY_DATE_STAMP = easternDateStamp();

    let gameMode = $state<GameMode>("daily");
    // svelte-ignore state_referenced_locally
    const firstRound = dailyGame[0];
    let gameOne = $state<SteamGame | null>(firstRound?.gameOne ?? null);
    let gameTwo = $state<SteamGame | null>(firstRound?.gameTwo ?? null);
    let hydrated = $state(false);
    let dailyRoundIndex = $state<number>(0);
    let dailyCompleted = $state<boolean>(false);
    let dailyRoundResults = $state<boolean[]>([]);
    let currentScore = $state<number>(0);
    let bestScore = $state<number>(0);
    let resultText = $state<string>("");
    let isRevealed = $state<boolean>(false);
    let guessing = $state(true);
    let shareCopied = $state(false);
    let nextDailyCountdown = $state<string>("");
    let modalDismissed = $state(false);
    let swapped = $state(false);
    let pickedRole = $state<"one" | "two" | null>(null);
    let scoreEl = $state<HTMLElement | null>(null);

    onMount(() => {
        hydrateGameState();
        hydrated = true;

        const storedBest = Number(
            localStorage.getItem(BEST_SCORE_STORAGE_KEY) ?? "0",
        );
        bestScore = Number.isFinite(storedBest) ? storedBest : 0;

        const updateCountdown = () => {
            const parts = new Intl.DateTimeFormat("en-US", {
                timeZone: DAILY_TIME_ZONE,
                hourCycle: "h23",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
            }).formatToParts(new Date());

            const get = (type: string) =>
                Number(parts.find((p) => p.type === type)?.value ?? "0");

            const secondsElapsed =
                get("hour") * 3600 + get("minute") * 60 + get("second");
            const secondsRemaining = 86_400 - secondsElapsed;

            const hours = Math.floor(secondsRemaining / 3600);
            const minutes = Math.floor((secondsRemaining % 3600) / 60);
            const seconds = secondsRemaining % 60;
            const pad = (n: number) => n.toString().padStart(2, "0");

            nextDailyCountdown = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
        };

        updateCountdown();
        const intervalId = setInterval(updateCountdown, 1000);
        return () => clearInterval(intervalId);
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
            swapped,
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
        swapped = false;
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
        swapped = state.swapped ?? false;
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
            const lastRound = dailyGame[dailyGame.length - 1];
            gameOne = lastRound?.gameOne ?? null;
            gameTwo = lastRound?.gameTwo ?? null;
            isRevealed = true;
            dailyCompleted = true;
            guessing = false;
            resultText = "";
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
        modalDismissed = false;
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
        resultText = "";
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
            resultText = "";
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

        if (savedMode === "endless") {
            if (tryRestoreState("endless")) {
                return;
            }
            startEndlessGame();
            return;
        }

        startDailyGame();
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

    const bumpScore = () => {
        if (reducedMotion) return;
        scoreEl?.animate(
            [
                { transform: "scale(1)" },
                { transform: "scale(1.3)", color: "#66c0f4", offset: 0.4 },
                { transform: "scale(1)" },
            ],
            { duration: 350, easing: "ease-out" },
        );
    };

    const handleGuess = async (guessHigher: boolean) => {
        if (!guessing || !gameOne || !gameTwo) return;

        guessing = false;
        isRevealed = true;
        pickedRole = guessHigher ? "two" : "one";

        const wasCorrect = guessHigher
            ? gameTwo.ccu >= gameOne.ccu
            : gameTwo.ccu <= gameOne.ccu;

        await new Promise((resolve) => setTimeout(resolve, REVEAL_ANIMATION_MS));

        if (wasCorrect) {
            currentScore += 1;
            resultText = "Correct!";
            bumpScore();

            if (gameMode === "endless") {
                if (currentScore > bestScore) {
                    bestScore = currentScore;
                    localStorage.setItem(
                        BEST_SCORE_STORAGE_KEY,
                        String(bestScore),
                    );
                }

                const newGame = getDistinctRandomGame(gameTwo.appid);

                await new Promise((resolve) => setTimeout(resolve, RESULT_PAUSE_MS));

                isRevealed = false;
                gameOne = gameTwo;
                gameTwo = newGame;
                swapped = !swapped;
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

            await new Promise((resolve) => setTimeout(resolve, RESULT_PAUSE_MS));

            startEndlessGame();
            return;
        }

        resultText = "";
        guessing = true;
    };

    const reducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const slideOut = (node: Element, side: -1 | 1) =>
        fly(node, {
            x: `${side * 100}vw`,
            duration: reducedMotion ? 0 : SLIDE_OUT_MS,
            easing: cubicIn,
        });

    const slideIn = (node: Element, side: -1 | 1) =>
        fly(node, {
            x: `${side * 100}vw`,
            delay: reducedMotion ? 0 : SLIDE_OUT_MS * 0.6,
            duration: reducedMotion ? 0 : SLIDE_IN_MS,
            easing: cubicOut,
        });

    const showCountOne = $derived(gameMode === "endless" ? true : isRevealed);
    const showCountTwo = $derived(isRevealed);

    type Role = "one" | "two";
    const slotRoles = $derived<[Role, Role]>(
        gameMode === "endless" && swapped ? ["two", "one"] : ["one", "two"],
    );
    const SIDES = [-1, 1] as const;

    const handleCardSelect = (option: Role) => {
        handleGuess(option === "two");
    };

    const resultMessage = $derived.by(() => {
        const ratio = dailyGame.length ? currentScore / dailyGame.length : 0;
        if (ratio === 1) return "Perfect!";
        if (ratio >= 0.7) return "Great run!";
        if (ratio >= 0.4) return "Not bad!";
        return "Tough one. Try again tomorrow!";
    });

    const buildShareText = (): string => {
        const squares = dailyRoundResults
            .map((correct) => (correct ? "🟩" : "🟥"))
            .join("");

        return [
            `Steamdle #${dailyNumber}`,
            `${currentScore}/${dailyGame.length}`,
            squares,
            "https://steamdle.xyz",
        ].join("\n");
    };

    const handleShare = async () => {
        const text = buildShareText();

        try {
            await navigator.clipboard.writeText(text);
            shareCopied = true;
            setTimeout(() => {
                shareCopied = false;
            }, 2000);
        } catch {
        }
    };
</script>

<header class="site-header">
    <h1 class="brand">Steamdle</h1>
    <p class="tagline">Daily Steam higher or lower guessing game</p>
    <nav class="mode-tabs" aria-label="Game mode">
        <button
            class:selected={gameMode === "daily"}
            aria-pressed={gameMode === "daily"}
            onclick={() => switchMode("daily")}
            disabled={!dailyGame.length}
        >
            Daily
        </button>
        <button
            class:selected={gameMode === "endless"}
            aria-pressed={gameMode === "endless"}
            onclick={() => switchMode("endless")}
        >
            Endless
        </button>
    </nav>
</header>

<main class="game">
    <div class="status">
        {#if gameMode === "daily"}
            <p class="daily-label">Daily #{dailyNumber}</p>
            <div class="progress" aria-label="Daily progress">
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
    </div>

    {#if !gameOne || !gameTwo}
        {#if gameMode !== "daily" || !dailyCompleted}
            <p>Loading...</p>
        {/if}
    {:else}
        <p class="prompt">Which game has more concurrent players?</p>
        {#key `${gameMode}-${hydrated}`}
        <div class="games">
            {#each SIDES as side, i (side)}
                {@const role = slotRoles[i]}
                {@const game = role === "one" ? gameOne : gameTwo}
                {#if i === 1 && gameMode === "endless"}
                    <div class="score-badge" aria-label="Score">
                        <span class="score-value" bind:this={scoreEl}
                            >{currentScore}</span
                        >
                        <span class="score-sub">best {bestScore}</span>
                    </div>
                {/if}
                <div class="slot">
                    {#key game.appid}
                        <div
                            class="slot-item"
                            in:slideIn={side}
                            out:slideOut={side}
                        >
                            <GameCard
                                {game}
                                showCount={role === "one"
                                    ? showCountOne
                                    : showCountTwo}
                                animate={role === "two" || gameMode === "daily"}
                                clickable={true}
                                disabled={!guessing}
                                onSelect={() => handleCardSelect(role)}
                                result={resultText && pickedRole === role
                                    ? resultText === "Correct!"
                                        ? "correct"
                                        : "incorrect"
                                    : null}
                            />
                        </div>
                    {/key}
                </div>
            {/each}
        </div>
        {/key}

    {/if}

    <p class="visually-hidden" aria-live="polite">{resultText}</p>
</main>

{#if gameMode === "daily" && dailyCompleted && !modalDismissed}
    {@const perfect = currentScore === dailyGame.length}
    {@const great = !perfect && currentScore >= dailyGame.length * 0.8}
    <div
        class="modal-backdrop"
        transition:fade={{ duration: reducedMotion ? 0 : 250 }}
    >
        <div
            class="modal"
            class:perfect
            in:fly={{ y: 16, duration: reducedMotion ? 0 : 300, delay: reducedMotion ? 0 : 100, easing: cubicOut }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="results-title"
        >
            <button
                class="modal-close"
                aria-label="Close"
                onclick={() => (modalDismissed = true)}>×</button
            >
            <p class="modal-label" id="results-title">Daily #{dailyNumber}</p>
            {#if perfect}
                <Canvas toneMapping={NoToneMapping}>
                    <Scene />
                </Canvas>
            {:else if great}
                <img
                    class="modal-celebrate"
                    src="/steamhappy.gif"
                    alt=""
                    width="112"
                    height="112"
                />
            {/if}
            <p class="modal-score">
                {currentScore}<span class="modal-score-total"
                    >/{dailyGame.length}</span
                >
            </p>
            <p class="modal-message">{resultMessage}</p>
            <div class="progress">
                {#each dailyGame as _, i}
                    <span
                        class="pip"
                        class:correct={dailyRoundResults[i] === true}
                        class:incorrect={dailyRoundResults[i] === false}
                    ></span>
                {/each}
            </div>
            <div class="modal-countdown">
                <span class="modal-countdown-label">Next daily in</span>
                <span class="modal-countdown-time">{nextDailyCountdown}</span>
            </div>
            <div class="modal-actions">
                <button class="share" onclick={handleShare}>
                    {shareCopied ? "Copied!" : "Share"}
                </button>
                <button class="endless-cta" onclick={() => switchMode("endless")}>
                    Play Endless
                </button>
            </div>
        </div>
    </div>
{/if}

<style>
    .game {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        gap: 1.25rem;
        padding: 1.5rem;
        overflow-x: clip;
    }

    .site-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        padding: 1rem 1.5rem;
    }

    .brand {
        font-size: 1.5rem;
        font-weight: 700;
        color: #ffffff;
        margin: 0;
    }

    .tagline,
    .visually-hidden {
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

    .mode-tabs {
        display: flex;
        gap: 1.25rem;
    }

    .mode-tabs button {
        padding: 0.25rem 0;
        background: none;
        border: none;
        border-bottom: 2px solid transparent;
        color: #8f98a0;
        font-family: inherit;
        font-size: 1rem;
        font-weight: 600;
        cursor: pointer;
        transition:
            color 0.12s ease,
            border-color 0.12s ease;
    }

    .mode-tabs button:hover:not(:disabled) {
        color: #ffffff;
    }

    .mode-tabs button.selected {
        color: #ffffff;
        border-bottom-color: #66c0f4;
    }

    .mode-tabs button:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .status {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        min-height: 3.5rem;
    }

    .daily-label {
        margin: 0;
        font-size: 0.85rem;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #8f98a0;
    }

    .score-badge {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        align-self: center;
        width: 6.5rem;
        height: 6.5rem;
        flex-shrink: 0;
        border-radius: 50%;
        background-color: #233648;
        border: 3px solid #66c0f4;
    }

    .score-value {
        font-size: 3rem;
        font-weight: 700;
        line-height: 1;
        color: #ffffff;
    }

    .score-sub {
        font-size: 0.8rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #8f98a0;
    }

    .progress {
        display: flex;
        gap: 0.6rem;
    }

    .pip {
        width: 22px;
        height: 22px;
        border-radius: 50%;
        background-color: #1b2838;
        border: 2px solid #3a4452;
    }

    .pip.current {
        border-color: #66c0f4;
    }

    .pip.correct {
        background-color: #5c7e10;
        border-color: #5c7e10;
    }

    .pip.incorrect {
        background-color: #be3d36;
        border-color: #be3d36;
    }

    .games {
        display: flex;
        flex-direction: row;
        align-items: stretch;
        gap: 2rem;
    }

    .slot {
        display: grid;
    }

    .slot-item {
        grid-area: 1 / 1;
        display: flex;
    }

    .prompt {
        margin: 0;
        font-size: 1.3rem;
        font-weight: 600;
        color: #ffffff;
    }

    .modal-backdrop {
        position: fixed;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        background-color: rgba(8, 12, 18, 0.75);
        z-index: 10;
    }

    .modal {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        width: 100%;
        max-width: 400px;
        padding: 2rem 2rem 1.5rem;
        background-color: #233648;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.5);
    }

    .modal-close {
        position: absolute;
        top: 0.5rem;
        right: 0.5rem;
        width: 2rem;
        height: 2rem;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        background: none;
        border: none;
        color: #8f98a0;
        font-family: inherit;
        font-size: 1.6rem;
        line-height: 1;
        cursor: pointer;
    }

    .modal-close:hover {
        color: #ffffff;
    }

    .modal-label {
        margin: 0;
        font-size: 0.85rem;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #8f98a0;
    }

    .modal-celebrate {
        display: block;
        width: 112px;
        height: 112px;
        margin: -0.5rem 0 -1rem;
    }

    .modal-score {
        margin: 0;
        font-size: 4rem;
        font-weight: 700;
        line-height: 1;
        color: #ffffff;
    }

    .modal-score-total {
        font-size: 2rem;
        color: #8f98a0;
    }

    .perfect .modal-score {
        color: #a4d007;
    }

    .modal-message {
        margin: -0.25rem 0 0;
        font-size: 1.1rem;
        font-weight: 600;
        color: var(--font-color);
    }

    .modal .progress {
        gap: 0.5rem;
    }

    .modal .pip {
        width: 18px;
        height: 18px;
    }

    .modal-countdown {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        align-self: stretch;
        margin-top: 0.5rem;
        padding: 0.75rem 1rem;
        background-color: #1b2838;
    }

    .modal-countdown-label {
        font-size: 0.85rem;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #8f98a0;
    }

    .modal-countdown-time {
        font-size: 1.3rem;
        font-weight: 600;
        color: #ffffff;
        font-variant-numeric: tabular-nums;
    }

    .modal-actions {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.5rem;
        align-self: stretch;
    }

    .share,
    .endless-cta {
        padding: 0.75rem 1rem;
        border: none;
        font-family: inherit;
        font-size: 1.05rem;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.12s ease;
    }

    .share {
        background-color: #66c0f4;
        color: #0e1722;
    }

    .share:hover {
        background-color: #8dd0f7;
    }

    .endless-cta {
        background-color: #324b63;
        color: #ffffff;
    }

    .endless-cta:hover {
        background-color: #3f5e7c;
    }

    @media (max-width: 970px) {
        .game {
            padding: 1rem;
            gap: 1rem;
        }

        .games {
            flex-direction: row;
            width: 100%;
            gap: 0.6rem;
        }

        .slot {
            flex: 1 1 0;
            min-width: 0;
        }

        .prompt {
            font-size: 1.1rem;
        }

        .games {
            flex-wrap: wrap;
            justify-content: center;
        }

        .score-badge {
            order: -1;
            flex-direction: row;
            align-items: baseline;
            gap: 0.5rem;
            flex-basis: 100%;
            width: auto;
            height: auto;
            background: none;
            border: none;
        }

        .score-value {
            font-size: 2rem;
        }

        .site-header {
            padding: 0.75rem 1rem;
        }

        .modal {
            padding: 1.75rem 1.25rem 1.25rem;
        }

        .progress {
            gap: 0.5rem;
        }

        .pip {
            width: 18px;
            height: 18px;
        }
    }
</style>
