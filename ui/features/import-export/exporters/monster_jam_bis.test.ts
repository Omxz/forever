import { ItemSlot } from '@generated/proto/common';
import { fakeHost } from '@testing/sim/fake_host';
import { describe, expect, it, vi } from 'vitest';

import { MONSTER_JAM_BIS_EXPORTER } from './monster_jam_bis';

vi.mock('@i18n/config', () => ({ default: { t: (key: string) => key } }));
// The importers index loads the item tables; the exporter needs only the game slot ids.
vi.mock('../importers', () => ({
	WOWHEAD_SLOT_IDS: { [ItemSlot.ItemSlotHead]: 1, [ItemSlot.ItemSlotFinger1]: 11, [ItemSlot.ItemSlotBack]: 15 },
}));

interface Equipped {
	id: number;
	effectId?: number;
	randomSuffix?: number;
}

const exportString = (gear: Partial<Record<ItemSlot, Equipped>>, className = 'Warlock', specName = 'Affliction') =>
	MONSTER_JAM_BIS_EXPORTER.getData(
		fakeHost({
			player: {
				getPlayerClass: () => ({ friendlyName: className }),
				getPlayerSpec: () => ({ friendlyName: specName }),
				getGear: () => ({
					getItemSlots: () => Object.keys(gear).map(Number) as Array<ItemSlot>,
					getEquippedItem: (slot: ItemSlot) => {
						const item = gear[slot];
						if (!item) return null;
						return {
							id: item.id,
							_enchant: item.effectId ? { effectId: item.effectId } : null,
							_randomSuffix: item.randomSuffix ? { id: item.randomSuffix } : null,
						};
					},
				}),
			},
		}),
		{} as never,
	);

describe('MONSTER_JAM_BIS_EXPORTER', () => {
	it('writes the class, the spec and each item by game slot id, in slot order', () => {
		expect(
			exportString({
				[ItemSlot.ItemSlotBack]: { id: 3000 },
				[ItemSlot.ItemSlotHead]: { id: 1000, effectId: 2588 },
				[ItemSlot.ItemSlotFinger1]: { id: 2000, randomSuffix: 1200 },
			}),
		).toBe('MJBIS1;Warlock;Affliction;1:1000:2588:0;11:2000:0:1200;15:3000:0:0');
	});

	it('keeps the separators out of the class and spec names', () => {
		expect(exportString({}, 'War;lock', 'Feral: Cat')).toBe('MJBIS1;War lock;Feral  Cat');
	});
});
