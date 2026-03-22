import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import type { SteamGame, GamesResponse } from "$lib/types";

export const GET: RequestHandler = async ({ url, platform }) => {
    try {
        const res = await platform?.env.STEAMDLE.get("games");
        if (res == null) {
            return json({ error: "Failed to get games" }, { status: 500 });
        }
        const games: GamesResponse = JSON.parse(res);

        const excludeAppId = url.searchParams.get("exclude");

        const keys = Object.keys(games).filter(
            (k) =>
                excludeAppId === null ||
                games[k].appid !== Number(excludeAppId),
        );
        const randomKey = keys[Math.floor(Math.random() * keys.length)];
        const game: SteamGame = games[randomKey];

        return json(game);
    } catch (error) {
        return json({ error: "Failed to retrieve data" }, { status: 500 });
    }
};
