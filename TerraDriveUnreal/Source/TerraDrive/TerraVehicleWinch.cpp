#include "TerraVehicle.h"
#include "TerraSimCore.h"
#include "TerraRecoveryLine.h"
#include "TerraWorld.h"
#include "Components/BoxComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "Math/RotationMatrix.h"

namespace {
// World centimetres. The upper convex chain gives the shortest taut
// vertical-plane route over the sampled ground, including rut displacement.
// A ridge that lifts the line also changes its length and pull direction.
struct FTowSpan {
  static constexpr int32 N=48;
  FVector Point[N+1];
  double Ground[N+1];
  double DistanceCM=0.;

  FTowSpan(const ATerraWorld& Land,const FVector& A,const FVector& B){
    Point[0]=A;Point[N]=B;
    Ground[0]=A.Z;Ground[N]=B.Z;
    for(int I=1;I<N;I++){
      FVector& P=Point[I];
      P=FMath::Lerp(A,B,double(I)/N);
      Ground[I]=Land.Height(P.X,P.Y)+1.2;
    }
    int Hull[N+1],Count=0;
    for(int I=0;I<=N;I++){
      while(Count>=2){
        const int L=Hull[Count-2],M=Hull[Count-1];
        if((Ground[M]-Ground[L])*(I-M)>(Ground[I]-Ground[M])*(M-L))break;
        --Count;
      }
      Hull[Count++]=I;
    }
    for(int J=1;J<Count;J++){
      const int L=Hull[J-1],R=Hull[J];
      for(int I=L+1;I<=R;I++){
        Point[I].Z=FMath::Lerp(Ground[L],Ground[R],double(I-L)/(R-L));
        DistanceCM+=FVector::Dist(Point[I-1],Point[I]);
      }
    }
  }

  // Distribute slack along each unsupported span. Once the rope lies on
  // the ground, surplus loose coils are outside this visual approximation.
  void Drape(double PaidOutCM){
    if(PaidOutCM<DistanceCM+.1)return;
    const auto Sample=[&](int I,double Depth){
      const double T=double(I)/N;
      const FVector P=Point[I];
      return FVector(P.X,P.Y,FMath::Max(Ground[I],P.Z-4.*T*(1.-T)*Depth));
    };
    double Lo=0,Hi=PaidOutCM*.5;
    for(int J=0;J<15;J++){
      const double D=(Lo+Hi)*.5;
      FVector Prev=Point[0];
      double Arc=0.;
      for(int I=1;I<=N;I++){
        const FVector Next=Sample(I,D);
        Arc+=FVector::Dist(Prev,Next);
        Prev=Next;
      }
      if(Arc<PaidOutCM)Lo=D;else Hi=D;
    }
    for(int I=1;I<N;I++)Point[I]=Sample(I,Lo);
  }
};
}

