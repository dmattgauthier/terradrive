# Exercise coverage against an actual report, then introduce defects while
# keeping the total unchanged. The supplied report is never written back.
param([Parameter(Mandatory)][string]$Report)
$ErrorActionPreference='Stop'
$rows=@((Get-Content -LiteralPath $Report -Raw|ConvertFrom-Json).tests)
function Measure-DamageCases([object[]]$Cases){
    & (Join-Path $PSScriptRoot 'damage-coverage.ps1') -Cases $Cases -VehicleCount 12
}
$good=Measure-DamageCases $rows
if(!$good.valid -or $good.expected -ne 294 -or $good.names.Count -ne 57 -or
   $good.names -cnotcontains 'native-damage-v11-roof-rolled.png'){throw 'Full roster failed'}
$copy=@($rows|ForEach-Object {[pscustomobject]@{case=$_.case}})
$one=$copy|Where-Object {$_.case -clike 'damage vehicle 11 *'}|Select-Object -First 1
$original=$one.case
$one.case='damage vehicle 0 extra case'
if((Measure-DamageCases $copy).valid){throw 'Missing vehicle coverage went undetected'}
$one.case=($rows|Where-Object {$_.case -clike 'damage vehicle 11 *' -and $_.case -ne $original}|Select-Object -First 1).case
if((Measure-DamageCases $copy).valid){throw 'Duplicate case went undetected'}
$one.case=$original
$edge=$copy|Where-Object {$_.case -clike 'damage enabled transition mud-rock *'}|Select-Object -First 1
$edge.case='damage enabled transition dirt-mud extra case'
if((Measure-DamageCases $copy).valid){throw 'Missing boundary went undetected'}
Write-Output 'Full twelve-vehicle coverage passed. Reassigned car, duplicate and reassigned boundary cases all rejected.'
