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
	DISCORD_WEBHOOK_URL?: string;
}

const ROSTER_KEY = 'roster';
const CURSOR_KEY = 'poll-cursor';
const GAMES_KEY = 'games';
const DAILY_GAME_KEY = 'daily-game';
const DAILY_DATE_KEY = 'daily-game-date';
const DAILY_NUMBER_KEY = 'daily-game-number';

function easternDateStamp(date = new Date()): string {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: 'America/New_York',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
	}).format(date);
}

const CONCURRENT_URL =
	'https://api.steampowered.com/ISteamChartsService/GetGamesByConcurrentPlayers/v1/';
const MOST_PLAYED_URL =
	'https://api.steampowered.com/ISteamChartsService/GetMostPlayedGames/v1/';
const CURRENT_PLAYERS_URL =
	'https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/';

const POLL_BATCH = 25;
const ENRICH_BATCH = 12;
const ROSTER_CAP = 400;
const POOL_SIZE = 300;

const HOUR_MS = 60 * 60 * 1000;
const MIN_CCU = 2000;
const STALE_AFTER_MS = 72 * HOUR_MS;
const DAILY_MAX_AGE_MS = 24 * HOUR_MS;
const DAILY_SIZE = 20;

export default {
	async scheduled(_controller: ScheduledController, env: Env, _ctx: ExecutionContext) {
		console.log('Refreshing Steam player counts');

		const roster = await loadRoster(env);
		const cursor = await loadCursor(env);

		const fresh = await discover(roster);

		const { nextCursor } = await pollRoster(roster, fresh, cursor);

		await enrichMissingNames(roster);

		pruneRoster(roster, Date.now());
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
			await createDailyGame(roster, games, env);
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

export function pruneRoster(roster: Roster, now: number): void {
	for (const [key, entry] of Object.entries(roster)) {
		if (entry.lastChecked > 0 && entry.ccu < MIN_CCU) {
			delete roster[key];
			continue;
		}
		if (entry.lastChecked === 0 && entry.firstSeen == null) {
			entry.firstSeen = now;
		}
		const lastVerified = entry.lastChecked || entry.firstSeen || now;
		if (now - lastVerified > STALE_AFTER_MS) {
			delete roster[key];
		}
	}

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
		roster[key] = {
			appid,
			name: '',
			developer: '',
			ccu: 0,
			lastChecked: 0,
			imageUrl: '',
			firstSeen: Date.now(),
		};
	}
}

function needsName(entry: RosterEntry): boolean {
	return entry.name === '' || entry.name.startsWith('Steam App ');
}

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

function shuffle<T>(items: T[]): T[] {
	const result = items.slice();
	for (let i = result.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[result[i], result[j]] = [result[j], result[i]];
	}
	return result;
}

export function selectDailyGames(roster: Roster, games: SteamGamesById, now: number): SteamGame[] {
	const eligible: SteamGame[] = [];
	const fallback: SteamGame[] = [];

	for (const game of Object.values(games)) {
		const entry = roster[String(game.appid)];
		const isEligible =
			entry != null && game.ccu >= MIN_CCU && now - entry.lastChecked <= DAILY_MAX_AGE_MS;
		(isEligible ? eligible : fallback).push(game);
	}

	if (eligible.length < DAILY_SIZE) {
		console.warn(`Only ${eligible.length} eligible games for the daily; filling from the pool`);
	}

	return [...shuffle(eligible), ...shuffle(fallback)].slice(0, DAILY_SIZE);
}

async function createDailyGame(roster: Roster, games: SteamGamesById, env: Env) {
	const pairs: { gameOne: SteamGame; gameTwo: SteamGame }[] = [];
	const selection = selectDailyGames(roster, games, Date.now());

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
