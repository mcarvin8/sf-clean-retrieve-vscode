/** The `result` of `sf clean retrieve --json` (the plugin's CleanRetrieveResult). */
export type CleanRetrieveResult = {
  status: string;
  dryRun: boolean;
  retrieved: number;
  removed: string[];
  deletedComponents?: Array<{ type: string; fullName: string; files: string[] }>;
  keptComponents?: Array<{ type: string; fullName: string; reason: string }>;
  uncheckedTypes?: string[];
  warnings: string[];
};

export type SfOutcome = { ok: true; result: CleanRetrieveResult } | { ok: false; message: string };

const PLUGIN_MISSING = 'The sf-clean-retrieve plugin is not installed. Run: sf plugins install sf-clean-retrieve';
const CLI_MISSING = 'Could not run sf. Install the Salesforce CLI, then: sf plugins install sf-clean-retrieve';

/**
 * Reads sf's --json output. A command that runs prints JSON on stdout even when it fails (with a non-zero exit
 * code). When there's no JSON, sf didn't run the command: stderr says whether the plugin or the CLI is missing.
 */
export function parseSfOutput(stdout: string, stderr = ''): SfOutcome {
  let json: { status?: number; result?: CleanRetrieveResult; message?: string; name?: string };
  try {
    // Some CLI versions print warnings before the JSON; read from its first brace.
    const start = stdout.indexOf('{');
    json = JSON.parse(start >= 0 ? stdout.slice(start) : stdout);
  } catch {
    if (/is not a sf command/i.test(stderr)) return { ok: false, message: PLUGIN_MISSING };
    const lastLine = stderr
      .split(/\r?\n/)
      .map((l) => l.replace(/^[\s»›]*(Error:\s*)?/, '').trim())
      .filter((l) => l && !/^Warning:/i.test(l))
      .at(-1);
    if (!lastLine || /not recognized|command not found|ENOENT/i.test(stderr))
      return { ok: false, message: CLI_MISSING };
    return { ok: false, message: lastLine };
  }
  if (json.status === 0 && json.result) return { ok: true, result: json.result };
  if (json.name === 'CommandNotFoundError' || /command .*clean.* not found/i.test(json.message ?? '')) {
    return { ok: false, message: PLUGIN_MISSING };
  }
  return { ok: false, message: json.message ?? 'sf clean retrieve failed.' };
}

/** What a run did or would do, as lines for the output panel. `changes` counts what the user confirms. */
export function describe(result: CleanRetrieveResult): { changes: number; lines: string[] } {
  const verb = result.dryRun ? 'Would' : 'Did';
  const deleted = result.deletedComponents ?? [];
  const lines = [
    ...result.removed.map((f) => `${verb} remove stale file: ${f}`),
    ...deleted.map((c) => `${verb} delete ${c.type} ${c.fullName} (not in the org, ${c.files.length} file(s))`),
    ...(result.keptComponents ?? []).map((c) => `Kept ${c.type} ${c.fullName} (not in the org): ${c.reason}`),
    ...(result.uncheckedTypes?.length
      ? [`Not checked for missing components: ${result.uncheckedTypes.join(', ')}`]
      : []),
    ...result.warnings.map((w) => `Warning: ${w}`),
  ];
  return { changes: result.removed.length + deleted.length, lines };
}
