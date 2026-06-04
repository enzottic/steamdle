import type { DailyGame, GamesList, SteamGame } from "$lib/types";
import { json, type RequestHandler } from "@sveltejs/kit";

export const GET: RequestHandler = async ({ platform }) => {
    try {
        const response = await platform?.env.STEAMDLE.get("daily-game");
        if (response == null) {
            return json({ error: "Failed to get games" }, { status: 500 });
        }
        const dailyGame = JSON.parse(response) as DailyGame;
        const dailyNumber = Number(
            (await platform?.env.STEAMDLE.get("daily-game-number")) ?? "0",
        );
        return json({ dailyGame, dailyNumber });
    } catch (error) {
        return json({ error: "Failed to retrieve data" }, { status: 500 });
    }
};
