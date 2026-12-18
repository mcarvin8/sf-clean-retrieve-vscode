import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isManifest, retrieveArgs } from '../src/core/args.js';
import { type CleanRetrieveResult, describe as describeResult, parseSfOutput } from '../src/core/result.js';

const exec = vi.fn();
const execFile = vi.fn();
vi.mock('node:child_process', () => ({
  exec: (...a: unknown[]) => exec(...a),
  execFile: (...a: unknown[]) => execFile(...a),
}));
const { quoteForCmd, runSf, windowsCommand } = await import('../src/core/sf.js');

const result = (overrides: Partial<CleanRetrieveResult> = {}): CleanRetrieveResult => ({
  status: 'Succeeded',
  dryRun: true,
  retrieved: 0,
  removed: [],
  warnings: [],
  ...overrides,
});

describe('retrieve arguments', () => {
  const lwc = join('force-app', 'main', 'default', 'lwc');
  const pkg = '<Package xmlns="http://soap.sforce.com/2006/04/metadata"><version>62.0</version></Package>';
  const dir = mkdtempSync(join(tmpdir(), 'clean-retrieve-'));
  const write = (name: string, text: string) => {
    const path = join(dir, name);
    writeFileSync(path, text);
    return path;
  };
  const manifest = write('package.xml', pkg);

  it('recognizes a manifest by its <Package> root, whatever its name', () => {
    expect(isManifest(manifest)).toBe(true);
    expect(
      isManifest(write('Sales-Release.XML', `\uFEFF<?xml version="1.0" encoding="UTF-8"?>\n<!-- r1 -->\n${pkg}`)),
    ).toBe(true);
    expect(isManifest(write('destructiveChanges.xml', pkg))).toBe(false);
    expect(isManifest(write('Account.object-meta.xml', pkg))).toBe(false);
    expect(isManifest(write('layout.xml', '<?xml version="1.0"?><Layout><PackageName/></Layout>'))).toBe(false);
    expect(isManifest(write('Hello.cls', pkg))).toBe(false);
    expect(isManifest(join(dir, 'missing.xml'))).toBe(false);
    expect(isManifest(dir)).toBe(false);
  });

  it('passes each selected folder as a source directory', () => {
    expect(retrieveArgs([lwc, 'aura'], { deleteMissing: false, dryRun: false })).toEqual([
      'clean',
      'retrieve',
      '--json',
      '--source-dir',
      lwc,
      '--source-dir',
      'aura',
    ]);
  });

  it('prefers a manifest, and adds the org, wait, delete-missing and dry-run flags', () => {
    expect(retrieveArgs([lwc, manifest], { deleteMissing: true, dryRun: true, targetOrg: ' dev ', wait: 10 })).toEqual([
      'clean',
      'retrieve',
      '--json',
      '--manifest',
      manifest,
      '--target-org',
      'dev',
      '--wait',
      '10',
      '--delete-missing',
      '--dry-run',
    ]);
    expect(retrieveArgs([lwc], { deleteMissing: false, dryRun: false, targetOrg: '  ' })).not.toContain('--target-org');
  });

  it('needs a selection', () => {
    expect(() => retrieveArgs([], { deleteMissing: false, dryRun: true })).toThrow('Select a folder');
  });
});

