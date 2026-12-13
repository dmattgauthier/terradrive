# The collision roster and the game use the same zero-based vehicle indices.
# Keep the expected matrix independent of what the executable reports.
param(
    [Parameter(Mandatory)][AllowEmptyCollection()][object[]]$Cases,
    [Parameter(Mandatory)][ValidateRange(12,1024)][int]$VehicleCount,
    [switch]$FitSwapOnly
)
$ErrorActionPreference='Stop'
$names=[Collections.Generic.List[string]]::new()
$missing=[Collections.Generic.List[string]]::new()
$expected=5
if(!$FitSwapOnly){
    $boundaries=@('dirt-asphalt','dirt-mud','dirt-rock','dirt-sand','dirt-snow','dirt-wetland','mud-rock')
    # Each vehicle has 22 checks. Vehicle 8 alone exercises both garage states.
    $expected=22*$VehicleCount+2+4*$boundaries.Count
    for($i=0;$i -lt $VehicleCount;$i++){
        $rows=@($Cases|Where-Object {$_.case -clike "damage vehicle $i *"})
        $garage=@($rows|Where-Object {$_.case -clike "damage vehicle $i garage *"})
        $extra=if($i -eq 8){2}else{0}
        if($rows.Count -ne (22+$extra) -or $garage.Count -ne $extra){$missing.Add("vehicle $i")}
        foreach($pose in 'object','free-run','roof-rolled','roof'){
            $names.Add("native-damage-v$i-$pose.png")
        }
    }
    foreach($boundary in $boundaries){
        $rows=@($Cases|Where-Object {$_.case -clike "damage enabled transition $boundary *"})
        if($rows.Count -ne 4){$missing.Add($boundary)}
        $names.Add("native-damage-transition-$boundary.png")
    }
    $names.Add('native-damage-garage-enabled.png')
    $names.Add('native-damage-garage-free-run.png')
}
$unique=@($Cases|ForEach-Object {$_.case}|Sort-Object -Unique).Count
[pscustomobject]@{
    valid=($missing.Count -eq 0 -and $Cases.Count -eq $expected -and $unique -eq $expected)
    expected=$expected
    unique=$unique
    incomplete=$missing.ToArray()
    names=$names.ToArray()
}
