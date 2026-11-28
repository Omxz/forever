import type { IndividualSimHost } from '@sim/sim_host';
import { useEffect } from 'react';

import { startMonsterJamBridge } from './bridge';

/** Connects the sim to the Monster Jam desktop app when the app shows it. Renders nothing. */
export const MonsterJamBridge = ({ host }: { host: IndividualSimHost<any> }) => {
	useEffect(() => startMonsterJamBridge(host, window), [host]);
	return null;
};
