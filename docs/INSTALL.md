# Install PMD Agents

These steps are written so that a person or a coding agent can follow them. Run them in PowerShell on Windows
x64, in order, and stop if one fails.

## 1. Check the computer

```powershell
code --version
git --version
node --version
python --version
```

VS Code must be 1.109 or newer, Node.js 22 or newer and Python 3 or newer. If one is missing, ask before
installing it.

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

The extension includes no artwork. This fetches it from public fan archives into `.pmd-agents\assets` in the
user's home folder. Allow about half an hour. If a download fails, run its command again to continue.

If `.pmd-agents\assets` already exists, stop here and follow
[Upgrade an existing pack](SETUP.md#upgrade-an-existing-pack) instead.

```powershell
git clone https://github.com/kevanwee/pmd-agents.git
cd pmd-agents
npm ci
python -m pip install Pillow
python scripts/import-assets.py --output "$HOME/.pmd-agents/assets"
npm run import:wild -- --output "$HOME/.pmd-agents/assets"
npm run import:sound -- --output "$HOME/.pmd-agents/assets"
```

The artwork belongs to its owners. The importer records the credits, but they are not a licence to use it.

## 4. Open it

In VS Code, run **Developer: Reload Window**, open a project and start a Codex or Claude Code chat. Its Pokémon
appears under **PMD Agents** in Explorer. If it does not, see [troubleshooting](SETUP.md).