describe('sf output', () => {
  it('returns the result of a successful run, even after a warning line', () => {
    const json = JSON.stringify({ status: 0, result: result({ retrieved: 2 }) });
    expect(parseSfOutput(`Warning: update available\n${json}`)).toEqual({ ok: true, result: result({ retrieved: 2 }) });
  });

  it("explains a failure with sf's message", () => {
    expect(
      parseSfOutput(JSON.stringify({ status: 1, message: 'No authorization information found for dev.' })),
    ).toEqual({
      ok: false,
      message: 'No authorization information found for dev.',
    });
    expect(parseSfOutput(JSON.stringify({ status: 1 }))).toEqual({ ok: false, message: 'sf clean retrieve failed.' });
  });

  it('reads stderr when sf printed no JSON', () => {
    const missing =
      ' »   Warning: @salesforce/cli update available.\n »   Warning: clean retrieve is not a sf command.\n';
    expect(parseSfOutput('', missing)).toEqual({
      ok: false,
      message: expect.stringContaining('plugin is not installed'),
    });
    expect(parseSfOutput('', 'sf: command not found')).toEqual({
      ok: false,
      message: expect.stringContaining('Install the Salesforce CLI'),
    });
    expect(parseSfOutput('', ' »   Warning: x\n »   Error: Something broke.\n')).toEqual({
      ok: false,
      message: 'Something broke.',
    });
    expect(parseSfOutput('', ' »   Warning: only a warning\n')).toEqual({
      ok: false,
      message: expect.stringContaining('Install the Salesforce CLI'),
    });
  });

  it('tells the user to install the plugin or the CLI', () => {
    const notFound = parseSfOutput(JSON.stringify({ status: 127, name: 'CommandNotFoundError', message: 'x' }));
    const byMessage = parseSfOutput(JSON.stringify({ status: 2, message: 'Command clean:retrieve not found.' }));
    for (const outcome of [notFound, byMessage]) {
      expect(outcome).toEqual({ ok: false, message: expect.stringContaining('sf plugins install sf-clean-retrieve') });
    }
    expect(parseSfOutput("'sf' is not recognized as an internal or external command")).toEqual({
      ok: false,
      message: expect.stringContaining('Install the Salesforce CLI'),
    });
    expect(parseSfOutput('')).toMatchObject({ ok: false });
  });
});

describe('describing a run', () => {
  it('lists stale files, deleted and kept components, unchecked types and warnings', () => {
    const { changes, lines } = describeResult(
      result({
        removed: ['lwc/card/old.js'],
        deletedComponents: [{ type: 'LightningComponentBundle', fullName: 'ghost', files: ['a', 'b'] }],
        keptComponents: [{ type: 'LightningComponentBundle', fullName: 'draft', reason: 'has uncommitted changes' }],
        uncheckedTypes: ['StandardValueSet'],
        warnings: ['ApexClass X: not found'],
      }),
    );
    expect(changes).toBe(2);
    expect(lines).toEqual([
      'Would remove stale file: lwc/card/old.js',
      'Would delete LightningComponentBundle ghost (not in the org, 2 file(s))',
      'Kept LightningComponentBundle draft (not in the org): has uncommitted changes',
      'Not checked for missing components: StandardValueSet',
      'Warning: ApexClass X: not found',
    ]);
  });

  it('reports a real run in the past tense, and nothing when nothing is stale', () => {
    expect(describeResult(result({ dryRun: false, removed: ['x'] })).lines).toEqual(['Did remove stale file: x']);
    expect(describeResult(result())).toEqual({ changes: 0, lines: [] });
  });
});

describe('running sf', () => {
  beforeEach(() => {
    const reply = (...args: unknown[]): void => {
      const callback = args.at(-1) as (e: unknown, out: string, err: string) => void;
      callback(null, JSON.stringify({ status: 0, result: result() }), '');
    };
    exec.mockImplementation(reply);
    execFile.mockImplementation(reply);
  });

  it('quotes every argument for cmd.exe on Windows', async () => {
    expect(quoteForCmd('C:\\My Project\\a"b')).toBe('"C:\\My Project\\a""b"');
    expect(windowsCommand(['clean', 'retrieve'])).toBe('sf "clean" "retrieve"');
    await expect(runSf(['clean', 'retrieve'], 'C:\\proj', 'win32')).resolves.toMatchObject({ ok: true });
    expect(exec).toHaveBeenCalledWith(
      'sf "clean" "retrieve"',
      expect.objectContaining({ cwd: 'C:\\proj' }),
      expect.any(Function),
    );
  });

  it('runs sf directly elsewhere, without a shell', async () => {
    await expect(runSf(['clean', 'retrieve'], '/proj', 'linux')).resolves.toMatchObject({ ok: true });
    expect(execFile).toHaveBeenCalledWith(
      'sf',
      ['clean', 'retrieve'],
      expect.objectContaining({ cwd: '/proj' }),
      expect.any(Function),
    );
    expect(exec).not.toHaveBeenCalled();
  });

  it('uses the current platform by default', async () => {
    await runSf(['clean'], '.');
    expect(process.platform === 'win32' ? exec : execFile).toHaveBeenCalled();
  });
});
