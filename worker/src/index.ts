import {
	Roster,
	RosterEntry,
	SteamChartsConcurrentResponse,
	SteamCurrentPlayersResponse,
	SteamGame,
	SteamGamesById,
	SteamMostPlayedResponse,
	SteamStoreAppData,
} from './types';

interface Env {
	STEAMDLE: KVNamespace;
	// Optional Discord webhook for daily-game notifications. Set via
	// `wrangler secret put DISCORD_WEBHOOK_URL`.
	DISCORD_WEBHOOK_URL?: string;
}

// KV keys.
const ROSTER_KEY = 'roster'; // internal accumulating record of every known appid
const CURSOR_KEY = 'poll-cursor'; // position in the roster for chunked polling
const GAMES_KEY = 'games'; // served pool consumed by the website
const DAILY_GAME_KEY = 'daily-game';
const DAILY_DATE_KEY = 'daily-game-date'; // Eastern date stamp the daily was built for
const DAILY_NUMBER_KEY = 'daily-game-number'; // incrementing puzzle number

// The daily puzzle rotates at midnight US Eastern time. en-CA formats as
// YYYY-MM-DD and the IANA zone handles EST/EDT automatically.
function easternDateStamp(date = new Date()): string {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: 'America/New_York',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
	}).format(date);
}

// Steam endpoints.
const CONCURRENT_URL =
	'https://api.steampowered.com/ISteamChartsService/GetGamesByConcurrentPlayers/v1/';
const MOST_PLAYED_URL =
	'https://api.steampowered.com/ISteamChartsService/GetMostPlayedGames/v1/';
const CURRENT_PLAYERS_URL =
	'https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/';

// Cloudflare free plan allows only 50 subrequests per invocation (every fetch
// AND every KV read/write counts). Worst-case run stays under that:
//   2 chart fetches + POLL_BATCH + ENRICH_BATCH + ~7 KV ops.
const POLL_BATCH = 25; // GetNumberOfCurrentPlayers calls per run
const ENRICH_BATCH = 12; // store appdetails lookups per run
const ROSTER_CAP = 600; // max appids retained internally
const POOL_SIZE = 500; // max games served to the website

export default {
	async scheduled(_controller: ScheduledController, env: Env, _ctx: ExecutionContext) {
		console.log('Refreshing Steam player counts');

		const roster = await loadRoster(env);
		const cursor = await loadCursor(env);

		// Phase 1: discover candidate appids from Steam's own chart endpoints and
		// refresh the live concurrent counts for the current top 100.
		const fresh = await discover(roster);

		// Phase 2: re-verify a chunk of the roster against Valve's authoritative
		// GetNumberOfCurrentPlayers endpoint, walking the roster via a cursor.
		const { nextCursor } = await pollRoster(roster, fresh, cursor);

		// Phase 3: backfill names for games heading into the served pool.
		await enrichMissingNames(roster);

		// Phase 4: trim, persist, and (re)build the served pool.
		trimRoster(roster);
		const games = buildServedPool(roster);

		await env.STEAMDLE.put(ROSTER_KEY, JSON.stringify(roster));
		await env.STEAMDLE.put(CURSOR_KEY, String(nextCursor));
		await env.STEAMDLE.put(GAMES_KEY, JSON.stringify(games));
		console.log(
			`Roster ${Object.keys(roster).length}, served ${Object.keys(games).length}, cursor ${nextCursor}`
		);

		const hasDaily = (await env.STEAMDLE.get(DAILY_GAME_KEY)) != null;
		const dailyDate = await env.STEAMDLE.get(DAILY_DATE_KEY);
		const today = easternDateStamp();
		if (!hasDaily || dailyDate !== today) {
			await createDailyGame(games, env);
		}
	},

	async fetch(_request: Request, env: Env): Promise<Response> {
		const games = await env.STEAMDLE.get(GAMES_KEY);
		return new Response(games, { headers: { 'Content-Type': 'application/json' } });
	},
} satisfies ExportedHandler<Env>;

async function loadRoster(env: Env): Promise<Roster> {
	const existing = await env.STEAMDLE.get(ROSTER_KEY);
	if (!existing) return {};
	try {
		return JSON.parse(existing) as Roster;
	} catch {
		console.warn('Roster KV value is invalid JSON, starting fresh');
		return {};
	}
}

