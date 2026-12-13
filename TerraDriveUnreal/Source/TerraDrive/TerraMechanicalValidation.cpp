#include "TerraMechanicalValidation.h"
#include "TerraContact.h"
#include "TerraGaragePoseValidation.h"
#include "TerraVehicle.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "Components/BoxComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

namespace TerraMechanicalValidation {
namespace {
constexpr int PortalStages=4;
constexpr int MigrationChecks=9,PersistenceChecks=3,CapabilityChecksPerVehicle=8,
  StationaryChecksPerTrial=10,GrowthChecksPerVehicle=PortalStages-1,SpinChecksPerVehicle=4,HubFitChecks=1,BodyFitChecks=13+5+(8+2)*(PortalStages+1),
  TrackTireChecksPerVehicle=4,TrackCapableVehicles=ATerraVehicle::VehicleCount-3;
struct FState {
  TWeakObjectPtr<ATerraVehicle> Vehicle;
  TerraSim::UpgradeSetup Before[ATerraVehicle::VehicleCount];
  int Trial=0,Phase=0,OriginalVehicle=0,StockBoxes=0;
  float Time=0,PreviousHeight=0;
} State;
FString Fixture(const TCHAR* Name){return FPaths::ProjectSavedDir()/TEXT("Validation")/Name;}
FString FixturePlanPath(const TCHAR* Name){
  FString Report;
  if(FParse::Value(FCommandLine::Get(),TEXT("TerraReport="),Report)&&!Report.IsEmpty())return FPaths::GetPath(Report)/Name;
  return FPaths::ProjectSavedDir()/TEXT("Validation")/Name;
}
bool SameBuilds(ATerraVehicle* V,const TerraSim::UpgradeSetup* Builds){
  for(int I=0;I<ATerraVehicle::VehicleCount;I++)for(int P=0;P<TerraSim::PartCount;P++)if(V->Builds[I].Stage[P]!=Builds[I].Stage[P])return false;
  return true;
}
bool WriteFixturePlan(){
  auto Root=MakeShared<FJsonObject>();Root->SetNumberField(TEXT("version"),1);
  Root->SetNumberField(TEXT("vehicleCount"),ATerraVehicle::VehicleCount);Root->SetNumberField(TEXT("partCount"),TerraSim::PartCount);
  Root->SetNumberField(TEXT("portalStages"),PortalStages);Root->SetNumberField(TEXT("migrationChecks"),MigrationChecks);
  Root->SetNumberField(TEXT("persistenceChecks"),PersistenceChecks);Root->SetNumberField(TEXT("capabilityChecksPerVehicle"),CapabilityChecksPerVehicle);
  Root->SetNumberField(TEXT("stationaryChecksPerTrial"),StationaryChecksPerTrial);Root->SetNumberField(TEXT("growthChecksPerVehicle"),GrowthChecksPerVehicle);
  Root->SetNumberField(TEXT("spinChecksPerVehicle"),SpinChecksPerVehicle);
  Root->SetNumberField(TEXT("hubFitChecks"),HubFitChecks);
  Root->SetNumberField(TEXT("bodyFitChecks"),BodyFitChecks);
  Root->SetNumberField(TEXT("tandemMountChecks"),PortalStages);
  Root->SetNumberField(TEXT("trackTireChecksPerVehicle"),TrackTireChecksPerVehicle);
  Root->SetNumberField(TEXT("trackCapableVehicles"),TrackCapableVehicles);
  TArray<TSharedPtr<FJsonValue>> Trials;
  for(int I=0;I<ATerraVehicle::VehicleCount;++I)for(int Stage=0;Stage<PortalStages;++Stage){
    auto Trial=MakeShared<FJsonObject>();Trial->SetNumberField(TEXT("vehicle"),I);Trial->SetNumberField(TEXT("stage"),Stage);Trials.Add(MakeShared<FJsonValueObject>(Trial));
  }
  Root->SetArrayField(TEXT("trials"),Trials);
  Root->SetNumberField(TEXT("expectedChecks"),MigrationChecks+PersistenceChecks+HubFitChecks+BodyFitChecks+PortalStages+ATerraVehicle::VehicleCount*(CapabilityChecksPerVehicle+GrowthChecksPerVehicle+SpinChecksPerVehicle)+Trials.Num()*StationaryChecksPerTrial+TrackCapableVehicles*TrackTireChecksPerVehicle);
  FString Json;return FJsonSerializer::Serialize(Root,TJsonWriterFactory<>::Create(&Json))&&FFileHelper::SaveStringToFile(Json,*FixturePlanPath(TEXT("mechanical-fixtures.json")));
}
bool WriteFixture(int Version,int Cars,int Parts,bool Invalid=false){
  auto Root=MakeShared<FJsonObject>();Root->SetNumberField(TEXT("version"),Version);Root->SetNumberField(TEXT("vehicle"),2);
  TArray<TSharedPtr<FJsonValue>> Builds;
  for(int I=0;I<Cars;I++){
    TArray<TSharedPtr<FJsonValue>> Stages;
    for(int P=0;P<Parts;P++){
      double Stage=(P+I)%4;
      if(P==TerraSim::Tires||(I==2&&P==TerraSim::Electrical))Stage=0;
      if(Version==9&&P==TerraSim::TireSize)Stage=3;
      if(Invalid&&I==3&&P==4)Stage=.5;
      Stages.Add(MakeShared<FJsonValueNumber>(Stage));
    }
    Builds.Add(MakeShared<FJsonValueArray>(Stages));
  }
  Root->SetArrayField(TEXT("builds"),Builds);
  if(Version>=7){
    Root->SetBoolField(TEXT("energyUsageEnabled"),false);
    TArray<TSharedPtr<FJsonValue>> Air,Charge,Fuel;
    for(int I=0;I<Cars;++I){Air.Add(MakeShared<FJsonValueNumber>(30+I));Charge.Add(MakeShared<FJsonValueNumber>(.2+I*.04));Fuel.Add(MakeShared<FJsonValueNumber>(.3+I*.03));}
    Root->SetArrayField(TEXT("pressureTargets"),Air);Root->SetArrayField(TEXT("batteryCharge"),Charge);Root->SetArrayField(TEXT("fuelLevels"),Fuel);
  }
  FString Json;return FJsonSerializer::Serialize(Root,TJsonWriterFactory<>::Create(&Json))&&FFileHelper::SaveStringToFile(Json,*Fixture(TEXT("mechanical-migration.json")));
}
void SaveChecks(ATerraVehicle* V,TFunctionRef<void(const FString&,bool,float)> Check){
  float BeforeAir[ATerraVehicle::VehicleCount],BeforeCharge[ATerraVehicle::VehicleCount],BeforeFuel[ATerraVehicle::VehicleCount];
  for(int I=0;I<ATerraVehicle::VehicleCount;++I){BeforeAir[I]=V->PressureProfiles[I];BeforeCharge[I]=V->BatteryProfiles[I];BeforeFuel[I]=V->FuelProfiles[I];}
  const bool BeforeEnergy=V->EnergyUsageEnabled,BeforeDamage=V->DamageEnabled;
  const int BeforeLastVehicle=V->SavedVehicleSelection();
  const bool PlanWritten=WriteFixturePlan();
  const auto& Specs=V->Terrain->Data->GetArrayField(TEXT("vehicles"));
  for(int Version:{1,2,3,4,5,6,7,8,9}){
    const int Cars=Version==1?5:Version<4?6:Version<8?9:Version==8?10:ATerraVehicle::VehicleCount;
    const int Parts=TerraSim::UpgradeStageCountForVersion(Version);
    bool Valid=PlanWritten&&WriteFixture(Version,Cars,Parts)&&V->LoadGarage(Fixture(TEXT("mechanical-migration.json")));
    for(int I=0;I<ATerraVehicle::VehicleCount;++I){
      // An old maximum kit selected 50 inches. The current largest fit may
      // be smaller, and the saved suspension must support that fit.
      int Size=0,MinimumSuspension=0;
      if(Version==9){
        const auto& Fits=Specs[I]->AsObject()->GetArrayField(TEXT("tireFits"));
        Size=Fits.Num();
        if(Size>0)MinimumSuspension=Fits.Last()->AsObject()->GetIntegerField(TEXT("minimumSuspensionStage"));
      }
      for(int P=0;P<TerraSim::PartCount;++P){
        int Expected=(P+I)%4;
        if(I>=Cars||P>=Parts||P==TerraSim::Tires||(I==2&&P==TerraSim::Electrical)||
           (Version<=4&&(I==4||I==7)&&P==TerraSim::EVSwap))Expected=0;
        if(P==TerraSim::TireSize)Expected=Size;
        if(P==TerraSim::Suspension)Expected=FMath::Max(Expected,MinimumSuspension);
        Valid&=V->Builds[I].Stage[P]==Expected;
      }
    }
    if(Version>=7){
      Valid&=!V->EnergyUsageEnabled;
      for(int I=0;I<ATerraVehicle::VehicleCount;++I){
        Valid&=FMath::Abs(V->PressureProfiles[I]-(I<Cars?30.f+I:0.f))<.0001f;
        Valid&=FMath::Abs(V->BatteryProfiles[I]-(I<Cars?.2f+I*.04f:.75f))<.0001f;
        Valid&=FMath::Abs(V->FuelProfiles[I]-(I<Cars?.3f+I*.03f:.75f))<.0001f;
      }
    }
    const FString Label=Version==9?TEXT("v9 explicit kits migrate to supported diameters and required spring hardware"):
      FString::Printf(TEXT("v%d garage migration retains old stages and profiles and defaults appended cars and hardware"),Version);
    Check(Label,Valid,Version);
  }
  TerraSim::UpgradeSetup Loaded[ATerraVehicle::VehicleCount];for(int I=0;I<ATerraVehicle::VehicleCount;I++)Loaded[I]=V->Builds[I];
  const bool Rejected=WriteFixture(2,6,7,true)&&!V->LoadGarage(Fixture(TEXT("mechanical-migration.json")));
  Check(TEXT("malformed legacy garage rejects atomically"),Rejected&&SameBuilds(V,Loaded),Rejected?1:0);
  const bool FutureRejected=WriteFixture(TerraSim::GarageSaveVersion+1,ATerraVehicle::VehicleCount,TerraSim::PartCount)&&!V->LoadGarage(Fixture(TEXT("mechanical-migration.json")));
  Check(TEXT("unsupported future garage rejects without changing loaded builds"),FutureRejected&&SameBuilds(V,Loaded),TerraSim::GarageSaveVersion+1);
  for(int I=0;I<ATerraVehicle::VehicleCount;I++){
    V->Builds[I]={};
    for(int P=0;P<TerraSim::PartCount;++P)
      V->Builds[I].Stage[P]=P==TerraSim::TireSize||(I==2&&P==TerraSim::Electrical)?0:(P+I)%4;
    Loaded[I]=V->Builds[I];
  }
  bool RoundTrip=V->SaveGarage(Fixture(TEXT("mechanical-v10.json")));
  FString Json;TSharedPtr<FJsonObject> Root;
  bool Shape=FFileHelper::LoadFileToString(Json,*Fixture(TEXT("mechanical-v10.json")))&&FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json),Root)&&Root.IsValid();
  if(Shape){
    double Version=0;const TArray<TSharedPtr<FJsonValue>>* Cars=nullptr;
    Shape=Root->TryGetNumberField(TEXT("version"),Version)&&Version==TerraSim::GarageSaveVersion&&Root->TryGetArrayField(TEXT("builds"),Cars)&&Cars->Num()==ATerraVehicle::VehicleCount;
    if(Shape)for(const auto& Car:*Cars){const TArray<TSharedPtr<FJsonValue>>* Parts=nullptr;Shape&=Car->TryGetArray(Parts)&&Parts->Num()==TerraSim::PartCount;}
  }
  for(auto& B:V->Builds)B={};
  RoundTrip&=Shape&&V->LoadGarage(Fixture(TEXT("mechanical-v10.json")))&&SameBuilds(V,Loaded);
  Check(TEXT("v10 garage round trip persists every ordered upgrade for the complete vehicle roster"),RoundTrip,TerraSim::PartCount);
  for(int I=0;I<ATerraVehicle::VehicleCount;I++){
    V->Builds[I]=State.Before[I];V->PressureProfiles[I]=BeforeAir[I];V->BatteryProfiles[I]=BeforeCharge[I];V->FuelProfiles[I]=BeforeFuel[I];
  }
  V->EnergyUsageEnabled=BeforeEnergy;V->DamageEnabled=BeforeDamage;V->RestoreValidationSelection(BeforeLastVehicle);
}
void CapabilityChecks(ATerraVehicle* V,TFunctionRef<void(const FString&,bool,float)> Check){
  const int I=V->VehicleIndex;
  const FString Label=FString::Printf(TEXT("vehicle %d "),I);
  V->ResetUpgrades(false);
  const auto Stock=V->DriveCapabilities();
  const auto Factory=V->Terrain->Data->GetArrayField(TEXT("vehicles"))[I]->AsObject();
  const auto Features=Factory->GetObjectField(TEXT("features"));
  bool FactoryFourDrive=false;
  for(const auto& Mode:Factory->GetArrayField(TEXT("driveModes")))FactoryFourDrive|=Mode->AsString().Contains(TEXT("4"))||Mode->AsString().Contains(TEXT("AWD"))||Mode->AsString().Contains(TEXT("6"));
  const bool FactoryFrontPrimary=Factory->GetStringField(TEXT("defaultMode"))==TEXT("FWD");
  const float FactoryLow=FMath::Max(1.f,float(Factory->GetNumberField(TEXT("lowRatio"))));
  const bool FrontLock=Features->GetBoolField(TEXT("frontLocker"))||V->IndependentWheel(0),RearLock=Features->GetBoolField(TEXT("rearLocker"))||V->IndependentWheel(2);
  Check(Label+TEXT("stock factory drivetrain and mechanical or virtual lockers retained"),Stock.FourDrive==FactoryFourDrive&&Stock.FrontPrimary==FactoryFrontPrimary&&Stock.FrontLocker==FrontLock&&Stock.RearLocker==RearLock&&FMath::IsNearlyEqual(Stock.LowRatio,FactoryLow,.001f)&&V->HasLowRange()==(FactoryLow>1.05f),Stock.LowRatio);
  V->SetUpgrade(TerraSim::Drivetrain,1,false);V->FourDrive=true;
  Check(Label+TEXT("4H conversion drives all four wheels"),V->HasFourDrive()&&V->DrivenWheel(0)&&V->DrivenWheel(1)&&V->DrivenWheel(2)&&V->DrivenWheel(3),V->Mass);
  V->SetUpgrade(TerraSim::Drivetrain,2,false);V->LowRange=true;
  Check(Label+TEXT("low range conversion selects at least 2.5 to one without reducing factory ratio"),V->HasLowRange()&&V->EffectiveLowRatio()>=2.5f&&V->EffectiveLowRatio()>=Stock.LowRatio,V->EffectiveLowRatio());
  V->SetUpgrade(TerraSim::Drivetrain,3,false);
  Check(Label+TEXT("crawler stage strengthens reduction while retaining factory gearing"),V->EffectiveLowRatio()>=3.5f&&V->EffectiveLowRatio()>=Stock.LowRatio,V->EffectiveLowRatio());
  V->SetUpgrade(TerraSim::Differentials,1,false);
  Check(Label+TEXT("main drive axle locker retrofit is present"),V->HasLocker(FactoryFrontPrimary),V->UpgradeStage(TerraSim::Differentials));
  V->SetUpgrade(TerraSim::Differentials,2,false);V->Speed=0;V->FourDrive=V->LowRange=true;
  V->FrontLocked=V->RearLocked=false;V->ToggleLocker(false);V->ToggleLocker(true);
  Check(Label+TEXT("both retrofitted lockers engage through the player controls"),V->HasLocker(true)&&V->HasLocker(false)&&V->FrontLocked&&V->RearLocked,V->FrontLocked+V->RearLocked);
  V->SetUpgrade(TerraSim::Differentials,3,false);
  Check(Label+TEXT("competition differential stage retains both selectable lockers"),V->HasLocker(true)&&V->HasLocker(false),V->UpgradeStage(TerraSim::Differentials));
  V->ResetUpgrades(false);
  Check(Label+TEXT("removing aftermarket hardware returns exactly to factory capability"),V->HasFourDrive()==Stock.FourDrive&&V->HasLowRange()==(Stock.LowRatio>1.05f)&&V->HasLocker(true)==Stock.FrontLocker&&V->HasLocker(false)==Stock.RearLocker,V->Mass);
}
void TrackTireChecks(ATerraVehicle* V,TFunctionRef<void(const FString&,bool,float)> Check){
  if(V->VehicleIndex==2||V->WheelCount()==6||V->SpecValue(TEXT("monsterTruck"))>0)return;
  const FString Label=FString::Printf(TEXT("vehicle %d tire kit / track "),V->VehicleIndex);
  V->Speed=0;V->ResetUpgrades(false);
  const int Size=V->UpgradeMaxStage(TerraSim::TireSize);
  const int Required=V->RequiredTireSuspensionStage(Size);
  V->SetUpgrade(TerraSim::Suspension,Required,false);
  V->SetUpgrade(TerraSim::TireSize,Size,false);
  const float KitDiameter=V->TireDiameter();const auto KitMesh=V->Wheels[0]->GetStaticMesh();
  V->SetTracks(true);
  Check(Label+TEXT("rejects tracks without changing the selected kit or tire mesh"),
    Size>0&&!V->Tracks&&V->UpgradeStage(TerraSim::TireSize)==Size&&KitMesh&&V->Wheels[0]->GetStaticMesh()==KitMesh&&
    FMath::IsNearlyEqual(V->TireDiameter(),KitDiameter)&&V->Notice.Contains(TEXT("factory diameter")),V->TireDiameter());
  V->SetUpgrade(TerraSim::TireSize,0,false);V->SetTracks(true);
  const float TrackDiameter=V->TireDiameter();const auto TrackMesh=V->Wheels[0]->GetStaticMesh();
  Check(Label+TEXT("accepts stock-diameter track pods as the positive control"),V->Tracks&&TrackMesh&&TrackMesh!=KitMesh&&
    V->UpgradeStage(TerraSim::TireSize)==0&&V->Wheels[0]->GetComponentScale().Equals(FVector::OneVector,.0001f),TrackDiameter);
  V->SetUpgrade(TerraSim::TireSize,Size,false);
  Check(Label+TEXT("rejects larger tires without changing installed pods or their radius"),V->Tracks&&
    V->UpgradeStage(TerraSim::TireSize)==0&&V->Wheels[0]->GetStaticMesh()==TrackMesh&&
    FMath::IsNearlyEqual(V->TireDiameter(),TrackDiameter)&&V->Notice.Contains(TEXT("Remove the tracks")),V->TireDiameter());
  V->SetTracks(false);V->SetUpgrade(TerraSim::TireSize,Size,false);
  Check(Label+TEXT("accepts the retained size option after track removal"),Size>0&&!V->Tracks&&V->UpgradeStage(TerraSim::TireSize)==Size&&
    V->Wheels[0]->GetStaticMesh()==KitMesh&&FMath::IsNearlyEqual(V->TireDiameter(),KitDiameter),V->TireDiameter());
  V->ResetUpgrades(false);
}
void MonsterMounts(ATerraVehicle* V,const FString& Label,TFunctionRef<void(const FString&,bool,float)> Check){
  const auto* Steel=V->RunningGearMeshes.IsValidIndex(0)?V->RunningGearMeshes[0].Get():nullptr;
  const auto* Chrome=V->RunningGearMeshes.IsValidIndex(1)?V->RunningGearMeshes[1].Get():nullptr;
  const auto Pose=V->GetActorTransform();
  const auto Up=V->GetActorUpVector(),Fwd=V->GetActorForwardVector();
  const float TireWidth=V->SpecValue(TEXT("tireWidth"))*V->Tuning.TireWidth;
  const float CG=100.f*V->SpecValue(TEXT("cgHeight"));
  const float Drop=V->PortalLift()*100.f;
  const bool Ready=V->Wheels.Num()==4&&V->SuspensionParts.Num()>=20&&Steel&&Chrome;
  auto Tip=[](const FTransform& T,int Sign){return T.TransformPosition(FVector(0,0,Sign*50));};
  auto Connects=[&](const auto* Group,const FVector& A,const FVector& B,double R){
    int Count=0;
    for(int I=0;I<Group->GetInstanceCount();++I){
      FTransform S;
      if(Group->GetInstanceTransform(I,S,true)&&Tip(S,-1).Equals(A,.1)&&Tip(S,1).Equals(B,.1)
        &&FMath::Abs(S.GetScale3D().X*50.-R)<.01)++Count;
    }
    return Count==1;
  };
  int Tubes=0,Rams=0;
  for(int I=0;Ready&&I<4;++I){
    const bool Front=I<2;
    const float Side=I%2?1.f:-1.f;
    const float Y=Front?30.5f:39.f;
    const FVector Eye=Pose.TransformPosition(FVector(Front?175:-175,Side*Y,199.2f-CG));
    const auto* Pair=V->SuspensionParts[I*4+2].Get();
    const FVector Hub=V->Wheels[I]->GetComponentLocation()+Up*Drop;
    const FVector Mid=(Hub+V->Wheels[I^1]->GetComponentLocation()+Up*Drop)*.5;
    const FVector Seat=Mid+(Hub-Mid)*(Y/(V->AxleTrackM(I/2)*50.f));
    const FVector Foot=Seat-Up*15.;
    const auto Shaft=V->SuspensionParts[I*4+1]->GetComponentTransform();
    const auto Arm=V->SuspensionParts[I*4+3]->GetComponentTransform();
    const FVector Pivot=Pose.TransformPosition(FVector(Front?67.:-89.,Side*(Front?43.6:35.),(Front?83.5:77.5)-CG));
    const FVector Upper=Pose.TransformPosition(FVector(Front?67.:-89.,Side*17.6,(Front?104.9:98.9)-CG));
    if(Pair&&Pair->IsVisible()&&Pair->GetStaticMesh()&&Pair->GetStaticMesh()->GetName()==TEXT("detail_nitrogenstrut")&&
       FMath::Abs(Pair->GetStaticMesh()->GetBoundingBox().Min.Z+89.5)<.1&&
       Pair->GetComponentLocation().Equals(Eye,.1)&&Pair->GetComponentQuat().Equals(Pose.GetRotation(),.001)&&
       Pair->GetComponentScale().Equals(FVector::OneVector,.001)&&
       Tip(Arm,-1).Equals(Pivot,.1)&&Tip(Arm,1).Equals(Seat-Up*7.,.1)&&Connects(Steel,Upper,Seat+Up*8.,2.7)&&
       Tip(Shaft,-1).Equals(Foot-Fwd*6.7,.1)&&Tip(Shaft,1).Equals(Eye-Fwd*6.7-Up*87.,.1)&&
       Connects(Chrome,Foot+Fwd*6.7,Eye+Fwd*6.7-Up*87.,2.4))++Tubes;

    // Read steering from the spinning wheel basis, separately from the
    // angle used by the rendering code. Drive both axles on the spin trial.
    const FVector Out=V->Wheels[I]->GetComponentQuat().GetAxisY()*Side;
    const FVector PivotEnd=Hub-Out*(TireWidth*57.5f);
    const FVector Knuckle=PivotEnd+FVector::CrossProduct(Out*Side,Up)*(Front?11.7:-11.7);
    const FVector Eyelet=Mid+Fwd*(Front?27.8:-27.8)+(Hub-Mid).GetSafeNormal()*6.5+Up*1.8;
    const auto Beam=V->SuspensionParts[16+2*(I/2)]->GetComponentTransform();
    if(Tip(Beam,I%2?1:-1).Equals(Seat,.1)&&Connects(Steel,Seat,PivotEnd,8.25)&&
       Connects(Steel,PivotEnd,Knuckle,3.05)&&Connects(Chrome,Knuckle-Up*5.55,Knuckle+Up*5.55,1.6)&&
       Connects(Steel,Eyelet,Eyelet+(Knuckle-Eyelet).GetSafeNormal()*26.,4.1)&&
       Connects(Chrome,Eyelet+(Knuckle-Eyelet).GetSafeNormal()*26.,Knuckle,2.05))++Rams;
  }
  Check(Label+TEXT("paired nitrogen cylinders stay on the frame and all eight plungers slide in their glands"),Tubes==4,Tubes*2);
  Check(Label+TEXT("front and rear hydraulic rams join the beam to all four steering knuckles"),Rams==4,Rams);
}

