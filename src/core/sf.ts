import { type ExecOptions, exec, execFile } from 'node:child_process';
import { parseSfOutput, type SfOutcome } from './result.js';

/** Quotes an argument for cmd.exe, which runs sf.cmd on Windows. */
export function quoteForCmd(arg: string): string {
  return `"${arg.replace(/"/g, '""')}"`;
}

/** The command line for `sf <args>` on Windows, where sf is sf.cmd and only runs through cmd.exe. */
export function windowsCommand(args: string[]): string {
  return ['sf', ...args.map(quoteForCmd)].join(' ');
}

/** Runs `sf <args>` in `cwd` and reads its --json output. */
export function runSf(args: string[], cwd: string, platform: NodeJS.Platform = process.platform): Promise<SfOutcome> {
  const options: ExecOptions = {
    cwd,
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, SF_DISABLE_TELEMETRY: 'true', FORCE_COLOR: '0' },
  };
  return new Promise((resolve) => {
    // sf exits non-zero on failure but still prints its JSON, so the error itself isn't needed.
    const done = (_error: unknown, stdout: string | Buffer, stderr: string | Buffer): void =>
      resolve(parseSfOutput(String(stdout), String(stderr)));
    if (platform === 'win32') exec(windowsCommand(args), options, done);
    else execFile('sf', args, options, done);
  });
}
