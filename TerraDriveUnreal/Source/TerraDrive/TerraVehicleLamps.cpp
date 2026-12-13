#include "TerraVehicle.h"
#include "Components/StaticMeshComponent.h"
#include "Components/SpotLightComponent.h"
#include "Components/BoxComponent.h"
#include "Engine/Scene.h"
#include "Materials/MaterialInstanceDynamic.h"

void ATerraVehicle::ConfigureLamps(){
  for(auto Light:DippedBeams)if(Light)Light->DestroyComponent();
  DippedBeams.Reset();DippedLamps.Reset();BeamIntensity=0;
  BeamTransmission[0]=BeamTransmission[1]=1;
  BrakeLamps.Empty();ReverseLamps.Empty();Body->EmptyOverrideMaterials();
  if(!Spec.IsValid())return;
  const TArray<TSharedPtr<FJsonValue>> *List=nullptr;
  if(!Spec->TryGetArrayField(TEXT("lamps"),List))return;
  for(const auto &Entry:*List){
    const auto Lamp=Entry->AsObject();
    const FString Name=Lamp->GetStringField(TEXT("material"));
    for(int Slot=0;Slot<Body->GetNumMaterials();++Slot){
      auto *Material=Body->GetMaterial(Slot);
      if(Material&&Material->GetName()==Name){
        auto *Dynamic=Body->CreateDynamicMaterialInstance(Slot);
        if(Lamp->GetStringField(TEXT("role"))==TEXT("brake"))BrakeLamps.Add(Dynamic);
        else ReverseLamps.Add(Dynamic);
      }
    }
  }
  ConfigureDipped();
  UpdateLamps();
}

void ATerraVehicle::ConfigureDipped(){
  const TSharedPtr<FJsonObject> *Model=nullptr,*Optics=nullptr;
  const TArray<TSharedPtr<FJsonValue>>* Sockets=nullptr;
  if(!Spec->TryGetObjectField(TEXT("nativeModel"),Model)||
     !(*Model)->TryGetObjectField(TEXT("roadLights"),Optics)||
     !(*Optics)->TryGetArrayField(TEXT("sockets"),Sockets)||Sockets->Num()!=2)return;
  const bool Left=(*Optics)->GetBoolField(TEXT("leftTraffic"));
  const TCHAR* Path=Left?TEXT("/Game/Materials/Native_DippedLeft"):TEXT("/Game/Materials/Native_DippedRight");
  auto* Mask=LoadObject<UMaterialInterface>(nullptr,Path);
  if(!ensureMsgf(Mask,TEXT("No beam pattern at %s"),Path))return;
  BeamIntensity=(*Optics)->GetNumberField(TEXT("intensity"));
  for(const auto& Value:*Sockets){
    const auto& Socket=Value->AsObject();
    const auto& Point=Socket->GetArrayField(TEXT("mount"));
    const FString Name=Socket->GetStringField(TEXT("slot"));
    for(int Slot=0;Slot<Body->GetNumMaterials();++Slot){
      auto* Mat=Body->GetMaterial(Slot);
      if(!Mat||Mat->GetName()!=Name)continue;
      auto* Emitter=Body->CreateDynamicMaterialInstance(Slot);
      if(!Emitter)break;
      auto* Light=NewObject<USpotLightComponent>(this);
      Light->SetupAttachment(Chassis);
      Light->SetMobility(EComponentMobility::Movable);
      Light->SetRelativeLocation(FVector(Point[0]->AsNumber(),Point[1]->AsNumber(),Point[2]->AsNumber()));
      // The material expresses the dip, including the kick toward the verge.
      // Giving the component another downward pitch would halve the reach.
      Light->SetInnerConeAngle(18.f);
      Light->SetOuterConeAngle(35.f);
      Light->SetAttenuationRadius(9300.f);
      Light->SetSourceRadius(2.2f);
      Light->SetSoftSourceRadius(4.f);
      Light->SetIntensityUnits(ELightUnits::Candelas);
      Light->SetIntensity(BeamIntensity);
      Light->SetUseTemperature(true);
      Light->SetTemperature((*Optics)->GetNumberField(TEXT("temperature")));
      Light->SetCastShadows(true);
      Light->SetLightFunctionMaterial(Mask);
      Light->SetLightFunctionFadeDistance(12500.f);
      Light->SetVisibility(false);
      Light->RegisterComponent();
      DippedLamps.Add(Emitter);
      DippedBeams.Add(Light);
      break;
    }
  }
}

void ATerraVehicle::SetDipped(int Index,float Gain){
  BeamTransmission[Index]=Gain;
  DippedLamps[Index]->SetScalarParameterValue(TEXT("TerraLamp"),DippedLevel*Gain);
  auto* Light=DippedBeams[Index].Get();
  Light->SetIntensity(BeamIntensity*Gain);
  Light->SetVisibility(DippedLevel>0.f);
}

void ATerraVehicle::UpdateLamps(){
  BrakeLampLevel=!Garage&&Brake>.05f?5.f:0.f;
  ReverseLampLevel=!Garage&&Direction<0?4.f:0.f;
  const bool WetRoad=!Garage&&Terrain&&Terrain->Rain&&DippedBeams.Num()==2;
  DippedLevel=WetRoad?10.f:0.f;
  TailLevel=WetRoad?.76f:0.f;
  for(int I=0;I<DippedLamps.Num();++I)SetDipped(I,DamageVisualCache.IsValid()?BeamTransmission[I]:1.f);
  for(auto Lamp:BrakeLamps){
    Lamp->SetScalarParameterValue(TEXT("TerraLamp"),BrakeLampLevel);
    Lamp->SetScalarParameterValue(TEXT("TerraTail"),TailLevel);
  }
  for(auto Lamp:ReverseLamps)Lamp->SetScalarParameterValue(TEXT("TerraLamp"),ReverseLampLevel);
  UpdateDamageVisuals();
}
