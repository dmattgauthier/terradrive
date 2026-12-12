param(
    [ValidateSet(960,1152,1280,1600)][int]$Width=1280,
    [ValidateRange(10,20)][int]$Pace=14,
    [string]$PackageDirectory='',
    [string]$OutputDirectory='',
    [ValidateRange(30,1800)][int]$TimeoutSeconds=900
)
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'staged-package-content.ps1')
$root=Split-Path $PSScriptRoot -Parent
if(Get-Process -Name TerraDrive*,UnrealEditor*,UnrealPak,UnrealInsights,ShaderCompileWorker,UnrealBuildTool,cl,link -ErrorAction SilentlyContinue){
    throw 'Another game, editor or compiler is active.'
}
if(!$PackageDirectory){$PackageDirectory=Join-Path $root 'Build/Windows'}
$package=(Resolve-Path -LiteralPath $PackageDirectory).ProviderPath
$binary=Join-Path $package 'TerraDrive/Binaries/Win64/TerraDrive.exe'
$build=Get-Content -LiteralPath (Join-Path $package 'TerraDrive/Content/NativeData/build-info.json') -Raw|ConvertFrom-Json
$hash=(Get-FileHash -LiteralPath $binary -Algorithm SHA256).Hash.ToLowerInvariant()
if(!$build.revision -or $hash -ne $build.executableSHA256){throw 'Staged binary does not match this build.'}
if(!$OutputDirectory){
    $OutputDirectory=Join-Path $root ('Saved/PassingTests/Passing-'+[DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss'))
}
$out=[IO.Path]::GetFullPath($OutputDirectory)
if(Test-Path -LiteralPath $out){throw 'Preserve existing evidence. Choose a new output directory.'}
[void](New-Item -ItemType Directory -Path $out)
$report=Join-Path $out 'result.json'
$log=Join-Path $out 'game.log'
$frames=Join-Path $out 'Screenshots'
[void](New-Item -ItemType Directory -Path $frames)
$options=@('-unattended','-windowed','-RenderOffscreen','-NoSound','-NoTrace','-NoTraceServer',
    '-TerraValidate','-TerraPassingOnly','-ForceRes',('-ResX='+$Width),('-ResY='+[int]($Width*9/16)),
    '-TerraCapture','-TerraGraphicsMode=2',('-TerraTestFPS='+$Pace),('-TerraCaptureDir="'+$frames+'"'),
    '-ini:Engine:[/Script/Engine.Engine]:bUseFixedFrameRate=True','-ini:Engine:[/Script/Engine.Engine]:FixedFrameRate=20.0',
    ('-TerraReport="'+$report+'"'),('-abslog="'+$log+'"'),('-UserDir="'+(Join-Path $out 'User')+'"'))
foreach($key in 'Garage','Graphics','Controls'){$options+=('-Terra'+$key+'="'+(Join-Path $out ($key+'.json'))+'"')}
$receipt=[ordered]@{
    mode="Passing";simulationClock="fixed 20 Hz";width=$Width;pace=$Pace;pass=$false
    build=$build;executableSHA256=$hash;arguments=$options
    stagedContent=@(Get-StagedPackageContent -PackageDirectory $package)
}
$info=[Diagnostics.ProcessStartInfo]::new()
$info.FileName=$binary
$info.Arguments=$options -join ' '
$info.UseShellExecute=$false
$info.CreateNoWindow=$true
$info.WindowStyle=[Diagnostics.ProcessWindowStyle]::Hidden
foreach($key in 'TEMP','TMP','LOCALAPPDATA','APPDATA'){
    $path=Join-Path $out $key
    [void](New-Item -ItemType Directory -Path $path)
    $info.EnvironmentVariables[$key]=$path
}
$game=[Diagnostics.Process]::new()
$game.StartInfo=$info
$gpu=Get-Command nvidia-smi
$samples=[Collections.Generic.List[object]]::new()
$start=Get-Date
$receipt.started=$start.ToUniversalTime().ToString('o')
$started=$false
try{
    do {
        $reading=& $gpu.Source --query-gpu=temperature.gpu --format=csv,noheader,nounits
        if($LASTEXITCODE -ne 0 -or !$reading){throw 'GPU telemetry unavailable'}
        $temperature=[double]($reading|Select-Object -First 1)
        $elapsed=((Get-Date)-$start).TotalSeconds
        $samples.Add([pscustomobject]@{elapsedSeconds=$elapsed;temperatureC=$temperature})
        if($temperature -ge 77){throw 'GPU temperature guard reached'}
        if($elapsed -gt $TimeoutSeconds){throw 'Native test exceeded its time limit'}
        if(!$started){
            if($temperature -gt 64){Start-Sleep -Seconds 4;continue}
            if(!$game.Start()){throw 'Failed to start the test'}
            $started=$true
        }
    } while(!$started -or !$game.WaitForExit(1500))
    $receipt.exitCode=$game.ExitCode
    if((Get-Item -LiteralPath $log).LastWriteTime -lt $start){throw 'No fresh native log'}
    $errors=@(Select-String -LiteralPath $log -Pattern 'Fatal error|Assertion failed|Ensure condition failed|Handled ensure|Log[A-Za-z0-9_]+:\s*(?:Fatal|Error):|does(?:n.t| not) have a valid ShaderMap|missing usage flag|Failed to compile Material|Failed to find shader|(?:Missing|Invalid|Null) (?:cached )?ShaderMap|Default Material will be used|GPU Crashed|DXGI_ERROR_DEVICE_(?:REMOVED|HUNG|RESET)')
    $receipt.runtimeErrorCount=$errors.Count
    if((Get-Item -LiteralPath $report).LastWriteTime -lt $start){throw 'No fresh report'}
    $result=Get-Content -LiteralPath $report -Raw|ConvertFrom-Json
    $receipt.checks=@($result.tests).Count
    $receipt.failed=@($result.tests|Where-Object {!$_.pass})
    $receipt.captures=@(Get-ChildItem -LiteralPath $frames -File -Filter '*.png').Count
    if($game.ExitCode -or $errors.Count -or $result.engine -ne '5.8.3' -or $receipt.failed.Count -or $receipt.checks -ne 173 -or $receipt.captures -ne 60){
        throw "Native beam test failed. Inspect $out"
    }
    Add-Type -AssemblyName System.Drawing
    foreach($i in 0..11){
        foreach($angle in 'front','road','blocked','tail','stop'){
            $path=Join-Path $frames ('passing-'+$i+'-'+$angle+'.png')
            $image=[Drawing.Bitmap]::new($path)
            try{
                if($image.Width -ne $Width -or $image.Height -ne [int]($Width*9/16)){throw "Capture size changed in $path"}
            }finally{$image.Dispose()}
        }
    }
    $receipt.pass=$true
}catch{
    $receipt.problem=$_.Exception.Message
    throw
}finally{
    if($started -and !$game.HasExited){$game.Kill();$game.WaitForExit()}
    $receipt.elapsedSeconds=((Get-Date)-$start).TotalSeconds
    $receipt.peakTemperatureC=($samples|Measure-Object temperatureC -Maximum).Maximum
    $samples|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $out 'gpu.json') -Encoding UTF8
    $receipt|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $out 'receipt.json') -Encoding UTF8
    $game.Dispose()
}
Write-Output "Passed $($receipt.checks) checks in $out"
