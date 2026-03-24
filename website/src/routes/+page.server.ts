import type { DailyGame, GamesList } from "$lib/types";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ fetch }) => {
    return {
        games: await fetchGames(),
        dailyGame: await fetchDailyGame(),
    };

    async function fetchGames(): Promise<GamesList> {
        const response = await fetch("/api/games");
        const body = (await response.json()) as { games: GamesList };
        return body.games;
    }

    async function fetchDailyGame(): Promise<DailyGame> {
        const response = await fetch("/api/dailyGame");
        const body = (await response.json()) as { dailyGame: DailyGame };
        return body.dailyGame;
    }
};
