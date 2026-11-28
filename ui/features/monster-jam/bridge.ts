import { MONSTER_JAM_BIS_EXPORTER } from '@features/import-export/exporters/monster_jam_bis';
import { ADDON_IMPORTER } from '@features/import-export/importers/addon';
import type { IndividualSimHost } from '@sim/sim_host';

// The Monster Jam desktop app shows the sim in a frame and talks to it with window messages.
// It opens the sim with ?mj=<its own origin>; without that, or outside a frame, nothing here runs.
//
// App -> sim:  { type: 'mj-import', id, json }   import a character (the WoWSims exporter addon's JSON)
//              { type: 'mj-get-bis', id }         ask for the equipped gear as a Monster Jam BiS string
// Sim -> app:  { type: 'mj-ready', page }         the sim has loaded
//              { type: 'mj-result', id, ok, bis?, error? }

export interface BridgeWindow {
	readonly location: { readonly search: string; readonly pathname: string };
	readonly parent: { postMessage: (message: unknown, targetOrigin: string) => void } | null;
	readonly self: unknown;
	readonly top: unknown;
	addEventListener: (type: 'message', listener: (event: MessageEvent) => void) => void;
	removeEventListener: (type: 'message', listener: (event: MessageEvent) => void) => void;
}

// The app runs on this machine, so only a loopback origin is listened to.
const LOOPBACK = /^http:\/\/(127\.0\.0\.1|localhost):\d{1,5}$/;

export const monsterJamOrigin = (win: Pick<BridgeWindow, 'location' | 'self' | 'top'>): string | null => {
	if (win.self === win.top) return null;
	const origin = new URLSearchParams(win.location.search).get('mj');
	return origin && LOOPBACK.test(origin) ? origin : null;
};

/** Starts listening when the sim runs inside the app. Returns the function that stops it. */
export const startMonsterJamBridge = (host: IndividualSimHost<any>, win: BridgeWindow): (() => void) => {
	const origin = monsterJamOrigin(win);
	if (!origin || !win.parent) return () => {};
	const parent = win.parent;
	const reply = (message: Record<string, unknown>) => parent.postMessage(message, origin);

	const onMessage = async (event: MessageEvent) => {
		if (event.origin !== origin || event.source !== parent) return;
		const data = event.data as { type?: string; id?: unknown; json?: unknown } | null;
		if (!data || typeof data.type !== 'string') return;
		const id = data.id;
		try {
			if (data.type === 'mj-import') {
				if (typeof data.json !== 'string') throw new Error('No character data');
				await ADDON_IMPORTER.onImport(host, data.json);
				reply({ type: 'mj-result', id, ok: true });
			} else if (data.type === 'mj-get-bis') {
				const bis = await MONSTER_JAM_BIS_EXPORTER.getData(host, {} as never);
				reply({ type: 'mj-result', id, ok: true, bis });
			}
		} catch (err) {
			reply({ type: 'mj-result', id, ok: false, error: err instanceof Error ? err.message : String(err) });
		}
	};

	win.addEventListener('message', onMessage);
	reply({ type: 'mj-ready', page: win.location.pathname });
	return () => win.removeEventListener('message', onMessage);
};
