import { basename } from 'node:path';

export type RetrieveOptions = {
  deleteMissing: boolean;
  dryRun: boolean;
  /** Org alias or username; empty uses the project's default org. */
  targetOrg?: string;
  /** Minutes to wait for each retrieve. */
  wait?: number;
};

/** Whether a selected path is a manifest rather than a source folder. */
export function isManifest(path: string): boolean {
  return basename(path).toLowerCase() === 'package.xml';
}

/**
 * `sf clean retrieve` arguments for the explorer selection. A manifest wins over folders (the plugin takes one
 * manifest); otherwise every selected folder becomes a --source-dir.
 */
export function retrieveArgs(paths: string[], options: RetrieveOptions): string[] {
  if (!paths.length) throw new Error('Select a folder or a package.xml to retrieve.');
  const args = ['clean', 'retrieve', '--json'];
  const manifest = paths.find(isManifest);
  if (manifest) args.push('--manifest', manifest);
  else for (const p of paths) args.push('--source-dir', p);
  if (options.targetOrg?.trim()) args.push('--target-org', options.targetOrg.trim());
  if (options.wait) args.push('--wait', String(options.wait));
  if (options.deleteMissing) args.push('--delete-missing');
  if (options.dryRun) args.push('--dry-run');
  return args;
}
