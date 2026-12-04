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
    import { fly } from "svelte/transition";
    import { cubicIn, cubicOut } from "svelte/easing";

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

    // The daily puzzle rotates at midnight US Eastern time. Derive the stamp in
    // that timezone (en-CA formats as YYYY-MM-DD) so DST is handled for us.
    const easternDateStamp = (date = new Date()): string =>
        new Intl.DateTimeFormat("en-CA", {
            timeZone: DAILY_TIME_ZONE,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        }).format(date);

    const DAILY_DATE_STAMP = easternDateStamp();

    let gameMode = $state<GameMode>("daily");
    let gameOne = $state<SteamGame | null>(null);
    let gameTwo = $state<SteamGame | null>(null);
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
    // Endless only: the game that survives a round stays where it is, so the
    // known game (gameOne) alternates between the left and right slot.
    let swapped = $state(false);

    onMount(() => {
        hydrateGameState();

        const storedBest = Number(
            localStorage.getItem(BEST_SCORE_STORAGE_KEY) ?? "0",
        );
        bestScore = Number.isFinite(storedBest) ? storedBest : 0;

        const updateCountdown = () => {
            // Time-of-day in US Eastern, so the countdown targets Eastern midnight.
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
            // Keep the final matchup on screen (revealed) so the page doesn't
            // look empty behind the completion modal.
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

    const handleGuess = async (guessHigher: boolean) => {
        if (!guessing || !gameOne || !gameTwo) return;

        guessing = false;
        isRevealed = true;

        const wasCorrect = guessHigher
            ? gameTwo.ccu >= gameOne.ccu
            : gameTwo.ccu <= gameOne.ccu;

        await new Promise((resolve) => setTimeout(resolve, REVEAL_ANIMATION_MS));

        if (wasCorrect) {
            currentScore += 1;
            resultText = "Correct!";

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

    // Cards leave toward their own side and the replacement enters from that
    // same side once the old one is mostly gone.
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
        // Picking the unknown game means "it has more"; picking the known one
        // means "it has fewer".
        handleGuess(option === "two");
    };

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
            // Clipboard was unavailable.
        }
    };
</script>

<div class="game">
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

    <div class="status">
        {#if gameMode === "endless"}
            <h2 class="status-heading">
                Score: {currentScore} &middot; Best: {bestScore}
            </h2>
        {:else}
            <p class="round-counter">
                Daily #{dailyNumber} &middot; Round {Math.min(
                    dailyRoundIndex + 1,
                    dailyGame.length,
                )} / {dailyGame.length}
            </p>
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
    </div>

    {#if !gameOne || !gameTwo}
        {#if gameMode !== "daily" || !dailyCompleted}
            <p>Loading...</p>
        {/if}
    {:else}
        <p class="prompt">Which game has more concurrent players?</p>
        <!-- Re-rendering per mode makes a mode switch swap the cards instantly;
             the slide transitions are local, so they only run between rounds. -->
        {#key gameMode}
        <div class="games">
            {#each SIDES as side, i (side)}
                {@const role = slotRoles[i]}
                {@const game = role === "one" ? gameOne : gameTwo}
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
                            />
                        </div>
                    {/key}
                </div>
            {/each}
        </div>
        {/key}

    {/if}

    <p class="result">{resultText}</p>
</div>

{#if gameMode === "daily" && dailyCompleted && !modalDismissed}
    <div class="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true">
            <button
                class="modal-close"
                aria-label="Close"
                onclick={() => (modalDismissed = true)}>×</button
            >
            <h3 class="modal-title">Daily #{dailyNumber} complete!</h3>
            <p class="modal-score">{currentScore}/{dailyGame.length}</p>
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
    }

    .mode-picker {
        display: flex;
        gap: 0.5rem;
    }

    .mode-picker button {
        padding: 0.5rem 1.25rem;
        background-color: #1b2838;
        color: var(--font-color);
        border: 1px solid #000000;
        border-radius: 8px;
        font-family: inherit;
        font-size: 1rem;
        cursor: pointer;
    }

    .mode-picker button.selected {
        background-color: #2a475e;
        border-color: #66c0f4;
        color: #ffffff;
    }

    .mode-picker button:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .status {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        height: 4rem;
    }

    .status-heading {
        margin: 0;
        font-size: 1.5rem;
        font-weight: 700;
    }

    .round-counter {
        margin: 0;
        font-size: 1rem;
        font-weight: 600;
        color: var(--font-color);
    }

    .progress {
        display: flex;
        gap: 0.6rem;
    }

    .pip {
        width: 18px;
        height: 18px;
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

    /* Outgoing and incoming cards share one grid cell so the layout doesn't
       jump while both are on screen. */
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

    .result {
        margin: 0;
        min-height: 1.5rem;
        font-size: 1.2rem;
        font-weight: 600;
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
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1.25rem;
        width: 100%;
        max-width: 420px;
        padding: 2rem;
        background-color: #1b2838;
        border: 1px solid #000000;
        border-radius: 12px;
        position: relative;
    }

    .modal-close {
        position: absolute;
        top: 0.75rem;
        right: 0.75rem;
        width: 2rem;
        height: 2rem;
        display: flex;
        align-items: center;
        justify-content: center;
        background-color: transparent;
        color: #8f98a0;
        border: 1px solid #3a4452;
        border-radius: 8px;
        font-size: 1.4rem;
        line-height: 1;
        cursor: pointer;
    }

    .modal-close:hover {
        color: #ffffff;
        border-color: #66c0f4;
    }

    .modal-title {
        margin: 0;
        font-size: 1.6rem;
        font-weight: 700;
        color: #ffffff;
    }

    .modal-score {
        margin: 0;
        font-size: 2.4rem;
        font-weight: 700;
        color: #66c0f4;
    }

    .modal-countdown {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.25rem;
    }

    .modal-countdown-label {
        font-size: 0.9rem;
        color: #8f98a0;
    }

    .modal-countdown-time {
        font-size: 1.4rem;
        font-weight: 600;
        color: #ffffff;
        font-variant-numeric: tabular-nums;
    }

    .modal-actions {
        display: flex;
        gap: 0.75rem;
        flex-wrap: wrap;
        justify-content: center;
    }

    .share {
        padding: 0.6rem 2rem;
        background-color: #2a475e;
        color: #ffffff;
        border: 1px solid #000000;
        border-radius: 8px;
        font-family: inherit;
        font-size: 1.05rem;
        cursor: pointer;
    }

    .share:hover {
        background-color: #335f80;
    }

    .endless-cta {
        padding: 0.6rem 2rem;
        background-color: #1b2838;
        color: #ffffff;
        border: 1px solid #66c0f4;
        border-radius: 8px;
        font-family: inherit;
        font-size: 1.05rem;
        cursor: pointer;
    }

    .endless-cta:hover {
        background-color: #2a475e;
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
    }
</style>
