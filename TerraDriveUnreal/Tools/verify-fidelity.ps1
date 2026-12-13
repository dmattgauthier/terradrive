param([ValidateSet('Winch','SixWheel','Art','Coachwork','Cockpit','RainGlass','Orbit','UrusArt','Quarry','Interface','Mechanical','ElectricPressure','Rollover','Ruts','Garden','Transitions','Detail','Movement','RutTransitions','Perimeter','Challenges','RockCrawl','GraniteFit','Carcass','Expanded','Recovery','GraveRecovery','RolloverPerformance')][string]$Mode='SixWheel',[string]$OutputDirectory='',[int]$TimeoutSeconds=1800,[ValidateRange(-1,11)][int]$RolloverQuickVehicle=-1,[string]$PackageDirectory='',[switch]$QuarrySurvey,[ValidateRange(0,11)][int]$PerformanceVehicle=10,[ValidateRange(0,26)][int]$TireSizeStage=0,[switch]$LegacyRolledTires,[switch]$ContactDiagnostics,[ValidateRange(-1,11)][int]$ArtVehicle=-1,[string]$SavedBuild='',[ValidateRange(-1,11)][int]$GraniteVehicle=-1,[ValidateRange(-1,26)][int]$GraniteStage=-1,[switch]$GraniteRender,[switch]$GraniteRigidTires,[string]$GraniteBodyWitnesses='',[switch]$GraniteLedgeLocks,[ValidateRange(0,65)][int]$GranitePSI=0,[switch]$RolloverInPlace,[ValidateSet(1152,1280,1440,1600)][int]$CaptureWidth=1600,[ValidateSet(0,10,12,14,16,18)][int]$CapturePace=0)
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'staged-package-content.ps1')
if($RolloverQuickVehicle -ge 0 -and $Mode -ne 'Rollover'){throw '-RolloverQuickVehicle requires Rollover mode.'}
if($RolloverInPlace -and $RolloverQuickVehicle -lt 0){throw '-RolloverInPlace requires a quick rollover vehicle.'}
if($ArtVehicle -ge 0 -and $Mode -ne 'Art'){throw '-ArtVehicle requires Art mode.'}
if($QuarrySurvey -and $Mode -ne 'Quarry'){throw '-QuarrySurvey requires Quarry mode.'}
if($SavedBuild -and $Mode -ne 'RolloverPerformance'){throw '-SavedBuild requires RolloverPerformance mode.'}
if(($TireSizeStage -gt 0 -or $LegacyRolledTires) -and $Mode -notin @('Rollover','RolloverPerformance')){throw 'Tire rollover options require a rollover mode.'}
if(($GraniteVehicle -ge 0 -or $GraniteStage -ge 0 -or $GraniteRender -or $GraniteRigidTires -or $GraniteBodyWitnesses -or $GraniteLedgeLocks -or $GranitePSI) -and $Mode -ne 'GraniteFit'){throw 'Granite fixture options require GraniteFit mode.'}
if($GraniteStage -ge 0 -and $GraniteVehicle -lt 0){throw 'Select a vehicle when selecting a specific tire stage.'}
if($GraniteLedgeLocks -and ($GraniteVehicle -notin @(-1,0,4) -or $GraniteStage -ge 0 -or $GraniteRigidTires)){throw 'The ledge locks fixture uses the largest fit for the Wrangler or Hummer.'}
$taskHeadless=$Mode -eq 'GraniteFit' -and !$GraniteRender -and !$GraniteLedgeLocks
$taskRoot=Split-Path $PSScriptRoot -Parent
if(Get-Process -Name TerraDrive,UnrealEditor,UnrealEditor-Cmd,UnrealPak,ShaderCompileWorker -ErrorAction SilentlyContinue){throw 'Close game/editor before native validation.'}
if(!$OutputDirectory){$OutputDirectory=Join-Path $taskRoot ('Saved/FidelityValidation-'+$Mode+'-'+(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH-mm-ssZ'))}
$taskOutput=[IO.Path]::GetFullPath($OutputDirectory)
if((Test-Path -LiteralPath $taskOutput) -and @(Get-ChildItem -LiteralPath $taskOutput -Force).Count){throw 'Preserve existing evidence; choose a new output directory.'}
New-Item -ItemType Directory -Path $taskOutput -Force | Out-Null
$taskReport=Join-Path $taskOutput 'result.json';$taskCaptures=Join-Path $taskOutput 'Screenshots'
New-Item -ItemType Directory -Path $taskCaptures -Force | Out-Null
if(!$PackageDirectory){$PackageDirectory=Join-Path $taskRoot 'Build/Windows'}
$taskPackage=(Resolve-Path -LiteralPath $PackageDirectory).ProviderPath
$taskExe=Join-Path $taskPackage 'TerraDrive/Binaries/Win64/TerraDrive.exe'
$taskFlags=@{SixWheel='-TerraSixWheelOnly';Art='-TerraModelHeroOnly';UrusArt='-TerraHeroOnly';Quarry='-TerraTrailOnly';Interface='-TerraInterfaceOnly';Mechanical='-TerraMechanicalOnly';ElectricPressure='-TerraElectricPressureOnly';Rollover='-TerraRolloverOnly';Ruts='-TerraRutOnly';Garden='-TerraGardenOnly';Transitions='-TerraTransitionsOnly';Detail='-TerraTerrainDetailOnly';Movement='-TerraMomentumOnly'}
$taskFlags.RutTransitions='-TerraRutTransitionOnly'
$taskFlags.Perimeter='-TerraPerimeterOnly'
$taskFlags.Challenges='-TerraChallengesOnly'
$taskFlags.RockCrawl='-TerraRockCrawlOnly'
$taskFlags.Carcass='-TerraCarcassOnly'
$taskFlags.GraniteFit='-TerraGraniteFitOnly'
$taskFlags.Coachwork='-TerraCoachworkOnly'
$taskFlags.Winch='-TerraWinchOnly'
$taskFlags.RainGlass='-TerraRainGlassOnly'
$taskFlags.Cockpit='-TerraCockpitOnly'
$taskFlags.Orbit='-TerraOrbitOnly'
$taskFlags.Expanded='-TerraExpandedOnly'
$taskFlags.Recovery='-TerraRecoveryOnly'
$taskFlags.GraveRecovery='-TerraGraveRecoveryOnly'
$taskFlags.RolloverPerformance='-TerraRolloverPerformanceOnly'
$taskQuality=if($Mode -in @('Winch','Art','Coachwork','Cockpit','RainGlass','Orbit','UrusArt','Quarry','Garden','Ruts','Transitions','Detail','RutTransitions','Carcass','Expanded')){2}else{0}
if($Mode -eq 'RolloverPerformance' -and $CaptureWidth -ne 1600){throw 'Keep the performance comparison at 1600x900.'}
if($CapturePace -and ($Mode -eq 'RolloverPerformance' -or $taskHeadless)){throw 'CapturePace only applies to fixed-clock screenshots.'}
$taskHeight=[int]($CaptureWidth*9/16)
$taskArguments=@('-unattended','-windowed','-ForceRes','-RenderOffscreen',('-ResX='+$CaptureWidth),('-ResY='+$taskHeight),'-NoSound','-NoTrace','-NoTraceServer','-TerraValidate','-TerraCapture','-TerraTestFPS=20',('-TerraGraphicsMode='+$taskQuality),$taskFlags[$Mode],
 ('-TerraReport="'+$taskReport+'"'),('-TerraCaptureDir="'+$taskCaptures+'"'),('-TerraGarage="'+(Join-Path $taskOutput 'garage.json')+'"'),('-TerraGraphics="'+(Join-Path $taskOutput 'graphics.json')+'"'),('-TerraControls="'+(Join-Path $taskOutput 'controls.json')+'"'),('-UserDir="'+(Join-Path $taskOutput 'User')+'"'),('-abslog="'+(Join-Path $taskOutput 'game.log')+'"'),
 '-ini:Engine:[/Script/Engine.Engine]:bUseFixedFrameRate=True','-ini:Engine:[/Script/Engine.Engine]:FixedFrameRate=20.0')
if($Mode -eq 'RolloverPerformance'){$taskArguments=@($taskArguments|Where-Object {$_ -notlike '-ini:Engine:*'});$taskArguments+=('-TerraPerfVehicle='+$PerformanceVehicle)}
if($taskHeadless){$taskArguments=@($taskArguments|Where-Object {$_ -ne '-TerraCapture'});$taskArguments+=@('-nullrhi','-deterministic','-fps=20')}
if($Mode -eq 'GraniteFit'){
  if(!$GraniteBodyWitnesses){$GraniteBodyWitnesses=Join-Path $taskRoot 'Saved/granite-body-witnesses.json'}
  if($taskHeadless -and !(Test-Path -LiteralPath $GraniteBodyWitnesses -PathType Leaf)){
    & node (Join-Path $PSScriptRoot 'bake-granite-body-witnesses.mjs') $GraniteBodyWitnesses
    if($LASTEXITCODE){throw 'Granite body witness bake failed'}
  }
  if(Test-Path -LiteralPath $GraniteBodyWitnesses -PathType Leaf){
    $taskArguments+=('-TerraGraniteBodyWitnesses="'+(Resolve-Path -LiteralPath $GraniteBodyWitnesses).ProviderPath+'"')
  }
}
if($CapturePace){$taskArguments+=('-TerraCapturePace='+$CapturePace)}
if($GranitePSI){$taskArguments+=('-TerraGranitePressure='+$GranitePSI)}
if($GraniteLedgeLocks){$taskArguments+='-TerraGraniteLedgeLocks'}
if($Mode -eq 'Ruts'){$taskArguments+='-TerraPrintProbe'}
if($GraniteRigidTires){$taskArguments+='-TerraRigidTireControl'}
if($GraniteVehicle -ge 0){$taskArguments+=('-TerraGraniteFitVehicle='+$GraniteVehicle)}
if($GraniteStage -ge 0){$taskArguments+=('-TerraGraniteFitStage='+$GraniteStage)}
if($SavedBuild){$taskArguments+=('-TerraPerfBuild="'+(Resolve-Path -LiteralPath $SavedBuild).ProviderPath+'"')}
if($QuarrySurvey){$taskArguments+='-TerraQuarrySurvey'}
if($ArtVehicle -ge 0){$taskArguments+=('-TerraModelHeroVehicle='+$ArtVehicle)}
if($Mode -in @('Rollover','RolloverPerformance')){$taskArguments+=('-TerraRolloverTireSize='+$TireSizeStage)}
if($LegacyRolledTires){$taskArguments+='-TerraLegacyRolledTires'}
if($ContactDiagnostics){$taskArguments+=@('-TerraRolledTireDiagnostics','-TerraUprightSupportDiagnostics')}
if($Mode -eq 'Rollover'){$taskArguments+='-TerraExpectCoachworkCollision'}
if($RolloverQuickVehicle -ge 0){$taskArguments+=@('-TerraRolloverQuick',('-TerraRolloverQuickVehicle='+$RolloverQuickVehicle))}
if($RolloverInPlace){$taskArguments+='-TerraRolloverInPlace'}
$taskExecutableHash=(Get-FileHash -LiteralPath $taskExe -Algorithm SHA256).Hash.ToLowerInvariant()
$taskContent=@(Get-StagedPackageContent -PackageDirectory $taskPackage)
$taskStart=Get-Date
$taskReceipt=[ordered]@{mode=$Mode;started=$taskStart.ToUniversalTime().ToString('o');
 packageDirectory=$taskPackage;executableSha256=$taskExecutableHash;stagedContent=$taskContent;
 capturePace=$CapturePace;arguments=$taskArguments;simulationClock=$(if($Mode -eq 'RolloverPerformance'){'real elapsed time; 20 FPS render cap; normal physics'}elseif($taskHeadless){'unpaced fixed20Hz NullRHI functional verification'}else{'paced fixed20Hz functional verification'});pass=$false}
$taskInfo=[Diagnostics.ProcessStartInfo]::new();$taskInfo.FileName=$taskExe;$taskInfo.Arguments=$taskArguments -join ' ';$taskInfo.UseShellExecute=$false;$taskInfo.CreateNoWindow=$true;$taskInfo.WindowStyle=[Diagnostics.ProcessWindowStyle]::Hidden
$taskGame=[Diagnostics.Process]::new();$taskGame.StartInfo=$taskInfo
$taskStarted=$false
$taskSamples=[Collections.Generic.List[object]]::new();$taskGPU=Get-Command nvidia-smi -ErrorAction Stop;$taskProblem=$null
try{
 if(!$taskGame.Start()){throw 'Game did not start'}
 $taskStarted=$true
 while(!$taskGame.WaitForExit(1500)){
  if(((Get-Date)-$taskStart).TotalSeconds -gt $TimeoutSeconds){throw 'Native test timed out'}
  $taskLine=& $taskGPU.Source --query-gpu=temperature.gpu,utilization.gpu,power.draw,memory.used --format=csv,noheader,nounits
  $taskParts=@(($taskLine|Select-Object -First 1)-split ',\s*')
  if($LASTEXITCODE -ne 0 -or $taskParts.Count -ne 4){throw 'GPU telemetry unavailable'}
  $taskSample=[pscustomobject]@{elapsedSeconds=((Get-Date)-$taskStart).TotalSeconds;temperatureC=[double]$taskParts[0];utilizationPercent=[double]$taskParts[1];powerW=[double]$taskParts[2];memoryMiB=[double]$taskParts[3]};$taskSamples.Add($taskSample)
  if($taskSample.temperatureC -ge 77){throw 'GPU reached the77C cutoff'}
 }
 $taskReceipt.exitCode=$taskGame.ExitCode
 $taskLog=Join-Path $taskOutput 'game.log'
 if(!(Test-Path -LiteralPath $taskLog) -or (Get-Item -LiteralPath $taskLog).LastWriteTime -lt $taskStart){throw 'No fresh native runtime log'}
 # An exit-zero fixture can still contain an ensure or a failed material.
 # Preserve the actual lines in the receipt instead of accepting silent fallback.
 $taskRuntimePattern='Fatal error|Assertion failed|Ensure condition failed|Handled ensure|Log[A-Za-z0-9_]+:\s*(?:Fatal|Error):|does(?:n.t| not) have a valid ShaderMap|missing usage flag|Failed to compile Material|Failed to find shader|(?:Missing|Invalid|Null) (?:cached )?ShaderMap|Default Material will be used|GPU Crashed|DXGI_ERROR_DEVICE_(?:REMOVED|HUNG|RESET)'
 $taskRuntimeErrors=@(Select-String -LiteralPath $taskLog -Pattern $taskRuntimePattern)
 $taskReceipt.runtimeErrorCount=$taskRuntimeErrors.Count
 if($CapturePace -and !(Select-String -LiteralPath $taskLog -Pattern "TERRA_CAPTURE_PACE ceiling=$CapturePace fixedHz=20\.00" -Quiet)){
   throw 'The game did not acknowledge the capture pace and fixed clock.'
 }
 $taskReceipt.runtimeErrors=@($taskRuntimeErrors|Select-Object -First 40|ForEach-Object {[pscustomobject]@{line=$_.LineNumber;message=$_.Line}})
 if($taskRuntimeErrors.Count){throw 'Native runtime logged an error, ensure, shader/material failure or GPU fault; inspect receipt and game.log'}
 if(!(Test-Path -LiteralPath $taskReport) -or (Get-Item -LiteralPath $taskReport).LastWriteTime -lt $taskStart){throw 'No fresh native result'}
 $taskResult=Get-Content -LiteralPath $taskReport -Raw|ConvertFrom-Json;$taskFailed=@($taskResult.tests|Where-Object {!$_.pass})
 $taskReceipt.checks=@($taskResult.tests).Count;$taskReceipt.failed=$taskFailed
 $taskExpected=@{SixWheel=35;Garden=10;Art=132;Coachwork=152;Cockpit=250;RainGlass=102;Winch=288;Orbit=732;UrusArt=7;Quarry=16;ElectricPressure=288;Rollover=685;Ruts=117;Transitions=53;Detail=15;Movement=145;RutTransitions=64;Perimeter=5;Challenges=27;RockCrawl=22;Carcass=33;Expanded=380;Recovery=48;GraveRecovery=34;RolloverPerformance=59}[$Mode]
 if($Mode -eq 'Interface'){$taskExpected=& (Join-Path $PSScriptRoot 'interface-coverage.ps1') -Cases $taskResult.tests}
 if($Mode -eq 'Mechanical'){$taskExpected=& (Join-Path $PSScriptRoot 'mechanical-coverage.ps1') -OutputDirectory $taskOutput -StartTime $taskStart}
 if($GraniteLedgeLocks){$taskExpected=4}
 elseif($Mode -eq 'GraniteFit'){
  $fitCount=[int]$taskResult.tests[0].value
  $fitLogs=@(Select-String -LiteralPath $taskLog -Pattern 'TERRA_GRANITE_FIT vehicle=')
  if($fitCount -lt 1 -or $fitLogs.Count -ne $fitCount -or ($GraniteVehicle -lt 0 -and $fitCount -ne 40)){throw 'Granite test did not complete its tire catalog'}
  $taskExpected=1+5*$fitCount
 }
 if($Mode -eq 'Ruts'){$taskExpected=119}
 if($Mode -eq 'Detail'){$taskExpected=19}
 if($SavedBuild){$taskExpected+=9} # One saved-profile check per real-time pose.
 if($QuarrySurvey){$taskExpected+=9}
 if($Mode -eq 'Transitions'){$taskExpected+=156}
 if($ArtVehicle -ge 0){$taskExpected=11}
 if($Mode -eq 'Detail'){$taskExpected+=44}
 if($Mode -eq 'Rollover'){
  $taskQuick=$RolloverQuickVehicle -ge 0
  $taskExpected=if($RolloverInPlace){100}elseif($taskQuick){91}else{685}
  $taskPlanPath=Join-Path $taskOutput 'rollover-fixtures.json'
  if(!(Test-Path -LiteralPath $taskPlanPath) -or (Get-Item -LiteralPath $taskPlanPath).LastWriteTime -lt $taskStart){throw 'No fresh rollover fixture plan'}
  $taskPlan=Get-Content -LiteralPath $taskPlanPath -Raw|ConvertFrom-Json
  $taskRolloverCases=@($taskPlan.cases)
  $taskRequired=[Collections.Generic.HashSet[string]]::new()
  $taskVehicles=if($taskQuick){@($RolloverQuickVehicle)}else{@(0..11)}
  foreach($taskVehicle in $taskVehicles){foreach($taskZone in @(1,0)){foreach($taskRoll in @(-90,90,180)){[void]$taskRequired.Add(('{0}:{1}:{2}' -f $taskVehicle,$taskZone,$taskRoll))}}}
  $taskExtraVehicle=if($taskQuick){$RolloverQuickVehicle}else{3}
  foreach($taskRoll in @(-55,55,-110,110)){[void]$taskRequired.Add(('{0}:0:{1}' -f $taskExtraVehicle,$taskRoll))}
  $taskActual=[Collections.Generic.HashSet[string]]::new()
  foreach($taskCase in $taskRolloverCases){[void]$taskActual.Add(('{0}:{1}:{2}' -f $taskCase.vehicle,$taskCase.zone,$taskCase.roll))}
  $taskPlanValid=$taskPlan.version -eq 1 -and $taskPlan.vehicleCount -eq 12 -and $taskPlan.quick -eq $taskQuick -and $taskPlan.coachworkCollisionRequired -eq $true -and $taskPlan.performanceMeasured -eq $false -and $taskPlan.checksPerPose -eq 9 -and $taskPlan.tireSizeStage -eq $TireSizeStage -and $taskPlan.expectedChecks -eq $taskExpected
  if($taskQuick){$taskPlanValid=$taskPlanValid -and $taskPlan.quickVehicle -eq $RolloverQuickVehicle}
  $taskPlanValid=$taskPlanValid -and (($taskPlan.inPlaceRecovery -eq $true) -eq $RolloverInPlace.IsPresent)
  if(!$taskPlanValid -or $taskRolloverCases.Count -ne $taskRequired.Count -or !$taskActual.SetEquals($taskRequired)){throw 'Rollover fixture coverage does not match the complete requested pose matrix'}
 }
 if($Mode -eq 'Ruts'){$taskExpected+=89} # 13 x 6 stamps, nine track fits, two actual passes
 if($taskGame.ExitCode -ne 0 -or $taskResult.engine -ne '5.8.3' -or $taskFailed.Count -or $taskReceipt.checks -lt 1 -or ($taskExpected -and $taskReceipt.checks -ne $taskExpected)){throw 'Native acceptance failed; inspect preserved report'}
 $taskExpectedCaptures=@()
 if($Mode -eq 'Ruts'){foreach($slot in 0..12){$taskExpectedCaptures+=('imprint-{0:00}.png' -f $slot)}}
 if($Mode -eq 'Rollover'){
  foreach($taskCase in $taskRolloverCases){
    $taskSign=if($taskCase.roll -lt 0){'m'}else{'p'}
    $taskRoll=[Math]::Abs([int]$taskCase.roll)
    $taskExpectedCaptures+=('native-rollover-v{0}-z{1}-{2}{3}.png' -f $taskCase.vehicle,$taskCase.zone,$taskSign,$taskRoll)
    if($RolloverInPlace -and $taskCase.zone -eq 0 -and $taskCase.roll -in @(-90,90,180)){
      $taskExpectedCaptures+=('native-rollover-v{0}-pine-recovered-{1}{2}.png' -f $taskCase.vehicle,$taskSign,$taskRoll)
    }
  }
 }
 if($Mode -eq 'SixWheel'){$taskExpectedCaptures=@('sixwheel-locked-motion.png','g63-squared-garage.png','sixwheel-mud-ruts.png','sixwheel-ev-drive-1.png','sixwheel-ev-drive-2.png','sixwheel-ev-drive-3.png')}
 if($Mode -eq 'Garden'){$taskExpectedCaptures=@('garden-main-outcrop.png','garden-detached-blocks.png','garden-ledge-silhouette.png','garden-stone-close.png','garden-articulation-line.png')}
 if($Mode -eq 'Challenges'){$taskExpectedCaptures+=@('terrain-challenges-menu.png');foreach($course in 0..2){foreach($view in @('obstacle','finish')){$taskExpectedCaptures+=('terrain-challenge-'+$course+'-'+$view+'.png')}}}
 if($GraniteLedgeLocks){
  $taskLedgeVehicle=if($GraniteVehicle -eq 4){'hummer'}else{'wrangler'}
  $taskExpectedCaptures=@("granite-fit-$taskLedgeVehicle-50-ledge-left.png","granite-fit-$taskLedgeVehicle-50-ledge-right.png")
 }
 elseif($GraniteRender){
  if($GraniteVehicle -lt 0){$taskExpectedCaptures=@('granite-fit-largest-wrangler-on-ledge.png')}
  else{
   foreach($fitLog in $fitLogs){
    $fit=[regex]::Match($fitLog.Line,'TERRA_GRANITE_FIT vehicle=(\d+) stage=(\d+) ')
    if(!$fit.Success -or [int]$fit.Groups[1].Value -ne $GraniteVehicle -or ($GraniteStage -ge 0 -and [int]$fit.Groups[2].Value -ne $GraniteStage)){
     throw 'Rendered Granite fit does not match the selected vehicle and tire stage.'
    }
    $taskExpectedCaptures+=("granite-fit-v$($fit.Groups[1].Value)-stage$($fit.Groups[2].Value)-on-ledge.png")
   }
  }
 }
 if($Mode -eq 'Carcass'){$taskExpectedCaptures=@('native-carcass-low.png','native-carcass-road.png','native-carcass-high.png','native-underbody-g580.png','native-underbody-g63-sixwheel.png','native-underbody-wrangler-stock.png','native-underbody-wrangler-quad-portal.png','native-underbody-wrangler-single.png','native-underbody-urus.png','native-underbody-urus-quad.png','native-underbody-grave-v8.png','native-underbody-grave-quad.png')}
 if($Mode -eq 'RockCrawl'){$taskExpectedCaptures=@('rock-crawl-menu.png','rock-crawl-high-open.png','rock-crawl-low-open.png','rock-crawl-low-locked.png','rock-crawl-low-open-bench.png','rock-crawl-finish.png')}
 if($Mode -eq 'Detail'){
  $taskExpectedCaptures+=@('pasture-before.png','pasture-contact.png','pasture-track.png','mountain-approach.png','pasture-return.png',
    'road-transfer.png','straight-sun.png','straight-overcast.png','straight-driver.png','pine-sign.png',
    'copper-approach.png','copper-crest.png','copper-descent.png','copper-ruts.png')
 }
 if($Mode -eq 'Perimeter'){
  $taskExpectedCaptures=@('perimeter-finish.png')
  foreach($taskSector in 0..10){$taskExpectedCaptures+=('perimeter-sector-{0:00}.png' -f $taskSector)}
 }
 if($Mode -in @('UrusArt','Quarry')){foreach($taskView in 0..5){$taskExpectedCaptures+=('native-urus-hero-'+$taskView+'.png')}}
 if($Mode -eq 'Quarry'){$taskExpectedCaptures+=@('native-urus-quarry-driving.png','native-slate-rim-trail.png')}
 if($QuarrySurvey){
  $taskExpectedCaptures+='native-urus-hero-6.png'
  foreach($taskSector in 1..6){$taskExpectedCaptures+=('native-slate-rim-sector-{0:00}.png' -f $taskSector)}
 }
 if($Mode -eq 'Winch'){
  foreach($taskVehicle in 0..11){
   foreach($taskView in 0..2){
    $taskExpectedCaptures+=("recovery-line-$taskVehicle-$taskView.png")
   }
  }
 }
 if($Mode -eq 'RainGlass'){
  foreach($taskVehicle in 0..11){
   foreach($taskView in @('dry','beads','across','top','outside','parked')){
    $taskExpectedCaptures+=("glass-$taskVehicle-$taskView.png")
   }
  }
  foreach($taskVehicle in 0,1,7,8,11){
   foreach($taskView in @('rear-across','rear-top','rear-parked')){
    $taskExpectedCaptures+=("glass-$taskVehicle-$taskView.png")
   }
  }
  $taskExpectedCaptures+=@('glass-0-fracture.png','glass-0-repaired.png')
 }
 if($Mode -eq 'Cockpit'){
  foreach($taskVehicle in 0..11){
   $taskViews=@('still','controls','moving','right','left','trim')
   if($taskVehicle -eq 9){$taskViews+=@('air-stock','air-low')}
   if($taskVehicle -ne 10){$taskViews+=@('left-glass','right-glass')}
   if($taskVehicle -notin @(6,10)){$taskViews+='rear-glass'}
   foreach($taskView in $taskViews){
    $taskExpectedCaptures+=("driving-$taskVehicle-$taskView.png")
   }
  }
 }
 if($Mode -eq 'Orbit'){
  foreach($taskVehicle in 0..11){
   foreach($taskView in 0..59){$taskExpectedCaptures+=('orbit-{0}-{1:00}.png' -f $taskVehicle,$taskView)}
  }
 }
 if($Mode -eq 'Coachwork'){
  $taskExpectedCaptures+=@('coachwork-9-front-spring.png','coachwork-9-air-stores.png')
  foreach($taskVehicle in 0..11){
   foreach($taskView in @('front-hub','rear-hub','approach','departure','cabin','driver','soil','underbody')){
    $taskExpectedCaptures+=("coachwork-$taskVehicle-$taskView.png")
   }
  }
 }
 if($Mode -eq 'Art'){$taskArtVehicles=if($ArtVehicle -ge 0){@($ArtVehicle)}else{@(0..11)};foreach($taskVehicle in $taskArtVehicles){foreach($taskView in 0..9){$taskExpectedCaptures+=('native-vehicle-'+$taskVehicle+'-hero-'+$taskView+'.png')}}}
 if($Mode -eq 'Expanded'){$taskExpectedCaptures+=@('expanded-rack-front.png','expanded-rack-crab.png','expanded-rack-switch.png','expanded-rack-return.png','native-granite-entry-oblique.png','native-granite-entry-close.png','expanded-tire-garage-2.png','expanded-tire-garage-10.png','expanded-tire-garage-11.png');foreach($taskVehicle in 0..11){$taskExpectedCaptures+=('expanded-largest-tires-'+$taskVehicle+'.png');$taskExpectedCaptures+=('expanded-recovered-'+$taskVehicle+'.png')}}
 if($Mode -eq 'RolloverPerformance'){foreach($taskZone in @(0,2,6)){foreach($taskRoll in @(0,90,180)){$taskExpectedCaptures+=('roll-perf-v'+$PerformanceVehicle+'-z'+$taskZone+'-r'+$taskRoll+'.png')}}}
 if($Mode -eq 'Recovery'){foreach($taskCase in 0..3){foreach($taskPose in @('before','after')){$taskExpectedCaptures+=('native-recovery-'+$taskCase+'-'+$taskPose+'.png')}}}
 if($Mode -eq 'Ruts'){
  $taskExpectedCaptures+=@('native-rut-driven-mud-tread.png','native-rut-driven-snow-tread.png')
  foreach($taskSurface in @('firm-dirt','mud','snow','wet-grass','sand','loose-dirt','driven-mud','driven-snow')){foreach($taskView in @('oblique','profile')){$taskExpectedCaptures+=('native-rut-'+$taskSurface+'-'+$taskView+'.png')}}
 }
 if($Mode -eq 'Transitions'){
  foreach($car in 0..13){
   foreach($view in 'still','wake'){$taskExpectedCaptures+=('ford-{0:00}-{1}.png' -f $car,$view)}
  }
  $taskExpectedCaptures+=@('ford-entry.png','ford-crossing.png','ford-exit.png')
  foreach($run in 0..11){$taskExpectedCaptures+=('rain-stop-{0:00}.png' -f $run)}
  foreach($taskPair in @('dirt-asphalt','dirt-mud','dirt-wetland','dirt-rock','dirt-sand','dirt-snow','mud-rock')){foreach($taskView in 0..1){$taskExpectedCaptures+=('native-transition-'+$taskPair+'-view-'+$taskView+'.png')}}
 }
 if($Mode -eq 'RutTransitions'){
  foreach($taskPair in @('dirt-asphalt','dirt-mud','dirt-wetland','dirt-rock','dirt-sand','dirt-snow','mud-rock')){foreach($taskView in @('oblique','profile')){$taskExpectedCaptures+=('native-rut-transition-'+$taskPair+'-'+$taskView+'.png')}}
 }
 if($Mode -eq 'Detail'){foreach($taskView in @('snow-drifts-wide','snow-scan-close','snow-slush-edge','snowbanks','meadow-wide','meadow-close','tarmac-dry','tarmac-rain')){$taskExpectedCaptures+=('native-detail-'+$taskView+'.png')}}
 if($Mode -eq 'Movement'){
  $taskPlan=Get-Content -LiteralPath (Join-Path $taskOutput 'momentum-fixtures.json') -Raw|ConvertFrom-Json
  $taskVehicles=@($taskPlan.riseVehicles|Sort-Object -Unique)
  if($taskPlan.vehicleCount -ne 12 -or $taskVehicles.Count -ne 12 -or $taskPlan.boundaryTrialCount -ne 7 -or @($taskPlan.boundaries).Count -ne 7 -or $taskPlan.expectedChecks -ne 145){throw 'Movement fixture coverage is incomplete.'}
  foreach($taskVehicle in 0..11){if($taskVehicle -notin $taskVehicles){throw 'Movement fixture omitted a vehicle.'}}
 }
 if($Mode -eq 'GraveRecovery'){foreach($taskCase in 0..2){foreach($taskPose in @('before','after')){$taskExpectedCaptures+=('grave-recovery-'+$taskCase+'-'+$taskPose+'.png')}}}
 foreach($taskName in $taskExpectedCaptures){
  $taskImage=Join-Path $taskCaptures $taskName
  if(!(Test-Path -LiteralPath $taskImage)){throw ('Missing native capture '+$taskName)}
  $taskBytes=[IO.File]::ReadAllBytes($taskImage)
  if($taskBytes.Length -lt 24 -or [BitConverter]::ToString($taskBytes[0..7]) -ne '89-50-4E-47-0D-0A-1A-0A'){throw ('Invalid PNG capture '+$taskName)}
 }
 $taskReceipt.captures=@(Get-ChildItem -LiteralPath $taskCaptures -Filter '*.png').Count
 if(!$taskHeadless -and $taskReceipt.captures -lt 1){throw 'Native run produced no screenshot evidence'}
 $taskReceipt.pass=$true
}catch{$taskProblem=$_;$taskReceipt.problem=$_.Exception.Message;if($taskStarted -and !$taskGame.HasExited){$taskGame.Kill();$taskGame.WaitForExit()}}
finally{
 $taskReceipt.elapsedSeconds=((Get-Date)-$taskStart).TotalSeconds;$taskReceipt.peakTemperatureC=($taskSamples|Measure-Object temperatureC -Maximum).Maximum
 $taskSamples|ConvertTo-Json -Depth 4|Set-Content -LiteralPath (Join-Path $taskOutput 'gpu.json') -Encoding utf8
 $taskReceipt|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $taskOutput 'receipt.json') -Encoding utf8
}
Write-Output ($Mode+': '+$taskReceipt.checks+' checks; pass='+$taskReceipt.pass+'; peak GPU '+$taskReceipt.peakTemperatureC+' C; '+$taskOutput)
if($taskProblem){throw $taskProblem}
