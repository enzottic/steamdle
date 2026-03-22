<script lang="ts">
    import { page } from "$app/state";
    import type { SteamGame } from "$lib/types";

    let gameOne = $state<SteamGame>(page.data.gameOne);
    let gameTwo = $state<SteamGame>(page.data.gameTwo);
    let currentStreak = $state<number>(0);
    let gameTwoCount = $state<string>("");
    let resultText = $state<string>("");
    let guessing = $state(true);

    async function fetchNewGame(excludeAppId: number): Promise<SteamGame> {
        const res = await fetch(`/api/game?exclude=${excludeAppId}`);
        return res.json();
    }

    async function handleGuess(guessHigher: boolean) {
        if (!guessing) return;
        guessing = false;

        gameTwoCount = gameTwo.ccu.toLocaleString();

        const correct = guessHigher
            ? gameTwo.ccu > gameOne.ccu
            : gameTwo.ccu < gameOne.ccu;

        if (correct) {
            currentStreak += 1;
            resultText = "Correct!";

            const newGame = await fetchNewGame(gameTwo.appid);
            await new Promise((resolve) => setTimeout(resolve, 3000));

            gameOne = gameTwo;
            gameTwo = newGame;
        } else {
            resultText = "Incorrect!";

            const [newOne, newTwo] = await Promise.all([
                fetchNewGame(-1),
                fetchNewGame(-1),
            ]);
            await new Promise((resolve) => setTimeout(resolve, 3000));

            currentStreak = 0;
            gameOne = newOne;
            gameTwo = newTwo;
        }

        gameTwoCount = "";
        resultText = "";
        guessing = true;
    }
</script>

<h1>Steamdle Mode!</h1>

<div>
    <h2>Current Streak: {currentStreak}</h2>
    <div>
        <p>Game One: {gameOne.name}</p>
        <p>{gameOne.ccu.toLocaleString()}</p>
    </div>

    <div>
        <p>Game Two: {gameTwo.name}</p>
        <p>{gameTwoCount}</p>
        <button onclick={() => handleGuess(true)} disabled={!guessing}
            >Higher</button
        >
        <button onclick={() => handleGuess(false)} disabled={!guessing}
            >Lower</button
        >
    </div>

    <p>{resultText}</p>
</div>
