# Shared by full packaging and code-only staging. All rename operations stay
# inside one output root. PlayerData is a sibling of Windows, never staged.
function Get-BuildFileHash([string]$Path) {
    $stream=[IO.File]::OpenRead($Path)
    $sha=[Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','').ToLowerInvariant() }
    finally { $sha.Dispose(); $stream.Dispose() }
}

function Get-TerraDefaultRoot([string]$Project) {
    # Linked worktrees share the main checkout's installed game and garage.
    $repo=Split-Path $Project -Parent
    if (Test-Path -LiteralPath (Join-Path $repo '.git') -PathType Leaf) {
        $common=& git -C $repo rev-parse --path-format=absolute --git-common-dir
        if ($LASTEXITCODE -or !$common) { throw 'Cannot locate the main Terra Drive checkout.' }
        $Project=Join-Path (Split-Path $common -Parent) 'TerraDriveUnreal'
        if (!(Test-Path -LiteralPath (Join-Path $Project 'TerraDrive.uproject') -PathType Leaf)) {
            throw 'Main Terra Drive project not found.'
        }
    }
    return Join-Path $Project 'Build'
}

function Assert-TerraLocalPath([string]$Path) {
    for ($item=[IO.DirectoryInfo]::new($Path); $item; $item=$item.Parent) {
        if ($item.Exists -and ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw "Refusing to install through a reparse point: $item"
        }
    }
}

function New-TerraStage([string]$Root) {
    Assert-TerraLocalPath $Root
    $stage=Join-Path $Root ('.stage-'+[Guid]::NewGuid().ToString('N').Substring(0,12))
    if (Test-Path -LiteralPath $stage) { throw "Stage already exists: $stage" }
    [void][IO.Directory]::CreateDirectory($stage)
    return $stage
}

function Test-TerraPackage([string]$Windows) {
    $binary='TerraDrive\Binaries\Win64\TerraDrive.exe'
    $required=@('TerraDrive.exe',$binary,'Start Terra Drive.cmd','Initialize Terra Drive Profile.ps1')
    foreach ($pak in 'global.ucas','global.utoc','TerraDrive-Windows.pak','TerraDrive-Windows.ucas','TerraDrive-Windows.utoc') {
        $required+='TerraDrive\Content\Paks\'+$pak
    }
    foreach ($file in $required) {
        $item=Get-Item -LiteralPath (Join-Path $Windows $file) -ErrorAction SilentlyContinue
        if (!$item -or $item.PSIsContainer -or !$item.Length) { throw "Missing or empty packaged file: $file" }
    }
    $digest=Get-BuildFileHash (Join-Path $Windows $binary)
    $label=Join-Path $Windows 'TerraDrive\Content\NativeData\build-info.json'
    if (Test-Path -LiteralPath $label) {
        $info=Get-Content -LiteralPath $label -Raw | ConvertFrom-Json
        if ($info.executableSHA256 -ne $digest) { throw 'Packaged executable differs from its build label.' }
    }
    Write-Host "Verified Win64 executable SHA256 $digest"
}

function Copy-TerraPackage([string]$Source,[string]$Stage) {
    $destination=Join-Path $Stage 'Windows'
    foreach ($file in Get-ChildItem -LiteralPath $Source -File -Force -Recurse) {
        $relative=$file.FullName.Substring($Source.Length+1)
        if ($relative -match '^(Engine|TerraDrive)\\Saved\\') { continue }
        $target=Join-Path $destination $relative
        [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target))
        [IO.File]::Copy($file.FullName,$target)
        if ((Get-BuildFileHash $target) -ne (Get-BuildFileHash $file.FullName)) {
            throw "Archive copy failed verification: $relative"
        }
    }
}

function Update-TerraShortcut([string]$Root,[string]$Desktop) {
    if (!$Desktop) { $Desktop=[Environment]::GetFolderPath('DesktopDirectory') }
    if (!$Desktop -or ![IO.Directory]::Exists($Desktop)) { throw 'Desktop unavailable for Terra Drive shortcut.' }
    $windows=Join-Path $Root 'Windows'
    $target=Join-Path $windows 'TerraDrive\Binaries\Win64\TerraDrive.exe'
    $arguments='-UserDir="'+(Join-Path $Root 'PlayerData')+'" -NoTrace -NoTraceServer'
    $shell=New-Object -ComObject WScript.Shell
    $path=Join-Path $Desktop 'Terra Drive.lnk'
    $temporary=Join-Path $Desktop ('.terra-'+[Guid]::NewGuid().ToString('N')+'.lnk')
    try {
        $link=$shell.CreateShortcut($temporary)
        $link.TargetPath=$target
        $link.WorkingDirectory=$windows
        $link.Arguments=$arguments
        $link.Description='Play Terra Drive with your saved garage and settings'
        $link.WindowStyle=1
        $link.IconLocation=$target+',0'
        $link.Save()
        $check=$shell.CreateShortcut($temporary)
        if ($check.TargetPath -ne $target -or $check.Arguments -ne $arguments -or $check.WorkingDirectory -ne $windows) {
            throw 'Could not verify Terra Drive shortcut.'
        }
        if ([IO.File]::Exists($path)) {
            $oldTarget=$shell.CreateShortcut($path).TargetPath
            if ($oldTarget -and [IO.Path]::GetFileName($oldTarget) -notin 'TerraDrive.exe','Start Terra Drive.cmd') {
                throw "Refusing to overwrite an unrelated shortcut at $path"
            }
            [IO.File]::Replace($temporary,$path,[NullString]::Value)
        } else { [IO.File]::Move($temporary,$path) }
    } finally {
        if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) }
    }
}

