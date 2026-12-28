import type { CleanRetrieveResult } from 'sf-clean-retrieve' with { 'resolution-mode': 'import' };

export type { CleanRetrieveResult };

export const NO_ORG =
  'No org to retrieve from. Set a default org (sf config set target-org <alias>) or the sfCleanRetrieve.targetOrg setting.';

/** A failure as one line for the user: sf-clean-retrieve and @salesforce/core throw errors with readable messages. */
export function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.trim() || 'Clean retrieve failed.';
}

/** Where a failure came from, for the output panel: the stack trace when there is one. */
export function errorDetails(error: unknown): string | undefined {
  return error instanceof Error && error.stack ? error.stack : undefined;
}

/** What a run did or would do, as lines for the output panel. `changes` counts what the user confirms. */
export function describe(result: CleanRetrieveResult): { changes: number; lines: string[] } {
  const verb = result.dryRun ? 'Would' : 'Did';
  const lines = [
    ...result.removed.map((f) => `${verb} remove stale file: ${f}`),
    ...result.deletedComponents.map(
      (c) => `${verb} delete ${c.type} ${c.fullName} (not in the org, ${c.files.length} file(s))`,
    ),
    ...result.keptComponents.map((c) => `Kept ${c.type} ${c.fullName} (not in the org): ${c.reason}`),
    ...(result.uncheckedTypes.length
      ? [`Not checked for missing components: ${result.uncheckedTypes.join(', ')}`]
      : []),
    ...result.warnings.map((w) => `Warning: ${w}`),
  ];
  return { changes: result.removed.length + result.deletedComponents.length, lines };
}