// Compare actual instance transforms with the articulated meshes. Read
// both ends of the cylinders, so shortening a rod without moving its
// midpoint cannot leave a disconnected pivot unnoticed.
void MountCheck(ATerraVehicle* V,const FString& Label,TFunctionRef<void(const FString&,bool,float)> Check){
  const int Id=V->VehicleIndex;
  if(Id==10)return MonsterMounts(V,Label,Check);
  if(Id==0||Id==6||Id==9)return;
  const auto* Seats=V->UnderbodyMeshes.IsValidIndex(3)?V->UnderbodyMeshes[3].Get():nullptr;
  const auto* Rods=V->RunningGearMeshes.IsValidIndex(0)?V->RunningGearMeshes[0].Get():nullptr;
  const auto* Pins=V->RunningGearMeshes.IsValidIndex(5)?V->RunningGearMeshes[5].Get():nullptr;
  const int Corners=Id==1||Id==3||Id==7||Id==8?2:4;
  bool Fit=Seats&&Rods&&Pins&&V->SuspensionParts.Num()>=Corners*4&&V->HubDetails.Num()>=Corners*4;
  int Joined=0;
  auto AtSeat=[&](const FVector& End){
    for(int J=0;Seats&&J<Seats->GetInstanceCount();++J){
      FTransform Seat;
      if(Seats->GetInstanceTransform(J,Seat,true)&&Seat.GetLocation().Equals(End,.12)&&
         FMath::Abs(Seat.GetScale3D().Z-.059)<.0001)return true;
    }
    return false;
  };
  auto End=[](const FTransform& Part,int Side){return Part.TransformPosition(FVector(0,0,Side*50));};
  const bool Fork=Id==1||Id==4||Id==7||Id==8,FiveLink=Id==5;
  for(int I=0;Fit&&I<Corners;++I){
    const FTransform Arm=V->SuspensionParts[I*4+3]->GetComponentTransform();
    const FVector Aft=End(Arm,-1),AftBall=End(Arm,1);
    const FVector Local=V->GetActorTransform().InverseTransformPosition(Aft);
    const float Rest=100.f*(V->SpecValue(TEXT("tireRadius"))+V->SpecValue(TEXT("factoryPortalLiftM"))-V->SpecValue(TEXT("cgHeight")));
    Fit&=AtSeat(Aft)&&FMath::Abs(Local.Z-Rest+(Id==8?6:4))<.12;
    int Links=0;
    FVector Ahead=FVector::ZeroVector,ForwardBall=FVector::ZeroVector;
    for(int J=0;J<Rods->GetInstanceCount();++J){
      FTransform Link;
      if(Rods->GetInstanceTransform(J,Link,true)&&AtSeat(End(Link,-1))&&
          FMath::Abs(FVector::Dist(End(Link,1),AftBall)-(FiveLink?8.:0.))<.12){
        Ahead=End(Link,-1);
        ForwardBall=End(Link,1);
        Links++;
      }
    }
    Fit&=Links==1;
    if((FiveLink||Fork)&&Links==1){
      FVector Tips[2];
      for(int K=0;K<2;K++){
        const auto* Branch=V->HubDetails[I*4+K].Get();
        Fit&=Branch->IsVisible()&&AtSeat(End(Branch->GetComponentTransform(),-1));
        Tips[K]=End(Branch->GetComponentTransform(),1);
      }
      const FVector Lower=End(V->SuspensionParts[I*4]->GetComponentTransform(),-1);
      const FVector Foot=FiveLink?FMath::Lerp(Ahead,ForwardBall,.65):Lower;
      if(FiveLink){
        const FVector Top=End(V->SuspensionParts[I*4+1]->GetComponentTransform(),1);
        // Compare joint span with joint span, independent of link length.
        Fit&=(Tips[1]-Tips[0]).Equals(ForwardBall-AftBall,.12)&&Lower.Equals(FMath::Lerp(Foot,Top,.315),.12);
        // Both sides of the strut fork must run from opposite ends of
        // the cross pin to the foot of the damper, with no gap at the bend.
        const FVector Across=(Ahead-ForwardBall).GetSafeNormal();
        for(double Sign:{-1.,1.}){
          const FVector Eye=Foot+Across*(Sign*3.65);
          int Paths=0;
          for(int J=0;J<Rods->GetInstanceCount();++J){
            FTransform First;
            if(!Rods->GetInstanceTransform(J,First,true)||!End(First,-1).Equals(Eye,.12))continue;
            for(int K=0;K<Rods->GetInstanceCount();++K){
              FTransform Second;
              if(Rods->GetInstanceTransform(K,Second,true)&&End(First,1).Equals(End(Second,-1),.12)&&
                 End(Second,1).Equals(Lower,.12))++Paths;
            }
          }
          Fit&=Paths==1;
        }
      }
      int Found=0;
      for(int J=0;J<Pins->GetInstanceCount();++J){
        FTransform Pin;
        if(Pins->GetInstanceTransform(J,Pin,true)&&Pin.GetLocation().Equals(Foot,.12)&&
            FMath::Abs(Pin.GetScale3D().X-(FiveLink?.062:.081))<.0001)++Found;
      }
      Fit&=Found==1&&(FiveLink||Foot.Equals(FMath::Lerp((Aft+Ahead)*.5,AftBall,.71),.12));
    }
    if(Fit)Joined++;
  }
  Check(Label+TEXT("independent suspension eyes and damper feet meet the actual mounts"),Fit&&Joined==Corners,Joined);
}


