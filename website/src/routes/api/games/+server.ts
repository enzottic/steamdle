import type { GamesResponse, SteamGame } from "$lib/types";
import { json, type RequestHandler } from "@sveltejs/kit";

export const GET: RequestHandler = async ({ url, platform }) => {
    try {
        const res = await platform?.env.STEAMDLE.get("games");
        if (res == null) {
            return json({ error: "Failed to get games" }, { status: 500 });
        }

        const games: GamesResponse = JSON.parse(res);
        const keys = Object.keys(games);

        const randomKeyOne = keys[Math.floor(Math.random() * keys.length)];
        const randomKeyTwo = keys[Math.floor(Math.random() * keys.length)];
        const gameOne: SteamGame = games[randomKeyOne];
        const gameTwo: SteamGame = games[randomKeyTwo];

        return json({ gameOne: gameOne, gameTwo: gameTwo });
    } catch (error) {
        console.log("oh naurrr");
        return json({ error: "Failed to retrieve data" }, { status: 500 });
    }
};
