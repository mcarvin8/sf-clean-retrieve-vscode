import * as vscode from 'vscode';
import { retrieveArgs } from './core/args.js';
import { describe } from './core/result.js';
import { runSf } from './core/sf.js';

let output: vscode.OutputChannel;

export function activate(context: vscode.ExtensionContext): void {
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
}

async function cleanRetrieve(uri: vscode.Uri | undefined, uris: vscode.Uri[] | undefined, deleteMissing: boolean) {
  // With a multi-selection, VS Code passes the clicked item and all selected items.
  const selected = uris?.length ? uris : uri ? [uri] : [];
  const folder = selected[0] && vscode.workspace.getWorkspaceFolder(selected[0]);
  if (!folder) {
    vscode.window.showErrorMessage('SF Clean Retrieve: select a folder or package.xml in an open Salesforce project.');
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
    const choice = await vscode.window.showWarningMessage(
      `Retrieve, then remove ${preview.changes} stale item(s) the org no longer has?`,
      { modal: true, detail: 'The list is in the "SF Clean Retrieve" output panel. Deleted files show up in git.' },
      'Retrieve and Clean',
    );
    if (choice !== 'Retrieve and Clean') {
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
