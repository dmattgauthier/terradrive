#include "TerraVehicle.h"
#include "TerraGarage.h"
#include "TerraSimCore.h"
#include "TerraUnits.h"
#include "TerraCenter.h"
#include "Components/BoxComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Physics/PhysicsInterfaceCore.h"
#include "PhysicsEngine/BodyInstance.h"
#include "PhysicsProxy/SingleParticlePhysicsProxy.h"
#include "Chaos/KinematicTargets.h"
#include "Components/RectLightComponent.h"
#include "Engine/Engine.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "Engine/GameViewportClient.h"
#include "Framework/Application/SlateApplication.h"
#include "GameFramework/PlayerController.h"
#include "HAL/FileManager.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

namespace {
// Imported slot positions can change when tire kits replace a body. The
// automotive instances keep the source material ID at the end of the name.
bool FitPowertrainSections(UStaticMeshComponent& Body,const FJsonObject& Spec,bool Electric){
  const UStaticMesh* Mesh=Body.GetStaticMesh();
  const TArray<TSharedPtr<FJsonValue>>* IDs=nullptr;
  if(!Mesh||!Spec.TryGetArrayField(TEXT("combustionSlots"),IDs)||IDs->IsEmpty())return false;
  auto* Absent=Electric?LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Materials/Native_Unfitted")):nullptr;
  if(Electric&&!Absent)return false;
  bool Changed=false;
  const auto& Materials=Mesh->GetStaticMaterials();
  for(int32 Slot=0;Slot<Materials.Num();++Slot){
    const auto& Stock=Materials[Slot];
    if(!Stock.MaterialInterface)continue;
    const FString Name=Stock.MaterialInterface->GetName();
    const int32 Tag=Name.Find(TEXT("_M_"),ESearchCase::CaseSensitive,ESearchDir::FromEnd);
    const FString ID=Tag<0?Name:Name.Mid(Tag+1);
    if(!IDs->ContainsByPredicate([&](const TSharedPtr<FJsonValue>& Part){
      return ID==Part->AsString()||Stock.MaterialSlotName==FName(*Part->AsString());
    }))continue;
    if(Body.GetMaterial(Slot)==(Electric?Absent:Stock.MaterialInterface.Get()))continue;
    // Releasing the override restores the exact installed metal or trim.
    Body.SetMaterial(Slot,Absent);
    Changed=true;
  }
  return Changed;
}

struct FTireFit {
  int Diameter=0,MinimumSuspension=0;
  float TrackExtra=0,BumpFront=1.f,BumpRear=1.f,Steering=ATerraVehicle::SteeringLockDegrees;
  FString BodyAsset;
};

const FJsonObject* VehicleSpec(const ATerraWorld* Terrain,int Index){
  const TArray<TSharedPtr<FJsonValue>>* Specs=nullptr;
  if(!Terrain||!Terrain->Data.IsValid()||!Terrain->Data->TryGetArrayField(TEXT("vehicles"),Specs)||!Specs->IsValidIndex(Index))return nullptr;
  const TSharedPtr<FJsonObject>* Spec=nullptr;
  return (*Specs)[Index]->TryGetObject(Spec)?Spec->Get():nullptr;
}

bool FindTireFit(const FJsonObject* Spec,int Stage,FTireFit& Result){
  const TArray<TSharedPtr<FJsonValue>>* Fits=nullptr;
  if(!Spec||Stage<1||Stage>TerraSim::MaxTireSizeStage||!Spec->TryGetArrayField(TEXT("tireFits"),Fits)||!Fits->IsValidIndex(Stage-1))return false;
  const TSharedPtr<FJsonObject>* Row=nullptr;
  if(!(*Fits)[Stage-1]->TryGetObject(Row)||!Row->IsValid())return false;
  const auto& Fit=*Row;
  double FitStage=0,Diameter=0,Minimum=0,Track=0,Front=0,Rear=0,Steering=0,Lift=0;
  FString BodyAsset;
  if(!Fit->TryGetNumberField(TEXT("stage"),FitStage)||FitStage!=Stage||
     !Fit->TryGetNumberField(TEXT("diameterInches"),Diameter)||!FMath::IsFinite(Diameter)||Diameter<25||Diameter>50||FMath::FloorToDouble(Diameter)!=Diameter||
     !Fit->TryGetNumberField(TEXT("minimumSuspensionStage"),Minimum)||!(Minimum>=1&&Minimum<=3)||FMath::FloorToDouble(Minimum)!=Minimum||
     !Fit->TryGetNumberField(TEXT("trackExtraM"),Track)||!(Track>=0&&Track<=.65)||
     !Fit->TryGetNumberField(TEXT("maximumBumpFrontM"),Front)||!(Front>=.055&&Front<=1)||
     !Fit->TryGetNumberField(TEXT("maximumBumpRearM"),Rear)||!(Rear>=.055&&Rear<=1)||
     !Fit->TryGetNumberField(TEXT("maximumSteeringDegrees"),Steering)||!(Steering>=18&&Steering<=ATerraVehicle::SteeringLockDegrees)||
     !Fit->TryGetNumberField(TEXT("liftM"),Lift)||Lift!=0||
     !Fit->HasTypedField<EJson::String>(TEXT("bodyAsset"))||!Fit->TryGetStringField(TEXT("bodyAsset"),BodyAsset))return false;
  Result={int(Diameter),int(Minimum),float(Track),float(Front),float(Rear),float(Steering),MoveTemp(BodyAsset)};
  return true;
}

bool HasCompatibleTireCatalog(const ATerraWorld* Terrain){
  const TArray<TSharedPtr<FJsonValue>>* Specs=nullptr;
  if(!Terrain||!Terrain->Data.IsValid()||!Terrain->Data->TryGetArrayField(TEXT("vehicles"),Specs)||
     Specs->Num()!=ATerraVehicle::VehicleCount)return false;
  for(int Index=0;Index<Specs->Num();++Index){
    const FJsonObject* Spec=VehicleSpec(Terrain,Index);
    const TArray<TSharedPtr<FJsonValue>>* Fits=nullptr;
    double StockRadius=0;
    if(!Spec||!Spec->TryGetNumberField(TEXT("tireRadius"),StockRadius)||!FMath::IsFinite(StockRadius)||StockRadius<=0||
       !Spec->TryGetArrayField(TEXT("tireFits"),Fits)||Fits->Num()>TerraSim::MaxTireSizeStage)return false;
    FTireFit Fit;
    double PreviousDiameter=StockRadius/.0127;
    for(int Stage=1;Stage<=Fits->Num();++Stage){
      if(!FindTireFit(Spec,Stage,Fit)||Fit.Diameter<=PreviousDiameter)return false;
      PreviousDiameter=Fit.Diameter;
    }
  }
  return true;
}

int ResolveSavedTireStage(const FJsonObject* Spec,float Diameter,int& Suspension,bool UpgradeLegacySuspension){
  int Pick=0,BestDiameter=0,Required=0;
  FTireFit Fit;
  for(int Stage=1;FindTireFit(Spec,Stage,Fit);++Stage){
    if(Fit.Diameter>Diameter+.01f||Fit.Diameter<=BestDiameter||
       (!UpgradeLegacySuspension&&Fit.MinimumSuspension>Suspension))continue;
    Pick=Stage;BestDiameter=Fit.Diameter;Required=Fit.MinimumSuspension;
  }
  if(UpgradeLegacySuspension)Suspension=FMath::Max(Suspension,Required);
  return Pick;
}
}

