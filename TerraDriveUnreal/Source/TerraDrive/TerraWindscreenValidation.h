#pragma once
#include "CoreMinimal.h"
class ATerraVehicle;
namespace TerraWindscreenValidation {
bool Tick(ATerraVehicle* V,float Dt,TFunctionRef<void(const FString&,bool,float)> Check,TFunctionRef<void(const TCHAR*)> Capture);
}