void ATerraVehicle::CreateWinchLine(){
  WinchLine=NewObject<UInstancedStaticMeshComponent>(this);
  WinchLine->SetupAttachment(Chassis);
  WinchLine->SetCollisionEnabled(ECollisionEnabled::NoCollision);
  WinchLine->SetCanEverAffectNavigation(false);
  WinchLine->SetStaticMesh(LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Cylinder.Cylinder")));
  WinchLine->SetMaterial(0,LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Materials/Native_SuspensionSteel")));
  WinchLine->SetVisibility(false);
  WinchLine->RegisterComponent();
}

void ATerraVehicle::ReleaseWinch(){
  WinchAttached=false;
  Reeling=false;
  WinchTree=INDEX_NONE;
  WinchTension=WinchLength=0;
  if(WinchLine&&WinchLine->IsVisible()){
    WinchLine->SetVisibility(false);
    WinchLine->ClearInstances();
  }
}

FVector ATerraVehicle::WinchExit() const{
  return GetActorTransform().TransformPosition(WinchExitLocal);
}

bool ATerraVehicle::ConnectWinch(int32 TreeIndex){
  ReleaseWinch();
  if(!Terrain||!Terrain->Trees.IsValidIndex(TreeIndex)||!Spec.IsValid())return false;
  const auto& Tree=Terrain->Trees[TreeIndex];
  if(Tree.Falling||Tree.Damage>=.7f)return false;
  const FVector Trunk=Tree.Base+FVector(0,0,80.);
  const double Range=FVector::Dist(Trunk,GetActorLocation());
  if(Range<=400.||Range>4500.)return false;
  const auto& Ports=Spec->GetArrayField(TEXT("recoveryPorts"));
  if(Ports.Num()<2)return false;
  const auto Port=[&](int32 I){
    const auto& A=Ports[I]->AsArray();
    return FVector(A[0]->AsNumber(),A[1]->AsNumber(),A[2]->AsNumber());
  };
  const bool Rear=GetActorTransform().InverseTransformPosition(Trunk).X<0.;
  WinchExitLocal=Port(Rear?1:0);
  if(Ports.Num()==3&&UpgradeStage(TerraSim::Electrical)>0&&(Port(2).X<0.)==Rear)
    WinchExitLocal=Port(2);
  const FVector Hook=WinchExit();
  Anchor=Trunk+(Hook-Trunk).GetSafeNormal2D()*Tree.Radius;
  WinchTree=TreeIndex;
  WinchLength=FTowSpan(*Terrain,Hook,Anchor).DistanceCM*.01;
  WinchAttached=true;
  PresentWinch();
  return true;
}

void ATerraVehicle::ApplyWinchPull(float Dt){
  if(!WinchAttached)return;
  if(!Terrain->Trees.IsValidIndex(WinchTree)||Terrain->Trees[WinchTree].Falling||
     Terrain->Trees[WinchTree].Damage>=.7f){
    ReleaseWinch();
    Notice=TEXT("Winch released — anchor lost");
    return;
  }
  const FVector Hook=WinchExit();
  const FTowSpan Path(*Terrain,Hook,Anchor);
  const FVector Axis=(Path.Point[1]-Hook).GetSafeNormal();
  const double Rate=-FVector::DotProduct(Chassis->GetPhysicsLinearVelocityAtPoint(Hook),Axis)*.01;
  const FVector Arm=GetActorQuat().UnrotateVector(
    FVector::CrossProduct((Hook-Chassis->GetCenterOfMass())*.01,Axis));
  const FVector Tensor=Chassis->GetInertiaTensor()*.0001;
  const float Response=TerraSim::EffectiveContactMass(Chassis->GetMass(),
    Tensor.X,Tensor.Y,Tensor.Z,Arm.X,Arm.Y,Arm.Z);
  const auto Result=TerraSim::ResolveRecovery(Dt,Path.DistanceCM*.01,Rate,
    WinchLength,Response,WinchTension,Tuning.Winch,Reeling);
  WinchTension=Result.TensionN;
  WinchLength=Result.LengthM;
  if(WinchTension>0)Chassis->AddForceAtLocation(Axis*WinchTension*100.,Hook);
}

void ATerraVehicle::PresentWinch(){
  if(!WinchAttached||!Terrain||!WinchLine)return;
  const FTransform Pose=GetActorTransform();
  FTowSpan Path(*Terrain,WinchExit(),Anchor);
  Path.Drape(WinchLength*100.);
  WinchSegments.Reset(FTowSpan::N+2);
  const auto Place=[&](FVector A,FVector B,double Diameter){
    const FVector Delta=B-A;
    const auto Q=FRotationMatrix::MakeFromZ(Delta.GetSafeNormal(UE_SMALL_NUMBER,FVector::UpVector)).ToQuat();
    WinchSegments.Emplace(Q,(A+B)*.5,FVector(Diameter,Diameter,Delta.Size())*.01);
  };
  for(int I=1;I<=FTowSpan::N;I++){
    Place(Pose.InverseTransformPosition(Path.Point[I-1]),Pose.InverseTransformPosition(Path.Point[I]),.95);
  }
  // Short end sleeves. Stay inside the measured rope extent.
  for(int I:{0,FTowSpan::N}){
    const FVector A=Pose.InverseTransformPosition(Path.Point[I]);
    const FVector B=Pose.InverseTransformPosition(Path.Point[I==0?1:I-1]);
    Place(A,A+(B-A).GetClampedToMaxSize(17.),2.2);
  }
  if(WinchLine->GetInstanceCount()!=WinchSegments.Num()){
    WinchLine->ClearInstances();
    WinchLine->AddInstances(WinchSegments,false,false,false);
  }else WinchLine->BatchUpdateInstancesTransforms(0,WinchSegments,false,true,true);
  WinchLine->SetVisibility(true);
}