void TandemMountChecks(ATerraVehicle* V,const FString& Label,TFunctionRef<void(const FString&,bool,float)> Check){
  if(V->VehicleIndex!=9)return;
  const auto Pose=V->GetActorTransform();
  const FVector Up=V->GetActorUpVector();
  const float Drop=V->PortalLift()*100.f,CG=100.f*V->SpecValue(TEXT("cgHeight"));
  const double HalfWidth=double(V->SpecValue(TEXT("tireWidth")))*50.;
  const auto Tip=[](const FTransform& Part,int Sign){return Part.TransformPosition(FVector(0,0,Sign*50));};
  double Gap=100.;
  int Seated=0;
  for(int I=0;I<6&&V->WheelCount()==6&&V->Wheels.Num()==6&&V->SuspensionParts.Num()==30;I++){
    const auto* Spring=V->SuspensionParts[I*4+2].Get();
    if(!Spring||!Spring->GetStaticMesh()||!Spring->GetMaterial(0)||!Spring->IsVisible()||
       Spring->GetMaterial(0)->GetName()!=TEXT("Native_PortalSpring"))continue;
    const auto Coil=Spring->GetComponentTransform();
    const auto Barrel=V->SuspensionParts[I*4]->GetComponentTransform();
    const auto Piston=V->SuspensionParts[I*4+1]->GetComponentTransform();
    const float Side=I%2?1.f:-1.f,Track=V->AxleTrackM(I/2);
    const bool Front=I<2;
    const FVector Hub=V->Wheels[I]->GetComponentLocation(),Axle=Hub+Up*Drop;
    const FVector Mid=(Axle+V->Wheels[I^1]->GetComponentLocation()+Up*Drop)*.5;
    const FVector Seat=Mid+(Axle-Mid)*((Front?53.1:63.1)/(Track*50.))+
        V->GetActorForwardVector()*(Front?6.3:-10.2)+Up*4.8;
    const FVector Hose=Pose.TransformPosition(FVector(100.f*V->AxleOffsetM(I/2)+(Front?-5.8:1.9),
      Side*(Front?56.:63.8),102.-CG));
    if(Tip(Coil,-1).Equals(Seat,.14)&&Tip(Piston,1).Equals(Hose,.14)&&
       FVector::Dist(Tip(Coil,1),Tip(Piston,1))>11.9)Seated++;
    // Project the entire barrel and spring against the tire's inboard
    // plane. This bound holds regardless of bump or droop on the plane.
    const FVector Size=Spring->GetStaticMesh()->GetBoundingBox().GetSize();
    const double Radius=FMath::Max(Size.X,Size.Y)*.5*Coil.GetScale3D().X;
    for(int K=-4;K<=4;K++){
      const float Rack=FMath::DegreesToRadians(.25f*K*V->TireKitSteeringDegrees);
      const float Angle=Front?TerraSim::AckermannAngle(Rack,0,Side*Track*.5f,V->SteeringSpanM()):0;
      const FVector Out=FQuat(Up,Angle).RotateVector(V->GetActorRightVector())*Side;
      auto Clearance=[&](const FVector &P,double R){
        Gap=FMath::Min(Gap,FVector::DotProduct(Out,Hub-P)-R-HalfWidth);
      };
      for(int Sign:{-1,1}){
        Clearance(Tip(Coil,Sign),Radius);
        Clearance(Tip(Barrel,Sign),Barrel.GetScale3D().X*50.);
      }
    }
  }
  Check(Label+TEXT("six red coils meet the beam and the fixed damper eyes meet the reservoir hoses at safe lock clearance"),
    Seated==6&&Gap>.35,Gap*10.);
}

