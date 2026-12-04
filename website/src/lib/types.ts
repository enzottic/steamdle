export interface SteamGame {
    appid: number;
    name: string;
    developer: string;
    ccu: number;
    imageUrl: string;
}

export type GamesList = Record<string, SteamGame>;

export interface DailyGameEntry {
    gameOne: SteamGame;
    gameTwo: SteamGame;
}

export type DailyGame = Array<DailyGameEntry>;

export type GameMode = "daily" | "endless";

export interface EndlessGameState {
    mode: "endless";
    score: number;
    gameOneAppid: number;
    gameTwoAppid: number;
    // True when the known game sits on the right (sides alternate each round).
    swapped?: boolean;
}

export interface DailyGameState {
    mode: "daily";
    date: string;
    score: number;
    roundIndex: number;
    completed: boolean;
    roundResults: boolean[];
}
