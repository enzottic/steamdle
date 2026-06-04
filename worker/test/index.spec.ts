import { env, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { describe, it, expect, vi, afterEach } from 'vitest';
import worker from '../src/index';

const IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

function jsonResponse(body: unknown): Response {
	return new Response(JSON.stringify(body), {
		headers: { 'Content-Type': 'application/json' },
	});
}

afterEach(() => {
	vi.restoreAllMocks();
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

