# Shared by all three native mechanical entry points.
param([Parameter(Mandatory)][string]$OutputDirectory,[Parameter(Mandatory)][datetime]$StartTime)
$ErrorActionPreference='Stop'
# Requiring a fresh plan prevents a partial run or an old packaged executable
# from satisfying a smaller historical count.
$taskPlanPath=Join-Path $OutputDirectory 'mechanical-fixtures.json'
if(!(Test-Path -LiteralPath $taskPlanPath) -or (Get-Item -LiteralPath $taskPlanPath).LastWriteTime -lt $StartTime){throw 'No fresh mechanical fixture plan'}
$taskPlan=Get-Content -LiteralPath $taskPlanPath -Raw | ConvertFrom-Json
# Pin the supported roster independently of the package's reported plan.
$taskVehicleCount=12
$taskPlanValid=$taskPlan.version -eq 1 -and $taskPlan.vehicleCount -eq $taskVehicleCount -and
 $taskPlan.partCount -eq 14 -and $taskPlan.portalStages -eq 4 -and $taskPlan.migrationChecks -eq 9 -and $taskPlan.persistenceChecks -eq 3 -and
 $taskPlan.capabilityChecksPerVehicle -eq 8 -and $taskPlan.growthChecksPerVehicle -eq 3 -and $taskPlan.spinChecksPerVehicle -eq 4 -and $taskPlan.hubFitChecks -eq 1 -and $taskPlan.bodyFitChecks -eq 68 -and
 $taskPlan.tandemMountChecks -eq 4 -and $taskPlan.stationaryChecksPerTrial -eq 10 -and @($taskPlan.trials).Count -eq $taskVehicleCount*$taskPlan.portalStages -and
 $taskPlan.trackTireChecksPerVehicle -eq 4 -and $taskPlan.trackCapableVehicles -eq ($taskVehicleCount-3)
$taskCoverage=[Collections.Generic.HashSet[string]]::new()
foreach($taskTrial in $taskPlan.trials){
 $taskPlanValid=$taskPlanValid -and $taskTrial.vehicle -ge 0 -and $taskTrial.vehicle -lt $taskVehicleCount -and $taskTrial.stage -ge 0 -and $taskTrial.stage -lt $taskPlan.portalStages
 [void]$taskCoverage.Add(('{0}:{1}' -f $taskTrial.vehicle,$taskTrial.stage))
}
$taskExpected=[int]$taskPlan.migrationChecks+[int]$taskPlan.persistenceChecks+[int]$taskPlan.hubFitChecks+[int]$taskPlan.bodyFitChecks+[int]$taskPlan.tandemMountChecks+
 $taskVehicleCount*([int]$taskPlan.capabilityChecksPerVehicle+[int]$taskPlan.growthChecksPerVehicle+[int]$taskPlan.spinChecksPerVehicle)+
 @($taskPlan.trials).Count*[int]$taskPlan.stationaryChecksPerTrial+[int]$taskPlan.trackCapableVehicles*[int]$taskPlan.trackTireChecksPerVehicle
if(!$taskPlanValid -or $taskCoverage.Count -ne $taskVehicleCount*$taskPlan.portalStages -or $taskPlan.expectedChecks -ne $taskExpected){throw 'Mechanical fixture plan does not cover the expected roster and portal-stage matrix'}
Write-Output $taskExpected
