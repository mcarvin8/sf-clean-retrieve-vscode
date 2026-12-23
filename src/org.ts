import { ConfigAggregator, type Connection, Org } from '@salesforce/core';
import type { CleanRetrieveOptions, CleanRetrieveResult } from 'sf-clean-retrieve' with { 'resolution-mode': 'import' };
import { chooseOrg } from './core/args.js';

/** The org to retrieve from: the setting, else the project's target-org (sf config). */
export async function targetOrg(projectPath: string, setting: string | undefined): Promise<string | undefined> {
  if (setting?.trim()) return chooseOrg(setting, undefined);
  return chooseOrg(undefined, (await ConfigAggregator.create({ projectPath })).getPropertyValue('target-org'));
}

/** Connects to the org with the sf CLI's saved auth. */
export async function connect(aliasOrUsername: string): Promise<Connection> {
  const org = await Org.create({ aliasOrUsername });
  return org.getConnection();
}

/** Runs sf-clean-retrieve's cleanRetrieve. The package is ESM, so it's imported when first needed. */
export async function cleanRetrieve(options: CleanRetrieveOptions): Promise<CleanRetrieveResult> {
  const plugin = await import('sf-clean-retrieve');
  return plugin.cleanRetrieve(options);
}
