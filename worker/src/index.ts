import {
	SteamChartsConcurrentResponse,
	SteamGame,
	SteamGamesById,
	SteamStoreAppData,
} from './types';

interface Env {
	STEAMDLE: KVNamespace;
}

export default {
	async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
		console.log('Running worker to fetch most played games from Steam charts API');

		const response = await fetch(
			'https://api.steampowered.com/ISteamChartsService/GetGamesByConcurrentPlayers/v1/'
		);

		if (!response.ok) {
			const body = await response.text();
			throw new Error(`Steam charts API returned ${response.status}: ${body}`);
		}

		const chartsData = (await response.json()) as SteamChartsConcurrentResponse;
		const games = await toSteamGamesById(chartsData, env);

		await env.STEAMDLE.put('games', JSON.stringify(games));
		console.log('Wrote games to KV');

		await createDailyGame(games, env);
	},

	async fetch(_request: Request, env: Env): Promise<Response> {
		const games = await env.STEAMDLE.get('games');
		return new Response(games, { headers: { 'Content-Type': 'application/json' } });
	},
} satisfies ExportedHandler<Env>;

async function createDailyGame(games: SteamGamesById, env: Env) {
	const values = Object.values(games);
	const pairs: { gameOne: SteamGame; gameTwo: SteamGame }[] = [];

	for (let i = 0; i < 10; i++) {
		const idxOne = Math.floor(Math.random() * values.length);
		let idxTwo = Math.floor(Math.random() * (values.length - 1));
		if (idxTwo >= idxOne) idxTwo++;
		pairs.push({ gameOne: values[idxOne], gameTwo: values[idxTwo] });
	}

	await env.STEAMDLE.put('daily-game', JSON.stringify(pairs));
	console.log('Wrote daily game to KV');
}

async function toSteamGamesById(
	chartsData: SteamChartsConcurrentResponse,
	env: Env
): Promise<SteamGamesById> {
	let existingGames: SteamGamesById = {};
	const existing = await env.STEAMDLE.get('games');

	if (existing) {
		try {
			existingGames = JSON.parse(existing) as SteamGamesById;
		} catch {
			console.warn('Existing games KV value is invalid JSON, continuing without metadata');
		}
	}

	const games: SteamGamesById = {};
	const appidsToEnrich: number[] = [];

	// First pass: build games object and identify which appids need enrichment
	for (const entry of chartsData.response.ranks) {
		const key = String(entry.appid);
		const previous = existingGames[key];

		const isPlaceholder =
			!previous || previous.name.startsWith('Steam App ') || previous.name === '';

		games[key] = {
			appid: entry.appid,
			name: previous?.name ?? `Steam App ${entry.appid}`,
			developer: previous?.developer ?? '',
			ccu: entry.concurrent_in_game,
		};

		if (isPlaceholder) {
			appidsToEnrich.push(entry.appid);
		}
	}

	// Enrich metadata for apps that need it
	if (appidsToEnrich.length > 0) {
		console.log(`Enriching metadata for ${appidsToEnrich.length} games`);
		const enrichedMetadata = await enrichGameMetadata(appidsToEnrich);

		for (const [appidStr, metadata] of Object.entries(enrichedMetadata)) {
			const appid = parseInt(appidStr);
			const key = String(appid);

			if (games[key] && metadata) {
				games[key].name = metadata.name || games[key].name;
				games[key].developer = metadata.developer || games[key].developer;
			}
		}
	}

	return games;
}

async function enrichGameMetadata(
	appids: number[]
): Promise<Record<string, { name?: string; developer?: string } | null>> {
	const result: Record<string, { name?: string; developer?: string } | null> = {};

	// Fetch each app individually to avoid batch API issues
	for (const appid of appids) {
		try {
			const response = await fetch(
				`https://store.steampowered.com/api/appdetails?appids=${appid}`
			);

			if (response.status === 400) {
				console.debug(`App ${appid} returned 400, skipping`);
				result[String(appid)] = null;
				continue;
			}

			if (!response.ok) {
				console.warn(`Failed to fetch app details for ${appid}: ${response.status}`);
				result[String(appid)] = null;
				continue;
			}

			const data = (await response.json()) as SteamStoreAppData;
			const appidStr = String(appid);

			if (data[appidStr]) {
				const appData = data[appidStr];
				result[appidStr] = null;

				if (appData.success && appData.data) {
					result[appidStr] = {
						name: appData.data.name,
						developer:
							appData.data.developers && appData.data.developers.length > 0
								? appData.data.developers[0]
								: undefined,
					};
				}
			}

			// Add a small delay between requests to be respectful of rate limits
			await new Promise((resolve) => setTimeout(resolve, 50));
		} catch (error) {
			console.warn(`Error fetching app details for ${appid}: ${error}`);
			result[String(appid)] = null;
		}
	}

	return result;
}
