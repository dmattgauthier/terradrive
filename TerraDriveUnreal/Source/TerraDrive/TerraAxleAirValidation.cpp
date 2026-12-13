#include "TerraRoadValidation.h"
#include "TerraVehicle.h"
#include "TerraElectricPressureValidation.h"
#include "Components/BoxComponent.h"
#include "Misc/Paths.h"

namespace TerraRoadValidation {
namespace {
using FAir=TerraSim::ThreeCircuitAir;
struct FAirTrack {
  FVector Point;
  float FrontM;
};
struct FAirCase {
  FVector Start;
  TArray<FAirTrack> Ruts[2];
  double Entry=0,PatchSum=0,LoadSum=0,SpeedSum=0,Peak=0,Mean=0;
  int Samples=0,Loaded=0;
  bool Pure=true;
};
struct FAirTest {
  TWeakObjectPtr<ATerraVehicle> Vehicle;
  FAirCase Case[2];
  FVector Lane;
  int Phase=0,Trial=0;
  bool Found=false;
  double Time=0,MinDt=1,MaxDt=0,FirstFill=0;
  void Next(int N){Time=0;Phase=N;}
} AirRun;

void StartSand(ATerraVehicle* V){
  V->SetGarage(true);
  V->TeleportZone(5);
  V->Terrain->ResetSoil();V->RouteIndex=-1;
  V->RequestTirePressure(AirRun.Trial?FAir::Sand:FAir::Road,false);
  V->TestDriverInput=false;V->TestThrottle=V->TestSteer=0;V->TestBrake=1;
  if(AirRun.Trial==0)AirRun.Found=TerraElectricPressureValidation::SandCorridor(V,AirRun.Lane);
  if(!AirRun.Found)return;
  FVector P=AirRun.Lane;
  P.Z=V->Terrain->Height(P.X,P.Y);
  const FVector N=V->Terrain->Sample(P).Normal;
  V->SetActorLocationAndRotation(P+FVector(0,0,V->ExpectedRideHeight()*100+10),
      FRotationMatrix::MakeFromXZ(FVector::ForwardVector,N).Rotator(),false,nullptr,ETeleportType::TeleportPhysics);
  V->SetGarage(false);V->FourDrive=true;
  V->Chassis->SetPhysicsLinearVelocity(FVector::ZeroVector);
  V->Chassis->SetPhysicsAngularVelocityInRadians(FVector::ZeroVector);
}
void RecordPass(ATerraVehicle* V,FAirCase& C){
  const double Travel=(V->GetActorLocation().X-C.Start.X)*.01;
  if(Travel>1.5&&Travel<9.5){
    ++C.Samples;
    if(V->ContactCount==6){
      ++C.Loaded;
      for(int I=0;I<6;++I){
        const auto& W=V->WheelState[I];
        C.Pure&=W.ContactValid&&!W.Constructed&&W.Ground.Surface==5&&W.Ground.Water<.1f&&W.Ground.Softness>.72f;
        C.LoadSum+=W.Load;C.PatchSum+=W.Footprint*.3175;
      }
      C.SpeedSum+=V->Speed;
    }
  }
  // Sample the final pair so both leading pairs have already passed.
  for(int I=0;I<2;++I){
    const auto& W=V->WheelState[4+I];
    if(!W.SoilConnected||W.SoilLoad<100)continue;
    const float X=(W.LastSoil.X-C.Start.X)*.01;
    if(C.Ruts[I].IsEmpty()||C.Ruts[I].Last().FrontM+.001f<X)
      C.Ruts[I].Add(FAirTrack{W.LastSoil,X});
  }
}
int Depth(ATerraVehicle* V,FAirCase& C){
  int Count=0;
  for(const auto& Track:C.Ruts){
    int I=1;
    for(int J=0;J<=32;++J){
      const float X=2.f+J*.125f;
      while(I<Track.Num()&&Track[I].FrontM<X)++I;
      if(I>=Track.Num()||Track[I-1].FrontM>X)continue;
      const auto& A=Track[I-1];const auto& B=Track[I];
      const auto G=V->Terrain->Sample(FMath::Lerp(A.Point,B.Point,(X-A.FrontM)/(B.FrontM-A.FrontM)));
      if(G.Surface!=5||G.Water>.1f||G.RutDepth<0||G.RutDepth>G.MaxSink+.003f||!FMath::IsFinite(G.RutDepth))continue;
      C.Mean+=G.RutDepth;C.Peak=FMath::Max(C.Peak,double(G.RutDepth));++Count;
    }
  }
  C.Mean/=FMath::Max(1,Count);
  return Count;
}
}

bool AirTick(ATerraVehicle* V,float Dt,TFunctionRef<void(const FString&,bool,float)> Check){
  auto& R=AirRun;
  if(R.Vehicle.Get()!=V){R=FAirTest{};R.Vehicle=V;}
  R.MinDt=FMath::Min(R.MinDt,double(Dt));R.MaxDt=FMath::Max(R.MaxDt,double(Dt));
  R.Time+=Dt;
  if(R.Phase==0){
    Prepare(*V,9);
    V->TestDriverInput=false;V->TestThrottle=V->TestSteer=0;V->TestBrake=1;
    const auto Bounds=V->TireAirBounds();
    Check(TEXT("factory air hardware on six beadlocks"),V->WheelCount()==6&&V->StockSixAir()&&
        FMath::Abs(Bounds.MinimumPSI-7.25189f)<.001f&&FMath::Abs(Bounds.RoadPSI-26.1068f)<.001f,Bounds.MinimumPSI);
    for(int I=0;I<3;++I){
      V->PressureStep(1,true);
      for(int K=0;K<=I;++K)V->PressureStep(-1,false);
      for(int J=0;J<960;++J)V->AdvanceTireAirForValidation(1.f/60);
      bool Matched=V->AxleAir.Selection==I;
      for(int J=0;J<6;++J){
        const float Expected=FAir::Road-(J/2<=I?2.f*(1+J/2):0.f);
        Matched&=FMath::Abs(V->WheelPressure(J)-Expected)<.002f;
      }
      Check(FString::Printf(TEXT("axle %d is isolated at its own setpoint"),I),Matched,V->WheelPressure(2*I));
    }
    V->PressureStep(1,true);
    Check(TEXT("temporary offsets preserve the linked target"),V->AxleAir.Selection==-1&&
        FMath::Abs(V->PressureTarget-FAir::Road)<.001f,V->PressureTarget);
    V->SetGarage(true);V->RequestTirePressure(FAir::Sand,false);
    const FString File=FPaths::ProjectSavedDir()/TEXT("Validation/ctis-six.json");
    bool Saved=V->SaveGarage(File);
    V->PressureProfiles[9]=0;
    Saved=Saved&&V->LoadGarage(File);
    Check(TEXT("isolated garage round trip retains the sub-8 PSI target"),Saved&&
        FMath::Abs(V->PressureProfiles[9]-FAir::Sand)<.001f,V->PressureProfiles[9]);
    V->SetGarage(false);V->TeleportZone(1);
    R.Next(1);return false;
  }
  if(R.Phase==1){
    if(R.Time<1.8)return false;
    Check(TEXT("all tires at the sand setting before fill"),FMath::Abs(V->WheelPressure(0)-FAir::Sand)<.001f&&
        V->WheelPressure(4)==V->WheelPressure(0)&&V->AxleAir.Storage>11500.,V->WheelPressure(4));
    V->RequestTirePressure(FAir::Road,false);
    R.Next(2);return false;
  }
  if(R.Phase==2){
    if(V->WheelPressure(0)<FAir::Road-.001f&&R.Time<26)return false;
    R.FirstFill=R.Time;
    Check(TEXT("six tires go from 0.5 to 1.8 bar in under 20 s with charged tanks"),
        R.Time>18.8&&R.Time<20&&FMath::Abs(V->Pressure-FAir::Road)<.002f,R.Time);
    Check(TEXT("full fill draws down finite stored air"),V->AxleAir.Storage>0&&V->AxleAir.Storage<3500.,V->AxleAir.Storage);
    R.Next(3);return false;
  }
  if(R.Phase==3){
    StartSand(V);R.Next(4);return false;
  }
  auto& C=R.Case[R.Trial];
  const FString Title=R.Trial?TEXT("0.5 bar "):TEXT("1.8 bar ");
  if(R.Phase==4){
    if(R.Time<1.8)return false;
    const bool Ready=R.Found&&V->ContactCount==6&&V->GetActorUpVector().Z>.9&&
        FVector::Dist2D(V->GetActorLocation(),R.Lane)<20;
    Check(Title+TEXT("six loaded wheels on the matched sand corridor"),Ready,V->ContactCount);
    if(!Ready)return true;
    C.Start=V->GetActorLocation();V->ResetContactTelemetry();V->TestBrake=0;
    V->Chassis->SetPhysicsLinearVelocity(V->GetActorForwardVector()*250);
    V->Chassis->SetPhysicsAngularVelocityInRadians(FVector::ZeroVector);
    for(auto& W:V->WheelState)W.Omega=2.5f/.4699f;
    C.Entry=V->Chassis->GetPhysicsLinearVelocity().Size()*.01;
    R.Next(5);return false;
  }
  // Same initial rolling state, no velocity overrides in the window.
  V->TestThrottle=FMath::Clamp(.14f+(2.5f-V->Speed)*.32f,.01f,.50f);
  RecordPass(V,C);
  const double Travel=(V->GetActorLocation().X-C.Start.X)*.01;
  if(Travel<10.5&&R.Time<10)return false;
  V->TestThrottle=0;V->TestBrake=1;
  const int Points=Depth(V,C);
  const int N=FMath::Max(1,C.Loaded);
  C.SpeedSum/=N;C.PatchSum/=N;C.LoadSum/=N;
  Check(Title+TEXT("the truck completes the run under its own power"),Travel>=10.5&&Travel<11.5&&
      V->TerrainBodyHits==0&&V->ObjectBodyHits==0&&FMath::Abs(C.Entry-2.5)<.003,Travel);
  Check(Title+TEXT("no constructed contacts or standing water"),C.Pure&&C.Samples>10&&C.Loaded>C.Samples*.90,C.Loaded);
  Check(Title+TEXT("both paths leave a bounded measurable rut"),Points==66&&C.Mean>.001&&C.Peak<.50,C.Mean);
  UE_LOG(LogTemp,Display,TEXT("TERRA_AIR vehicle=9 trial=%d minDt=%.8f maxDt=%.8f firstFillSec=%.5f psi=%.4f patchM2=%.6f loadN=%.2f speedMps=%.4f meanRutM=%.6f maxRutM=%.6f samples=%d travelM=%.4f"),
      R.Trial,R.MinDt,R.MaxDt,R.FirstFill,V->Pressure,C.PatchSum,C.LoadSum,C.SpeedSum,C.Mean,C.Peak,Points,Travel);
  if(!R.Trial){++R.Trial;R.Next(3);return false;}
  const auto& Road=R.Case[0];
  const double Ratio=C.PatchSum/FMath::Max(.01,Road.PatchSum);
  Check(TEXT("sand passes share comparable speed and vertical load"),
        FMath::Abs(C.SpeedSum-Road.SpeedSum)<.4&&FMath::Abs(C.LoadSum-Road.LoadSum)<Road.LoadSum*.09,C.SpeedSum);
  Check(TEXT("six actual air-supported footprints grow about threefold"),Ratio>2.5&&Ratio<3.35,Ratio);
  V->SetGarage(true);V->SelectVehicle(0,false);
  Check(TEXT("no circuit state leaks to a four-wheel vehicle"),!V->StockSixAir()&&
      !V->AxleAir.Split&&V->AxleAir.Selection==-1&&V->TireAirBounds().MinimumPSI>=10,V->TireAirBounds().MinimumPSI);
  return true;
}
}
