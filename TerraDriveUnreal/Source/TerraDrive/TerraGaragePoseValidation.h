#pragma once
#include "TerraVehicle.h"
#include "TerraTireCarcass.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"

namespace TerraGaragePoseValidation {
struct FPose {
  double BodyErrorCM=0,MaxTreadErrorCM=0;
  bool Carcasses=true;
};

// The garage floor is a preview plane. Compare the rendered tire primitive
// data and hub transforms with a separate static-load calculation. Nominal
// ride height alone omits tire compliance, especially with heavy portals.
inline FPose Inspect(const ATerraVehicle& V,double FloorCM){
  FPose Result;
  const auto Spec=V.Terrain->Data->GetArrayField(TEXT("vehicles"))[V.VehicleIndex]->AsObject();
  const FString Label=Spec->GetStringField(TEXT("tireSize"));
  const int RimAt=Label.Find(TEXT("R"),ESearchCase::IgnoreCase,ESearchDir::FromEnd);
  const float Bead=V.SpecValue(TEXT("rimDiameterInches"),RimAt>=0?FCString::Atof(*Label.Mid(RimAt+1)):0.f)*.0127f*.97f;
  const float Radius=V.TireDiameter()*.0127f;
  const bool Flexible=!V.Tracks&&!FParse::Param(FCommandLine::Get(),TEXT("TerraRigidTireControl"));
  double Sum=0;
  for(int I=0;I<V.WheelCount();++I){
    const auto& Tire=V.Wheels[I];
    const auto& Data=Tire->GetCustomPrimitiveData().Data;
    const float LoadN=V.Mass*9.81f*V.AxleLoadFraction(I/2)/2;
    const float Front=V.SpecValue(TEXT("tireWidth"));
    const float Width=(I>=2?V.SpecValue(TEXT("rearTireWidth"),Front):Front)*V.Tuning.TireWidth;
    const auto Model=TerraSim::MakeTireCarcass(V.WheelPressure(I),Radius,Bead,Width);
    const float DropCM=Flexible?100*Model.Deflection(LoadN):0;
    const double Offset=Tire->GetComponentLocation().Z-FloorCM;
    Result.MaxTreadErrorCM=FMath::Max(Result.MaxTreadErrorCM,FMath::Abs(Offset-(Radius*100-DropCM)));
    if(Flexible){
      Result.Carcasses&=Bead>0&&Radius>Bead&&Width>0&&DropCM>0&&Data.IsValidIndex(11)&&
        FMath::Abs(Data[3]-Offset)<.05&&FMath::Abs(Data[8]-Bead*100)<.01f&&
        FMath::Abs(Data[9]-Radius*100)<.01f&&FMath::Abs(Data[11]-DropCM)<.01f;
    }
    Sum+=DropCM;
  }
  Result.BodyErrorCM=V.GetActorLocation().Z-FloorCM-(V.ExpectedRideHeight()*100-Sum/V.WheelCount());
  return Result;
}
}
