import type { DailyGame, GamesList } from "$lib/types";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ fetch }) => {
    const daily = await fetchDailyGame();
    return {
        games: await fetchGames(),
        dailyGame: daily.dailyGame,
        dailyNumber: daily.dailyNumber,
    };

    async function fetchGames(): Promise<GamesList> {
        const response = await fetch("/api/games");
        const body = (await response.json()) as { games: GamesList };
        return body.games;
    }

    async function fetchDailyGame(): Promise<{
        dailyGame: DailyGame;
        dailyNumber: number;
    }> {
        const response = await fetch("/api/dailyGame");
        const body = (await response.json()) as {
            dailyGame: DailyGame;
            dailyNumber: number;
        };
        return { dailyGame: body.dailyGame, dailyNumber: body.dailyNumber ?? 0 };
    }
};
