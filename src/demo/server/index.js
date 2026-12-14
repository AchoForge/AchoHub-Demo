/** Registers every simulated module and the fictional seed. Importing this file never touches the network. */
import { setSeed } from './core.js';
import { registerPolicy } from './policy.js';
import { registerCrud } from './crud.js';
import { registerApplications } from './applications.js';
import { registerAgenda } from './agenda.js';
import { registerMisc } from './misc.js';
import { registerInbox } from './inbox.js';
import { registerFinance } from './finance.js';
import { registerDossier } from './dossier.js';
import { registerDiscovery } from './discovery.js';
import { seed } from '../seed/index.js';

let ready = false;
export function boot() {
  if (ready) return;
  ready = true;
  registerPolicy();
  registerFinance();
  registerApplications();
  registerAgenda();
  registerInbox();
  registerDossier();
  registerDiscovery();
  registerMisc();
  registerCrud();
  setSeed(seed);
}
export { handle, resetState, db } from './core.js';