FString ATerraVehicle::GaragePath() const { FString Path=FPaths::ProjectSavedDir()/TEXT("garage-builds.json");FParse::Value(FCommandLine::Get(),TEXT("TerraGarage="),Path);return Path; }
void ATerraVehicle::OrbitGarageCamera(float YawDelta,float PitchDelta){
  if(!Garage)return;
  GarageYaw=FMath::UnwindDegrees(GarageYaw+YawDelta);
  GaragePitch=FMath::Clamp(GaragePitch+PitchDelta,-52.f,12.f);
}
void ATerraVehicle::ZoomGarageCamera(float Steps){
  if(Garage)GarageDistance=FMath::Clamp(GarageDistance*FMath::Pow(.88f,Steps),Number(TEXT("length"),4.8f)*85,1800.f);
}
void ATerraVehicle::SetGarageView(int View){
  GarageYaw=View==1?180:View==2?90:View==3?0:145;
  GaragePitch=View==0?-12:-8;
  if(View==0)GarageDistance=FMath::Clamp(Number(TEXT("length"),4.8f)*215,950.f,1450.f);
}
bool ATerraVehicle::SaveGarage(const FString &Path) const {
  // Automatic saves also pass here after a garage load could not migrate its tires.
  if(GarageTireFitUnavailable||!HasCompatibleTireCatalog(Terrain))return false;
  auto Root=MakeShared<FJsonObject>(); Root->SetNumberField(TEXT("version"),TerraSim::GarageSaveVersion);
  Root->SetBoolField(TEXT("damageEnabled"),DamageEnabled);
  Root->SetBoolField(TEXT("energyUsageEnabled"),EnergyUsageEnabled);
  Root->SetNumberField(TEXT("vehicle"),VehicleIndex);
  TArray<TSharedPtr<FJsonValue>> Cars;
  for(int I=0;I<VehicleCount;++I){
    const auto& Build=Builds[I];
    FTireFit Fit;
    const int Size=Build.Stage[TerraSim::TireSize];
    if(Size!=0&&!FindTireFit(VehicleSpec(Terrain,I),Size,Fit))return false;
    TArray<TSharedPtr<FJsonValue>> Stages;
    for(int Part=0;Part<TerraSim::PartCount;++Part)
      Stages.Add(MakeShared<FJsonValueNumber>(Part==TerraSim::TireSize?Fit.Diameter:Build.Stage[Part]));
    Cars.Add(MakeShared<FJsonValueArray>(Stages));
  }
  Root->SetArrayField(TEXT("builds"),Cars);
  TArray<TSharedPtr<FJsonValue>> Air,Charge,Fuel;
  for(int I=0;I<VehicleCount;++I){
    float Target=I==VehicleIndex?PressureTarget:PressureProfiles[I];
    if(I==9&&Target>=TerraSim::ThreeCircuitAir::Sand&&Target<8.f){
      Root->SetNumberField(TEXT("sixSandPSI"),Target);
      Target=8.f;
    }
    Air.Add(MakeShared<FJsonValueNumber>(Target));
    Charge.Add(MakeShared<FJsonValueNumber>(I==VehicleIndex?BatterySOC:BatteryProfiles[I]));
    Fuel.Add(MakeShared<FJsonValueNumber>(I==VehicleIndex?FuelFraction:FuelProfiles[I]));
  }
  Root->SetArrayField(TEXT("pressureTargets"),Air);Root->SetArrayField(TEXT("batteryCharge"),Charge);
  Root->SetArrayField(TEXT("fuelLevels"),Fuel);
  FString Text; auto Writer=TJsonWriterFactory<>::Create(&Text);
  if(!FJsonSerializer::Serialize(Root,Writer))return false;
  IFileManager::Get().MakeDirectory(*FPaths::GetPath(Path),true);
  const FString Temp=Path+TEXT(".tmp");
  return FFileHelper::SaveStringToFile(Text,*Temp)&&IFileManager::Get().Move(*Path,*Temp,true,true);
}
bool ATerraVehicle::LoadGarage(const FString &Path) {
  if(!HasCompatibleTireCatalog(Terrain)){
    UE_LOG(LogTemp,Warning,TEXT("Garage persistence requires the current tire fit catalog"));
    return false;
  }
  FString Text;TSharedPtr<FJsonObject> Root;
  if(!FFileHelper::LoadFileToString(Text,*Path)||
      !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text),Root)||!Root.IsValid())return false;
  double Version=0,Selected=0;
  const TArray<TSharedPtr<FJsonValue>> *Cars=nullptr;
  if(!Root->TryGetNumberField(TEXT("version"),Version)||(!(Version>=1&&Version<=TerraSim::GarageSaveVersion)||FMath::FloorToDouble(Version)!=Version)||
      !Root->TryGetArrayField(TEXT("builds"),Cars)||Cars->Num()!=(Version==1?5:Version<4?6:Version<8?9:Version==8?10:VehicleCount))return false;
  TerraSim::UpgradeSetup Loaded[VehicleCount];
  for(int I=0;I<Cars->Num();++I){
    const TArray<TSharedPtr<FJsonValue>> *Stages=nullptr;
    if(!(*Cars)[I].IsValid()||!(*Cars)[I]->TryGetArray(Stages)||Stages->Num()!=TerraSim::UpgradeStageCountForVersion(int(Version)))return false;
    double Values[TerraSim::PartCount]={};
    for(int P=0;P<Stages->Num();++P)if(!(*Stages)[P].IsValid()||!(*Stages)[P]->TryGetNumber(Values[P]))return false;
    if(!TerraSim::DecodeUpgradeStages(Values,Stages->Num(),int(Version),I!=2||(Version>=4&&Values[TerraSim::EVSwap]>0),Loaded[I],I==4||I==7))return false;
    const FJsonObject* CarSpec=VehicleSpec(Terrain,I);
    int& Size=Loaded[I].Stage[TerraSim::TireSize];
    const bool Legacy=Version<TerraSim::GarageSaveVersion;
    float Diameter=Size;
    if(Legacy){
      const float Stock=CarSpec->GetNumberField(TEXT("tireRadius"))*200/2.54f;
      if(Size>0)Diameter=TerraSim::LegacyTireKitDiameterInches(Stock,Size);
      else if(Stock<50&&Loaded[I].Stage[TerraSim::Tires]>0)
        Diameter=FMath::RoundToFloat(Stock*(1+.04f*Loaded[I].Stage[TerraSim::Tires]));
    }
    const int Resolved=ResolveSavedTireStage(CarSpec,Diameter,Loaded[I].Stage[TerraSim::Suspension],Legacy&&Size>0);
    if(!Legacy&&Size>0){
      FTireFit Fit;
      if(!FindTireFit(CarSpec,Resolved,Fit)||Fit.Diameter!=Size){
        GarageTireFitUnavailable=true;
        UE_LOG(LogTemp,Warning,TEXT("Garage persistence requires the saved %d-inch fit for vehicle %d"),Size,I);
        return false;
      }
    }
    Size=Resolved;
  }
  if(Root->HasField(TEXT("vehicle"))&&(!Root->TryGetNumberField(TEXT("vehicle"),Selected)||!FMath::IsFinite(Selected)||Selected<0||Selected>=Cars->Num()||std::floor(Selected)!=Selected))return false;
  float Air[VehicleCount]={},Charge[VehicleCount],Fuel[VehicleCount];for(int I=0;I<VehicleCount;++I)Charge[I]=Fuel[I]=.75f;
  bool LoadedDamageEnabled=true,LoadedEnergyUsage=true;
  if(Root->HasField(TEXT("damageEnabled"))&&!Root->TryGetBoolField(TEXT("damageEnabled"),LoadedDamageEnabled))return false;
  if(Version>=7&&(!Root->HasTypedField<EJson::Boolean>(TEXT("energyUsageEnabled"))||!Root->TryGetBoolField(TEXT("energyUsageEnabled"),LoadedEnergyUsage)))return false;
  if(Version>=4){
    for(int Field=0;Field<(Version>=7?3:2);++Field){const TCHAR *Key=Field==2?TEXT("fuelLevels"):Field?TEXT("batteryCharge"):TEXT("pressureTargets");
      if(!Root->HasField(Key)){if(Version>=7)return false;continue;}
      const TArray<TSharedPtr<FJsonValue>> *Values=nullptr;
      if(!Root->TryGetArrayField(Key,Values)||Values->Num()!=(Version<8?9:Version==8?10:VehicleCount))return false;
      for(int I=0;I<Values->Num();++I){double N;
        if(!(*Values)[I].IsValid()||(Version>=7&&(*Values)[I]->Type!=EJson::Number)||!(*Values)[I]->TryGetNumber(N)||!FMath::IsFinite(N)||N<0||N>(Field?1:65)||(Field==0&&N>0&&N<8))return false;
        (Field==2?Fuel[I]:Field?Charge[I]:Air[I])=N;
      }
    }
  }
  // Keep the legacy pressure array readable in older builds (8 PSI
  // minimum). Only the stock six-wheel beadlocks have a lower setting.
  if(Version>=8&&Root->HasField(TEXT("sixSandPSI"))){
    double P=0;
    if(!Root->HasTypedField<EJson::Number>(TEXT("sixSandPSI"))||
       !Root->TryGetNumberField(TEXT("sixSandPSI"),P)||!FMath::IsFinite(P)||
       P<TerraSim::ThreeCircuitAir::Sand-.00001||P>=8||Air[9]!=8)return false;
    Air[9]=FMath::Max(TerraSim::ThreeCircuitAir::Sand,float(P));
  }
  for(int I=0;I<VehicleCount;++I){Builds[I]=Loaded[I];PressureProfiles[I]=Air[I];BatteryProfiles[I]=Charge[I];FuelProfiles[I]=Fuel[I];}
  LastVehicle=int(Selected);DamageEnabled=LoadedDamageEnabled;EnergyUsageEnabled=LoadedEnergyUsage;
  GarageTireFitUnavailable=false;
  return true;
}
TerraSim::DriveCapabilities ATerraVehicle::DriveCapabilities() const {
  TerraSim::FactoryDrivetrain Factory;bool FactoryFixedTransfer=false;
  if(Spec.IsValid()){
    const auto& Modes=Spec->GetArrayField(TEXT("driveModes"));
    for(const auto& Value:Modes){const FString Mode=Value->AsString();Factory.FourDrive|=Mode.Contains(TEXT("4"))||Mode.Contains(TEXT("6"))||Mode.Contains(TEXT("AWD"));}
    Factory.Permanent=Factory.FourDrive&&Modes.Num()==1;
    // A sole explicit high-range 4WD mode is permanently shaft-coupled.
    // A sole AWD mode may instead allow front/rear speed differentiation.
    FactoryFixedTransfer=Factory.Permanent&&(Modes[0]->AsString()==TEXT("4H")||Modes[0]->AsString()==TEXT("6H"));
    Factory.FrontPrimary=Spec->GetStringField(TEXT("defaultMode"))==TEXT("FWD");
    Factory.LowRatio=Number(TEXT("lowRatio"),1);
    const auto Features=Spec->GetObjectField(TEXT("features"));
    Factory.FrontLocker=Features->GetBoolField(TEXT("frontLocker"));Factory.RearLocker=Features->GetBoolField(TEXT("rearLocker"));
    Factory.CenterLocker=HasFactoryCenterLocker();
  }
  auto C=TerraSim::ResolveDriveCapabilities(Builds[VehicleIndex],Factory);
  if(FactoryFixedTransfer&&!C.CenterLocker)C.RigidTransfer=true;
  const auto Layout=ElectricLayout();
  if(Layout==TerraSim::MotorLayout::Single){
    C.FrontPrimary=false;
    // A rear-motor donor kit provides selectable rear/4WD even in the G63.
    // Its retained center locker works only with both axles selected. An
    // explicitly fitted full-time center retrofit retains its AWD behavior.
    C.Permanent=C.CenterLocker&&!Factory.CenterLocker;
    C.RigidTransfer=C.FourDrive&&!C.Permanent&&!C.CenterLocker;
  }
  if(TerraSim::ElectricAllWheelDrive(Layout)){
    C.FourDrive=true;C.Permanent=true;C.FrontPrimary=false;
    // Separate axle/wheel motors have no mechanical center differential.
    if(!Factory.CenterLocker&&C.CenterLocker)C.HardwareMass-=TerraSim::CenterHardwareMass(UpgradeStage(TerraSim::CenterDifferential));
    C.CenterLocker=false;C.RigidTransfer=false;
  }
  // Independent wheel motors provide selectable virtual axle locks. When
  // selected they obey the same left/right speed constraint as a shaft locker.
  if(IndependentWheel(0))C.FrontLocker=true;
  if(IndependentWheel(2))C.RearLocker=true;

  return C;
}
bool ATerraVehicle::CenterLockUpgradeAvailable() const {
  return !HasFactoryCenterLocker()&&HasFourDrive()&&!TerraSim::ElectricAllWheelDrive(ElectricLayout());
}
bool ATerraVehicle::HasFactoryCenterLocker() const {
  bool Fitted=VehicleIndex==8||VehicleIndex==9;
  if(Spec.IsValid()){const TSharedPtr<FJsonObject>* Features=nullptr;
    if(Spec->TryGetObjectField(TEXT("features"),Features)&&Features&&Features->IsValid())(*Features)->TryGetBoolField(TEXT("centerLocker"),Fitted);}
  return Fitted;
}
bool ATerraVehicle::HasCenterLocker() const {return DriveCapabilities().CenterLocker;}
bool ATerraVehicle::HasRigidTransfer() const {
  const auto C=DriveCapabilities();return C.RigidTransfer&&FourDrive&&DrivenWheel(0)&&DrivenWheel(2);
}
bool ATerraVehicle::CenterLockActive() const {
  return CenterLocked&&HasCenterLocker()&&DrivenWheel(0)&&DrivenWheel(2);
}
void ATerraVehicle::ToggleCenterLocker() {
  if(!Spec.IsValid())return;
  const float ActualSpeed=Chassis->GetPhysicsLinearVelocity().Size2D()/100;
  float RearMean=0;for(int I=2;I<WheelCount();++I)RearMean+=WheelState[I].Omega/(WheelCount()-2);
  const float Difference=(WheelState[0].Omega+WheelState[1].Omega)*.5f-RearMean;
  const float TandemDifference=AxleCount()==3?(WheelState[2].Omega+WheelState[3].Omega-WheelState[4].Omega-WheelState[5].Omega)*.5f:0;
  if(AxleCount()==3&&!CenterLocked&&FMath::Abs(TandemDifference)>2.f){
    Notice=TEXT("Let both rear axle shafts stop spinning before engaging the tandem locks");return;
  }
  if(!TerraSim::CenterShiftAllowed(HasCenterLocker(),DrivenWheel(0),DrivenWheel(2),ActualSpeed,Throttle,Difference)){
    Notice=!HasCenterLocker()?(HasRigidTransfer()?TEXT("4H / 4L already couples the front and rear shafts"):TEXT("Fit a center differential in the garage; separate axle motors have no center shaft")):
      TEXT("Stop, release the throttle and let wheelspin settle before shifting the center lock");return;
  }
  CenterLocked=!CenterLocked;
  Notice=CenterLocked?(AxleCount()==3?TEXT("Center and tandem shaft differentials LOCKED - release on firm ground"):TEXT("Center differential LOCKED - release on firm ground before tight turns")):TEXT("Center differential OPEN - shafts may turn at different speeds");
}
FString ATerraVehicle::DriveDescription() const {
  const auto C=DriveCapabilities();
  if(AxleCount()==3&&DrivenWheel(0)&&DrivenWheel(2))return LowRange?TEXT("6WD LOW"):TEXT("6WD HIGH");
  if(LowRange&&HasLowRange())return FString::Printf(TEXT("4L %.2f:1"),C.LowRatio);
  if(C.Permanent||(C.CenterLocker&&FourDrive))return (CenterLockActive()||HasRigidTransfer())?TEXT("4WD HIGH"):TEXT("AWD HIGH");
  if(FourDrive&&C.FourDrive)return TEXT("4H");
  return C.FrontPrimary?TEXT("FWD"):TEXT("RWD");
}
void ATerraVehicle::ApplyUpgrades(){
  if(!Spec.IsValid())return;
  Builds[VehicleIndex].Sanitize(HasElectrical());
  Tuning=TerraSim::Tune(Builds[VehicleIndex],IsElectric(),HasElectrical());
  if(Number(TEXT("factoryPortalLiftM"),0)>0){
    // Factory portal chassis receive reinforcement/regearing and only a small
    // extra drop, rather than stacking another full portal kit beneath them.
    Tuning.Lift-=Tuning.PortalLift;Tuning.PortalLift*=.18f;Tuning.Lift+=Tuning.PortalLift;
    Tuning.HardwareMass*=.30f;
  }
  const float StockRadius=Number(TEXT("tireRadius"),.42f);
  int& SizeStage=Builds[VehicleIndex].Stage[TerraSim::TireSize];
  const FString BaseAsset=Spec->GetStringField(TEXT("asset"));
  const auto LoadMesh=[](const FString& Name){return LoadObject<UStaticMesh>(nullptr,*(TEXT("/Game/Meshes/")+Name));};
  FTireFit Fit;
  bool BodyChanged=false;
  if(!Tracks){
    UStaticMesh *TireMesh=nullptr,*RearMesh=nullptr;
    auto LoadTires=[&](const FString& Suffix){
      TireMesh=LoadMesh(BaseAsset+Suffix);
      RearMesh=StaggeredRims?LoadMesh(BaseAsset+TEXT("_rear")+Suffix):TireMesh;
      if(!RearMesh)TireMesh=nullptr;
    };
    if(FindTireFit(Spec.Get(),SizeStage,Fit)&&UpgradeStage(TerraSim::Suspension)>=Fit.MinimumSuspension){
      LoadTires(FString::Printf(TEXT("_tire_size%d_0"),SizeStage));
      if(TireMesh&&!Fit.BodyAsset.IsEmpty()&&!LoadMesh(Fit.BodyAsset))TireMesh=nullptr;
      // The factory fallback can keep the game playable, but only the fitted
      // selection is safe to persist when its assets are available.
      if(!TireMesh)GarageTireFitUnavailable=true;
    }
    if(!TireMesh){SizeStage=0;Fit=FTireFit();LoadTires(TEXT("_tire"));}
    const FString BodyAsset=Fit.BodyAsset.IsEmpty()?BaseAsset+TEXT("_body"):Fit.BodyAsset;
    if(!Body->GetStaticMesh()||Body->GetStaticMesh()->GetName()!=BodyAsset){
      if(auto* NewBody=LoadMesh(BodyAsset)){
        Body->EmptyOverrideMaterials();
        Body->SetStaticMesh(NewBody);
        ConfigureLamps();
        ReadCockpit();
        BodyChanged=true;
        ConfigureCoachworkCollision();
      }
    }
    for(int I=0;I<Wheels.Num();++I)Wheels[I]->SetStaticMesh(I<2?TireMesh:RearMesh);
  }
  const bool SectionsChanged=FitPowertrainSections(*Body,*Spec,IsElectric());
  if(BodyChanged||(SectionsChanged&&!PanelImpacts.IsEmpty()))RebuildDamageVisuals();
  // The fit table describes wheelhouse clearance. A wider opening
  // cannot add rack travel beyond the vehicle's mechanical stop.
  const float RackStop=Number(TEXT("stockSteeringDegrees"),SteeringLockDegrees);
  TireKitSteeringDegrees=Fit.Diameter>0?FMath::Min(RackStop,Fit.Steering):RackStop;
  if(Fit.Diameter>0){
    const float KitRadius=Fit.Diameter*.0127f;
    Tuning.TireRadius=KitRadius/StockRadius;
    Tuning.TireWidth*=FMath::Sqrt(Tuning.TireRadius);
    Tuning.Track+=Fit.TrackExtra;
    Tuning.HardwareMass+=(KitRadius-StockRadius)*220.f;
  }
  EngineUpgrade=Builds[VehicleIndex].Stage[TerraSim::Engine];
  LiftUpgrade=Builds[VehicleIndex].Stage[TerraSim::Suspension];
  const auto Capabilities=DriveCapabilities();
  const float AirMass=FMath::Max(0.f,TerraSim::ResolveTireAirHardware(TireAirHardwareStage()).MassKg-
      TerraSim::ResolveTireAirHardware(int(Number(TEXT("factoryTireAirStage"),0))).MassKg);
  Mass=(Number(TEXT("mass"),2100)+ElectricConfig().NetMassKg+CombustionConfig().NetMassKg)*Tuning.Mass+Tuning.HardwareMass+Capabilities.HardwareMass+AirMass;
  if(!Capabilities.FourDrive)FourDrive=false;
  if(Capabilities.Permanent)FourDrive=true;
  if(!HasLowRange())LowRange=false;
  if(!Capabilities.FrontLocker||!DrivenWheel(0))FrontLocked=false;
  if(!Capabilities.RearLocker||!DrivenWheel(2))RearLocked=false;
  if(!Capabilities.CenterLocker||!DrivenWheel(0)||!DrivenWheel(2))CenterLocked=false;
  Radius=StockRadius*Tuning.TireRadius;
  const FString TireLabel=Spec->GetStringField(TEXT("tireSize"));
  const int RimAt=TireLabel.Find(TEXT("R"));
  TireBeadM=Number(TEXT("rimDiameterInches"),RimAt>=0?FCString::Atof(*TireLabel.Mid(RimAt+1)):18.f)*.0127f*.97f;
  Width=Number(TEXT("tireWidth"),.285f)*Tuning.TireWidth;
  if(VehicleIndex==9&&!StockSixAir()){
    AxleAir.Selection=-1;AxleAir.Split=false;
    Pressure=TerraSim::ClampTirePressure(Pressure,TireAirBounds());
    PressureTarget=TerraSim::ClampTirePressure(PressureTarget,TireAirBounds());
    PressureProfiles[VehicleIndex]=PressureTarget;
  }
  Track=Number(TEXT("track"),1.63f)+Tuning.Track;
  CG=Number(TEXT("cgHeight"),.76f);
  const auto S=Spec->GetObjectField(TEXT("suspension"));
  Spring=S->GetNumberField(TEXT("springRate"))*Tuning.Spring;
  Damping=S->GetNumberField(TEXT("damping"))*Tuning.Damping;
  Rest=S->GetNumberField(TEXT("restLength"));
  // Cache once per configuration. Reloaded saves, tire swaps and garage
  // previews take the same path as the live contact simulation.
  for(int End=0;End<2;++End){
    double Stroke=S->GetNumberField(TEXT("travel"));
    S->TryGetNumberField(End?TEXT("travelRear"):TEXT("travelFront"),Stroke);
    double NominalBump=Stroke*.58;
    S->TryGetNumberField(End?TEXT("bumpRearM"):TEXT("bumpFrontM"),NominalBump);
    const auto Limits=TerraSim::SuspensionRange(float(Stroke),float(NominalBump),Tuning.Travel,
        End?Fit.BumpRear:Fit.BumpFront);
    LoadedBumpM[End]=Limits.Bump;
    LoadedReboundM[End]=Limits.Rebound;
    TrackWidthsM[End]=Number(End?TEXT("trackRear"):TEXT("trackFront"),Track-Tuning.Track)+Tuning.Track;
  }
  TireVisualScale=1.f;WidthVisualScale=Tuning.TireWidth;
  Chassis->SetMassOverrideInKg(NAME_None,Mass+(Tracks?380:0));
  Chassis->SetAngularDamping(.6f*Tuning.Stability);
  Chassis->SetCenterOfMass(FVector(0,0,-2.f*Builds[VehicleIndex].Stage[TerraSim::Frame]));
  for(int I=0;I<Wheels.Num();++I){
    const float AxleWidth=I>=2&&!StaggeredRims?Number(TEXT("rearTireWidth"),Number(TEXT("tireWidth"),.285f))/Number(TEXT("tireWidth"),.285f):1.f;
    Wheels[I]->SetRelativeScale3D(Tracks?FVector::OneVector:FVector(TireVisualScale,WidthVisualScale*AxleWidth,TireVisualScale));
    Wheels[I]->SetBoundsScale(Tracks?1.f:1.08f);
  }
  RefreshGarageTirePose();
  UpdateVisualDetails();
}
int ATerraVehicle::UpgradeMaxStage(int Part) const{
  if(Part!=TerraSim::TireSize)return 3;
  int Stage=1;
  FTireFit Fit;
  while(FindTireFit(Spec.Get(),Stage,Fit))++Stage;
  return Stage-1;
}
int ATerraVehicle::RequiredTireSuspensionStage(int Stage) const{
  if(Stage==0)return 0;
  FTireFit Fit;
  return FindTireFit(Spec.Get(),Stage,Fit)?Fit.MinimumSuspension:-1;
}
FString ATerraVehicle::UpgradeUnavailableReason(int Part,int Stage) const{
  if(Part<0||Part>=TerraSim::PartCount||Stage<0||(Part!=TerraSim::TireSize&&Stage>3))return TEXT("Unavailable for this vehicle");
  if(Part==TerraSim::Electrical&&!HasElectrical())return TEXT("Electrical upgrades require an electrical system");
  if(Part==TerraSim::CenterDifferential&&Stage>0&&!CenterLockUpgradeAvailable())
    return TEXT("A center differential retrofit is unavailable for this drivetrain");
  if(Part==TerraSim::TireSize&&Stage>0){
    if(Tracks)return TEXT("Remove the tracks before changing tire diameter");
    const int Required=RequiredTireSuspensionStage(Stage);
    if(Required<0)return TEXT("Unavailable for this vehicle");
    if(Required>UpgradeStage(TerraSim::Suspension))
      return FString::Printf(TEXT("Requires suspension %s"),*UpgradeStageName(TerraSim::Suspension,Required));
  }
  if(Part==TerraSim::Suspension&&Stage<RequiredTireSuspensionStage(UpgradeStage(TerraSim::TireSize)))
    return TEXT("Fit smaller tires before lowering the suspension");
  return FString();
}
void ATerraVehicle::SetUpgrade(int Part,int Stage,bool Persist){
  if(!Garage&&!AutoTest)return;
  const FString Unavailable=UpgradeUnavailableReason(Part,Stage);
  if(!Unavailable.IsEmpty()){Notice=Unavailable;return;}
  Builds[VehicleIndex].Stage[Part]=Stage;
  if(Part==TerraSim::Drivetrain&&Stage>0)FourDrive=HasFourDrive();
  if(Part==TerraSim::EVSwap){
    FourDrive=IsFactoryElectric()||Stage!=1;Gear=0;
    // Changing motor layout must not refill either stored energy profile.
    BatteryProfiles[VehicleIndex]=BatterySOC;
  }
  ApplyUpgrades();
  if(Persist&&!AutoTest&&!SaveGarage(GaragePath()))Notice=TEXT("Could not save garage setup");
}
void ATerraVehicle::ResetUpgrades(bool Persist){
  Builds[VehicleIndex]=TerraSim::UpgradeSetup();
  ApplyUpgrades();
  if(Persist&&!AutoTest)SaveGarage(GaragePath());
}
void ATerraVehicle::SetGarage(bool Open){
  if(Open==Garage)return;
  if(Open&&FMath::Abs(Speed)>.5f&&!AutoTest){Notice=TEXT("Stop the vehicle to open your garage");return;}
  auto *PC=Cast<APlayerController>(GetController());
  if(!PC||!GEngine||!GEngine->GameViewport)return;
  Garage=Open;
  if(Open)StopDriveFeedback();
  Throttle=Steer=0;Brake=1;Reeling=false;
  Chassis->SetPhysicsLinearVelocity(FVector::ZeroVector);
  Chassis->SetPhysicsAngularVelocityInDegrees(FVector::ZeroVector);
  if(Open){
    SetGarageView(0);
    if(RouteIndex>=0)TeleportRoute(RouteIndex);else TeleportZone(Zone);
    Chassis->SetSimulatePhysics(false);
    ApplyUpgrades();
    GarageWidget=SNew(STerraGarage).Vehicle(this);
    GEngine->GameViewport->AddViewportWidgetContent(GarageWidget.ToSharedRef(),20);
    PC->bShowMouseCursor=true;
    FInputModeGameAndUI Mode;Mode.SetWidgetToFocus(GarageWidget).SetHideCursorDuringCapture(false).SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock);
    PC->SetInputMode(Mode);
    FSlateApplication::Get().SetKeyboardFocus(GarageWidget);
  }else{
    if(GarageWidget.IsValid())GEngine->GameViewport->RemoveViewportWidgetContent(GarageWidget.ToSharedRef());
    GarageWidget.Reset();
    Chassis->SetSimulatePhysics(true);
    ConfigureCoachworkCollision();
    Chassis->SetMassOverrideInKg(NAME_None,Mass+(Tracks?380:0));
    Chassis->SetCenterOfMass(FVector(0,0,-2.f*UpgradeStage(TerraSim::Frame)));
    // Garage positioning queued a Chaos kinematic target. A same-frame zone
    // teleport writes the dynamic XR, but Chaos pushes the older target after
    // XR and also applies Position targets to dynamic bodies. Explicitly send
    // mode None on resume; merely clearing its dirty flag would retain it.
    FPhysicsCommand::ExecuteWrite(Chassis->BodyInstance.GetPhysicsActor(),[](const FPhysicsActorHandle& Actor){
      Actor->GetGameThreadAPI().SetKinematicTarget(Chaos::FKinematicTarget());
    });
    SpawnCooldown=.7f;
    PC->bShowMouseCursor=false;PC->SetInputMode(FInputModeGameOnly());
    FSlateApplication::Get().SetAllUserFocusToGameViewport();
    if(!AutoTest)SaveGarage(GaragePath());
  }
  for(auto Light:GarageLights)Light->SetVisibility(Garage);
}
FString ATerraVehicle::UpgradeName(int Part) const{
  const TCHAR *Names[]={TEXT("SUSPENSION"),TEXT("ENGINE POWER"),TEXT("TIRES"),TEXT("WHEELS"),TEXT("FRAME"),TEXT("BODY"),TEXT("ELECTRICAL"),TEXT("DRIVETRAIN"),TEXT("DIFFERENTIALS"),TEXT("PORTAL AXLES"),TEXT("EV CONVERSION"),TEXT("TIRE AIR CONTROL"),TEXT("CENTER DIFFERENTIAL"),TEXT("TIRE DIAMETER")};
  if(Part==TerraSim::EVSwap&&IsFactoryElectric())return TEXT("ICE CONVERSION");
  return Part==TerraSim::Engine&&IsElectric()?TEXT("MOTOR POWER"):Names[Part];
}
FString ATerraVehicle::UpgradeDescription(int Part) const{
  if(Part==TerraSim::TireSize&&Tracks)return TEXT("Remove the fitted tracks before choosing larger tires. Track pods keep their own factory dimensions; your tire-diameter selections are retained when fitting is rejected.");
  if(Part==TerraSim::TireSize)return Number(TEXT("tireRadius"),.42f)*200/2.54f>=50?TEXT("Factory monster tires already exceed 50 inches. Their 66-inch diameter is retained."):TEXT("Choose a diameter and compound. Larger sizes can require upgraded suspension and reshaped wheel openings. Stock rims stay fitted.");
  if(Part==TerraSim::Differentials&&AxleCount()==3)return FString::Printf(TEXT("Front and rear axle locks are retained. %s operates the front axle; %s operates both rear cross-axle locks. Stop to engage; stage III adds unlocked limited-slip preload."),*ControlLabel(TerraControls::Action::FrontLock),*ControlLabel(TerraControls::Action::RearLock));
  if(Part==TerraSim::Portals&&Number(TEXT("factoryPortalLiftM"),0)>0)return TEXT("Factory portal housings are already fitted. Stages reinforce and regear the existing wheel ends, with a small additional drop. Their added clearance is shown on each stage.");
  if(Part==TerraSim::TireAir&&Number(TEXT("factoryTireAirStage"),0)>0)return TEXT("Fast factory CTIS is already fitted. STOCK and the KEEP stage selections retain its inflation, deflation and speed limits. Lower PSI helps soft ground but adds steering squirm and hurts road braking.");
  if(Part==TerraSim::Drivetrain&&AxleCount()==3)return TEXT("Six-wheel high drive and selectable low range are factory fitted. Higher stages retain all three driven axles and add stronger crawler gearing.");
  if(Part==TerraSim::Differentials)return FString::Printf(TEXT("Add a locker on the main drive axle, then both axles; stage III adds limited-slip preload when unlocked. %s rear / %s front; stop to engage."),*ControlLabel(TerraControls::Action::RearLock),*ControlLabel(TerraControls::Action::FrontLock));
  const TCHAR *Descriptions[]={TEXT("Longer articulation, controlled damping and added clearance."),
    TEXT("Stronger torque delivery at every engine speed."),
    TEXT("Select a diameter and a compound. The compound changes width and grip at the selected diameter."),
    TEXT("Lighter rotating assembly and a wider stance."),
    TEXT("Reinforcement, lower center of mass and impact resistance."),
    TEXT("Lighter panels, skid protection and reduced drag."),
    TEXT("Sealed auxiliary power, stronger winch and deeper-water operation."),
    TEXT("Add missing four-wheel high drive, then low range and reinforced crawler gearing. Factory equipment is retained."),
    TEXT("Add a locker on the main drive axle, then both axles; stage III adds limited-slip preload when unlocked. Z rear / U front; stop to engage."),
    TEXT("Wheel-end reduction raises the axle shafts and body. More clearance and torque trade road speed, weight and rotating response."),
    TEXT("Original game conversion kits: single rear motor with optional transfer 4WD, dual axle motors, or four independent wheel motors. Includes battery and donor hardware mass changes."),
    TEXT("Onboard inflation and deflation while moving. Higher stages improve air flow and operating speed. Lower PSI helps soft ground but adds squirm and hurts road braking."),
    TEXT("A full-time center case with a selectable front/rear shaft lock. The open center allows different axle speeds; lock it for split traction. Stop and release throttle to shift. Independent axle/wheel motors have no center differential.")};
  if(Part==TerraSim::CenterDifferential&&TerraSim::ElectricAllWheelDrive(ElectricLayout()))return AxleCount()==3?TEXT("Separate front and rear motors replace the center differential in this conversion. The two rear axles retain a geared tandem connection."):TEXT("Separate axle or wheel motors have no mechanical center differential. Use the fitted axle locks for left/right wheel-speed control.");
  if(Part==TerraSim::CenterDifferential&&HasFactoryCenterLocker()&&HasCenterLocker())return AxleCount()==3?TEXT("Factory center and rear tandem shaft locks are already fitted. The center-lock control operates both; stop and release throttle to shift."):TEXT("Factory selectable center differential lock is already fitted. Stop and release throttle to shift it.");
  if(Part==TerraSim::Engine&&IsElectric())return IsFactoryElectric()?TEXT("More power from the factory motors. The original motor count and layout are retained."):TEXT("Increase output from the installed electric conversion motors.");
  if(Part==TerraSim::EVSwap&&IsFactoryElectric())return TEXT("Gasoline V8 with eight-speed and mechanical axle drive. 350/500/700 hp base kits; Engine Power tunes the fitted kit. STOCK restores the factory EV.");
  if(Part==TerraSim::Electrical)return !HasElectrical()?TEXT("Not fitted to this vehicle."):IsElectric()?TEXT("Battery/inverter output, sealing and auxiliary power; motor layout stays fixed."):Descriptions[Part];
  return Descriptions[Part];
}
FString ATerraVehicle::UpgradeStageName(int Part,int Stage) const {
  if(Part==TerraSim::TireSize){
    FTireFit Fit;
    if(FindTireFit(Spec.Get(),Stage,Fit))return FString::Printf(TEXT("%d IN"),Fit.Diameter);
    const float Stock=Number(TEXT("tireRadius"),.42f)*200/2.54f;
    return Stage==0?FString::Printf(TEXT("%.1f IN"),Stock):FString();
  }
  if(Stage==0)return TEXT("STOCK");
  if(Part==TerraSim::EVSwap)return IsFactoryElectric()?(Stage==1?TEXT("350HP"):Stage==2?TEXT("500HP"):TEXT("700HP")):(Stage==1?TEXT("SINGLE"):Stage==2?TEXT("DUAL"):TEXT("QUAD"));
  if(Part==TerraSim::CenterDifferential)return Stage==1?TEXT("SELECTABLE"):Stage==2?TEXT("HEAVY DUTY"):TEXT("EXPEDITION");
  if(Part==TerraSim::TireAir){
    if(Stage<=int(Number(TEXT("factoryTireAirStage"),0)))return FString::Printf(TEXT("KEEP %s"),Stage==1?TEXT("I"):Stage==2?TEXT("II"):TEXT("III"));
    return Stage==1?TEXT("BASIC"):Stage==2?TEXT("CTIS"):TEXT("FAST");
  }
  if(Part==TerraSim::Drivetrain)return Stage==1?(AxleCount()==3?TEXT("6H"):TEXT("4H")):Stage==2?(AxleCount()==3?TEXT("6L"):TEXT("4L")):TEXT("CRAWL");
  if(Part==TerraSim::Differentials)return Stage==1?TEXT("MAIN"):Stage==2?TEXT("BOTH"):TEXT("LSD+");
  if(Part==TerraSim::Portals)return FString::Printf(TEXT("+%.1f\""),TerraUnits::Inches((Stage==1?.08f:Stage==2?.13f:.18f)*(Number(TEXT("factoryPortalLiftM"),0)>0?.18f:1.f)));
  return Stage==1?TEXT("I"):Stage==2?TEXT("II"):TEXT("III");
}
FString ATerraVehicle::UpgradeEffect(int Part) const{
  const int S=UpgradeStage(Part);
  switch(Part){
  case TerraSim::TireSize:return FString::Printf(TEXT("%.1f in diameter / %.1f in tread width / %.0f deg steering lock"),TireDiameter(),TerraUnits::Inches(Width),TireKitSteeringDegrees);
  case TerraSim::Suspension:return FString::Printf(TEXT("+%.1f in travel  /  +%.1f in spring lift  /  +%.0f%% damping"),TerraUnits::Inches(Tuning.Travel),TerraUnits::Inches(Tuning.Lift-Tuning.PortalLift),(Tuning.Damping-1)*100);
  case TerraSim::Engine:return FString::Printf(TEXT("+%.0f%% output  /  %.0f hp total"),(Tuning.Power-1)*100,PowerHP());
  case TerraSim::Tires:return FString::Printf(TEXT("%.1f in diameter  /  %.1f in width  /  +%.0f%% grip"),TireDiameter(),TerraUnits::Inches(Width),(Tuning.Grip-1)*100);
  case TerraSim::Wheels:return FString::Printf(TEXT("%.0f%% less rotational inertia  /  +%.1f in track"),(1-Tuning.WheelInertia)*100,TerraUnits::Inches(Tuning.Track));
  case TerraSim::Frame:return FString::Printf(TEXT("+%.0f%% chassis damping  /  %.0f%% less combined impact damage"),(Tuning.Stability-1)*100,(1-Tuning.Damage)*100);
  case TerraSim::Body:return FString::Printf(TEXT("%.0f lb total  /  %.0f%% less drag  /  armor stage %d"),TerraUnits::Pounds(Mass),(1-Tuning.Drag)*100,S);
  case TerraSim::Electrical:return !HasElectrical()?TEXT("NOT AVAILABLE"):FString::Printf(TEXT("+%.0f%% winch  /  %.1f in water margin%s"),(Tuning.Winch-1)*100,TerraUnits::Inches(Tuning.WaterDepth),IsElectric()?*FString::Printf(TEXT("  /  +%.0f%% EV output"),(Tuning.ElectricalPower-1)*100):TEXT(""));
  case TerraSim::Drivetrain:return FString::Printf(TEXT("%s  /  %s  /  %.0f lb drivetrain + locker hardware"),HasFourDrive()?(AxleCount()==3?TEXT("6H equipped"):TEXT("4H equipped")):(AxleCount()==3?TEXT("Four rear wheels driven"):TEXT("Two-wheel drive")),HasLowRange()?*FString::Printf(TEXT("%.2f:1 selectable low"),DriveCapabilities().LowRatio):TEXT("High range only"),TerraUnits::Pounds(DriveCapabilities().HardwareMass));
  case TerraSim::EVSwap:{
    if(IsICEConversion()){const auto C=CombustionConfig();return FString::Printf(TEXT("Gasoline V8 / %.0f hp / 8-speed / %+.0f lb conversion mass"),PowerHP(),TerraUnits::Pounds(C.NetMassKg));}
    const auto C=ElectricConfig();return C.Layout==TerraSim::MotorLayout::None?TEXT("Factory combustion drivetrain"):FString::Printf(TEXT("%s %d motors / %.0f hp / %.0f kWh / %+.0f lb conversion mass"),IsFactoryElectric()?TEXT("Factory"):TEXT("Converted"),TerraSim::ElectricMotorCount(C.Layout),PowerHP(),C.BatteryKWh,TerraUnits::Pounds(C.NetMassKg));}
  case TerraSim::TireAir:{
    if(StockSixAir())return TEXT("Factory CTIS / three circuits / 4 x 20 L / hold Crawl with pressure keys to select axle");
    const int FactoryStage=int(Number(TEXT("factoryTireAirStage"),0));
    const auto H=TerraSim::ResolveTireAirHardware(TireAirHardwareStage());
    const float AddedMass=FMath::Max(0.f,H.MassKg-TerraSim::ResolveTireAirHardware(FactoryStage).MassKg);
    return H.Stage?FString::Printf(TEXT("%s%.2f PSI/s inflate / %.2f deflate / up to %.0f mph / +%.0f lb"),FactoryStage?TEXT("Factory CTIS / "):TEXT(""),H.InflatePSIPerSecond,H.DeflatePSIPerSecond,TerraUnits::MPH(H.MaximumSpeedMPS),TerraUnits::Pounds(AddedMass)):TEXT("Stopped manual bleed / garage inflation");
  }
  case TerraSim::CenterDifferential:
    if(HasFactoryCenterLocker()&&HasCenterLocker())return AxleCount()==3?TEXT("Factory center + tandem shaft locks retained / one control / stop to shift"):TEXT("Factory center locker retained / stop and release throttle to shift");
    if(TerraSim::ElectricAllWheelDrive(ElectricLayout()))return AxleCount()==3?TEXT("Independent front/rear motors / geared rear tandem / no selectable center lock"):TEXT("Independent motors: no mechanical center shaft");
    if(!HasFourDrive())return TEXT("Fit the four-wheel drivetrain conversion first");
    if(!S)return HasRigidTransfer()?TEXT("Part-time 4H / 4L already couples both shafts"):TEXT("No selectable center lock fitted");
    return FString::Printf(TEXT("Full-time center case / selectable lock / +%.0f lb hardware / %s"),TerraUnits::Pounds(TerraSim::CenterHardwareMass(S)),S==1?TEXT("standard case"):S==2?TEXT("reinforced case"):TEXT("high-load case"));
  case TerraSim::Differentials:
    if(AxleCount()==3)return FString::Printf(TEXT("Front: %s / both rear axles: selectable lockers%s"),IndependentWheel(0)?TEXT("virtual lock"):TEXT("selectable locker"),S==3?TEXT(" / unlocked limited-slip preload"):TEXT(""));
    return FString::Printf(TEXT("Front: %s  /  Rear: %s%s"),IndependentWheel(0)?TEXT("motor torque control"):HasLocker(true)?TEXT("selectable locker"):TEXT("open"),IndependentWheel(2)?TEXT("motor torque control"):HasLocker(false)?TEXT("selectable locker"):TEXT("open"),S==3?TEXT("  /  3:1 limited-slip preload"):TEXT(""));
  case TerraSim::Portals:
    if(Number(TEXT("factoryPortalLiftM"),0)>0)return FString::Printf(TEXT("Factory drop %.1f in / added %.1f in clearance / %.2f:1 extra reduction / +%.0f lb"),TerraUnits::Inches(Number(TEXT("factoryPortalLiftM"),0)),TerraUnits::Inches(Tuning.PortalLift),PortalReduction(),TerraUnits::Pounds(Tuning.HardwareMass));
    return FString::Printf(TEXT("+%.1f in clearance  /  %.2f:1 reduction  /  +%.0f lb  /  %.0f%% gearing speed"),TerraUnits::Inches(PortalLift()),PortalReduction(),TerraUnits::Pounds(Tuning.HardwareMass),100/PortalReduction());
  }
  return FString();
}
float ATerraVehicle::ImpactDamage(float Impulse) const { return Impulse/(Mass*100*95)*Tuning.Damage; }
