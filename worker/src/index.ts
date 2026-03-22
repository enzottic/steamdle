import { SteamSpyResponse } from './types';

interface Env {
	STEAMDLE: KVNamespace;
}

export default {
	async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
		console.log('Running worker to fetch games from SteamSpy');

		const response = await fetch('https://steamspy.com/api.php?request=all&page=0');

		if (!response.ok) {
			const body = await response.text();
			throw new Error(`SteamSpy returned ${response.status}: ${body}`);
		}

		const games: SteamSpyResponse = await response.json();

		await env.STEAMDLE.put('games', JSON.stringify(games));
		console.log('Wrote games to KV');
	},

	async fetch(request: Request, env: Env): Promise<Response> {
		const games = await env.STEAMDLE.get('games');
		return new Response(games, { headers: { 'Content-Type': 'application/json' } });
	},
} satisfies ExportedHandler<Env>;
