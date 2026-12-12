param(
    [ValidateSet('Road','Circle','Strip','Coast','Street','Range','Lift','Air')][string]$Mode='Road',
    [ValidateSet(20,30,60,120)][int]$Hz=60,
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
    $OutputDirectory=Join-Path $root ('Saved/RoadTests/'+$Mode+'-'+$Hz+'Hz-'+[DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss'))
}
$out=[IO.Path]::GetFullPath($OutputDirectory)
if(Test-Path -LiteralPath $out){throw 'Preserve existing evidence. Choose a new output directory.'}
[void](New-Item -ItemType Directory -Path $out)
$report=Join-Path $out 'result.json'
$log=Join-Path $out 'game.log'
$options=@('-unattended','-windowed','-RenderOffscreen','-NoSound','-NoTrace','-NoTraceServer',
    '-TerraValidate',('-Terra'+$Mode+'Only'),'-nullrhi','-deterministic',('-fps='+$Hz),('-TerraTestFPS='+$Hz),
    '-ini:Engine:[/Script/Engine.Engine]:bUseFixedFrameRate=True',('-ini:Engine:[/Script/Engine.Engine]:FixedFrameRate='+$Hz+'.0'),
    ('-TerraReport="'+$report+'"'),('-abslog="'+$log+'"'),('-UserDir="'+(Join-Path $out 'User')+'"'))
foreach($key in 'Garage','Graphics','Controls'){$options+=('-Terra'+$key+'="'+(Join-Path $out ($key+'.json'))+'"')}
$receipt=[ordered]@{
    mode=$Mode;simulationClock="fixed $Hz Hz, NullRHI";pass=$false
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
    $errors=@(Select-String -LiteralPath $log -Pattern 'Fatal error|Assertion failed|Ensure condition failed|Handled ensure|Log[A-Za-z0-9_]+:\s*(?:Fatal|Error):|GPU Crashed|DXGI_ERROR_DEVICE_')
    $receipt.runtimeErrorCount=$errors.Count
    if((Get-Item -LiteralPath $report).LastWriteTime -lt $start){throw 'No fresh report'}
    $result=Get-Content -LiteralPath $report -Raw|ConvertFrom-Json
    $receipt.checks=@($result.tests).Count
    $receipt.failed=@($result.tests|Where-Object {!$_.pass})
    $expected=@{Road=120;Circle=72;Strip=120;Coast=108;Street=96;Range=60;Lift=228;Air=20}[$Mode]
    $prefix='TERRA_'+$Mode.ToUpperInvariant()+' '
    $trials=@(Select-String -LiteralPath $log -SimpleMatch $prefix|ForEach-Object {
        $row=[ordered]@{}
        foreach($pair in [regex]::Matches($_.Line.Substring($_.Line.IndexOf($prefix)),'([a-zA-Z0-9]+)=(-?\d+(?:\.\d+)?)')){
            $row[$pair.Groups[1].Value]=[double]::Parse($pair.Groups[2].Value,[Globalization.CultureInfo]::InvariantCulture)
        }
        [pscustomobject]$row
    })
    ConvertTo-Json -InputObject $trials|Set-Content -LiteralPath (Join-Path $out 'trials.json') -Encoding UTF8
    $trials|Export-Csv -LiteralPath (Join-Path $out 'trials.csv') -NoTypeInformation -Encoding UTF8
    if($game.ExitCode -or $errors.Count -or $result.engine -ne '5.8.3' -or $receipt.failed.Count -or $receipt.checks -ne $expected -or $trials.Count -ne $(if($Mode -eq 'Coast'){36}elseif($Mode -eq 'Range'){12}elseif($Mode -eq 'Lift'){28}elseif($Mode -eq 'Air'){2}else{24})){
        throw "Native $Mode test failed. Inspect $out"
    }
    foreach($t in $trials){
        if([Math]::Abs($t.minDt - 1.0/$Hz) -gt 1e-6 -or [Math]::Abs($t.maxDt - 1.0/$Hz) -gt 1e-6){
            throw 'Physics did not run at the requested fixed interval'
        }
    }
    if($Mode -eq 'Air'){
        foreach($run in 0,1){
            if(@($trials|Where-Object {$_.vehicle -eq 9 -and $_.trial -eq $run}).Count -ne 1){throw 'Missing sand pressure trial'}
        }
    }elseif($Mode -eq 'Lift'){
        foreach($i in 0..11){
            foreach($dir in -1,1){
                foreach($open in 0,1){
                    $required=if($open -and $i -ge 2){0}else{1}
                    $found=@($trials|Where-Object {$_.vehicle -eq $i -and $_.dir -eq $dir -and $_.open -eq $open})
                    if($found.Count -ne $required){throw 'Missing or duplicate articulation trial'}
                }
            }
        }
    }elseif($Mode -eq 'Coast'){
        foreach($i in 1,2,4,5,7,8){
            foreach($dir in -1,1){
                foreach($band in 30,45,60){
                    $valid=@($trials|Where-Object {$_.vehicle -eq $i -and $_.dir -eq $dir -and $_.band -eq $band})
                    if($valid.Count -ne 1){throw 'A coastdown band is missing or duplicated'}
                }
            }
        }
    }else{
        $ids=if($Mode -eq 'Range'){0,1,6,7,8,9}else{0..11}
        foreach($i in $ids){
            foreach($dir in -1,1){
                if(@($trials|Where-Object {$_.vehicle -eq $i -and $_.dir -eq $dir}).Count -ne 1){throw 'Missing or duplicate trial'}
            }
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
