#pragma once
#include "CoreMinimal.h"
#include "Math/RotationMatrix.h"

// The paired dampers and the triangulated links share the frame nodes in
// grave-digger.mjs. Mesh origin is the midpoint of the two top eyes. All
// lengths here are centimetres in the same frame as the wheel components.
namespace TerraMonster {
inline float Tower(bool Front){return Front?30.5f:39.f;}

inline FVector Seat(const FVector& Hub,const FVector& Other,bool Front,float TrackM){
  return FMath::Lerp(Hub,Other,.5f-Tower(Front)/(TrackM*100.f));
}

template<typename TLink,typename TRod,typename TBall>
void Dampers(int I,const FVector& Top,const FVector& SeatPoint,const FVector& Up,const FVector& Forward,
             const FVector& UpperMount,const FVector& UpperEnd,const FVector& ArmA,const FVector& ArmB,
             TLink Link,TRod Rod,TBall Ball){
  const FVector Foot=SeatPoint-Up*15.;
  // The two chrome plungers withdraw into their glands. Stretching the
  // outer tubes with the suspension moves the bushings off their brackets.
  Link(4*I,Foot-Forward*9.,Foot+Forward*9.,3.1f);
  for(float Sign:{-1.f,1.f}){
    const FVector Offset=Forward*(6.7f*Sign);
    const FVector Bottom=Foot+Offset,Inside=Top+Offset-Up*87.;
    if(Sign<0)Link(4*I+1,Bottom,Inside,2.4f);
    else Rod(1,Bottom,Inside,2.4f);
    Rod(0,Bottom,Bottom+Up*3.8,2.85f);
    Rod(1,Bottom+Up*3.,Bottom+Up*4.1,2.98f);
    Rod(0,Foot+Offset*.46,SeatPoint+Offset*.71,2.2f);
  }
  Rod(0,UpperMount,UpperEnd,2.7f);
  for(const FVector& P:{ArmA,ArmB,UpperMount,UpperEnd}){
    Ball(2,P,FVector(7.7));
    const FVector Pin=FVector::CrossProduct(Up,Forward)*4.9;
    Rod(1,P-Pin,P+Pin,1.55f);
  }
}

// The simulated hubs turn about their centres. Use a split inner tube
// to keep the steering swivel outside each rotating sidewall. The ram
// eyes follow the actual commanded steer at both axles.
template<typename TRod,typename TBall>
void WheelEnd(const FVector& AxleCenter,const FVector& OuterSeat,const FVector& Hub,
              const FQuat& Steering,float Side,bool Front,float WidthM,const FVector& Up,
              const FVector& Forward,TRod Rod,TBall Ball){
  const FVector Out=Steering.GetAxisY()*Side;
  const FVector Swivel=Hub-Out*(WidthM*57.5f);
  const FVector Inboard=Hub-Out*(WidthM*22.f);
  const FVector LinkEnd=Swivel+Steering.GetAxisX()*(Front?11.7:-11.7);
  const FVector ToWheel=(OuterSeat-AxleCenter).GetSafeNormal();
  const FVector EndOfCar=Front?Forward:-Forward;

  Rod(0,OuterSeat,Swivel,8.25f);
  Ball(2,Swivel,FVector(19,19,21));
  Rod(0,Swivel,Inboard,11.4f);
  Rod(0,Swivel+Out*5.,Swivel+Out*14.,14.8f);
  Rod(1,Swivel+Out*6.,Swivel+Out*7.8,15.1f);
  Rod(5,Swivel+Out*14.,Swivel+Out*16.,12.3f);
  Rod(0,Inboard-Out*8.,Inboard+Out*2.,15.6f);
  Rod(1,Inboard-Out*4.,Inboard-Out*2.8,15.9f);
  Rod(0,Swivel,LinkEnd,3.05f);

  const FVector Start=AxleCenter+EndOfCar*27.8+ToWheel*6.5+Up*1.8;
  const FVector Dir=(LinkEnd-Start).GetSafeNormal();
  const double Length=FVector::Dist(Start,LinkEnd);
  const FVector Seal=Start+Dir*FMath::Clamp(Length-5.,3.,26.);
  Rod(0,AxleCenter+EndOfCar*16.+ToWheel*8.,Start,3.65f);
  Rod(0,Start,Seal,4.1f);
  Rod(1,Seal-Dir*1.8,Seal,4.32f);
  Rod(1,Seal,LinkEnd,2.05f);
  for(const FVector& Eye:{Start,LinkEnd}){
    Ball(2,Eye,FVector(9.2));
    Rod(1,Eye-Up*5.55,Eye+Up*5.55,1.6f);
  }
}

template<typename TRod>
void Cover(const FVector& Center,const FQuat& AxleRotation,bool Front,TRod Rod){
  const FVector End=AxleRotation.GetAxisX()*(Front?1.:-1.);
  const FVector Across=AxleRotation.GetAxisY(),Vertical=AxleRotation.GetAxisZ();
  Rod(0,Center+End*8.,Center+End*22.4,19.f);
  Rod(0,Center+End*22.,Center+End*23.6,13.8f);
  for(int K=0;K<12;++K){
    const float Angle=K*PI/6.f;
    const FVector P=Center+End*22.4+(Across*FMath::Cos(Angle)+Vertical*FMath::Sin(Angle))*16.2;
    Rod(1,P-End*.4,P+End*1.3,1.02f);
  }
  const FVector Plug=Center+Across*5.+Vertical*7.;
  Rod(1,Plug+End*23.,Plug+End*25.,2.1f);
}
}
