#include "TerraVehicle.h"
#include "TerraUnits.h"
#include "Camera/CameraComponent.h"
#include "Components/BoxComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "StaticMeshResources.h"
#include "GameFramework/SpringArmComponent.h"
#include "Materials/MaterialInstanceDynamic.h"

void ATerraVehicle::ReadCockpit() {
  // A tire or body swap can replace every material slot. Resolve by the
  // exported slot name on the new body before the damaged copy is built.
  ResetMirrors();
  Instruments=nullptr;
  CockpitReady=MetricSpeed=false;
  Handwheel->EmptyOverrideMaterials();
  Handwheel->SetStaticMesh(nullptr);
  const TSharedPtr<FJsonObject>* Object=nullptr;
  if(!Spec.IsValid()||!Spec->TryGetObjectField(TEXT("cockpit"),Object))return;
  const FJsonObject& Data=**Object;
  auto ReadPoint=[&](const TCHAR* Key){
    const auto& P=Data.GetArrayField(Key);
    return FVector(P[0]->AsNumber(),P[1]->AsNumber(),P[2]->AsNumber());
  };
  DriverEye=ReadPoint(TEXT("eyeCM"));
  DriverPitch=Data.GetNumberField(TEXT("pitchDegrees"));
  DriverFOV=Data.GetNumberField(TEXT("fovDegrees"));
  HandwheelTilt=Data.GetNumberField(TEXT("tiltDegrees"));
  HandwheelTurns=Data.GetNumberField(TEXT("turns"));
  const auto& Dials=Data.GetArrayField(TEXT("gauges"));
  for(int I=0;I<2;++I){
    const auto Dial=Dials[I]->AsObject();
    const FString Unit=Dial->GetStringField(TEXT("unit"));
    MetricSpeed|=Unit==TEXT("KM/H");
    DialType[I]=Unit==TEXT("RPM")?EInstrumentUnit::EngineRPM:
                Unit==TEXT("POWER")?EInstrumentUnit::MotorPower:EInstrumentUnit::RoadSpeed;
    DialScale[I]=1.f/float(Dial->GetNumberField(TEXT("maximum")));
  }
  const FString Asset=Spec->GetStringField(TEXT("asset"));
  Handwheel->SetStaticMesh(LoadObject<UStaticMesh>(
      nullptr,*(TEXT("/Game/Meshes/")+Asset+TEXT("_steering"))));
  Handwheel->SetRelativeLocationAndRotation(ReadPoint(TEXT("wheelCM")),FRotator(-HandwheelTilt,0,0));
  const FString Face=Data.GetStringField(TEXT("material"));
  // A reimport can leave old slots in a mesh. Bind all drawn sections
  // using this print to the same instance and skip any unused slots.
  const UStaticMesh* Shell=Body->GetStaticMesh();
  const auto* Render=Shell?Shell->GetRenderData():nullptr;
  if(!Render||Render->LODResources.IsEmpty())return;
  for(const auto& Section:Render->LODResources[0].Sections){
    const int32 Slot=Section.MaterialIndex;
    auto* Material=Body->GetMaterial(Slot);
    if(!Section.NumTriangles||!Material||Material->GetName()!=Face)continue;
    if(Instruments)Body->SetMaterial(Slot,Instruments);
    else Instruments=Body->CreateDynamicMaterialInstance(Slot);
  }
  if(!Instruments||!Handwheel->GetStaticMesh())return;
  for(int I=0;I<Handwheel->GetNumMaterials();++I){
    auto* Material=Handwheel->GetMaterial(I);
    if(Material&&Material->GetName()==Face)Handwheel->SetMaterial(I,Instruments);
  }
  Instruments->SetScalarParameterValue(TEXT("TerraPanelIndex"),float(VehicleIndex));
  ReadMirrors(Data);
  CockpitReady=true;
}

void ATerraVehicle::CycleCamera(){
  if(!NearCamera)SetNearCamera(true);
  else if(CockpitReady&&!DriverView){
    DriverView=true;
    LookPitch=LookYaw=0;
  }else SetNearCamera(false);
}

