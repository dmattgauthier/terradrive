#include "TerraVehicle.h"
#include "Components/BoxComponent.h"

void ATerraVehicle::ToggleFrontBar(){
  if(!FrontBar.Available())return;
  const float MetresPerSecond=Chassis->GetPhysicsLinearVelocity().Size2D()*.01;
  if(!FrontBar.Request(FourDrive,MetresPerSecond)){
    Notice=!FourDrive?TEXT("Front bar requires 4H or 4L"):
        FString::Printf(TEXT("Slow below %.0f mph to release the front bar"),FrontBar.HighMS/.44704f);
    return;
  }
  Notice=FrontBar.Requested?TEXT("Front bar release requested"):TEXT("Front bar connection requested");
}

void ATerraVehicle::CoupleStabilizers(float Dt,float LoadSum,const FVector* NormalArms,
    const FVector& Inertia,float ResponseMass,const float* Minimum){
  const FVector Up=GetActorUpVector();
  const auto& A=WheelState[0];
  const auto& B=WheelState[1];
  const float DeltaCm=FVector::DotProduct(A.Center-B.Center,Up);
  FrontBar.Update(FourDrive,Chassis->GetPhysicsLinearVelocity().Size2D()*.01f,
    A.ContactValid&&B.ContactValid&&A.Load>0&&B.Load>0,DeltaCm*.01f);
  for(float& Force:LastStabilizerN)Force=0;
  if(LoadSum<=1.f)return;
  for(int Axle=0;Axle<AxleCount();++Axle){
    const float Rate=Axle==0?(FrontBar.Open?0.f:FrontBarRate):RearBarRate;
    const int L=Axle*2,R=L+1;
    const auto& WL=WheelState[L];const auto& WR=WheelState[R];
    if(Rate<=0||!WL.ContactValid||!WR.ContactValid||WL.Load<=0||WR.Load<=0)continue;
    const float AL=FVector::DotProduct(WL.Ground.Normal,Up);
    const float AR=FVector::DotProduct(WR.Ground.Normal,Up);
    if(AL<=.35f||AR<=.35f)continue;
    const float Nominal=Mass*9.81f*AxleLoadFraction(Axle)*.5f;
    const float Maximum=Rest-Nominal/Spring+ReboundTravel(Axle);
    auto Corner=[&](int I,float Alignment){
      const auto& W=WheelState[I];
      const float SpeedMPS=FVector::DotProduct(W.PointVelocity,W.Ground.Normal)/Alignment;
      return TerraSim::RollContact{W.Load,6*Nominal,Alignment,W.Distance,Minimum[I],Maximum,SpeedMPS,
        TerraSim::MakeTireCarcass(WheelPressure(I),Radius,TireBeadM,TireSectionWidth(I)),
        TireCarcassEnabled&&!Tracks};
    };
    const auto Left=Corner(L,AL),Right=Corner(R,AR);
    // Generalized inverse mass for equal/opposite suspension impulses.
    // NormalArms and Inertia are both in principal coordinates, in SI.
    const FVector Difference=WL.Ground.Normal/AL-WR.Ground.Normal/AR;
    const FVector Arm=NormalArms[L]/AL-NormalArms[R]/AR;
    const float Inverse=Difference.SizeSquared()/FMath::Max(1.f,ResponseMass)+
      Arm.X*Arm.X/FMath::Max(1.,Inertia.X)+Arm.Y*Arm.Y/FMath::Max(1.,Inertia.Y)+Arm.Z*Arm.Z/FMath::Max(1.,Inertia.Z);
    const float Force=TerraSim::StabilizerTransfer(Left,Right,Rate,Dt,Inverse);
    LastStabilizerN[Axle]=Force;
    auto Apply=[&](int I,const TerraSim::RollContact& C,float Add){
      auto& W=WheelState[I];
      W.Load=C.Normal(Add);
      ContactCount+=int(W.Load>50)-int(C.Load>50);
      if(!C.Flexible)return;
      W.Distance+=C.Travel(Add);
      W.TireDeflection=C.Tire.Deflection(W.Load);
      W.Center-=Up*((C.LengthAt(Add)-C.LengthAt(0))*100);
    };
    Apply(L,Left,Force);
    Apply(R,Right,-Force);
  }
}
