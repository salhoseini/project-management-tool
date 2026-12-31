# workflow version: 1
# Closes or opens the applications that have this project open. See SKILL.md in this folder.
param([string]$Action)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$TimeoutSeconds = 90

# Applications that can lock a project's files, or overwrite them after a branch switch. Add your own here.
# Option is the argument they need before the project's folder, if any.
$Apps = @(
    @{ Name = 'Unity';         Program = '^Unity\.exe$';                              Option = '-projectPath' }
    @{ Name = 'Unreal Editor'; Program = '^(UnrealEditor|UE4Editor)(-[\w-]+)?\.exe$'; Option = '' }
    @{ Name = 'Godot';         Program = '^Godot.*\.exe$';                            Option = '--editor --path' }
    @{ Name = 'Visual Studio'; Program = '^devenv\.exe$';                             Option = '' }
    @{ Name = 'Rider';         Program = '^rider(64)?\.exe$';                         Option = '' }
    @{ Name = 'Blender';       Program = '^blender\.exe$';                            Option = '' }
)

function Get-App([string]$Program) {
    $file = Split-Path $Program -Leaf
    $Apps | Where-Object { $file -match $_.Program } | Select-Object -First 1
}

# The arguments of a command line, without the program itself.
function Get-Arguments([string]$CommandLine) {
    $parts = @([regex]::Matches($CommandLine, '"([^"]*)"|(\S+)') | ForEach-Object { $_.Value.Trim('"') })
    if ($parts.Count -gt 1) { $parts[1..($parts.Count - 1)] }
}

# Whether the text names the project folder or something in it, but not a folder such as Project-2.
function Test-InProject([string]$Text, [string]$Folder) {
    $clean = { param($path) ($path -replace '[\\/]+', '/').TrimEnd('/') }
    (& $clean $Text) -match ([regex]::Escape((& $clean $Folder)) + '($|[/"''\s])')
}