void GearChecks(ATerraVehicle* V,int Stage,const FString& Label,TFunctionRef<void(const FString&,bool,float)> Check){
  bool Loaded=V->RunningGearMeshes.Num()==9,Finite=Loaded,Lightweight=Loaded;
  int Instances=0,Rotors=0;
  for(int G=0;G<V->RunningGearMeshes.Num();++G){
    const auto* C=V->RunningGearMeshes[G].Get();
    Loaded&=C&&C->GetStaticMesh()&&C->GetMaterial(0);
    if(C&&C->GetStaticMesh())for(int S=0;S<C->GetNumMaterials();S++)Loaded&=C->GetMaterial(S)&&C->GetMaterial(S)->GetUsageByFlag(MATUSAGE_InstancedStaticMeshes);
    if(!C){Finite=Lightweight=false;continue;}
    Lightweight&=C->GetCollisionEnabled()==ECollisionEnabled::NoCollision&&!C->CastShadow;
    if(G>=6)Rotors+=C->GetInstanceCount();
    for(int I=0;I<C->GetInstanceCount();++I){
      FTransform T;
      Finite&=C->GetInstanceTransform(I,T,true)&&!T.ContainsNaN()&&T.GetScale3D().GetMin()>0&&T.GetRotation().IsNormalized();Instances++;
    }
  }
  Check(Label+TEXT("all nine loaded running gear groups retain the legacy suspension and hub components"),Loaded&&V->SuspensionParts.Num()==V->WheelCount()*5&&V->HubDetails.Num()==V->WheelCount()*4,Instances);
  Check(Label+TEXT("live axle suspension steering and brake instances have finite positive transforms"),Finite&&Instances>=30,Instances);
  Check(Label+TEXT("instanced running gear adds no individual shadows or physical collision"),Lightweight,V->RunningGearMeshes.Num());
  // Actual cooked bounds, in mm. The two pinion brakes on the stock
  // monster truck replace all four wheel rotors. Its EV kit has hub brakes.
  static constexpr float Diameter[ATerraVehicle::VehicleCount][2]={
    {330,342},{311,308},{282,260},{300,298},{355,357},{440,370},
    {330,330},{353,353},{400,370},{375,330},{380,380},{294,290}};
  const bool Shaft=V->VehicleIndex==10&&!V->IsElectric();
  bool Architecture=Rotors==(Shaft?2:V->WheelCount());
  for(int G=6;G<=8;G++){
    const auto* Group=V->RunningGearMeshes.IsValidIndex(G)?V->RunningGearMeshes[G].Get():nullptr;
    const int Expected=G==8?(Shaft?2:0):Shaft?0:G==6?2:V->WheelCount()-2;
    const float Nominal=G==8?309.626f:Diameter[V->VehicleIndex][G-6];
    if(!Group||!Group->GetStaticMesh()||Group->GetInstanceCount()!=Expected){Architecture=false;continue;}
    const FVector Size=Group->GetStaticMesh()->GetBoundingBox().GetSize()*10.f;
    Architecture&=FMath::Abs(Size.X-Nominal)<.6f&&FMath::Abs(Size.Z-Nominal)<.6f;
    for(int J=0;J<Expected;J++){
      FTransform T;
      Architecture&=Group->GetInstanceTransform(J,T,true)&&T.GetScale3D().Equals(FVector::OneVector,.0001f);
    }
  }
  Check(Label+TEXT("cooked front rear and pinion brakes retain the axle-specific count and diameter"),Architecture,Rotors);
  const int Boxes=V->RunningGearMeshes.IsValidIndex(4)?V->RunningGearMeshes[4]->GetInstanceCount():-1;
  if(Stage==0)State.StockBoxes=Boxes;
  Check(Label+TEXT("portal stages retain one housing per wheel without duplicating factory portals"),Boxes==(V->SpecValue(TEXT("factoryPortalLiftM"))>0?State.StockBoxes:State.StockBoxes+(Stage?V->WheelCount():0)),Boxes-State.StockBoxes);
}
void SpinChecks(ATerraVehicle* V,TFunctionRef<void(const FString&,bool,float)> Check){
  const FString Label=FString::Printf(TEXT("vehicle %d stock "),V->VehicleIndex);
  bool Rims=V->Rims.Num()==V->WheelCount(),Rotors=true,Calipers=V->HubDetails.Num()==V->WheelCount()*4;
  float Rotation=0;int RotorIndex[9]={};
  FString Asset=Rims&&V->Rims[0]->GetStaticMesh()?V->Rims[0]->GetStaticMesh()->GetName():FString();
  Rims&=Asset.RemoveFromEnd(TEXT("_rim"));
  const FVector Up=V->GetActorUpVector();
  for(int I=0;I<V->WheelCount();++I){
    Rotation=FMath::Max(Rotation,FMath::Abs(V->WheelState[I].Rotation));
    const auto Q=V->Wheels[I]->GetComponentQuat();
    Rims&=V->Rims.IsValidIndex(I)&&V->Rims[I]->GetStaticMesh()&&
        V->Rims[I]->GetStaticMesh()->GetName()==Asset+(V->VehicleIndex==5&&I>=2?TEXT("_rear"):TEXT(""))+(I%2?TEXT("_rim_right"):TEXT("_rim"));
    const FVector RimScale=V->Rims.IsValidIndex(I)?V->Rims[I]->GetComponentScale():FVector::ZeroVector;
    Rims&=V->Rims.IsValidIndex(I)&&V->Rims[I]->GetComponentQuat().Equals(Q,.001f)&&FMath::Abs(RimScale.X-1)<.001f&&FMath::Abs(RimScale.Z-1)<.001f;
    if(!V->HubDetails.IsValidIndex(I*4+2)){Calipers=Rotors=false;continue;}
    const auto* Caliper=V->HubDetails[I*4+2].Get();
    if(!Caliper||!Caliper->GetStaticMesh()){Calipers=Rotors=false;continue;}
    FTransform T;
    if(V->VehicleIndex==10){
      if(I%2){Calipers&=!Caliper->IsVisible();continue;}
      const int Axle=I/2;
      const auto Frame=Caliper->GetComponentQuat();
      const FVector Axis=Frame.GetAxisY(),Out=V->GetActorForwardVector()*(Axle?1.f:-1.f);
      const FVector Center=V->SuspensionParts[V->WheelCount()*4+1+2*Axle]->GetComponentLocation();
      const FVector Flange=Center+Out*20.f+Axis*14.f;
      const float Turns=(V->WheelState[I].Rotation+V->WheelState[I+1].Rotation)*.5f;
      const float Phase=Turns*V->SpecValue(TEXT("finalDrive"))*V->PortalReduction()*(Axle?1.f:-1.f);
      Rotors&=V->RunningGearMeshes.IsValidIndex(8)&&V->RunningGearMeshes[8]->GetInstanceTransform(Axle,T,true)&&
          T.GetRotation().Equals(Frame*FQuat(FVector::RightVector,Phase),.001f)&&T.GetLocation().Equals(Flange,.1f);
      Calipers&=Caliper->IsVisible()&&Caliper->GetStaticMesh()->GetName()==TEXT("detail_pinion_caliper")&&
          Caliper->GetComponentLocation().Equals(Flange,.1f)&&FVector::DotProduct(Axis,Out)>.70f&&
          FVector::DotProduct(Frame.GetAxisZ(),Up)>.70f;
      continue;
    }
    const int G=I<2?6:7;
    const auto Flip=I%2?FQuat(FVector::UpVector,PI):FQuat::Identity;
    const auto WheelCenter=V->Wheels[I]->GetComponentLocation();
    Rotors&=V->RunningGearMeshes.IsValidIndex(G)&&V->RunningGearMeshes[G]->GetInstanceTransform(RotorIndex[G]++,T,true)&&
        T.GetRotation().Equals(Q*Flip,.001f)&&T.GetLocation().Equals(WheelCenter,.1f);
    const auto Steering=FQuat(Up,V->WheelState[I].Angle)*V->GetActorQuat();
    const FString Base=Asset+(I<2?TEXT("_front"):TEXT("_rear"));
    Calipers&=Caliper->IsVisible()&&Caliper->GetComponentQuat().Equals(Steering,.001f)&&
        Caliper->GetComponentLocation().Equals(WheelCenter,.1f)&&
        Caliper->GetStaticMesh()->GetName()==Base+(I%2?TEXT("_caliper_right"):TEXT("_caliper"));
  }
  MountCheck(V,Label,Check);
  const float Midpoint=(V->AxleOffsetM(0)+V->AxleOffsetM(V->AxleCount()-1))*50.f;
  const float Drop=V->SpecValue(TEXT("cgHeight"))*100.f;
  if(V->VehicleIndex==0||V->VehicleIndex==1||V->VehicleIndex==7||V->VehicleIndex==8){
    const auto* Plates=V->UnderbodyMeshes.IsValidIndex(1)?V->UnderbodyMeshes[1].Get():nullptr;
    const float Front=V->AxleOffsetM(0)*100.f;
    int Extra=0,Cells=0;
    for(int I=0;Plates&&I<Plates->GetInstanceCount();++I){
      FTransform T;
      if(!Plates->GetInstanceTransform(I,T,false)){++Extra;continue;}
      const FVector Size=T.GetScale3D()*100.;
      if(Size.Y>56.&&T.GetLocation().X>Front+15.)++Extra;
      if(V->VehicleIndex==7&&Size.Y>99.&&FMath::Abs(T.GetLocation().X-Midpoint)<95.){
        if(T.GetLocation().Z+Drop-Size.Z*.5>25.7)++Cells;
      }
    }
    Check(Label+TEXT("front pressing has no second bumper below it"),Plates&&Extra==0,Extra);
    if(V->VehicleIndex==7)Check(Label+TEXT("EQ tray reinforcement stays behind the composite plate"),Cells==5,Cells);
  }
  const auto* Pipes=V->UnderbodyMeshes.IsValidIndex(2)?V->UnderbodyMeshes[2].Get():nullptr;
  auto Termination=[&](const FVector& End,float Outer){
    int Count=0;
    for(int I=0;Pipes&&I<Pipes->GetInstanceCount();++I){
      FTransform T;
      if(Pipes->GetInstanceTransform(I,T,false)&&T.TransformPosition(FVector(0,0,50)).Equals(End,.12)&&
          FMath::Abs(50.*T.GetScale3D().X-Outer)<.04)++Count;
    }
    return Count==1;
  };
  if(V->VehicleIndex<=3||V->VehicleIndex==11||V->VehicleIndex==6){
    // Authored inlet centres before the body is moved to its CG. The EXP
    // instead terminates the pipe below the passenger-side cargo locker.
    FVector Port;
    float R=3.f;
    switch(V->VehicleIndex){
      case 0:Port=FVector(-176.7,-31.9,50.8);break;
      case 1:Port=FVector(-176.3,-31.9,50.8);break;
      case 2:Port=FVector(-162.4,-26.4,27.3);R=2.55f;break;
      case 3:Port=FVector(-226.9,55.7,35.7);R=3.5f;break;
      case 6:Port=FVector(-304.3,62,43);R=3.5f;break;
      default:Port=FVector(-180.6,-34.8,25.4);break;
    }
    Port+=FVector(Midpoint,0,-Drop);
    Check(Label+TEXT("single exhaust follows the installed silencer or rear outlet"),Termination(Port,R),Port.X);
  }else if(V->VehicleIndex==5){
    int Pairs=0;
    for(float S:{-1.f,1.f})if(Termination(FVector(-237.4,S*70.6,-26.8),2.6f)&&
          Termination(FVector(-235.5,S*81.6,-26.8),2.6f))++Pairs;
    Check(Label+TEXT("twin feeds split behind the four dark tailpipe bores"),Pairs==2,Pairs);
  }else if(V->VehicleIndex==4){
    const auto* Covers=V->UnderbodyMeshes.IsValidIndex(1)?V->UnderbodyMeshes[1].Get():nullptr;
    int Recessed=0,Protruding=0;
    for(int I=0;Covers&&I<Covers->GetInstanceCount();++I){
      FTransform T;if(!Covers->GetInstanceTransform(I,T,false))continue;
      const FVector Size=T.GetScale3D()*100.;
      if(FMath::Abs(T.GetLocation().X-Midpoint)>103.||Size.Y<60.)continue;
      const double AboveFloor=T.GetLocation().Z+Drop-Size.Z*.5-V->SpecValue(TEXT("clearance"))*100.;
      if(AboveFloor<3.)++Protruding;
      if(AboveFloor>20.&&AboveFloor<24.)++Recessed;
    }
    Check(Label+TEXT("3X pack modules sit above the outer shield pressings"),Recessed==14&&Protruding==0,Recessed);
  }
  if(V->VehicleIndex==7||V->VehicleIndex==8||V->VehicleIndex==9){
    const float Front=V->AxleOffsetM(0)*100.f;
    const auto* Frame=V->UnderbodyMeshes.IsValidIndex(0)?V->UnderbodyMeshes[0].Get():nullptr;
    int Rails=0;
    // Read actual instance corners spanning the steering sweep. At this
    // station a full-width frame under the fenders would hit both tires.
    for(int I=0;Frame&&I<Frame->GetInstanceCount();++I){
      FTransform T;
      if(!Frame->GetInstanceTransform(I,T,false))continue;
      const FVector Scale=T.GetScale3D(),P=T.GetLocation();
      if(Scale.X<.70||FMath::Abs(P.X-Front)>12.||FMath::Abs(P.Y)>41.||FMath::Abs(P.Y)<35.)continue;
      if(FMath::Abs(P.Y)+50.*Scale.Y<46.)Rails|=P.Y<0?1:2;
    }
    Check(Label+TEXT("both front reinforcements follow the inboard frame bends"),Rails==3,Rails);
    if(V->VehicleIndex==8||V->VehicleIndex==9){
      const bool Pickup=V->VehicleIndex==9;
      const float Mid=(Front+V->AxleOffsetM(1)*100.f)*.5f;
      const auto* Steel=V->UnderbodyMeshes.IsValidIndex(2)?V->UnderbodyMeshes[2].Get():nullptr;
      int Sockets=0;
      for(int I=0;Steel&&I<Steel->GetInstanceCount();++I){
        FTransform T;
        if(!Steel->GetInstanceTransform(I,T,false))continue;
        const FVector End=T.TransformPosition(FVector(0,0,50));
        for(float Sign:{-1.f,1.f})for(float Side:{-1.f,1.f}){
          const FVector Target((Pickup?14.6f:Mid-32.3f)+Sign*6.5f,Side*37.9f,(Pickup?67.5f:63.3f)-V->SpecValue(TEXT("cgHeight"))*100.f);
          if(End.Equals(Target,.12f))Sockets|=1<<((Sign>0?2:0)+(Side>0?1:0));
        }
      }
      Check(Label+TEXT("AMG pipes meet both oval outlet pairs beneath the steps"),Sockets==15,Sockets);
    }
  }
  if(V->VehicleIndex==6){
    // Detect a misplaced cap as well as a selector that stops at the steering pose.
    const auto* Boxes=V->RunningGearMeshes.IsValidIndex(4)?V->RunningGearMeshes[4].Get():nullptr;
    bool Fit=Boxes&&V->Rims.Num()==4;
    int Matches=0;
    for(int I=0;Boxes&&I<V->WheelCount()&&V->Rims.IsValidIndex(I);++I){
      int PerWheel=0;
      const FTransform Rim=V->Rims[I]->GetComponentTransform();
      const float Side=I%2?1.f:-1.f;
      const FVector Face=Rim.TransformPosition(FVector(0,Side*(V->SpecValue(TEXT("tireWidth"))*39.f+2.35f),0));
      const FVector Dial=Face+Rim.GetRotation().GetAxisY()*Side*8.97f;
      for(int J=0;J<Boxes->GetInstanceCount();++J){
        FTransform Part;
        if(Boxes->GetInstanceTransform(J,Part,true)&&Part.GetLocation().Equals(Dial,.06f)
            &&Part.GetRotation().Equals(Rim.GetRotation(),.001f))++PerWheel;
      }
      Fit&=PerWheel==(I<2?1:0);
      Matches+=PerWheel;
    }
    Check(Label+TEXT("EXP front selectors follow the rotating flanges and rear hubs stay flush"),Fit&&Matches==2,Matches);
  }
  Check(Label+TEXT("driving produces visible wheel rotation"),Rotation>.12f,Rotation);
  Check(Label+TEXT("separate factory rims follow rotating wheels without tire-sized radial scaling"),Rims,Rotation);
  Check(Label+TEXT("rotors follow the correct wheel or carrier speed and mounting axis"),Rotors,Rotation);
  Check(Label+TEXT("fixed calipers follow the knuckle or pinion bracket without disc spin"),Calipers,Rotation);
}
}
bool Tick(ATerraVehicle* V,float Dt,TFunctionRef<void(const FString&,bool,float)> Check,TFunctionRef<void(const TCHAR*)> Capture){
  if(State.Vehicle.Get()!=V){
    State=FState();State.Vehicle=V;State.OriginalVehicle=V->VehicleIndex;
    for(int I=0;I<ATerraVehicle::VehicleCount;I++)State.Before[I]=V->Builds[I];
    SaveChecks(V,Check);
  }
  if(State.Trial>=ATerraVehicle::VehicleCount*PortalStages){
    V->SetGarage(true);for(int I=0;I<ATerraVehicle::VehicleCount;I++)V->Builds[I]=State.Before[I];V->SelectVehicle(State.OriginalVehicle);V->SetGarage(false);
    return true;
  }
  const int Vehicle=State.Trial/PortalStages,Stage=State.Trial%PortalStages;
  const FString Label=FString::Printf(TEXT("vehicle %d portal stage %d "),Vehicle,Stage);
  if(State.Phase==0){
    V->SetGarage(true);V->SelectVehicle(Vehicle);V->TeleportZone(1);V->ResetUpgrades(false);
    if(Stage==0){CapabilityChecks(V,Check);TrackTireChecks(V,Check);}
    const float StockMass=V->Mass;
    V->SetUpgrade(TerraSim::Portals,Stage,false);V->ApplyUpgrades();
    const auto Pose=TerraGaragePoseValidation::Inspect(*V,V->Terrain->Spawns[1].Z);
    Check(Label+TEXT("portal height includes loaded tires resting on the garage floor"),
      Pose.Carcasses&&FMath::Abs(Pose.BodyErrorCM)<.5&&Pose.MaxTreadErrorCM<.1,Pose.BodyErrorCM*10);
    Check(Label+TEXT("mass includes the added wheel-end gearboxes"),FMath::Abs(V->Mass-StockMass-V->Tuning.HardwareMass)<.05f,V->Mass*2.2046226f);
    constexpr float PortalInertia[PortalStages]={0,.5f,1.1f,1.8f};
    const float StockI=V->SpecValue(TEXT("wheelInertia"));
    const float RearI=V->SpecValue(TEXT("rearWheelInertia"),StockI);
    Check(Label+TEXT("wheel-end inertia and efficiency match its selected hardware"),
      StockI>0&&RearI>0&&FMath::IsNearlyEqual(V->WheelInertia(),StockI+PortalInertia[Stage],.001f)&&
      FMath::IsNearlyEqual(V->WheelInertia(1),RearI+PortalInertia[Stage],.001f)&&
      V->Tuning.DriveEfficiency<=1&&(Stage==0||V->PortalReduction()>1),V->WheelInertia());
    V->SetGarage(false);V->TeleportZone(1);V->TestDriverInput=false;V->TestThrottle=V->TestSteer=0;V->TestBrake=1;
    State.Time=0;State.Phase=1;return false;
  }
  State.Time+=Dt;
  if(State.Phase==1&&State.Time>2.3f){
    const FVector P=V->GetActorLocation();
    const float Height=(P.Z-V->Terrain->Height(P.X,P.Y))/100;
    Check(Label+TEXT("real Chaos mass survives garage close and welded body activation"),FMath::Abs(V->Chassis->GetMass()-V->Mass)<FMath::Max(1.f,V->Mass*.001f),V->Chassis->GetMass()*2.2046226f);
    Check(Label+TEXT("all physical tires settle at the raised ride height"),V->ContactCount==V->WheelCount()&&FMath::Abs(Height-V->ExpectedRideHeight())<.10f&&!P.ContainsNaN(),Height/.0254f);
    if(Stage>0){const float Lift[]={0,.08f,.13f,.18f};const float Step=(Lift[Stage]-Lift[Stage-1])*(V->SpecValue(TEXT("factoryPortalLiftM"))>0?.18f:1.f);
      Check(Label+TEXT("physical clearance follows the selected retrofit or factory reinforcement calibration"),Height>State.PreviousHeight+.001f&&FMath::Abs(Height-State.PreviousHeight-Step)<.025f,(Height-State.PreviousHeight)/.0254f);}
    GearChecks(V,Stage,Label,Check);
    TandemMountChecks(V,Label,Check);
    MountCheck(V,Label,Check);
    State.PreviousHeight=Height;
    UE_LOG(LogTemp,Display,TEXT("TERRA_MECHANICAL vehicle=%d stage=%d massLb=%.2f rideIn=%.3f expectedIn=%.3f portalIn=%.3f reduction=%.2f inertia=%.3f"),Vehicle,Stage,V->Mass*2.2046226f,Height/.0254f,V->ExpectedRideHeight()/.0254f,V->PortalLift()/.0254f,V->PortalReduction(),V->WheelInertia());
    if(Stage==0){V->TestBrake=0;V->TestThrottle=.35f;V->TestSteer=.25f;State.Phase=4;State.Time=0;}
    else if(Stage==3){V->SetGarage(true);V->SetGarageView(1);State.Phase=2;State.Time=0;}else{State.Trial++;State.Phase=0;}
  }else if(State.Phase==4&&State.Time>.85f){
    SpinChecks(V,Check);V->TestThrottle=V->TestSteer=0;V->TestBrake=1;V->SetGarage(true);V->SetGarageView(1);State.Phase=2;State.Time=0;
  }else if(State.Phase==2&&State.Time>.4f){
    Capture(*FString::Printf(TEXT("native-mechanical-v%d-%s.png"),Vehicle,Stage==0?TEXT("stock"):TEXT("portals")));
    State.Phase=3;State.Time=0;
  }else if(State.Phase==3&&State.Time>.25f){State.Trial++;State.Phase=0;}
  return false;
}
}
