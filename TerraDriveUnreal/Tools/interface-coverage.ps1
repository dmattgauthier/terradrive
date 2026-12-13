# Both Interface verifiers run the same native fixture.
param([Parameter(Mandatory)][AllowEmptyCollection()][object[]]$Cases)
$ErrorActionPreference='Stop'
$bindings=@(
    'new controls retain the 33 original version one entries'
    'an existing garage shortcut takes priority over the new steering key'
    'rear switch bindings round trip alongside custom driving controls'
    'duplicate rear switch key rejects the entire update'
)
$expected=166+$bindings.Count
if($Cases.Count -ne $expected){throw "Expected $expected interface checks, received $($Cases.Count)."}
foreach($name in $bindings){
    if(@($Cases | Where-Object {$_.case -ceq $name}).Count -ne 1){
        throw "Missing or repeated interface check '$name'."
    }
}
return $expected