void ATerraVehicle::UpdateInclinometer(){
  if(!CockpitReady||!(VehicleIndex==1||VehicleIndex==4||VehicleIndex==5))return;
  const FRotator Attitude=Garage?FRotator::ZeroRotator:GetActorRotation();
  Instruments->SetScalarParameterValue(TEXT("TerraGrade"),Attitude.Pitch);
  Instruments->SetScalarParameterValue(TEXT("TerraBank"),Attitude.Roll);
}

void ATerraVehicle::UpdateCockpit(){
  if(CockpitReady){
    // This is the rack angle that feeds Ackermann, including speed
    // sensitivity and damage. Do not steer the wheel with a key state.
    const float Lock=FMath::DegreesToRadians(FMath::Max(1.f,TireKitSteeringDegrees));
    const float Roll=Garage?0.f:180.f*HandwheelTurns*FMath::Clamp(RackRadians/Lock,-1.f,1.f);
    Handwheel->SetRelativeRotation(FRotator(-HandwheelTilt,0,Roll));
    const float Road=Garage?0.f:MetricSpeed?3.6f*FMath::Abs(Speed):TerraUnits::MPH(FMath::Abs(Speed));
    Instruments->SetScalarParameterValue(TEXT("TerraRoadSpeed"),Road);
    const bool EV=IsElectric();
    // Reserve 100 for drive so a ten-speed still reads 10 at the top.
    const bool SingleDisplay=EV||VehicleIndex==2;
    const float Selector=Garage?0.f:Direction<0?-1.f:SingleDisplay?100.f:float(Gear+1);
    if(VehicleIndex==2||VehicleIndex==3||VehicleIndex==6||VehicleIndex==11){
      const float Trip=float(TripMeters/(MetricSpeed?1000.:1609.344));
      Instruments->SetScalarParameterValue(TEXT("TerraTrip"),Trip);
    }
    Instruments->SetScalarParameterValue(TEXT("TerraGearState"),Selector);
    if(VehicleIndex==9){
      // Report the tires themselves, in bar. A requested target can
      // take a while to reach or pause above the system's speed limit.
      const auto AirBar=[this](int Left){
        return .5f*(WheelPressure(Left)+WheelPressure(Left+1))*.068947573f;
      };
      Instruments->SetScalarParameterValue(TEXT("TerraAirFront"),AirBar(0));
      Instruments->SetScalarParameterValue(TEXT("TerraAirMiddle"),AirBar(2));
      Instruments->SetScalarParameterValue(TEXT("TerraAirRear"),AirBar(4));
    }
    Instruments->SetScalarParameterValue(TEXT("TerraEnergy"),EV?BatterySOC:FuelFraction);
    if(VehicleIndex==4||VehicleIndex==7){
      const float Recovered=!Garage&&EV&&LastRegenPowerW>0?
          FMath::Clamp(LastRegenPowerW/FMath::Max(1.f,ElectricConfig().RegenPowerW),0.f,1.f):0.f;
      Instruments->SetScalarParameterValue(TEXT("TerraCharge"),Recovered);
    }
    for(int I=0;I<2;++I){
      const float Value=Garage?0.f:DialType[I]==EInstrumentUnit::EngineRPM?RPM*.001f:
          DialType[I]==EInstrumentUnit::MotorPower?MotorLoad*100.f:Road;
      Instruments->SetScalarParameterValue(I==0?TEXT("TerraGaugeA"):TEXT("TerraGaugeB"),
                                           FMath::Clamp(Value*DialScale[I],0.f,1.f));
    }
  }
  if(UsingCockpit()){
    if(Camera->GetAttachParent()!=Chassis){
      Camera->AttachToComponent(Chassis,FAttachmentTransformRules::SnapToTargetNotIncludingScale);
      Camera->bOverrideAspectRatioAxisConstraint=true;
      Camera->AspectRatioAxisConstraint=AspectRatio_MaintainYFOV;
    }
    Camera->SetFieldOfView(DriverFOV);
    Camera->SetRelativeLocationAndRotation(DriverEye,FRotator(DriverPitch+LookPitch,LookYaw,0));
  }else if(Camera->GetAttachParent()!=CameraArm){
    Camera->AttachToComponent(CameraArm,FAttachmentTransformRules::SnapToTargetNotIncludingScale,
                              USpringArmComponent::SocketName);
    Camera->SetFieldOfView(64.f);
  }
  UpdateMirrors();
}