async function loadCursor(env: Env): Promise<number> {
	const value = await env.STEAMDLE.get(CURSOR_KEY);
	const parsed = value ? parseInt(value, 10) : 0;
	return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

/**
 * Pull candidate appids from Steam's chart endpoints. The concurrent-players
 * chart gives us live counts for the top 100 (applied immediately); the
 * most-played chart only contributes appids for later polling. Returns the set
 * of appids whose counts were just refreshed, so polling can skip them.
 */
async function discover(roster: Roster): Promise<Set<string>> {
	const now = Date.now();
	const fresh = new Set<string>();

	const concurrent = await fetchJson<SteamChartsConcurrentResponse>(CONCURRENT_URL);
	for (const entry of concurrent?.response?.ranks ?? []) {
		const key = String(entry.appid);
		upsert(roster, entry.appid);
		roster[key].ccu = entry.concurrent_in_game;
		roster[key].lastChecked = now;
		fresh.add(key);
	}

	const mostPlayed = await fetchJson<SteamMostPlayedResponse>(MOST_PLAYED_URL);
	for (const entry of mostPlayed?.response?.ranks ?? []) {
		upsert(roster, entry.appid);
	}

	return fresh;
}

/**
 * Verify a chunk of the roster against GetNumberOfCurrentPlayers, starting at
 * `cursor` and skipping appids already refreshed this run. Walks a stable,
 * sorted view of the roster so the cursor advances deterministically.
 */
async function pollRoster(
	roster: Roster,
	fresh: Set<string>,
	cursor: number
): Promise<{ nextCursor: number; wrapped: boolean }> {
	const keys = Object.keys(roster)
		.filter((key) => !fresh.has(key))
		.sort((a, b) => Number(a) - Number(b));

	if (keys.length === 0) {
		return { nextCursor: 0, wrapped: false };
	}

	const now = Date.now();
	let index = cursor % keys.length;
	let wrapped = false;
	const batch = Math.min(POLL_BATCH, keys.length);

	for (let i = 0; i < batch; i++) {
		const key = keys[index];
		const count = await fetchCurrentPlayers(Number(key));
		if (count != null) {
			roster[key].ccu = count;
			roster[key].lastChecked = now;
		}

		index++;
		if (index >= keys.length) {
			index = 0;
			wrapped = true;
		}
	}

	return { nextCursor: index, wrapped };
}

async function fetchCurrentPlayers(appid: number): Promise<number | null> {
	const data = await fetchJson<SteamCurrentPlayersResponse>(
		`${CURRENT_PLAYERS_URL}?appid=${appid}`
	);
	if (data?.response?.result === 1 && typeof data.response.player_count === 'number') {
		return data.response.player_count;
	}
	return null;
}

/**
 * Backfill names/developers for the highest-ranked games that still lack real
 * metadata, using the Steam store. Limited to ENRICH_BATCH per run to stay
 * within the subrequest budget; names are cached so each appid is fetched once.
 */
async function enrichMissingNames(roster: Roster): Promise<void> {
	const candidates = Object.values(roster)
		.filter((entry) => entry.ccu > 0 && needsEnrichment(entry))
		.sort((a, b) => b.ccu - a.ccu)
		.slice(0, ENRICH_BATCH);

	for (const entry of candidates) {
		const metadata = await fetchAppMetadata(entry.appid);
		if (metadata) {
			entry.name = metadata.name || entry.name;
			entry.developer = metadata.developer || entry.developer;
			entry.imageUrl = metadata.imageUrl || entry.imageUrl;
		}
	}
}

async function fetchAppMetadata(
	appid: number
): Promise<{ name: string; developer: string; imageUrl: string } | null> {
	const data = await fetchJson<SteamStoreAppData>(
		`https://store.steampowered.com/api/appdetails?appids=${appid}`
	);
	const appData = data?.[String(appid)];
	if (appData?.success && appData.data) {
		return {
			name: appData.data.name,
			developer:
				appData.data.developers && appData.data.developers.length > 0
					? appData.data.developers[0]
					: '',
			imageUrl: appData.data.header_image || '',
		};
	}
	return null;
}

/** Keep only the highest-CCU appids so the roster cannot grow without bound. */
function trimRoster(roster: Roster): void {
	const keys = Object.keys(roster);
	if (keys.length <= ROSTER_CAP) return;

	const survivors = new Set(
		Object.values(roster)
			.sort((a, b) => b.ccu - a.ccu)
			.slice(0, ROSTER_CAP)
			.map((entry) => String(entry.appid))
	);

	for (const key of keys) {
		if (!survivors.has(key)) delete roster[key];
	}
}

/** Derive the served pool: top games that have a real name and a live count. */
function buildServedPool(roster: Roster): SteamGamesById {
	const games: SteamGamesById = {};
	const ranked = Object.values(roster)
		.filter((entry) => entry.ccu > 0 && !needsName(entry))
		.sort((a, b) => b.ccu - a.ccu)
		.slice(0, POOL_SIZE);

	for (const entry of ranked) {
		games[String(entry.appid)] = {
			appid: entry.appid,
			name: entry.name,
			developer: entry.developer,
			ccu: entry.ccu,
			imageUrl: entry.imageUrl,
		};
	}

	return games;
}

function upsert(roster: Roster, appid: number): void {
	const key = String(appid);
	if (!roster[key]) {
		roster[key] = { appid, name: '', developer: '', ccu: 0, lastChecked: 0, imageUrl: '' };
	}
}

function needsName(entry: RosterEntry): boolean {
	return entry.name === '' || entry.name.startsWith('Steam App ');
}

/**
 * Whether an entry still needs a store lookup: either it lacks a real name or
 * it has not yet captured its header image URL (which the store provides in the
 * same call).
 */
function needsEnrichment(entry: RosterEntry): boolean {
	return needsName(entry) || !entry.imageUrl;
}

async function fetchJson<T>(url: string): Promise<T | null> {
	try {
		const response = await fetch(url);
		if (!response.ok) {
			console.warn(`Request to ${url} returned ${response.status}`);
			response.body?.cancel();
			return null;
		}
		return (await response.json()) as T;
	} catch (error) {
		console.warn(`Request to ${url} failed: ${error}`);
		return null;
	}
}

/** Fisher-Yates shuffle, returning a new array without mutating the input. */
function shuffle<T>(items: T[]): T[] {
	const result = items.slice();
	for (let i = result.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[result[i], result[j]] = [result[j], result[i]];
	}
	return result;
}

async function createDailyGame(games: SteamGamesById, env: Env) {
	const values = Object.values(games);
	const pairs: { gameOne: SteamGame; gameTwo: SteamGame }[] = [];

	// Pick 20 distinct games, then pair them up so no title repeats across the
	// 10 rounds. Falls back gracefully if the pool somehow has fewer than 20.
	const selection = shuffle(values).slice(0, 20);

	for (let i = 0; i + 1 < selection.length; i += 2) {
		pairs.push({ gameOne: selection[i], gameTwo: selection[i + 1] });
	}

	await env.STEAMDLE.put(DAILY_GAME_KEY, JSON.stringify(pairs));
	await env.STEAMDLE.put(DAILY_DATE_KEY, easternDateStamp());

	const previousNumber = Number((await env.STEAMDLE.get(DAILY_NUMBER_KEY)) ?? '0');
	const nextNumber = Number.isFinite(previousNumber) ? previousNumber + 1 : 1;
	await env.STEAMDLE.put(DAILY_NUMBER_KEY, String(nextNumber));

	console.log(`Wrote daily game #${nextNumber} to KV`);

	await notifyDiscord(env, nextNumber, pairs);
}

/**
 * Post a short message to a Discord webhook when a new daily game is generated.
 * No-ops if the webhook secret is not configured. Failures are logged but never
 * interrupt daily-game generation.
 */
async function notifyDiscord(
	env: Env,
	number: number,
	pairs: { gameOne: SteamGame; gameTwo: SteamGame }[]
): Promise<void> {
	if (!env.DISCORD_WEBHOOK_URL) return;

	const matchups = pairs
		.map((pair, i) => `${i + 1}. ${pair.gameOne.name} vs ${pair.gameTwo.name}`)
		.join('\n');

	const payload = {
		embeds: [
			{
				title: `🎮 Daily Steamdle #${number} generated`,
				description: `\`\`\`\n${matchups}\n\`\`\``,
				color: 0x66c0f4,
				timestamp: new Date().toISOString(),
			},
		],
	};

	try {
		const res = await fetch(env.DISCORD_WEBHOOK_URL, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(payload),
		});
		if (!res.ok && res.status !== 204) {
			console.warn(`Discord webhook returned ${res.status}: ${await res.text()}`);
		} else {
			console.log(`Notified Discord of daily game #${number}`);
		}
	} catch (error) {
		console.warn(`Discord webhook request failed: ${error}`);
	}
}

