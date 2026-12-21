param([Parameter(Mandatory)][string]$Version)
$ErrorActionPreference = 'Stop'
$compiler = Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'
if (!(Test-Path $compiler)) {
    $compiler = (Get-Command ISCC.exe -ErrorAction Stop).Source
}
& $compiler /Qp "/DAppVersion=$Version" scripts\installer.iss
if ($LASTEXITCODE -ne 0) { throw "Installer compilation failed" }

$target = Join-Path $env:RUNNER_TEMP ("PcBox Test " + [guid]::NewGuid().ToString())
$setup = Resolve-Path "release/PcBox-Setup-$Version.exe"
$flags = '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP-'
$install = Start-Process -FilePath $setup.Path -ArgumentList "$flags /DIR=`"$target`"" -Wait -PassThru
if ($install.ExitCode -ne 0) { throw "Install failed with code $($install.ExitCode)" }
try {
    $env:TVBOX_EXE = (Resolve-Path "$target/TVBox.exe").Path
    node tests/desktop.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Installed app failed playback tests' }
} finally {
    $uninstall = Start-Process -FilePath "$target/unins000.exe" -ArgumentList $flags -Wait -PassThru
    if ($uninstall.ExitCode -ne 0 -or (Test-Path "$target/TVBox.exe")) { throw 'Uninstall failed' }
}
