import type { GamesList, SteamGame } from "$lib/types";
import { json, type RequestHandler } from "@sveltejs/kit";

export const GET: RequestHandler = async ({ platform }) => {
    try {
        const response = await platform?.env.STEAMDLE.get("games");
        console.log(response);
        if (response == null) {
            return json({ error: "Failed to get games" }, { status: 500 });
        }
        const games = JSON.parse(response) as GamesList;
        return json({ games: games });
    } catch (error) {
        return json({ error: "Failed to retrieve data" }, { status: 500 });
    }
};
