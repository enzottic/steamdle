export const manifest = (() => {
function __memo(fn) {
	let value;
	return () => value ??= (value = fn());
}

return {
	appDir: "_app",
	appPath: "_app",
	assets: new Set([".assetsignore","robots.txt"]),
	mimeTypes: {".txt":"text/plain"},
	_: {
		client: {start:"_app/immutable/entry/start.CxRqO8Lf.js",app:"_app/immutable/entry/app.DpAj03zk.js",imports:["_app/immutable/entry/start.CxRqO8Lf.js","_app/immutable/chunks/DlUKSrOp.js","_app/immutable/chunks/CNVd7Qyl.js","_app/immutable/chunks/B91W4bxT.js","_app/immutable/entry/app.DpAj03zk.js","_app/immutable/chunks/CNVd7Qyl.js","_app/immutable/chunks/uMr5zuWz.js","_app/immutable/chunks/8MiUsmTr.js","_app/immutable/chunks/B91W4bxT.js","_app/immutable/chunks/DEf_jbqC.js"],stylesheets:[],fonts:[],uses_env_dynamic_public:false},
		nodes: [
			__memo(() => import('../output/server/nodes/0.js')),
			__memo(() => import('../output/server/nodes/1.js')),
			__memo(() => import('../output/server/nodes/2.js'))
		],
		remotes: {
			
		},
		routes: [
			{
				id: "/",
				pattern: /^\/$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 2 },
				endpoint: null
			},
			{
				id: "/api/games",
				pattern: /^\/api\/games\/?$/,
				params: [],
				page: null,
				endpoint: __memo(() => import('../output/server/entries/endpoints/api/games/_server.ts.js'))
			},
			{
				id: "/api/game",
				pattern: /^\/api\/game\/?$/,
				params: [],
				page: null,
				endpoint: __memo(() => import('../output/server/entries/endpoints/api/game/_server.ts.js'))
			}
		],
		prerendered_routes: new Set([]),
		matchers: async () => {
			
			return {  };
		},
		server_assets: {}
	}
}
})();

export const prerendered = new Set([]);

export const base_path = "";
