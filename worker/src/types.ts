export interface SteamGame {
	appid: number;
	name: string;
	developer: string;
	ccu: number;
	imageUrl: string;
}

export type SteamGamesById = Record<string, SteamGame>;

export interface RosterEntry extends SteamGame {
	lastChecked: number;
	firstSeen?: number;
}

export type Roster = Record<string, RosterEntry>;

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

export interface SteamMostPlayedResponse {
	response: {
		ranks: Array<{
			rank: number;
			appid: number;
			last_week_rank: number;
			peak_in_game: number;
		}>;
	};
}

export interface SteamCurrentPlayersResponse {
	response: {
		result: number;
		player_count?: number;
	};
}

export interface SteamStoreAppData {
	[appid: string]: {
		success: boolean;
		data?: {
			name: string;
			developers?: string[];
			header_image?: string;
		};
	};
}
