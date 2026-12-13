param([Parameter(Mandatory)][string]$Report)
$ErrorActionPreference='Stop'
$rows=@((Get-Content -LiteralPath $Report -Raw | ConvertFrom-Json).tests)
$coverage=Join-Path $PSScriptRoot 'interface-coverage.ps1'
if((& $coverage -Cases $rows) -ne 170){throw 'Unexpected interface check count.'}

function Assert-InterfaceRejected([object[]]$Cases){
    try { & $coverage -Cases $Cases | Out-Null }
    catch { return }
    throw 'Incomplete interface coverage was accepted.'
}
Assert-InterfaceRejected $rows[0..165]
$roundTrip='rear switch bindings round trip alongside custom driving controls'
$missing=@($rows | Where-Object {$_.case -cne $roundTrip})
Assert-InterfaceRejected ($missing + $rows[0])
Write-Output 'Accepted 170 interface checks. Rejected a short run and a missing binding check at full count.'
