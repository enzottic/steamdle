import { SteamGame, SteamSpyResponse } from './types';

interface Env {
	STEAMDLE: KVNamespace;
}

export default {
	async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
		console.log('Running worker to fetch games from SteamSpy');

		const response = await fetch('https://steamspy.com/api.php?request=top100in2weeks');

		if (!response.ok) {
			const body = await response.text();
			throw new Error(`SteamSpy returned ${response.status}: ${body}`);
		}

		const games: SteamSpyResponse = await response.json();

		await env.STEAMDLE.put('games', JSON.stringify(games));
		console.log('Wrote games to KV');

		await createDailyGame(games, env);
	},

	async fetch(request: Request, env: Env): Promise<Response> {
		const games = await env.STEAMDLE.get('games');
		return new Response(games, { headers: { 'Content-Type': 'application/json' } });
	},
} satisfies ExportedHandler<Env>;

async function createDailyGame(games: SteamSpyResponse, env: Env) {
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
