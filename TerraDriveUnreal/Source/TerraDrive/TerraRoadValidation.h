#pragma once
#include "CoreMinimal.h"
class ATerraVehicle;

namespace TerraRoadValidation {
void Prepare(ATerraVehicle& V,int Index);
bool AirTick(ATerraVehicle* Vehicle,float Dt,TFunctionRef<void(const FString&,bool,float)> Check);
bool LiftTick(ATerraVehicle* Vehicle,float Dt,TFunctionRef<void(const FString&,bool,float)> Check);
bool CoastTick(ATerraVehicle* Vehicle,float Dt,TFunctionRef<void(const FString&,bool,float)> Check);
bool CircleTick(ATerraVehicle* Vehicle,float Dt,TFunctionRef<void(const FString&,bool,float)> Check);
bool Tick(ATerraVehicle* Vehicle,float Dt,TFunctionRef<void(const FString&,bool,float)> Check,bool Strip,bool Rolling,bool Range);
}
