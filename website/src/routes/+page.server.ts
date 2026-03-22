import type { SteamdleGameData } from "$lib/types";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ fetch }) => {
    const res = await fetch("/api/games");
    const data: SteamdleGameData = await res.json();

    return data;
};
