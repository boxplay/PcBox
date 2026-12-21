; Build using ISCC /DAppVersion=x.y.z scripts\installer.iss
[Setup]
AppId=boxplay.PcBox
AppName=PcBox
AppVersion={#AppVersion}
VersionInfoVersion={#AppVersion}.0
AppPublisher=boxplay
AppPublisherURL=https://github.com/boxplay/PcBox
DefaultDirName={localappdata}\Programs\PcBox
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableProgramGroupPage=yes
UninstallDisplayIcon={app}\TVBox.exe
OutputDir=..\release
OutputBaseFilename=PcBox-Setup-{#AppVersion}
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "..\release\TVBox-{#AppVersion}-win-x64\*"; Excludes: "config\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs
Source: "..\release\TVBox-{#AppVersion}-win-x64\config\*"; DestDir: "{app}\config"; Flags: onlyifdoesntexist uninsneveruninstall

[Icons]
Name: "{autoprograms}\PcBox"; Filename: "{app}\TVBox.exe"
Name: "{autodesktop}\PcBox"; Filename: "{app}\TVBox.exe"

[Run]
Filename: "{app}\TVBox.exe"; Description: "Launch PcBox"; Flags: postinstall nowait skipifsilent