# How to open the application with the project again. Leaves out the other arguments, because they can be
# one-time options or access tokens.
function Get-Launch([string]$Program, [string]$CommandLine, [string]$Folder) {
    $target = Get-Arguments $CommandLine | Where-Object { Test-InProject $_ $Folder } | Select-Object -First 1
    if (-not $target) { return }
    $app = Get-App $Program
    $option = if ($target -match '\.\w+$' -and -not (Test-Path -LiteralPath $target -PathType Container)) { '' } else { $app.Option }
    @{ Name = $app.Name; Program = $Program; Arguments = ("$option `"" + $target.TrimEnd('\') + '"').Trim() }
}

# The editor that a project was made with, from its own files. The game is often in a subfolder.
function Find-Editor([string]$Folder, [string[]]$UnityFolders) {
    $folders = @($Folder) + @(Get-ChildItem -LiteralPath $Folder -Directory -Recurse -Depth 1 | ForEach-Object { $_.FullName })
    foreach ($current in $folders) {
        $versionFile = Join-Path $current 'ProjectSettings\ProjectVersion.txt'
        if (Test-Path -LiteralPath $versionFile) {
            $version = if ((Get-Content -LiteralPath $versionFile -Raw) -match 'm_EditorVersion: ([\w.]+)') { $Matches[1] }
            foreach ($installs in $UnityFolders) {
                $program = Join-Path $installs "$version\Editor\Unity.exe"
                if ($version -and (Test-Path -LiteralPath $program)) {
                    return @{ Name = 'Unity'; Program = $program; Arguments = "-projectPath `"$current`"" }
                }
            }
            throw "This project needs Unity $version, which was not found in Unity Hub's folders."
        }
        # Windows knows which engine version belongs to the file.
        $unreal = Get-ChildItem -LiteralPath $current -Filter '*.uproject' -File | Select-Object -First 1
        if ($unreal) { return @{ Name = 'Unreal Editor'; Program = "$env:SystemRoot\explorer.exe"; Arguments = "`"$($unreal.FullName)`"" } }
    }
}

function Get-UnityFolders {
    Join-Path $env:ProgramFiles 'Unity\Hub\Editor'
    # Where Unity Hub notes the folder that the user chose instead.
    $setting = Join-Path $env:APPDATA 'UnityHub\secondaryInstallPath.json'
    if (Test-Path -LiteralPath $setting) {
        $chosen = Get-Content -LiteralPath $setting -Raw | ConvertFrom-Json
        if ($chosen) { $chosen }
    }
}

# The running applications from the list above.
function Get-RunningApps {
    $windows = @(Get-Process | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { $_.Id })
    Get-CimInstance Win32_Process |
        Where-Object { $_.ExecutablePath -and $_.CommandLine -and $_.ExecutablePath -notmatch 'Unity Hub' -and (Get-App $_.ExecutablePath) } |
        ForEach-Object {
            [pscustomobject]@{
                Id = [int]$_.ProcessId
                Name = (Get-App $_.ExecutablePath).Name
                Program = $_.ExecutablePath
                CommandLine = $_.CommandLine
                # Builds and import helpers run the same program in the background.
                IsEditor = ($windows -contains [int]$_.ProcessId) -and $_.CommandLine -notmatch '\s-batchmode\b'
            }
        }
}

function Join-Names($Items) { (@($Items | ForEach-Object { $_.Name }) | Select-Object -Unique) -join ' and ' }

function Close-Apps([string]$Folder, [string]$ClosedFile) {
    $editors = @(Get-RunningApps | Where-Object { $_.IsEditor })
    $open = @($editors | Where-Object { Test-InProject $_.CommandLine $Folder })
    $unclear = @($editors | Where-Object { -not (Get-Arguments $_.CommandLine) })
    $note = if ($unclear.Count) { " $(Join-Names $unclear) is open too, but it isn't clear with which project, so it was left open." } else { '' }
    if (-not $open.Count) { return "No application with this project is open.$note" }

    $launches = @($open | ForEach-Object { Get-Launch $_.Program $_.CommandLine $Folder })
    ConvertTo-Json @{ launches = $launches } -Depth 4 | Set-Content -LiteralPath $ClosedFile -Encoding UTF8
    # The same as clicking the X.
    foreach ($app in $open) { [void](Get-Process -Id $app.Id).CloseMainWindow() }

    $end = (Get-Date).AddSeconds($TimeoutSeconds)
    do {
        Start-Sleep -Seconds 1
        # Also wait for helper processes, which can hold on to files a little longer.
        $left = @(Get-RunningApps | Where-Object { $open.Program -contains $_.Program -and (Test-InProject $_.CommandLine $Folder) })
        if (-not $left.Count) { return "Closed $(Join-Names $open).$note" }
    } while ((Get-Date) -lt $end)
    throw "$(Join-Names $left) was asked to close but is still running, probably because it has unsaved changes. Ask the user to save and close it."
}

function Open-Apps([string]$Folder, [string]$ClosedFile) {
    $launches = @()
    if (Test-Path -LiteralPath $ClosedFile) { $launches = @((Get-Content -LiteralPath $ClosedFile -Raw -Encoding UTF8 | ConvertFrom-Json).launches) }
    if (-not $launches.Count) { $launches = @(Find-Editor $Folder @(Get-UnityFolders)) }
    if (-not $launches.Count) { return 'There is no application to open for this project.' }

    $running = @(Get-RunningApps | Where-Object { $_.IsEditor -and (Test-InProject $_.CommandLine $Folder) } | ForEach-Object { $_.Name })
    $toOpen = @($launches | Where-Object { $running -notcontains $_.Name })
    foreach ($launch in $toOpen) { Start-Process -FilePath $launch.Program -ArgumentList $launch.Arguments -WorkingDirectory $Folder }
    if (Test-Path -LiteralPath $ClosedFile) { Remove-Item -LiteralPath $ClosedFile }
    if ($toOpen.Count) { "Opening $(Join-Names $toOpen)." } else { "$(Join-Names $launches) is already open." }
}

if (-not $Action) { return }
try {
    $folder = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
    # Kept outside the project, so that it isn't committed.
    $id = ($folder.ToLower() -replace '[^a-z0-9]+', '-').Trim('-')
    $closedFile = Join-Path $env:TEMP "project-apps-$id.json"
    switch ($Action) {
        'close' { Close-Apps $folder $closedFile }
        'open' { Open-Apps $folder $closedFile }
        default { throw 'Use open or close.' }
    }
} catch {
    Write-Output $_.Exception.Message
    exit 1
}
