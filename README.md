# SF Clean Retrieve for VS Code

[![VS Code Extension](https://img.shields.io/github/v/release/mcarvin8/sf-clean-retrieve-vscode?label=VS%20Code%20Extension)](https://marketplace.visualstudio.com/items?itemName=mcarvin8.sf-clean-retrieve-vscode)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](https://raw.githubusercontent.com/mcarvin8/sf-clean-retrieve-vscode/refs/heads/main/LICENSE.md)
[![codecov](https://codecov.io/gh/mcarvin8/sf-clean-retrieve-vscode/graph/badge.svg)](https://codecov.io/gh/mcarvin8/sf-clean-retrieve-vscode)

Right-click a folder, a file or a manifest and retrieve Salesforce metadata without leaving stale files behind.

A normal retrieve writes what the org returns but keeps local files the org no longer has: renamed Experience Builder pages, removed LWC modules, deleted static resource files. This extension runs [sf-clean-retrieve](https://github.com/mcarvin8/sf-clean-retrieve) (the same code as `sf clean retrieve`), which retrieves and then removes those leftovers, and shows you what it will remove before it does.

<!-- TABLE OF CONTENTS -->
<details>
  <summary>Table of Contents</summary>

  - [Requirements](#requirements)
  - [Install](#install)
  - [Usage](#usage)
  - [Settings](#settings)
  - [Issues](#issues)
  - [License](#license)
</details>

---

## Requirements

- VS Code 1.150 or later
- A Salesforce DX project open in VS Code
- An org you've logged in to with the [Salesforce CLI](https://developer.salesforce.com/tools/salesforcecli) (`sf org login web`), set as the project's default org (`sf config set target-org <alias>`) or in the `sfCleanRetrieve.targetOrg` setting
- `git` on the path for the "also delete components missing from org" command

The [sf-clean-retrieve](https://github.com/mcarvin8/sf-clean-retrieve) plugin is built into the extension: you don't need to install it in the CLI.

## Install

Search for **SF Clean Retrieve** in the Extensions view, or install the `.vsix` from a [GitHub release](https://github.com/mcarvin8/sf-clean-retrieve-vscode/releases) with **Extensions: Install from VSIX…**.

## Usage

In the Explorer, right-click (or right-click inside an open file, or on its editor tab):

- **a folder** (for example `force-app/main/default/experiences/Customer_Portal1`, or the whole `lwc` folder). Select several folders to retrieve them together.
- **a file** (for example `force-app/main/default/classes/MyClass.cls`) to retrieve its component. Folders and files can be selected together.
- **a manifest** (`package.xml`, or any `.xml` whose root is `<Package>`, such as `manifest/release-42.xml`) to retrieve the components it lists. `destructiveChanges*.xml` files are treated as source, not manifests.

Then choose:

| Command | What it does |
| --- | --- |
| **SF: Clean Retrieve** | Retrieves, then removes files inside Experience Bundles, LWC, Aura and static resources that the org no longer has. |
| **SF: Clean Retrieve (also delete components missing from org)** | Also deletes whole local components the org no longer has, such as an LWC someone deleted. Components with uncommitted changes or files not in git are always kept. |

Each run starts with a dry run. If anything would be removed, the list appears in the **SF Clean Retrieve** output panel and a dialog asks you to confirm; nothing is changed if you cancel. When nothing is stale, it's an ordinary retrieve. Review the result in Source Control as with any retrieve.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `sfCleanRetrieve.targetOrg` | (empty) | Org alias or username to retrieve from. Empty uses the project's default org. |
| `sfCleanRetrieve.wait` | `33` | Minutes to wait for each retrieve. |

## Issues

Bugs or feature requests? Submit an [issue](https://github.com/mcarvin8/sf-clean-retrieve-vscode/issues). For problems with what is retrieved or removed, use the [plugin's issues](https://github.com/mcarvin8/sf-clean-retrieve/issues).

---

## License

[MIT](LICENSE.md)
