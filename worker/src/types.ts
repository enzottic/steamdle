export interface SteamGame {
	appid: number;
	name: string;
	developer: string;
	ccu: number;
}

export type SteamSpyResponse = Record<string, SteamGame>;
