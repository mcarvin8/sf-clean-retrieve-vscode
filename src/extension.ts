import * as vscode from 'vscode';
import { retrieveArgs } from './core/args.js';
import { describe } from './core/result.js';
import { runSf } from './core/sf.js';

const CONFIRM = 'Retrieve and Clean';

/** Asks before removing anything; true to go ahead. */
type Confirm = (message: string, detail: string) => Thenable<boolean>;

const askUser: Confirm = (message, detail) =>
  vscode.window.showWarningMessage(message, { modal: true, detail }, CONFIRM).then((choice) => choice === CONFIRM);

let output: vscode.OutputChannel;
let confirm: Confirm = askUser;

/**
 * Returned from activate() as the extension's exports. Integration tests use it to answer the confirmation,
 * because VS Code refuses modal dialogs in its test host.
 */
export type TestApi = { setConfirm(fn: Confirm | undefined): void };

export function activate(context: vscode.ExtensionContext): TestApi {
  output = vscode.window.createOutputChannel('SF Clean Retrieve');
  context.subscriptions.push(
    output,
    vscode.commands.registerCommand('sfCleanRetrieve.retrieve', (uri?: vscode.Uri, uris?: vscode.Uri[]) =>
      cleanRetrieve(uri, uris, false),
    ),
    vscode.commands.registerCommand('sfCleanRetrieve.retrieveDeleteMissing', (uri?: vscode.Uri, uris?: vscode.Uri[]) =>
      cleanRetrieve(uri, uris, true),
    ),
  );
  return {
    setConfirm: (fn) => {
      confirm = fn ?? askUser;
    },
  };
}

async function cleanRetrieve(uri: vscode.Uri | undefined, uris: vscode.Uri[] | undefined, deleteMissing: boolean) {
  // With a multi-selection, VS Code passes the clicked item and all selected items.
  const selected = uris?.length ? uris : uri ? [uri] : [];
  const folder = selected[0] && vscode.workspace.getWorkspaceFolder(selected[0]);
  if (!folder) {
    vscode.window.showErrorMessage(
      'SF Clean Retrieve: select a folder, file or package.xml in an open Salesforce project.',
    );
    return;
  }
  const settings = vscode.workspace.getConfiguration('sfCleanRetrieve');
  const options = {
    deleteMissing,
    targetOrg: settings.get<string>('targetOrg'),
    wait: settings.get<number>('wait'),
  };
  const paths = selected.map((u) => u.fsPath);
  const cwd = folder.uri.fsPath;

  output.appendLine(`\n${new Date().toLocaleTimeString()} Clean retrieve: ${paths.join(', ')}`);

  // 1. Dry run: what the org no longer has.
  const plan = await progress('SF Clean Retrieve: checking what the org no longer has…', () =>
    runSf(retrieveArgs(paths, { ...options, dryRun: true }), cwd),
  );
  if (!plan.ok) return fail(plan.message);
  const preview = describe(plan.result);
  for (const line of preview.lines) output.appendLine(line);

  // 2. Confirm before deleting anything. With nothing stale, it's an ordinary retrieve.
  if (preview.changes > 0) {
    output.show(true);
    const go = await confirm(
      `Retrieve, then remove ${preview.changes} stale item(s) the org no longer has?`,
      'The list is in the "SF Clean Retrieve" output panel. Deleted files show up in git.',
    );
    if (!go) {
      output.appendLine('Cancelled: nothing was changed.');
      return;
    }
  }

  // 3. The real run.
  const run = await progress('SF Clean Retrieve: retrieving…', () =>
    runSf(retrieveArgs(paths, { ...options, dryRun: false }), cwd),
  );
  if (!run.ok) return fail(run.message);
  const done = describe(run.result);
  for (const line of done.lines) output.appendLine(line);
  const summary = `Retrieved ${run.result.retrieved} component(s); cleaned ${done.changes} stale item(s).`;
  output.appendLine(summary);
  vscode.window.showInformationMessage(`SF Clean Retrieve: ${summary}`);
}

function progress<T>(title: string, work: () => Promise<T>): Thenable<T> {
  return vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title }, work);
}

function fail(message: string): void {
  output.appendLine(`Failed: ${message}`);
  vscode.window.showErrorMessage(`SF Clean Retrieve: ${message}`, 'Show Output').then((choice) => {
    if (choice) output.show();
  });
}
