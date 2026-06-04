import { defineWorkersConfig } from '@cloudflare/vitest-pool-workers/config';

export default defineWorkersConfig({
	test: {
		poolOptions: {
			workers: {
				// Do NOT point at wrangler.toml here: its KV binding is marked
				// `remote = true`, which makes vitest write to the production KV
				// namespace. Define an isolated, local-only binding instead so
				// tests never touch real data.
				miniflare: {
					compatibilityDate: '2026-03-17',
					compatibilityFlags: ['nodejs_compat'],
					kvNamespaces: ['STEAMDLE'],
				},
			},
		},
	},
});
