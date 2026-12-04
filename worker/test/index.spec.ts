import { env, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { describe, it, expect, vi, afterEach } from 'vitest';
import worker, { pruneRoster, selectDailyGames } from '../src/index';
import type { Roster, RosterEntry, SteamGamesById } from '../src/types';

const IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

function jsonResponse(body: unknown): Response {
	return new Response(JSON.stringify(body), {
		headers: { 'Content-Type': 'application/json' },
	});
}

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

const HOUR = 60 * 60 * 1000;
const NOW = 1_800_000_000_000;

function entry(appid: number, ccu: number, lastChecked: number, extra: Partial<RosterEntry> = {}): RosterEntry {
	return { appid, name: `Game ${appid}`, developer: 'Dev', ccu, lastChecked, imageUrl: 'x', ...extra };
}

function poolFrom(roster: Roster): SteamGamesById {
	const games: SteamGamesById = {};
	for (const e of Object.values(roster)) {
		games[String(e.appid)] = { appid: e.appid, name: e.name, developer: e.developer, ccu: e.ccu, imageUrl: e.imageUrl };
	}
	return games;
}

describe('pruneRoster', () => {
	it('evicts verified games below the player floor', () => {
		const roster: Roster = { '1': entry(1, 50_000, NOW), '2': entry(2, 1_999, NOW) };
		pruneRoster(roster, NOW);
		expect(Object.keys(roster)).toEqual(['1']);
	});

	it('keeps never-verified discoveries until they go stale', () => {
		const roster: Roster = {
			'1': entry(1, 0, 0, { firstSeen: NOW - 1 * HOUR }),
			'2': entry(2, 0, 0, { firstSeen: NOW - 100 * HOUR }),
		};
		pruneRoster(roster, NOW);
		expect(Object.keys(roster)).toEqual(['1']);
	});

	it('evicts games whose counts have not been verified in 3 days', () => {
		const roster: Roster = { '1': entry(1, 50_000, NOW - 71 * HOUR), '2': entry(2, 50_000, NOW - 73 * HOUR) };
		pruneRoster(roster, NOW);
		expect(Object.keys(roster)).toEqual(['1']);
	});

	it('starts the clock for legacy never-verified entries instead of evicting them', () => {
		const roster: Roster = { '1': entry(1, 0, 0) };
		pruneRoster(roster, NOW);
		expect(roster['1'].firstSeen).toBe(NOW);
	});
});

describe('selectDailyGames', () => {
	function bigRoster(count: number, lastChecked = NOW): Roster {
		const roster: Roster = {};
		for (let i = 1; i <= count; i++) roster[String(i)] = entry(i, 10_000 + i, lastChecked);
		return roster;
	}

	it('picks 20 distinct games', () => {
		const roster = bigRoster(100);
		const picks = selectDailyGames(roster, poolFrom(roster), NOW);
		expect(picks).toHaveLength(20);
		expect(new Set(picks.map((g) => g.appid)).size).toBe(20);
	});

	it('prefers games with recently verified counts above the floor', () => {
		const roster = { ...bigRoster(20), ...Object.fromEntries(
			Array.from({ length: 20 }, (_, i) => [String(100 + i), entry(100 + i, 50_000, NOW - 30 * HOUR)])
		) };
		const picks = selectDailyGames(roster, poolFrom(roster), NOW);
		expect(picks.every((g) => g.appid <= 20)).toBe(true);
	});
});

describe('fetch handler', () => {
	it('serves the games pool stored in KV', async () => {
		const games = {
			'730': {
				appid: 730,
				name: 'Counter-Strike 2',
				developer: 'Valve',
				ccu: 1000,
				imageUrl: 'https://example.com/730.jpg',
			},
		};
		await env.STEAMDLE.put('games', JSON.stringify(games));

		const request = new IncomingRequest('http://example.com');
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);

		expect(await response.json()).toEqual(games);
	});
});

describe('scheduled handler', () => {
	it('builds a served pool from Steam player counts', async () => {
		const concurrent = {
			response: {
				ranks: [
					{ rank: 1, appid: 730, concurrent_in_game: 900000, peak_in_game: 1 },
					{ rank: 2, appid: 570, concurrent_in_game: 500000, peak_in_game: 1 },
				],
			},
		};
		const mostPlayed = {
			response: {
				ranks: [{ rank: 1, appid: 440, last_week_rank: 1, peak_in_game: 1 }],
			},
		};

		vi.stubGlobal(
			'fetch',
			vi.fn(async (input: RequestInfo | URL) => {
				const url = String(input);
				if (url.includes('GetGamesByConcurrentPlayers')) return jsonResponse(concurrent);
				if (url.includes('GetMostPlayedGames')) return jsonResponse(mostPlayed);
				if (url.includes('GetNumberOfCurrentPlayers')) {
					return jsonResponse({ response: { result: 1, player_count: 12345 } });
				}
				if (url.includes('appdetails')) {
					const appid = new URL(url).searchParams.get('appids');
					return jsonResponse({
						[appid!]: {
							success: true,
							data: {
								name: `Game ${appid}`,
								developers: ['Dev'],
								header_image: `https://example.com/${appid}.jpg`,
							},
						},
					});
				}
				return new Response('not found', { status: 404 });
			})
		);

		const ctx = createExecutionContext();
		await worker.scheduled({} as ScheduledController, env, ctx);
		await waitOnExecutionContext(ctx);

		const stored = await env.STEAMDLE.get('games');
		expect(stored).not.toBeNull();
		const games = JSON.parse(stored!) as Record<
			string,
			{ appid: number; name: string; ccu: number; imageUrl: string }
		>;

		// The two top-100 entries have live counts and enriched names, so they
		// should be present in the served pool.
		expect(games['730'].ccu).toBe(900000);
		expect(games['730'].name).toBe('Game 730');
		expect(games['730'].imageUrl).toBe('https://example.com/730.jpg');
		expect(games['570'].ccu).toBe(500000);
	});
});

