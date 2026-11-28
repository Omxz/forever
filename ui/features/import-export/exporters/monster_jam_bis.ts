import i18n from '@i18n/config';

import { WOWHEAD_SLOT_IDS } from '../importers';
import type { ExporterDefinition } from './types';

// The Monster Jam guild addon (MonsterJamBiS) reads this string.
// Format: MJBIS1;<class>;<spec>;<slot>:<item>:<enchant>:<suffix>;...
// Slots are the game's inventory slot ids (1 head ... 18 ranged), the same ids WoWHead's planner uses.
// The enchant is the effect id, which is the id an item link carries, so the addon can compare it in game.
export const MONSTER_JAM_BIS_PREFIX = 'MJBIS1';

const clean = (text: string): string => text.replaceAll(/[;:]/g, ' ').trim();

export const MONSTER_JAM_BIS_EXPORTER: ExporterDefinition = {
	title: i18n.t('export.monster_jam_bis.title'),
	allowDownload: true,
	downloadFileName: 'monster_jam_bis.txt',
	downloadMimeType: 'text/plain',
	getData: host => {
		const player = host.player;
		const gear = player.getGear();

		const fields = [MONSTER_JAM_BIS_PREFIX, clean(player.getPlayerClass().friendlyName), clean(player.getPlayerSpec().friendlyName)];

		gear.getItemSlots()
			.sort((slot1, slot2) => WOWHEAD_SLOT_IDS[slot1] - WOWHEAD_SLOT_IDS[slot2])
			.forEach(itemSlot => {
				const item = gear.getEquippedItem(itemSlot);
				if (!item) {
					return;
				}
				fields.push(`${WOWHEAD_SLOT_IDS[itemSlot]}:${item.id}:${item._enchant?.effectId ?? 0}:${item._randomSuffix?.id ?? 0}`);
			});

		return fields.join(';');
	},
};
