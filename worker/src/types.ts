export interface SteamGame {
	appid: number;
	name: string;
	developer: string;
	ccu: number;
}

export type SteamGamesById = Record<string, SteamGame>;

export interface SteamChartsConcurrentResponse {
	response: {
		ranks: Array<{
			rank: number;
			appid: number;
			concurrent_in_game: number;
			peak_in_game: number;
		}>;
	};
}

export interface SteamStoreAppData {
	[appid: string]: {
		success: boolean;
		data?: {
			name: string;
			developers?: string[];
		};
	};
}
