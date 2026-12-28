import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { chooseOrg, isManifest, retrieveOptions } from '../src/core/args.js';
import {
  type CleanRetrieveResult,
  describe as describeResult,
  errorDetails,
  errorMessage,
} from '../src/core/result.js';

const result = (overrides: Partial<CleanRetrieveResult> = {}): CleanRetrieveResult => ({
  status: 'Succeeded',
  dryRun: true,
  retrieved: 0,
  removed: [],
  deletedComponents: [],
  keptComponents: [],
  uncheckedTypes: [],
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

  it('passes each selected folder or file as a source directory', () => {
    expect(retrieveOptions([lwc, 'aura'], { deleteMissing: false, dryRun: false })).toEqual({
      sourceDirs: [lwc, 'aura'],
      deleteMissing: false,
      dryRun: false,
    });
  });

  it('prefers a manifest, and passes wait, deleteMissing and dryRun', () => {
    expect(retrieveOptions([lwc, manifest], { deleteMissing: true, dryRun: true, wait: 10 })).toEqual({
      manifest,
      deleteMissing: true,
      dryRun: true,
      wait: 10,
    });
  });

  it('needs a selection', () => {
    expect(() => retrieveOptions([], { deleteMissing: false, dryRun: true })).toThrow('Select a folder');
  });
});

describe('choosing the org', () => {
  it("uses the setting, else the project's target-org", () => {
    expect(chooseOrg(' dev ', 'other')).toBe('dev');
    expect(chooseOrg('  ', ' qa ')).toBe('qa');
    expect(chooseOrg(undefined, undefined)).toBeUndefined();
    expect(chooseOrg(undefined, ' ')).toBeUndefined();
    expect(chooseOrg(undefined, 42)).toBeUndefined();
  });
});

describe('errors', () => {
  it("shows the error's message", () => {
    expect(errorMessage(new Error('No authorization information found for dev.'))).toBe(
      'No authorization information found for dev.',
    );
    expect(errorMessage('Retrieve Failed; nothing was removed.')).toBe('Retrieve Failed; nothing was removed.');
    expect(errorMessage(new Error(' '))).toBe('Clean retrieve failed.');
  });

  it('keeps the stack trace for the output panel', () => {
    const error = new TypeError("Cannot read properties of undefined (reading 'bind')");
    expect(errorDetails(error)).toContain('TypeError: Cannot read properties of undefined');
    expect(errorDetails(Object.assign(new Error('x'), { stack: '' }))).toBeUndefined();
    expect(errorDetails('not an error')).toBeUndefined();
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
