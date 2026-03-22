// @ts-nocheck
import type { SteamdleGameData } from "$lib/types";
import type { PageServerLoad } from "./$types";

export const load = async ({ fetch }: Parameters<PageServerLoad>[0]) => {
    const res = await fetch("/api/games");
    const data: SteamdleGameData = await res.json();

    return data;
};
