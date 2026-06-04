export interface SteamGame {
	appid: number;
	name: string;
	developer: string;
	ccu: number;
	// Real Steam header image URL, captured from the store during enrichment.
	// Newer titles use a hashed CDN path that cannot be derived from the appid.
	imageUrl: string;
}

export type SteamGamesById = Record<string, SteamGame>;

/**
 * A roster entry is the internal, accumulating record we keep for every appid
 * we have ever discovered. `lastChecked` is the unix-ms timestamp of the last
 * time `ccu` was verified against Valve's GetNumberOfCurrentPlayers endpoint.
 */
export interface RosterEntry extends SteamGame {
	lastChecked: number;
}

export type Roster = Record<string, RosterEntry>;

/** ISteamChartsService/GetGamesByConcurrentPlayers — live concurrent players. */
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

/** ISteamChartsService/GetMostPlayedGames — weekly ranking (used for discovery only). */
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

/** ISteamUserStats/GetNumberOfCurrentPlayers — authoritative live count for one appid. */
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
