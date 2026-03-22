import type { GamesList } from "$lib/types";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ fetch }) => {
    const response = await fetch("/api/games");
    const body = (await response.json()) as { games: GamesList };
    return {
        games: body.games,
    };
};
