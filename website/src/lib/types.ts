export interface SteamGame {
    appid: number;
    name: string;
    developer: string;
    ccu: number;
}

export type GamesResponse = Record<string, SteamGame>;

export interface SteamdleGameData {
    gameOne: SteamGame;
    gameTwo: SteamGame;
}

export interface SteamPlayerCountResponse {
    response: {
        player_count: number;
        result: number; // 1 = success
    };
}

export interface PlayerCountData {
    player_count: number;
}
