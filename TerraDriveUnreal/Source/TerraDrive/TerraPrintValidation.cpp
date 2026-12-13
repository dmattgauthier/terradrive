#include "TerraPrintValidation.h"
#include "Materials/MaterialInterface.h"
#include "TerraVehicle.h"
#include "TerraWorld.h"
#include "Engine/World.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "GameFramework/HUD.h"
#include "GameFramework/PlayerController.h"
#include "ProceduralMeshComponent.h"

// Check the uploaded vertices, including all active duplicate tile borders.
// A negative result means their attributes disagree.
int ATerraWorld::ProbePrint(FVector P,FVector2D& Phase,FVector2D& Casing)const{
  constexpr int Cells=64;
  const FIntPoint Cell(FMath::RoundToInt(P.X/6.25),FMath::RoundToInt(P.Y/6.25));
  const FIntPoint Key(FMath::FloorToInt(Cell.X/double(Cells)),FMath::FloorToInt(Cell.Y/double(Cells)));
  int Found=0;
  for(int X=Key.X-(Cell.X%Cells==0);X<=Key.X;++X)
    for(int Y=Key.Y-(Cell.Y%Cells==0);Y<=Key.Y;++Y){
      const auto* Tile=Detail.Find(FIntPoint(X,Y));
      if(!Tile||!Tile->Mesh)continue;
      const int Index=(Cell.Y-Y*Cells)*(Cells+1)+Cell.X-X*Cells;
      for(int I=0;I<Tile->Mesh->GetNumSections();++I){
        const auto* Section=Tile->Mesh->GetProcMeshSection(I);
        if(!Section||!Section->ProcVertexBuffer.IsValidIndex(Index))continue;
        const auto& Vertex=Section->ProcVertexBuffer[Index];
        const FVector2D A(Vertex.UV1),B(Vertex.UV2);
        if(Found&&(!Phase.Equals(A,.0001)||!Casing.Equals(B,.0001)))return -1;
        Phase=A;Casing=B;++Found;break;
      }
    }
  return Found;
}

