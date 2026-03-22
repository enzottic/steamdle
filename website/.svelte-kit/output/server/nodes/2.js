import * as server from '../entries/pages/_page.server.ts.js';

export const index = 2;
let component_cache;
export const component = async () => component_cache ??= (await import('../entries/pages/_page.svelte.js')).default;
export { server };
export const server_id = "src/routes/+page.server.ts";
export const imports = ["_app/immutable/nodes/2.BqBs9K7F.js","_app/immutable/chunks/8MiUsmTr.js","_app/immutable/chunks/CNVd7Qyl.js","_app/immutable/chunks/uMr5zuWz.js","_app/immutable/chunks/SrBSfLdO.js","_app/immutable/chunks/DlUKSrOp.js","_app/immutable/chunks/B91W4bxT.js"];
export const stylesheets = [];
export const fonts = [];