function Publish-TerraStage([string]$Stage,[switch]$Default,[switch]$CodeOnly,[string]$Desktop) {
    $stageItem=Get-Item -LiteralPath $Stage
    if ($stageItem.Name -notmatch '^\.stage-[0-9a-f]{12}$') { throw "Unexpected stage: $Stage" }
    $root=$stageItem.Parent.FullName
    $windows=Join-Path $root 'Windows'
    $incoming=Join-Path $Stage 'Windows'
    $previous=Join-Path $Stage 'Previous'
    Assert-TerraLocalPath $Stage
    Assert-TerraLocalPath $windows
    if (!$CodeOnly) { Test-TerraPackage $incoming }

    # Record completed moves only. Undo them in reverse order if any rename
    # or the final desktop update fails, including a locked shortcut.
    $moves=[Collections.Stack]::new()
    function Move-TerraItem([string]$From,[string]$To) {
        foreach ($path in $From,$To) {
            if (![IO.Path]::GetFullPath($path).StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase)) {
                throw "Outside install root: $path"
            }
            Assert-TerraLocalPath ([IO.Path]::GetDirectoryName($path))
        }
        [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($To))
        [IO.Directory]::Move($From,$To)
        $moves.Push(@($To,$From))
    }
    $lock=[IO.File]::Open((Join-Path $root '.install.lock'),'OpenOrCreate','ReadWrite','None')
    try {
        if (Get-Process -Name TerraDrive -ErrorAction SilentlyContinue) { throw 'Close Terra Drive before installing.' }
        if ([IO.Directory]::Exists($windows) -and ![IO.File]::Exists((Join-Path $windows 'TerraDrive.exe')) -and
            (Get-ChildItem -LiteralPath $windows -Force | Select-Object -First 1)) {
            throw "Refusing to replace an unrecognized Windows directory: $windows"
        }
        if ($CodeOnly) {
            Test-TerraPackage $windows
            if (!(Get-Item -LiteralPath (Join-Path $incoming 'TerraDrive\Binaries\Win64\TerraDrive.exe')).Length) {
                throw 'Empty staged executable.'
            }
        }
        if ($Default) {
            Assert-TerraLocalPath (Join-Path $root 'PlayerData\Saved')
            $legacy=Join-Path $windows 'TerraDrive\Saved'
            Assert-TerraLocalPath $legacy
            if (Get-ChildItem -LiteralPath $legacy -ErrorAction SilentlyContinue | Where-Object Name -in 'Config','SaveGames','garage-builds.json','graphics-settings.json','controls-settings.json','course-bests.json') {
                & (Join-Path $PSScriptRoot 'Initialize Terra Drive Profile.ps1') -PackageDirectory $windows
            }
        }
        if ($CodeOnly) {
            # A previous full package's label cannot describe a new binary.
            foreach ($file in 'TerraDrive\Binaries\Win64\TerraDrive.exe','TerraDrive\Binaries\Win64\TerraDrive.pdb','TerraDrive\Content\NativeData\build-info.json') {
                $live=Join-Path $windows $file
                $new=Join-Path $incoming $file
                if ([IO.File]::Exists($live)) { Move-TerraItem $live (Join-Path $previous $file) }
                if ([IO.File]::Exists($new)) { Move-TerraItem $new $live }
            }
        } else {
            if ([IO.Directory]::Exists($windows)) { Move-TerraItem $windows $previous }
            Move-TerraItem $incoming $windows
            foreach ($saved in 'TerraDrive\Saved','Engine\Saved') {
                $old=Join-Path $previous $saved
                if ([IO.Directory]::Exists($old)) { Move-TerraItem $old (Join-Path $windows $saved) }
            }
        }
        if ($Default) { Update-TerraShortcut $root $Desktop }
    } catch {
        while ($moves.Count) {
            $undo=$moves.Pop()
            [IO.Directory]::Move($undo[0],$undo[1])
        }
        throw
    } finally { $lock.Dispose() }
    Write-Host "Published $windows (replaced files retained in $previous)"
}
