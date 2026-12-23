import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { CleanRetrieveOptions } from 'sf-clean-retrieve' with { 'resolution-mode': 'import' };

/** The parts of sf-clean-retrieve's options that come from the selection and the command chosen. */
export type RunOptions = Pick<CleanRetrieveOptions, 'manifest' | 'sourceDirs' | 'deleteMissing' | 'dryRun' | 'wait'>;

/**
 * Whether a selected path is a manifest rather than source: an .xml file, other than a -meta.xml or a
 * destructiveChanges manifest, whose root element is <Package>. Any name works (package-full.xml,
 * manifest/sales.xml); a folder or an unreadable file is source.
 */
export function isManifest(path: string): boolean {
  const name = basename(path).toLowerCase();
  if (!name.endsWith('.xml') || name.endsWith('-meta.xml') || name.startsWith('destructivechanges')) return false;
  try {
    return /^(?:\s|<\?[^>]*\?>|<!--[\s\S]*?-->)*<Package[\s>]/.test(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    return false;
  }
}

/**
 * cleanRetrieve options for the explorer selection. A manifest wins over source (the plugin takes one manifest);
 * otherwise every selected folder or file is a source directory.
 */
export function retrieveOptions(
  paths: string[],
  options: { deleteMissing: boolean; dryRun: boolean; wait?: number },
): RunOptions {
  if (!paths.length) throw new Error('Select a folder, a file or a package.xml to retrieve.');
  const manifest = paths.find(isManifest);
  return {
    ...(manifest ? { manifest } : { sourceDirs: paths }),
    deleteMissing: options.deleteMissing,
    dryRun: options.dryRun,
    ...(options.wait ? { wait: options.wait } : {}),
  };
}

/** The org to retrieve from: the setting if it's set, else the project's target-org. */
export function chooseOrg(setting: string | undefined, projectDefault: unknown): string | undefined {
  if (setting?.trim()) return setting.trim();
  return typeof projectDefault === 'string' && projectDefault.trim() ? projectDefault.trim() : undefined;
}
