import { fakeHost } from '@testing/sim/fake_host';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type BridgeWindow, monsterJamOrigin, startMonsterJamBridge } from './bridge';

const { onImport, getData } = vi.hoisted(() => ({ onImport: vi.fn(), getData: vi.fn() }));
vi.mock('@features/import-export/importers/addon', () => ({ ADDON_IMPORTER: { onImport } }));
vi.mock('@features/import-export/exporters/monster_jam_bis', () => ({ MONSTER_JAM_BIS_EXPORTER: { getData } }));

const APP = 'http://127.0.0.1:47123';

const makeWindow = (search: string, framed = true) => {
	const sent: Array<{ message: any; origin: string }> = [];
	const listeners: Array<(event: MessageEvent) => void> = [];
	const parent = { postMessage: (message: unknown, origin: string) => sent.push({ message, origin }) };
	const win: BridgeWindow = {
		location: { search, pathname: '/forever/warlock/dps/' },
		parent,
		self: {},
		top: framed ? {} : undefined,
		addEventListener: (_type, l) => listeners.push(l),
		removeEventListener: (_type, l) => listeners.splice(listeners.indexOf(l), 1),
	};
	if (!framed) (win as { top: unknown }).top = win.self;
	const send = async (data: unknown, origin = APP, source: unknown = parent) => {
		await Promise.all(listeners.map(l => l({ data, origin, source } as MessageEvent)));
	};
	return { win, sent, listeners, send };
};

describe('monsterJamOrigin', () => {
	it('takes a loopback origin from ?mj inside a frame', () => {
		expect(monsterJamOrigin(makeWindow(`?mj=${encodeURIComponent(APP)}`).win)).toBe(APP);
		expect(monsterJamOrigin(makeWindow('?mj=http://localhost:3000').win)).toBe('http://localhost:3000');
	});

	it('ignores other origins, a missing parameter and an unframed page', () => {
		expect(monsterJamOrigin(makeWindow('?mj=https://evil.example').win)).toBeNull();
		expect(monsterJamOrigin(makeWindow('').win)).toBeNull();
		expect(monsterJamOrigin(makeWindow(`?mj=${APP}`, false).win)).toBeNull();
	});
});

describe('startMonsterJamBridge', () => {
	beforeEach(() => {
		onImport.mockReset();
		getData.mockReset();
	});

	it('announces itself to the app', () => {
		const { win, sent } = makeWindow(`?mj=${APP}`);
		startMonsterJamBridge(fakeHost(), win);
		expect(sent).toEqual([{ message: { type: 'mj-ready', page: '/forever/warlock/dps/' }, origin: APP }]);
	});

	it('does nothing outside the app', () => {
		const { win, sent, listeners } = makeWindow('');
		startMonsterJamBridge(fakeHost(), win);
		expect(sent).toEqual([]);
		expect(listeners).toEqual([]);
	});

	it('imports a character and answers', async () => {
		const host = fakeHost();
		const { win, sent, send } = makeWindow(`?mj=${APP}`);
		startMonsterJamBridge(host, win);
		await send({ type: 'mj-import', id: 7, json: '{"class":"warlock"}' });
		expect(onImport).toHaveBeenCalledWith(host, '{"class":"warlock"}');
		expect(sent.at(-1)).toEqual({ message: { type: 'mj-result', id: 7, ok: true }, origin: APP });
	});

	it('hands out the BiS string', async () => {
		getData.mockReturnValue('MJBIS1;Warlock;Affliction;1:1:0:0');
		const { win, sent, send } = makeWindow(`?mj=${APP}`);
		startMonsterJamBridge(fakeHost(), win);
		await send({ type: 'mj-get-bis', id: 'a' });
		expect(sent.at(-1)!.message).toEqual({ type: 'mj-result', id: 'a', ok: true, bis: 'MJBIS1;Warlock;Affliction;1:1:0:0' });
	});

	it('reports a failed import', async () => {
		onImport.mockRejectedValue(new Error('Cannot parse class'));
		const { win, sent, send } = makeWindow(`?mj=${APP}`);
		startMonsterJamBridge(fakeHost(), win);
		await send({ type: 'mj-import', id: 1, json: '{}' });
		expect(sent.at(-1)!.message).toEqual({ type: 'mj-result', id: 1, ok: false, error: 'Cannot parse class' });
	});

	it('ignores messages from other origins or windows', async () => {
		const { win, sent, send } = makeWindow(`?mj=${APP}`);
		startMonsterJamBridge(fakeHost(), win);
		await send({ type: 'mj-import', id: 1, json: '{}' }, 'https://evil.example');
		await send({ type: 'mj-import', id: 1, json: '{}' }, APP, {});
		expect(onImport).not.toHaveBeenCalled();
		expect(sent).toHaveLength(1);
	});

	it('stops listening when stopped', () => {
		const { win, listeners } = makeWindow(`?mj=${APP}`);
		const stop = startMonsterJamBridge(fakeHost(), win);
		expect(listeners).toHaveLength(1);
		stop();
		expect(listeners).toHaveLength(0);
	});
});
