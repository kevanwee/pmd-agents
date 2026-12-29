# Install PMD Agents

These steps are written so that a person or a coding agent can follow them. Run them in PowerShell on Windows
x64, in order, and stop if one fails.

## 1. Check the computer

```powershell
code --version
```

VS Code must be 1.109 or newer. Nothing else is needed.

## 2. Install the extension

This downloads the latest release, compares it with its published checksum and installs it.

```powershell
$ErrorActionPreference = 'Stop'
$folder = Join-Path $env:TEMP ('pmd-agents-' + [guid]::NewGuid())
New-Item -ItemType Directory $folder | Out-Null
$release = Invoke-RestMethod https://api.github.com/repos/kevanwee/pmd-agents/releases/latest
foreach ($asset in $release.assets) { Invoke-WebRequest $asset.browser_download_url -OutFile (Join-Path $folder $asset.name) -UseBasicParsing }
$vsix = Get-ChildItem $folder -Filter *.vsix
$expected = ((Get-Content ($vsix.FullName + '.sha256')) -split '\s+')[0]
if ((Get-FileHash $vsix.FullName -Algorithm SHA256).Hash -ne $expected) { throw 'The download does not match its checksum.' }
code --install-extension $vsix.FullName
```

## 3. Add the artwork

This step is done in VS Code by the person who uses it. An agent should pass it on and stop here.

1. Run **Developer: Reload Window** and open a project.
2. Open **PMD Agents** in Explorer and press **Set up the artwork**.

The extension includes no artwork. The button fetches it from public fan archives into `.pmd-agents\assets` in
the user's home folder. A notification shows the progress. The first scenes appear after a minute or two, and
the wild Pokémon and sound follow in 10 to 15 minutes. It can be stopped at any time; the same button continues.

The artwork belongs to its owners. The setup records the credits, but they are not a licence to use it.

## 4. Start a chat

Start a Codex or Claude Code chat in the project. Its Pokémon appears under **PMD Agents** in Explorer. If it
does not, see [troubleshooting](SETUP.md).