namespace TerraPrintValidation {
namespace {
struct FImpressionTrial {
  TWeakObjectPtr<ATerraVehicle> Vehicle;
  TWeakObjectPtr<ACameraActor> Camera;
  int Index=0,Step=0,Row[2]={};
  float Time=0,Radius=0,Width[2]={},Offset=0;
  FVector P=FVector::ZeroVector;
  bool Belt()const{return Index==12;}
  FVector Lane(int I)const{return P+FVector(0,I?Offset:-Offset,0);}
};
FImpressionTrial Run;
bool FreePatch(ATerraWorld* T){
  // Keep the centre on a four-metre seam. Both tile owners then have
  // the same known phase regardless of the vehicle's wheelbase.
  const auto Origin=T->Spawns[7]-FVector(800,800,0);
  float Best=FLT_MAX;
  for(int I=-6;I<=6;++I)for(int J=-6;J<=6;++J){
    const float Distance=I*I+J*J;if(Distance>=Best)continue;
    FVector P((FMath::RoundToInt(Origin.X/400.)+I)*400,
              (FMath::RoundToInt(Origin.Y/400.)+J)*400,0);
    bool Valid=true;
    for(float F:{-230.f,0.f,230.f})for(float L:{-150.f,0.f,150.f}){
      const auto S=T->Sample(P+FVector(F,L,0));
      Valid&=S.Surface==6&&S.MaxSink>.015f&&S.Normal.Z>.95f;
    }
    if(Valid){Run.P=P;Best=Distance;}
  }
  Run.P.Z=T->Height(Run.P.X,Run.P.Y);
  return Best<FLT_MAX;
}

void Inspect(ATerraVehicle* V){
  if(!Run.Camera.IsValid())Run.Camera=V->GetWorld()->SpawnActor<ACameraActor>();
  const float Size=Run.Index==10?1.9f:1.f;
  const FVector Eye=Run.P+FVector(-75,-23,177)*Size;
  auto* Camera=Run.Camera.Get();
  Camera->SetActorLocationAndRotation(Eye,(Run.P-Eye).Rotation());
  Camera->GetCameraComponent()->SetFieldOfView(68);
  if(auto* PC=Cast<APlayerController>(V->GetController())){
    PC->SetViewTarget(Camera);
    if(auto* HUD=PC->GetHUD())HUD->bShowHUD=false;
  }
}

bool CheckBelt(ATerraVehicle* V,int& Samples){
  V->Speed=0;V->SetTracks(true);
  bool Valid=V->Tracks&&V->TrackShoes.Num()==4;
  const float Radius=V->SpecValue(TEXT("tireRadius"));
  const TerraSim::BeltPath Loop(Radius);
  for(float Spin:{3.137f,-2.42f}){
    for(int I=0;I<4;++I)V->WheelState[I].Rotation=Spin+.33f*I;
    V->UpdateTrackShoes();
    for(int I=0;I<V->TrackShoes.Num();++I){
      const auto* Group=V->TrackShoes[I].Get();
      if(!Group||!Group->GetStaticMesh()||!Group->IsVisible()||Group->GetInstanceCount()!=52){
        Valid=false;continue;
      }
      const auto* Pad=Group->GetMaterial(0);
      Valid&=Pad&&Pad->GetName()==TEXT("Native_RunningGearRubber");
      for(int J=0;J<52;++J){
        FTransform Pose;
        if(!Group->GetInstanceTransform(J,Pose,false)){Valid=false;continue;}
        const auto Point=Loop.At(V->WheelState[I].Rotation*Radius+(J/52.f)*Loop.Length);
        Valid&=Pose.GetLocation().Equals(FVector(Point.X*100,0,Point.Z*100),.003)&&Pose.IsValid();
        ++Samples;
      }
    }
  }
  V->Speed=0;V->SetTracks(false);
  for(const auto& Part:V->TrackShoes)Valid&=Part&&!Part->IsVisible();
  return Valid&&!V->Tracks&&Samples==416;
}
}

bool Tick(ATerraVehicle* V,float Dt,TFunctionRef<void(const FString&,bool,float)> Check,
          TFunctionRef<void(const TCHAR*)> Capture){
  if(Run.Vehicle.Get()!=V){Run=FImpressionTrial();Run.Vehicle=V;}
  if(Run.Index>=13)return true;
  Run.Time+=Dt;
  auto* T=V->Terrain.Get();
  auto Add=[&](const TCHAR* Test,bool Ok,float Metric){
    Check(FString::Printf(TEXT("soil impression %02d %s"),Run.Index,Test),Ok,Metric);
  };
  if(Run.Step==0){
    const int Model=Run.Belt()?0:Run.Index;
    V->SelectVehicle(Model);V->ResetUpgrades(false);V->SetGarage(false);V->TeleportZone(1);
    V->TestDriverInput=false;V->TestThrottle=V->TestSteer=0;V->TestBrake=1;
    Run.Radius=V->SpecValue(TEXT("tireRadius"));
    if(!Run.Belt()&&Model!=2&&Model!=9&&Model!=10){
      int N=0;const bool Valid=CheckBelt(V,N);
      Add(TEXT("moving track bars on four pods, both directions and removal"),Valid,float(N));
    }
    T->ResetSoil();
    Run.Width[0]=Run.Belt()?.48f:V->SpecValue(TEXT("tireWidth"));
    Run.Width[1]=Run.Belt()?.48f:V->SpecValue(TEXT("rearTireWidth"),Run.Width[0]);
    Run.Row[0]=Run.Belt()?16:int(V->SpecValue(TEXT("treadRow")));
    Run.Row[1]=Run.Belt()?16:int(V->SpecValue(TEXT("rearTreadRow")));
    Run.Offset=Model==10?81.25f:37.5f;
    const bool Pure=FreePatch(T);
    Add(TEXT("stock records on a snow seam"),Pure&&Run.Radius>.25f&&Run.Width[0]>.2f&&
        Run.Row[0]>0&&Run.Row[1]>0&&Run.Row[1]<=16,float(Run.Row[0]));
    // A controlled pass cut with each axle's actual width and phase. Cross
    // the angle wrap at the tile seam, traversing one lane in reverse.
    for(int Lane=0;Lane<2;++Lane)for(int I=-45;I<=45;++I){
      const float Cm=I*(Lane?-5.f:5.f);
      FVector P=Run.Lane(Lane)+FVector(Cm,0,0);
      P.Z=T->Height(P.X,P.Y);
      const auto Print=TerraSim::TirePrint::Make(Run.Row[Lane],Cm*.01/Run.Radius,Run.Radius,1,Run.Belt());
      T->Deform(P,FVector::ForwardVector,6700,24,Run.Width[Lane],.31f,0,Lane?-2.f:2.f,.025f,false,Print);
    }
    Inspect(V);Run.Time=0;Run.Step=1;return false;
  }
  if(Run.Step==1&&Run.Time>=.90f){
    int N=0,Doublets=0,Wrong=0;
    double Worst=0,WidthError=0;
    for(int Lane=0;Lane<2;++Lane)for(int I=-20;I<=20;++I)for(int J=-1;J<=1;++J){
      const float X=I*6.25f,Y=J*6.25f;
      FVector2D Angle,Slot;
      const int Seen=T->ProbePrint(Run.Lane(Lane)+FVector(X,Y,0),Angle,Slot);
      if(Seen<=0)continue;
      ++N;
      if(I==0&&Seen==2)++Doublets;
      if(Slot.Y!=Run.Row[Lane])++Wrong;
      const double Theta=Run.Belt()?2.*PI*(X*.01-.675)/TerraSim::BeltPath(Run.Radius).Length:X*.01/Run.Radius;
      Worst=FMath::Max(Worst,(Angle-FVector2D(FMath::Cos(Theta),FMath::Sin(Theta))).Size());
      WidthError=FMath::Max(WidthError,FMath::Abs(Slot.X-Y*.01/Run.Width[Lane]));
    }
    Add(TEXT("both tile copies agree"),N==246&&Doublets==6,Doublets);
    Add(TEXT("front and rear molds survive upload"),N==246&&Wrong==0,Wrong);
    Add(TEXT("continuous rolling phase through zero"),N==246&&Worst<.00006,float(Worst));
    Add(TEXT("signed shoulder coordinates"),N==246&&WidthError<.00251,float(WidthError));
    Capture(*FString::Printf(TEXT("imprint-%02d.png"),Run.Index));
    Run.Step=2;Run.Time=0;return false;
  }
  if(Run.Step==2&&Run.Time>=.25f){
    auto P=Run.Lane(0);P.Z=T->Height(P.X,P.Y);
    T->Deform(P,FVector::ForwardVector,6600,24,.26f,.34f,.08f,1,.05f,true);
    Run.Step=3;Run.Time=0;return false;
  }
  if(Run.Step==3&&Run.Time>=.30f){
    FVector2D A,B,C,D;
    const bool Clean=T->ProbePrint(Run.Lane(0),A,B)==2&&A.IsNearlyZero()&&B.IsNearlyZero();
    const bool Other=T->ProbePrint(Run.Lane(1),C,D)==2&&D.Y==Run.Row[1];
    Add(TEXT("belly strike clears only one track"),Clean&&Other,Other?1.f:0.f);
    if(++Run.Index==13){
      if(auto* PC=Cast<APlayerController>(V->GetController()))PC->SetViewTarget(V);
      if(Run.Camera.IsValid())Run.Camera->Destroy();
      Run.Camera.Reset();return true;
    }
    Run.Time=0;Run.Step=0;
  }
  return false;
}
}
