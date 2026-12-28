import * as vscode from 'vscode';
import { retrieveOptions } from './core/args.js';
import { describe, errorDetails, errorMessage, NO_ORG } from './core/result.js';
import { connect, cleanRetrieve as runCleanRetrieve, targetOrg } from './org.js';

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
  const wait = settings.get<number>('wait');
  const paths = selected.map((u) => u.fsPath);
  const projectDir = folder.uri.fsPath;

  output.appendLine(`\n${new Date().toLocaleTimeString()} Clean retrieve: ${paths.join(', ')}`);

  try {
    const org = await targetOrg(projectDir, settings.get<string>('targetOrg'));
    if (!org) return fail(NO_ORG);
    const connection = await progress(`SF Clean Retrieve: connecting to ${org}…`, () => connect(org));
    const run = (dryRun: boolean, title: string) =>
      progress(title, (report) =>
        runCleanRetrieve({
          connection,
          projectDir,
          ...retrieveOptions(paths, { deleteMissing, dryRun, wait }),
          onEvent: (e) => {
            if (e.type === 'retrieveStart') report.report({ message: e.message });
          },
        }),
      );

    // 1. Dry run: what the org no longer has.
    const plan = await run(true, 'SF Clean Retrieve: checking what the org no longer has…');
    const preview = describe(plan);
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
    const result = await run(false, 'SF Clean Retrieve: retrieving…');
    const done = describe(result);
    for (const line of done.lines) output.appendLine(line);
    const summary = `Retrieved ${result.retrieved} component(s); cleaned ${done.changes} stale item(s).`;
    output.appendLine(summary);
    vscode.window.showInformationMessage(`SF Clean Retrieve: ${summary}`);
  } catch (error) {
    fail(errorMessage(error), errorDetails(error));
  }
}

function progress<T>(title: string, work: (report: vscode.Progress<{ message?: string }>) => Promise<T>): Thenable<T> {
  return vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title }, work);
}

function fail(message: string, details?: string): void {
  output.appendLine(`Failed: ${message}`);
  if (details) output.appendLine(details);
  vscode.window.showErrorMessage(`SF Clean Retrieve: ${message}`, 'Show Output').then((choice) => {
    if (choice) output.show();
  });
}
