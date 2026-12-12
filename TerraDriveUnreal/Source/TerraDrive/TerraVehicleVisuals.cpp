#include "TerraVehicle.h"
#include "TerraMonsterAxle.h"
#include <initializer_list>
#include "Components/StaticMeshComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/BoxComponent.h"
#include "Math/RotationMatrix.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "Components/RectLightComponent.h"

namespace {
enum EUnderbodyGroup { FramePanel, AlloyPanel, SteelPipe, RubberPipe, UnderbodyGroupCount };

// Shared by the chassis-mounted clevises and the articulated links.
// Frame coordinates use the rest spindle and the factory portal offset.
// A retrofit lifts the chassis relative to the hubs, never the pivot bosses.
struct FControlMounts {
  float Lateral,LowerZ,UpperZ,ShockY,ShockZ;
  bool Split;
  FVector Pivot(float X,float Side,bool Upper,bool Forward) const {
    const float DX=Forward?(Upper?17.f:19.f):-17.f;
    return FVector(X+DX,Side*(Lateral+(Upper?1.f:0.f)),Upper?UpperZ:LowerZ);
  }
};

FControlMounts ControlMounts(const FString& Style,bool Front,float RestZ,float Track){
  const bool Wagon=Style==TEXT("g580")||Style==TEXT("g63");
  const bool EV=Style==TEXT("hummer"),Ford=Style==TEXT("bronco");
  const bool FiveLink=Style==TEXT("urus");
  const bool Split=EV||FiveLink||(Front&&(Wagon||Ford));
  const bool High=Style==TEXT("g63");
  const bool Van=Style==TEXT("van");
  const float Half=Wagon?38.f:Ford?33.f:EV?(Front?35.f:49.f):
      Van?35.f:Front?(Style==TEXT("urus")?34.f:31.f):48.f;
  // The Performante's coilover sits on the lower link, inboard of the
  // steering axis. A strut centred on the hub fouls the 285 at full lock.
  const float Tower=Track*(FiveLink?.291f:Split?.306f:.332f)*100.f;
  return {Half,RestZ-(High?6.f:4.f),RestZ+(FiveLink?16.f:14.f),Tower,
          RestZ+(Van?53.f:High?40.f:Split?43.f:39.f),Split};
}

float TransferHeight(float CG,float Clearance){
  return (Clearance-CG)*100.f+20.f;
}

float TransferLocation(float Wheelbase,bool Transverse,float FrontAxle){
  return Transverse?FrontAxle-20.f:-Wheelbase*8.f;
}
}

void ATerraVehicle::UpdateWheelVisuals(){
  const FVector Up=GetActorUpVector();
  for(int I=0;I<WheelCount();++I){
    const auto &W=WheelState[I];
    FQuat Q=FQuat(Up,Overturned?0.f:W.Angle)*GetActorQuat();
    if(!Tracks)Q=Q*FQuat(FVector::RightVector,W.Rotation);
    Wheels[I]->SetWorldLocationAndRotation(W.Center,Q);
    SetTireCarcassVisual(I,W.Ground.Normal,FVector::DotProduct(W.Center-W.Contact,W.Ground.Normal),
      W.ContactValid&&!Overturned?W.TireDeflection:0);
  }
}

void ATerraVehicle::CreateVisualDetails(){
  if(!SuspensionParts.IsEmpty())return;
  for(int I=0;I<20;++I){
    auto *C=NewObject<UStaticMeshComponent>(this);
    C->SetupAttachment(Chassis);C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    C->SetMobility(EComponentMobility::Movable);
    C->SetStaticMesh(LoadObject<UStaticMesh>(nullptr,I<16&&I%4==2?
      TEXT("/Game/Meshes/detail_coil"):I>=16&&I%2==1?
      TEXT("/Engine/BasicShapes/Sphere.Sphere"):TEXT("/Engine/BasicShapes/Cylinder.Cylinder")));
    const TCHAR* Mat=I<16&&I%4==1?TEXT("/Game/Materials/Native_Chrome"):TEXT("/Game/Materials/Native_SuspensionSteel");
    if(I%4!=2||I>=16)C->SetMaterial(0,LoadObject<UMaterialInterface>(nullptr,Mat));
    C->RegisterComponent();SuspensionParts.Add(C);
  }
  for(int I=0;I<16;++I){
    auto *C=NewObject<UStaticMeshComponent>(this);C->SetupAttachment(Chassis);
    C->SetCollisionEnabled(ECollisionEnabled::NoCollision);C->SetMobility(EComponentMobility::Movable);
    if(I%4!=2)C->SetStaticMesh(LoadObject<UStaticMesh>(nullptr,I%4==3?
        TEXT("/Engine/BasicShapes/Sphere.Sphere"):TEXT("/Engine/BasicShapes/Cylinder.Cylinder")));
    if(I%4!=2)C->SetMaterial(0,LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Materials/Native_SuspensionSteel")));
    C->RegisterComponent();HubDetails.Add(C);
  }
  // These nine groups share geometry/material and never cast individual
  // shadows. Links can articulate without adding hundreds of draw calls.
  const TCHAR* GearMeshes[]={TEXT("/Engine/BasicShapes/Cylinder.Cylinder"),TEXT("/Engine/BasicShapes/Cylinder.Cylinder"),
    TEXT("/Engine/BasicShapes/Sphere.Sphere"),TEXT("/Engine/BasicShapes/Sphere.Sphere"),
    TEXT("/Engine/BasicShapes/Cube.Cube"),TEXT("/Engine/BasicShapes/Cylinder.Cylinder"),
    nullptr,nullptr,TEXT("/Game/Meshes/detail_pinion_disc")};
  for(int I=0;I<9;++I){
    auto *C=NewObject<UInstancedStaticMeshComponent>(this);C->SetupAttachment(Chassis);
    C->SetAbsolute(false,false,false);C->SetRelativeTransform(FTransform::Identity);
    C->SetCollisionEnabled(ECollisionEnabled::NoCollision);C->SetCanEverAffectNavigation(false);
    C->SetMobility(EComponentMobility::Movable);C->SetCastShadow(false);
    if(GearMeshes[I])C->SetStaticMesh(LoadObject<UStaticMesh>(nullptr,GearMeshes[I]));
    if(I<6)C->SetMaterial(0,LoadObject<UMaterialInterface>(nullptr,I==1?TEXT("/Game/Materials/Native_Chrome"):
      I==3||I==5?TEXT("/Game/Materials/Native_RunningGearRubber"):TEXT("/Game/Materials/Native_SuspensionSteel")));
    C->RegisterComponent();RunningGearMeshes.Add(C);
  }
  // Frame-mounted parts remain local to the chassis. Unlike the suspension,
  // these instances only change when a different build is fitted.
  const TCHAR* UnderbodyMaterials[]={TEXT("/Game/Materials/Native_SuspensionSteel"),TEXT("/Game/Materials/Native_Chrome"),
    TEXT("/Game/Materials/Native_Chrome"),TEXT("/Game/Materials/Native_RunningGearRubber")};
  for(int I=0;I<UnderbodyGroupCount;++I){
    auto* C=NewObject<UInstancedStaticMeshComponent>(this);
    C->SetupAttachment(Chassis);C->SetMobility(EComponentMobility::Movable);
    C->SetCollisionEnabled(ECollisionEnabled::NoCollision);C->SetCanEverAffectNavigation(false);
    C->SetCastShadow(false);
    C->SetStaticMesh(LoadObject<UStaticMesh>(nullptr,I<SteelPipe?TEXT("/Engine/BasicShapes/Cube.Cube"):TEXT("/Engine/BasicShapes/Cylinder.Cylinder")));
    C->SetMaterial(0,LoadObject<UMaterialInterface>(nullptr,UnderbodyMaterials[I]));
    C->RegisterComponent();UnderbodyMeshes.Add(C);
  }
  for(int I=0;I<2;++I){
    auto *L=NewObject<URectLightComponent>(this);L->SetupAttachment(Chassis);L->SetMobility(EComponentMobility::Movable);
    const FVector P=I==0?FVector(260,-350,390):FVector(-280,330,300);
    L->SetRelativeLocation(P);L->SetRelativeRotation((-P).Rotation());
    L->SetSourceWidth(230);L->SetSourceHeight(330);L->SetAttenuationRadius(900);
    L->SetIntensityUnits(ELightUnits::Lumens);L->SetIntensity(I==0?45:30);
    L->SetLightColor(I==0?FLinearColor(.95,.98,1):FLinearColor(1,.94,.85));
    L->SetCastShadows(false);L->SetVisibility(false);L->RegisterComponent();GarageLights.Add(L);
    L->SetSpecularScale(.20f);
  }
}
void ATerraVehicle::UpdateUnderbodyDetails(const FString& Style,TerraSim::MotorLayout Layout,bool TransferCase){
  const int Frame=UpgradeStage(TerraSim::Frame),BodyStage=UpgradeStage(TerraSim::Body);
  const uint32 Config=uint32(VehicleIndex)|(uint32(Layout)<<4)|(uint32(Frame)<<7)|
    (uint32(BodyStage)<<9)|(uint32(TransferCase)<<11)|(uint32(UpgradeStage(TerraSim::TireSize))<<12)|
    (uint32(UpgradeStage(TerraSim::Drivetrain))<<17)|(uint32(UpgradeStage(TerraSim::CenterDifferential))<<19);
  if(Config==UnderbodyVisualConfig||UnderbodyMeshes.Num()!=UnderbodyGroupCount)return;
  UnderbodyVisualConfig=Config;
  TArray<FTransform> Parts[UnderbodyGroupCount];
  auto Panel=[&](EUnderbodyGroup Group,const FVector& Center,const FVector& Size,const FQuat& Rotation=FQuat::Identity){
    Parts[Group].Emplace(Rotation,Center,Size*.01f);
  };
  auto Pipe=[&](EUnderbodyGroup Group,const FVector& A,const FVector& B,float Radius){
    const FVector D=B-A;
    if(D.SizeSquared()>.01f)Parts[Group].Emplace(FRotationMatrix::MakeFromZ(D).ToQuat(),(A+B)*.5f,FVector(Radius*.02f,Radius*.02f,D.Size()*.01f));
  };
  const bool Monster=Style==TEXT("monster"),Transverse=Style==TEXT("sedan")&&Layout==TerraSim::MotorLayout::None;
  const bool G580=Style==TEXT("g580"),Hummer=Style==TEXT("hummer");
  const bool Squared=Style==TEXT("g63"),Six=Style==TEXT("g63six"),ModernG=G580||Squared||Six;
  const bool Unibody=Style==TEXT("sedan")||Style==TEXT("subaru22b")||Style==TEXT("urus")||Style==TEXT("van");
  const bool Electric=Layout!=TerraSim::MotorLayout::None;
  const float Front=AxleOffsetM(0)*100.f,Rear=AxleOffsetM(AxleCount()-1)*100.f;
  const float Span=Front-Rear,Middle=(Front+Rear)*.5f;
  const float HalfRail=Number(TEXT("bodyWidthM"),Number(TEXT("width"),1.8f))*(Unibody?34.f:28.f);
  const bool Expedition=Style==TEXT("earthcruiser"),Van=Style==TEXT("van");
  const bool Trail=Style==TEXT("jeep")||Style==TEXT("bronco");
  const bool Boxer=Style==TEXT("subaru22b"),Sport=Style==TEXT("sedan"),Urus=Style==TEXT("urus");
  const float FrontRail=Sport||Boxer?31.f:Trail?33.f:Van?35.f:34.f;
  const float BackRail=Trail||Van?49.f:Boxer?51.f:54.f;
  const float WaistRail=FMath::Min(HalfRail,Van?52.f:57.f);
  const float Clearance=Number(TEXT("clearance"),.22f),Floor=(Clearance-CG)*100.f;
  const float CaseZ=TransferHeight(CG,Clearance),CaseX=TransferLocation(Wheelbase,Transverse,Front);
  const float RailZ=ModernG?(Six?68.1f:Squared?65.7f:38.6f)-CG*100.f:Floor+(Unibody?12.f:15.f);
  if(!Monster){
    for(float Side:{-1.f,1.f}){
      if(ModernG){
        // Reinforcement along the inside of the formed rails. Their front
        // ends turn in ahead of the footwell to leave the tire sweep clear.
        const FVector RearLeg(Rear-29.f,Side*(Six?54.3f:52.f),RailZ+(Six?4.6f:2.f));
        const FVector Waist(Middle-72.f,Side*(Six?54.3f:56.f),RailZ);
        const FVector Toe(Six?97.3f:Middle+35.f,Side*(Six?54.3f:55.f),RailZ);
        const FVector Bend(Front-49.f,Side*(Six?39.5f:38.f),RailZ+(Six?2.2f:0.f));
        const FVector Nose(Front+36.f,Side*(Six?39.5f:38.f),RailZ+(Six?2.2f:1.f));
        const auto Brace=[&](const FVector& A,const FVector& B){
          const FVector Run=B-A;
          Panel(FramePanel,(A+B)*.5f,FVector(Run.Size()+1.f,6.f+Frame,12.f+Frame),
                FRotationMatrix::MakeFromX(Run).ToQuat());
        };
        Brace(RearLeg,Waist);
        Brace(Waist,Toe);
        Brace(Toe,Bend);
        Brace(Bend,Nose);
        continue;
      }
      // The EXP's channel sections and the 3X battery perimeter are formed
      // with the body. Line the inner faces instead of adding a second,
      // wider ladder frame under the steering knuckles.
      const float Web=Frame+(Unibody?8.f:6.8f);
      auto WebSegment=[&](const FVector& A,const FVector& B,float Height){
        const FVector Delta=B-A;
        Panel(FramePanel,(A+B)*.5f,FVector(Delta.Size()+.6f,Web,Height),
              FRotationMatrix::MakeFromX(Delta).ToQuat());
      };
      if(Expedition){
        const float Z=54.5f-CG*100.f;
        const FVector Turn1(Middle+66.f,Side*43.f,Z),Turn2(Middle+109.f,Side*31.5f,Z);
        WebSegment(FVector(Middle-306.f,Side*43.f,Z),Turn1,19.f);
        WebSegment(Turn1,Turn2,19.f);
        WebSegment(Turn2,FVector(Middle+224.f,Side*31.5f,Z),19.f);
        continue;
      }
      if(Hummer){
        const FVector Nose(Middle+111.f,Side*35.f,Floor+21.f);
        const FVector Waist(Middle+91.f,Side*75.f,Floor+14.f);
        const FVector Tail(Middle-95.f,Side*75.f,Floor+14.f);
        const FVector Bend(Middle-117.f,Side*50.f,Floor+19.f);
        WebSegment(FVector(Front+33.f,Side*35.f,Floor+25.f),Nose,10.f);
        WebSegment(Nose,Waist,10.f);WebSegment(Waist,Tail,10.f);WebSegment(Tail,Bend,10.f);
        WebSegment(Bend,FVector(Rear-31.f,Side*50.f,Floor+25.f),10.f);
        continue;
      }
      // Hold the frame inboard over the entire steered wheel. The raised
      // rear kick-up spans the axle and the exhaust at full jounce.
      const float Depth=Unibody&&!Van?7.f:11.f;
      const float NoseY=Side*FrontRail,RearY=Side*BackRail;
      const float RaisedFront=RailZ+(Trail?22.f:Unibody?8.f:13.f);
      const float RaisedRear=RailZ+(Trail?23.f:Van?27.f:7.f);
      const FVector Tail(Rear-43.f,RearY,RaisedRear),Heel(Rear+23.f,RearY,RaisedRear);
      const FVector Foot(Rear+55.f,Side*WaistRail,RailZ);
      const FVector Toe(Front-68.f,Side*WaistRail,RailZ);
      const FVector Bend(Front-46.f,NoseY,RailZ+3.f),Over(Front-22.f,NoseY,RaisedFront);
      WebSegment(Tail,Heel,Depth);
      WebSegment(Heel,Foot,Depth);WebSegment(Foot,Toe,Depth);
      WebSegment(Toe,Bend,Depth);WebSegment(Bend,Over,Depth);
      WebSegment(Over,FVector(Front+47.f,NoseY,RaisedFront),Depth);
      // Lower flange and two formed attachment pads on either sill.
      Panel(FramePanel,(Foot+Toe)*.5f-FVector(0,0,Depth*.48f),FVector(Toe.X-Foot.X,Web+1.6f,.85f));
      for(float F:{.22f,.78f}){
        const FVector Point=FMath::Lerp(Foot,Toe,F);
        Panel(FramePanel,Point+FVector(0,Side*6.f,1.f),FVector(9.f,15.f,Depth*.71f));
        Pipe(RubberPipe,Point+FVector(0,Side*10.f,3.f),Point+FVector(0,Side*10.f,8.f),3.6f);
      }
    }
    if(ModernG){
      for(float Axle:{Front-22.f,Middle,Rear+28.f}){
        const float HalfSpan=Axle>Middle?39.f:HalfRail;
        Panel(FramePanel,FVector(Axle,0,RailZ+1.f),FVector(12.f,HalfSpan*2.f,8.f));
      }
    }else if(!Expedition){
      auto Bridge=[&](float X,float Y,float Z,float Length=10.f){
        Panel(FramePanel,FVector(X,0,Z),FVector(Length,2*Y,7.f));
      };
      if(Hummer){
        Bridge(Front+30.f,35.f,Floor+25.f);
        Bridge(Rear-28.f,50.f,Floor+25.f);
      }else{
        const float FrontZ=RailZ+(Trail?22.f:8.f);
        const float RearZ=RailZ+(Trail?23.f:Van?27.f:7.f);
        Bridge(Front+39.f,FrontRail,FrontZ);
        Bridge(Front-25.f,FrontRail,FrontZ);
        Bridge(Middle+12.f,WaistRail,RailZ+2.f,Unibody?14.f:10.f);
        Bridge(Rear+56.f,WaistRail,RailZ+3.f);
        Bridge(Rear-40.f,BackRail,RearZ);
      }
    }
    // Follow each branch all the way into a rubber eye and double-shear
    // clevis. The fixed parts participate in the installed wheel sweep.
    const float AxleRest=(Number(TEXT("tireRadius"),.42f)+Number(TEXT("factoryPortalLiftM"),0)-CG)*100.f;
    for(int Axle=0;Axle<AxleCount();++Axle){
      const bool IsFront=Axle==0;
      const FString Type=Spec->GetObjectField(TEXT("suspension"))->GetStringField(IsFront?TEXT("frontType"):TEXT("rearType"));
      if(Type.Contains(TEXT("solid"))||Type.Contains(TEXT("live"))||Type.Contains(TEXT("De-Dion")))continue;
      const float X=AxleOffsetM(Axle)*100.f;
      const auto Mount=ControlMounts(Style,IsFront,AxleRest,Number(TEXT("track"),1.63f));
      const float AnchorZ=ModernG?RailZ+1.f:Hummer?Floor+25.f:
          RailZ+(Trail?22.f:IsFront?(Unibody?8.f:13.f):7.f);
      const float AnchorY=ModernG?38.f:Hummer?(IsFront?35.f:50.f):IsFront?FrontRail:BackRail;
      for(float Side:{-1.f,1.f}){
        for(bool Upper:{false,true}){
          if(Upper&&!Mount.Split)continue;
          for(bool Ahead:{false,true}){
            const FVector Seat=Mount.Pivot(X,Side,Upper,Ahead);
            const FVector Root(Seat.X,Side*AnchorY,AnchorZ);
            const FVector Axis(1,0,0);
            for(float S:{-1.f,1.f}){
              const FVector Base=FVector::Dist(Root,Seat)>3.?Root:Root+FVector(0,0,6);
              const FVector D=Base-Seat;
              Panel(FramePanel,(Base+Seat)*.5+Axis*S*3.35,FVector(1.1,6.7,D.Size()+6.2),
                    FRotationMatrix::MakeFromZX(D,Axis).ToQuat());
            }
            Pipe(RubberPipe,Seat-Axis*2.95,Seat+Axis*2.95,3.25f);
            Pipe(SteelPipe,Seat-Axis*4.28,Seat+Axis*4.28,1.48f);
          }
        }
        const FVector Seat(X,Side*Mount.ShockY,Mount.ShockZ);
        const FVector Root(X,Side*AnchorY,AnchorZ);
        for(float Offset:{-9.f,9.f}){
          const FVector Base=Root+FVector(Offset,0,0);
          Pipe(SteelPipe,Base,Seat+FVector(Offset*.47f,0,0),1.75f);
        }
        Pipe(RubberPipe,Seat-FVector(0,0,1),Seat+FVector(0,0,2.5),7.0f);
      }
    }
    const float SkidWidth=(ModernG?88.f:Expedition?78.f:FrontRail*2.f+3.f)*(BodyStage?1.05f:.94f);
    if(Hummer){
      // Join the 3X motor cover to the rear edge of the formed silver
      // apron in hummer-body.mjs. A flat truck skid intercepted the ramp
      // below that apron and extended beyond it as a second bumper.
      const FVector Back(Front+18.f,0,39.5f-CG*100.f);
      const FVector Lip(Front+41.f,0,43.5f-CG*100.f);
      const FVector Run=Lip-Back;
      Panel(AlloyPanel,(Back+Lip)*.5f,FVector(Run.Size(),BodyStage?102.f:94.f,2.5f+Frame),
            FRotationMatrix::MakeFromX(Run).ToQuat());
    }else if(Six){
      // The drilled guard turns up at X=247.8 cm, Z=50 cm. End the
      // reinforcement inside that bend to keep the punched rows clear.
      Panel(AlloyPanel,FVector(241.f,0,50.7f-CG*100.f),
            FVector(16.f,BodyStage?91.f:83.f,2.2f+Frame));
    }else if(Style==TEXT("earthcruiser")){
      // EXP98 radiator guard slopes up to the full-width pressed apron.
      // The bottom edge sits behind the front recovery crossmember.
      const FVector Back(Front+29.f,0,42.f-CG*100.f);
      const FVector Lip(Front+53.f,0,50.6f-CG*100.f);
      const FVector Run=Lip-Back;
      Panel(FramePanel,(Back+Lip)*.5f,FVector(Run.Size(),SkidWidth,2.f+Frame),
            FRotationMatrix::MakeFromX(Run).ToQuat());
    }else if(Trail||G580||Squared){
      // The outer pressing, its bolt seats and both mounting brackets are
      // part of the formed body. Armor adds internal backing at that joint.
      if(BodyStage||Frame){
        const float GuardX=Trail?Front+38.8f:Front+32.1f;
        const float Deck=Trail?RailZ+22.f:RailZ+1.f;
        Panel(FramePanel,FVector(GuardX,0,Deck-4.f),FVector(9.f,Trail?67.f:78.f,2.f+Frame));
        for(float Side:{-1.f,1.f}){
          const FVector P(GuardX,Side*(Trail?29.f:33.f),Deck-5.f);
          const FVector Q=FVector(Middle+(Trail?213.f:219.f),P.Y,(Trail?52.f:G580?43.f:70.f)-CG*100.f);
          Panel(FramePanel,(P+Q)*.5,FVector((Q-P).Size()+2.,5.f+BodyStage*2.f,3.f+Frame),
                FRotationMatrix::MakeFromX(Q-P).ToQuat());
        }
      }
    }else if(BodyStage>0||!Unibody){
      const float SkidLength=Electric?37.f:32.f+BodyStage*3.f;
      const float SkidBack=Front+23.f;
      // Mount the nose skid ahead of the solid axle and moving differential.
      Panel(AlloyPanel,FVector(SkidBack+SkidLength*.5f,0,Floor+4.f),FVector(SkidLength,SkidWidth,3.f+Frame));
      const FQuat Slope(FVector::RightVector,FMath::DegreesToRadians(-15.f));
      Panel(AlloyPanel,FVector(SkidBack+SkidLength+9.f,0,Floor+6.6f),FVector(20.f,SkidWidth*.94f,3.f),Slope);
    }
  }
  // Optional 4WD hardware persists in high or low range. The transverse
  // installation has a compact power take-off instead of a divorced box.
  if(TransferCase){
    Panel(FramePanel,FVector(CaseX,0,CaseZ),Transverse?FVector(21.f,23.f,18.f):FVector(41.f,34.f,24.f));
    Panel(AlloyPanel,FVector(CaseX,0,CaseZ-(Transverse?8.f:11.f)),Transverse?FVector(19.f,21.f,3.f):FVector(35.f,28.f,3.f));
    if(!Transverse){
      for(float Side:{-1.f,1.f})Panel(FramePanel,FVector(CaseX,Side*12.f,CaseZ-13.f),FVector(29.f,2.f,3.f));
      const auto Capabilities=DriveCapabilities();
      if(Capabilities.LowRatio>1.05f)
        Pipe(SteelPipe,FVector(CaseX+19.f,0,CaseZ),FVector(CaseX+27.f,0,CaseZ),11.f);
      if(Capabilities.CenterLocker)
        Panel(FramePanel,FVector(CaseX,-19.f,CaseZ+1.f),FVector(13.f,9.f,9.f));
    }
  }
  if(Electric){
    // Electric motors and reduction cases are mounted to the frame, where
    // their output joints can extend independently of wheel travel.
    const float MotorZ=(Number(TEXT("tireRadius"),.42f)-CG)*100.f+12.f;
    auto Motor=[&](const FVector& Center,float R){
      const FVector Axis=FVector::RightVector;
      Pipe(SteelPipe,Center-Axis*11.f,Center+Axis*11.f,R);
      for(float Ring:{-8.f,-2.f,4.f,10.f})
        Pipe(SteelPipe,Center+Axis*(Ring-.5f),Center+Axis*(Ring+.5f),R+.9f);
      for(float Side:{-1.f,1.f})
        Pipe(RubberPipe,Center+Axis*(Side*10.f),Center+Axis*(Side*13.f),R*.87f);
      Panel(FramePanel,Center+FVector(0,0,-R),FVector(24.f,21.f,4.f));
      Panel(AlloyPanel,Center+FVector(R*.9f,0,3.f),FVector(7.f,9.f,7.f));
      Pipe(RubberPipe,Center+FVector(R,0,4),Center+FVector(R+12.f,0,9),1.7f);
    };
    if(Layout==TerraSim::MotorLayout::Single){
      Motor(FVector(CaseX+20.f,0,CaseZ),12.f);
      if(!TransferCase)Panel(FramePanel,FVector(CaseX,0,CaseZ),FVector(28.f,28.f,24.f));
    }else for(int Axle=0;Axle<2;++Axle){
      const float AxleX=AxleOffsetM(Axle)*100.f;
      if(IndependentWheel(Axle*2)){
        if(G580)Panel(FramePanel,FVector(AxleX,0,MotorZ+1.f),FVector(33.f,59.f,18.f));
        for(float Side:{-1.f,1.f}){
          Motor(FVector(AxleX,Side*24.f,MotorZ),9.5f);
          Panel(FramePanel,FVector(AxleX,Side*36.f,MotorZ-9.f),FVector(18.f,12.f,19.f));
        }
      }else Motor(FVector(AxleX+12.f,0,MotorZ),12.f);
    }
    if(Hummer){
      // The five stamped shields and structural case already form the
      // lower surface. Recess the upper cell modules above those ribs.
      for(int Row=-3;Row<=3;++Row){
        for(float S:{-1.f,1.f}){
          const FVector Module(Middle+26.f*Row,S*37.f,Floor+15.f);
          Panel(FramePanel,Module,FVector(25.f,69.f,14.f));
          Panel(AlloyPanel,Module+FVector(0,0,7.5f),FVector(24.f,67.f,1.f));
        }
      }
      for(float S:{-1.f,1.f})Pipe(RubberPipe,FVector(Middle-94.f,S*73.f,Floor+22.f),
        FVector(Middle+91.f,S*73.f,Floor+22.f),1.55f);
    }else if(G580){
      // Keep the case modules and their reinforcement above the continuous
      // 257 mm outer surface. The earlier generic trays broke through it.
      const float Base=30.f-CG*100.f;
      Panel(FramePanel,FVector(Middle-9.f,0,Base+6.f),FVector(203.f,104.f,14.f));
      for(float Offset:{-84.f,-46.f,-8.f,30.f,68.f}){
        Panel(AlloyPanel,FVector(Middle+Offset,0,Base),FVector(8.f,115.f,2.f+Frame));
      }
      for(float Side:{-1.f,1.f}){
        const FVector Outer(Middle,Side*58.f,Base+2.f);
        Pipe(RubberPipe,Outer-FVector(88,0,0),Outer+FVector(81,0,0),1.6f);
      }
    }else{
      const float PackLength=Span*.58f,PackWidth=HalfRail*2.f*.90f;
      const bool ShaftTunnel=Layout==TerraSim::MotorLayout::Single;
      const float PackX=Middle-(ShaftTunnel?27.f:0.f);
      // A single-motor conversion retains the longitudinal driveshaft.
      // Keep the pack and its two shields out of the shaft and joint tunnel.
      const float TrayWidth=ShaftTunnel?(PackWidth-36.f)*.5f:PackWidth;
      const float TrayOffset=ShaftTunnel?18.f+TrayWidth*.5f:0.f;
      for(int Tray=0;Tray<(ShaftTunnel?2:1);++Tray){
        const float Y=(Tray?1.f:-1.f)*TrayOffset;
        Panel(FramePanel,FVector(PackX,Y,Floor+10.f),FVector(PackLength,TrayWidth,17.f));
        Panel(AlloyPanel,FVector(PackX,Y,Floor+2.f),FVector(PackLength+9.f,TrayWidth+7.f,3.f+Frame));
        for(float Offset:{-.34f,0.f,.34f})
          Panel(FramePanel,FVector(PackX+PackLength*Offset,Y,Floor),FVector(3.6f,TrayWidth*.87f,2.2f));
      }
      for(float Side:{-1.f,1.f}){
        Panel(FramePanel,FVector(PackX,Side*(PackWidth*.5f-4.f),Floor+.5f),FVector(PackLength-7.f,3.f,3.f));
        for(float Offset:{-.36f,-.18f,0.f,.18f,.36f})
          Panel(FramePanel,FVector(PackX+Offset*PackLength,Side*(PackWidth*.5f-4.f),Floor+.3f),FVector(3.6f,3.6f,2.f));
        Pipe(RubberPipe,FVector(PackX-PackLength*.45f,Side*(PackWidth*.5f+3.f),Floor+12),
          FVector(PackX+PackLength*.45f,Side*(PackWidth*.5f+3.f),Floor+12),1.45f);
      }
    }
  }else if(!Monster){
    const float EngineX=Front+(Boxer?22.f:7.f),EngineY=Transverse?11.f:0.f;
    Panel(FramePanel,FVector(EngineX,EngineY,CaseZ+11.f),FVector(Transverse?34.f:59.f,Transverse?45.f:Boxer?67.f:46.f,35.f));
    Panel(AlloyPanel,FVector(EngineX-4.f,EngineY,CaseZ-3.f),FVector(Boxer?35.f:31.f,Boxer?41.f:31.f,7.f));
    for(float Offset:{-10.f,-5.f,0.f,5.f,10.f})
      Panel(FramePanel,FVector(EngineX+Offset-4.f,EngineY,CaseZ-7.f),FVector(1.7f,Boxer?37.f:27.f,2.f));
    if(Transverse){
      Pipe(SteelPipe,FVector(Front-8.f,-8.f,CaseZ+2.f),FVector(Front-8.f,-31.f,CaseZ+2.f),12.5f);
      for(float Y:{-12.f,-17.f,-22.f,-27.f})Pipe(SteelPipe,FVector(Front-8.f,Y-.48f,CaseZ+2.f),
        FVector(Front-8.f,Y+.48f,CaseZ+2.f),13.4f);
    }else{
      Pipe(SteelPipe,FVector(CaseX,0,CaseZ),FVector(CaseX+24.f,0,CaseZ+1.f),8.2f);
      Pipe(SteelPipe,FVector(CaseX+20.f,0,CaseZ),FVector(EngineX-26.f,0,CaseZ+5.f),10.f);
      Pipe(SteelPipe,FVector(EngineX-33.f,0,CaseZ+4.f),FVector(EngineX-22.f,0,CaseZ+6.f),15.f);
    }
    // The two trucks run long tanks along the passenger rail. The W906
    // carries its tank on the other side. Leave a separate shaft tunnel
    // between the two lobes on the AWD cars.
    auto Tank=[&](float X,float Y,float Length,float TankWidth,float Depth,float Lower){
      const float Base=Floor+Lower;
      Panel(FramePanel,FVector(X,Y,Base+Depth*.5f),FVector(Length,TankWidth,Depth));
      Panel(FramePanel,FVector(X,Y,Base+Depth*.47f),FVector(Length+2.f,TankWidth+2.f,1.65f));
      for(float Offset:{-.31f,.31f}){
        const float StrapX=X+Length*Offset;
        Panel(AlloyPanel,FVector(StrapX,Y,Base-.48f),FVector(3.8f,TankWidth+2.6f,1.05f));
        for(float S:{-1.f,1.f}){
          Panel(AlloyPanel,FVector(StrapX,Y+S*(TankWidth*.5f+.78f),Base+.5f*Depth),
                FVector(3.8f,1.1f,Depth+1.8f));
        }
      }
    };
    if(Trail){
      Tank(Rear+104.f,29.f,137.f,32.f,20.f,4.f);
      Panel(FramePanel,FVector(Rear+104.f,29.f,Floor+1.8f),FVector(141.f,36.f,2.f));
    }else if(Van){
      Tank(Rear+113.f,-28.5f,158.f,34.f,22.f,6.f);
    }else if(Sport){
      Tank(Rear+54.f,3.5f,49.f,68.f,16.f,5.f);
    }else if(Boxer||Urus){
      for(float S:{-1.f,1.f})Tank(Rear+53.f,S*(Boxer?23.f:36.f),51.f,Boxer?26.f:31.f,19.f,5.f);
      Panel(FramePanel,FVector(Rear+53.f,0,Floor+26.f),FVector(40.f,Boxer?27.f:46.f,5.f));
    }else if(Expedition){
      Tank(Rear-71.f,0,85.f,64.f,25.f,12.f);
    }else{
      Tank(Six?AxleOffsetM(1)*100.f+44.f:Rear+37.f,-HalfRail*.54f,48.f,HalfRail*.71f,17.f,5.f);
    }

    // Sleeve each change of direction so adjacent cylinders meet even on
    // an abrupt kick over a rear axle. The last station is the inlet in
    // the emitted body mesh, in the same CG frame as the suspension.
    auto Feed=[&](std::initializer_list<FVector> Stations,float Bore){
      FVector A=*Stations.begin();
      for(auto It=Stations.begin()+1;It!=Stations.end();++It){
        const FVector B=*It;
        const FVector D=(B-A).GetSafeNormal();
        Pipe(SteelPipe,A,B,Bore);
        if(It+1!=Stations.end())Pipe(SteelPipe,B-D*1.6f,B+D*1.6f,Bore+.32f);
        A=B;
      }
    };
    auto BoxPipe=[&](float X,float Y,float Z,float Length,float R){
      const FVector Center(X,Y,Z),Delta(Length*.5f,0,0);
      Pipe(SteelPipe,Center+Delta,Center-Delta,R);
      for(float Side:{-1.f,1.f}){
        const FVector Rim=Center+Delta*Side;
        Pipe(SteelPipe,Rim-FVector(.46,0,0),Rim+FVector(.46,0,0),R+.46f);
      }
    };
    if(Trail||Van||Transverse||Boxer||Expedition){
      const float Y=Van?27.f:Expedition?24.f:Transverse?-8.f:-28.f;
      const float H=Floor+(Van?12.f:Trail?11.f:8.f);
      const float R=Van||Expedition?3.5f:Transverse?2.55f:3.f;
      const float CatX=Front-58.f;
      Feed({FVector(Front+7.f,Transverse?11.f:Y*.68f,CaseZ+12.f),FVector(Front-28.f,Y*.86f,CaseZ+4.f),
            FVector(CatX+13.f,Y,H),FVector(CatX-13.f,Y,H)},R);
      BoxPipe(CatX,Y,H,21.f,R+2.f);
      const FVector Start(CatX-13.f,Y,H);
      auto AtHeight=[&](float X,float Lateral,float Height){return FVector(X,Lateral,Height-CG*100.f);};
      if(Trail){
        // High bridge over the live axle. The two silencers have different
        // shell lengths and share the same diameter inlet.
        const float Inlet=Style==TEXT("bronco")?-176.3f:-176.7f;
        Feed({Start,FVector(Rear+62.f,Y,H),AtHeight(Rear+31.f,-28.f,49.f),
              AtHeight(Rear+12.f,-27.f,62.2f),AtHeight(Rear-12.f,-27.f,62.2f),
              AtHeight(Middle+Inlet,-31.9f,50.8f)},R);
        BoxPipe(Middle+4.f,Y,H,44.f,5.8f);
      }else if(Van){
        Feed({Start,FVector(Rear+67.f,Y,H),AtHeight(Rear+32.f,36.f,44.f),
              AtHeight(Rear+14.f,38.f,57.f),AtHeight(Rear-14.f,38.f,57.f),
              AtHeight(Rear-30.f,44.f,45.f),AtHeight(Middle-226.9f,55.7f,35.7f)},R);
        BoxPipe(Middle-12.f,Y,H,68.f,10.f);
      }else if(Transverse){
        Feed({Start,FVector(Rear+123.f,Y,H),FVector(Rear+87.f,-37.f,H),
              AtHeight(Rear+38.f,-39.f,22.5f),AtHeight(Rear-8.f,-36.f,23.f),
              AtHeight(Middle-162.4f,-26.4f,27.3f)},R);
        BoxPipe(Middle+28.f,Y,H,31.f,5.3f);
      }else if(Boxer){
        Feed({Start,FVector(Rear+105.f,Y,H),FVector(Rear+85.f,-42.f,H),
              AtHeight(Rear+16.f,-43.f,20.f),AtHeight(Rear-22.f,-41.f,20.5f),
              AtHeight(Middle-180.6f,-34.8f,25.4f)},R);
        BoxPipe(Middle+22.f,Y,H,32.f,5.5f);
      }else{
        Feed({Start,FVector(Rear+50.f,Y,H),AtHeight(Rear+26.f,33.f,54.f),
              AtHeight(Rear+12.f,33.f,68.f),AtHeight(Rear-12.f,33.f,68.f),
              AtHeight(Rear-37.f,51.f,48.f),AtHeight(Rear-66.f,62.f,44.f),
              AtHeight(Rear-136.f,62.f,43.f)},R);
        BoxPipe(Middle+17.f,Y,H,58.f,7.f);
        const FVector Tip=AtHeight(Rear-136.f,62.f,43.f);
        Pipe(RubberPipe,Tip,Tip-FVector(.45,0,0),3.05f);
        Pipe(SteelPipe,Tip+FVector(18,0,0),Tip+FVector(18,-14,12),.86f);
      }
    }else for(float Side:{-1.f,1.f}){
      const float Y=Side*(Urus?13.4f:HalfRail*.48f);
      const float ExitX=Squared?Middle-34.f:Six?14.6f:Rear-29.f;
      const float CatX=FMath::Lerp(Front,ExitX,.26f),MufflerX=FMath::Lerp(Front,ExitX,.74f),PipeZ=Floor+9.f;
      Feed({FVector(Front+9.f,Side*19.f,CaseZ+10.f),FVector(CatX,Y,PipeZ),FVector(MufflerX-12.f,Y,PipeZ)},3.f);
      BoxPipe(CatX-9.f,Y,PipeZ,18.f,5.2f);
      BoxPipe(MufflerX+1.f,Y,PipeZ,26.f,6.5f);
      if(Urus){
        // The authored dark backing slopes across each bore. Its deepest point
        // over a 2.6 cm feed radius is X=-243.0 cm (inner) or -241.1 cm (outer).
        // Leave room behind the entire backing so a chrome cap cannot show through.
        // Keep the bend inboard of the steered 325 section until the
        // whole feed is aft of the swept wheel. Branch into the lowered
        // sockets only after this bend, including on full rebound.
        const FVector Split(Rear-49.f,Side*68.f,PipeZ+11.f);
        Feed({FVector(MufflerX-12.f,Y,PipeZ),FVector(Rear+15.f,Y,PipeZ),
              FVector(Rear-19.f,Side*31.f,PipeZ+3.f),FVector(Rear-37.f,Side*53.f,PipeZ+7.f),Split},3.f);
        for(const FVector Socket:{FVector(-237.4f,Side*70.6f,-26.8f),FVector(-235.5f,Side*81.6f,-26.8f)}){
          const FVector Neck=Socket+FVector(7.f,0,0);
          Pipe(SteelPipe,Split,Neck,2.6f);
          Pipe(SteelPipe,Neck,Socket,2.6f);
        }
        continue;
      }
      if(Squared||Six){
        // The pickup is drawn in CG-relative metres. The wagon's outlets
        // are located relative to the midpoint between the two axles.
        const float OutletX=Six?14.6f:Middle-32.3f;
        const float OutletZ=(Six?67.5f:63.3f)-CG*100.f;
        const FVector Split(OutletX+14.3f,Side*31.9f,OutletZ-8.f);
        Pipe(SteelPipe,FVector(MufflerX-12.f,Y,PipeZ),Split,3.f);
        for(float Sign:{-1.f,1.f}){
          const FVector Socket(OutletX+Sign*6.5f,Side*37.9f,OutletZ);
          Pipe(SteelPipe,Split,Socket,2.9f);
        }
        continue;
      }
    }
  }
  for(int I=0;I<UnderbodyGroupCount;++I){
    auto* Mesh=UnderbodyMeshes[I].Get();
    Mesh->ClearInstances();
    Mesh->AddInstances(Parts[I],false,false,false);
    Mesh->SetVisibility(!Parts[I].IsEmpty());
  }
}

// The imported discs sit on the actual wheel mounting pads. Changing tire
// width moves the outer pad, but never scales the disc or the fixed caliper.
void ATerraVehicle::FitBrakeMeshes(bool ShaftBrake){
  const int Key=VehicleIndex*2+int(ShaftBrake);
  if(BrakeVisualKey==Key||HubDetails.Num()!=WheelCount()*4||RunningGearMeshes.Num()!=9)return;
  const FString Base=TEXT("/Game/Meshes/")+Spec->GetStringField(TEXT("asset"));
  const TArray<TSharedPtr<FJsonValue>>* Ports=nullptr;
  Spec->TryGetArrayField(TEXT("caliperPorts"),Ports);
  WheelSeatCM[0]=Number(TEXT("wheelSeatCM"),10);
  WheelSeatCM[1]=Number(TEXT("rearSeatCM"),WheelSeatCM[0]);
  JournalRadiusCM=Number(TEXT("journalRadiusCM"),3.5f);
  for(int A=0;A<2;A++){
    const FString Axle=Base+(A?TEXT("_rear"):TEXT("_front"));
    RunningGearMeshes[6+A]->SetStaticMesh(LoadObject<UStaticMesh>(nullptr,*(Axle+TEXT("_disc"))));
    CaliperPort[A]=FVector(-13,4,4);
    if(Ports&&Ports->IsValidIndex(A)&&(*Ports)[A]->Type==EJson::Array){
      const auto& P=(*Ports)[A]->AsArray();
      if(P.Num()==3)CaliperPort[A]=FVector(P[0]->AsNumber(),P[1]->AsNumber(),P[2]->AsNumber());
    }
    for(int Side=0;Side<2;Side++){
      const FString Path=ShaftBrake?FString(TEXT("/Game/Meshes/detail_pinion_caliper")):
          Axle+(Side?TEXT("_caliper_right"):TEXT("_caliper"));
      auto* Mesh=LoadObject<UStaticMesh>(nullptr,*Path);
      // Both rear axles carry the same disc and caliper on the 6x6.
      for(int I=A*2+Side;I<(A?WheelCount():2);I+=2){
        HubDetails[I*4+2]->SetStaticMesh(Mesh);
        HubDetails[I*4+2]->SetWorldScale3D(FVector::OneVector);
      }
    }
  }
  BrakeVisualKey=Key;
}

void ATerraVehicle::UpdateVisualDetails(){
  if(!Spec.IsValid()||SuspensionParts.Num()!=WheelCount()*4+AxleCount()*2)return;
  Protection->SetVisibility(UpgradeStage(TerraSim::Body)>0||UpgradeStage(TerraSim::Frame)>0);
  // Recovery kit is visible on off-road vehicles; the sedan gets its sport trim.
  TrailEquipment->SetVisibility(VehicleIndex==2||UpgradeStage(TerraSim::Electrical)>0);
  for(auto Light:GarageLights)Light->SetVisibility(Garage);
  for(int I=0;I<Rims.Num();++I){
    Rims[I]->SetVisibility(!Tracks);
    Rims[I]->SetWorldLocationAndRotation(Wheels[I]->GetComponentLocation(),Wheels[I]->GetComponentQuat());
    // Tire diameter changes sidewall height. It must not inflate the factory
    // 16/17/18-inch rim or brake rotor along with the rubber.
    const float AxleWidth=I>=2&&!StaggeredRims?Number(TEXT("rearTireWidth"),Number(TEXT("tireWidth"),.285f))/Number(TEXT("tireWidth"),.285f):1.f;
    Rims[I]->SetWorldScale3D(FVector(1,Tuning.TireWidth*AxleWidth,1));
  }
  auto Link=[&](int I,FVector A,FVector B,float RadiusCM){
    const FVector D=B-A;
    auto *C=SuspensionParts[I].Get();
    if(D.ContainsNaN()||D.SizeSquared()<.0001f)return;
    C->SetWorldLocationAndRotation((A+B)*.5,FRotationMatrix::MakeFromZ(D).ToQuat());
    C->SetWorldScale3D(FVector(RadiusCM/50,RadiusCM/50,D.Size()/100));
  };
  const auto Transform=GetActorTransform();
  const FVector Up=GetActorUpVector();
  const auto Suspension=Spec->GetObjectField(TEXT("suspension"));
  const float PortalCM=PortalLift()*100.f;
  const FString BodyStyle=Spec->GetStringField(TEXT("bodyStyle"));
  const bool Expedition=BodyStyle==TEXT("earthcruiser"),Monster=BodyStyle==TEXT("monster");
  const bool Six=BodyStyle==TEXT("g63six");
  const bool ModernG=BodyStyle==TEXT("g580")||BodyStyle==TEXT("g63")||Six;
  // Frame attachment points do not move as tire diameter changes. The
  // moving knuckles and shafts below follow the compressed wheel.
  const float AxleRestZ=(Number(TEXT("tireRadius"),.42f)+Number(TEXT("factoryPortalLiftM"),0)-CG)*100.f;
  const float StockTrack=Number(TEXT("track"),1.63f);
  const auto MotorLayout=ElectricLayout();
  const bool Electric=MotorLayout!=TerraSim::MotorLayout::None;
  const bool ShaftDrive=!Electric||MotorLayout==TerraSim::MotorLayout::Single;
  const auto Drive=DriveCapabilities();
  const bool Transverse=VehicleIndex==2&&!Electric;
  const bool TransferCase=ShaftDrive&&Drive.FourDrive;
  const FVector TransferOutput=Transform.TransformPosition(FVector(
    TransferLocation(Wheelbase,Transverse,AxleOffsetM(0)*100.f),0,TransferHeight(CG,Number(TEXT("clearance"),.22f))));
  UpdateUnderbodyDetails(BodyStyle,MotorLayout,TransferCase);
  const bool ShaftBrake=PinionBrakes();
  FitBrakeMeshes(ShaftBrake);
  TArray<FTransform> GearTransforms[9];
  auto Instance=[&](int Group,const FVector &P,const FQuat &Q,const FVector &Scale){
    if(!P.ContainsNaN()&&!Q.ContainsNaN()&&!Scale.ContainsNaN()&&Scale.GetMin()>0.f)
      GearTransforms[Group].Emplace(Q,P,Scale);
  };
  auto Rod=[&](int Group,const FVector &A,const FVector &B,float R){
    const FVector D=B-A;const float L=D.Size();
    if(L>.01f)Instance(Group,(A+B)*.5f,FRotationMatrix::MakeFromZ(D).ToQuat(),FVector(R/50.f,R/50.f,L/100.f));
  };
  auto Ball=[&](int Group,const FVector &P,const FVector &Size){Instance(Group,P,GetActorQuat(),Size/100.f);};
  auto Box=[&](const FVector &P,const FQuat &Q,const FVector &Size){Instance(4,P,Q,Size/100.f);};
  auto At=[&](float X,float Y,float Z){return Transform.TransformPosition(FVector(X,Y,Z));};
  // A bellows is a succession of short ribs along the actual shaft. Its
  // endpoints track suspension travel instead of being painted onto a wheel.
  auto Boot=[&](const FVector &A,const FVector &B,float R){
    const FVector D=B-A;const float L=D.Size();if(L<.1f)return;
    for(int K=0;K<5;++K){const float T=(K+.5f)/5.f;const FVector P=FMath::Lerp(A,B,T);
      Rod(5,P-D.GetSafeNormal()*L*.07f,P+D.GetSafeNormal()*L*.07f,R*(.76f+.24f*FMath::Sin(T*PI)));}
  };
  auto PropShaft=[&](const FVector& A,const FVector& B,float Radius){
    const FVector Delta=B-A;
    if(Delta.SizeSquared()<64.f)return;
    const FVector Axis=Delta.GetSafeNormal(),Cross=FVector::CrossProduct(Axis,Up).GetSafeNormal();
    Rod(0,A,B,Radius);
    Rod(1,FMath::Lerp(A,B,.20f),FMath::Lerp(A,B,.32f),Radius*1.16f);
    for(const FVector& End:{A,B}){
      Rod(0,End-Axis*2.f,End+Axis*2.f,Radius*1.67f);
      Rod(1,End-Cross*(Radius*1.3f),End+Cross*(Radius*1.3f),Radius*.43f);
    }
  };
  FVector AxleJoints[MaxWheels];
  for(int I=0;I<WheelCount();++I){
    const bool Front=I<2;const float Side=I%2?1.f:-1.f,X=AxleOffsetM(I/2)*100;
    const FString Type=Suspension->GetStringField(Front?TEXT("frontType"):TEXT("rearType"));
    const bool Solid=Type.Contains(TEXT("solid"))||Type.Contains(TEXT("live axle"))||Type.Contains(TEXT("live rear axle"));
    const bool DeDion=Type.Contains(TEXT("de-dion"),ESearchCase::IgnoreCase)||Type.Contains(TEXT("de dion"),ESearchCase::IgnoreCase);
    const bool Beam=Solid||DeDion,Wishbone=Type.Contains(TEXT("wishbone")),Leaf=Type.Contains(TEXT("leaf"));
    const bool FiveLink=BodyStyle==TEXT("urus");
    const FVector Hub=Wheels[I]->GetComponentLocation(),AxleHub=Hub+Up*PortalCM;
    const FQuat Steering=FQuat(Up,Overturned?0.f:WheelState[I].Angle)*GetActorQuat();
    const FVector Joint=AxleHub+Steering.RotateVector(FVector(0,-Side*Width*22.f,0));
    // A solid portal axle carries its perches behind the steerable
    // wheel ends. Neither the axle tube nor the coil swivels with the rim.
    AxleJoints[I]=Monster?AxleHub:Six?AxleHub-GetActorRightVector()*(Side*Width*22.f):Joint;
    const auto FrameMount=ControlMounts(BodyStyle,Front,AxleRestZ,StockTrack);
    auto Pivot=[&](bool Upper,bool Ahead){
      return Transform.TransformPosition(FrameMount.Pivot(X,Side,Upper,Ahead));
    };
    const float ShockTopZ=!Beam?FrameMount.ShockZ:Monster?199.2f-100.f*CG:
        Expedition?AxleRestZ+50.f:ModernG?AxleRestZ+39.f:18.f;
    const float ShockTopY=!Beam?FrameMount.ShockY:Monster?TerraMonster::Tower(Front):StockTrack*34.f;
    const float EyeX=Front?-5.8f:1.9f,EyeY=Front?56.f:63.8f;
    const float CoilX=Front?6.3f:-10.2f,CoilY=Front?53.1f:63.1f;
    const float BracketX=Six&&I>=4?-212.f:X; // fixed even on the extended bogie
    const FVector Top=Six?At(BracketX+EyeX,Side*EyeY,ShockTopZ):At(X,Side*ShockTopY,ShockTopZ);
    auto BeamPickup=[&](float Along,float Across){
      const FVector Mid=(AxleHub+Wheels[I^1]->GetComponentLocation()+Up*PortalCM)*.5;
      return FMath::Lerp(Mid,AxleHub,Across/(AxleTrackM(I/2)*50.f))+GetActorForwardVector()*Along;
    };
    const FVector LinkAxle=Monster?TerraMonster::Seat(AxleHub,
      Wheels[I^1]->GetComponentLocation()+Up*PortalCM,Front,AxleTrackM(I/2)):Six?BeamPickup(0,Front?50.f:62.f):Joint;
    const FVector AxisX=Steering.GetAxisX();
    const FVector ArmB=LinkAxle-Up*(BodyStyle==TEXT("g63")&&Front?12.f:7.f)-AxisX*(FiveLink?4.:0.);
    const FVector ForwardBall=ArmB+AxisX*(FiveLink?8.:0.);
    const FVector SpringFoot=FiveLink?FMath::Lerp(Pivot(false,true),ForwardBall,.65):
      FMath::Lerp((Pivot(false,false)+Pivot(false,true))*.5,ArmB,.71);
    const FVector Lower=Six?BeamPickup(EyeX,EyeY)+Up*4.f:
      FiveLink?FMath::Lerp(SpringFoot,Top,.315):Wishbone?SpringFoot:LinkAxle+Up*5.f;
    const float ArmY=Six?(Front?40.f:54.f):StockTrack*24.f;
    const FVector ArmA=Monster?At(Front?67.f:-89.f,Side*(Front?43.6f:35.f),(Front?83.5f:77.5f)-100.f*CG):
      Beam?At(X+(Front?-43.f:43.f),Side*ArmY,ModernG?AxleRestZ+10.f:-15.f):Pivot(false,false);
    auto *Coil=SuspensionParts[I*4+2].Get();
    const TCHAR* SpringMesh=Monster?TEXT("/Game/Meshes/detail_nitrogenstrut"):VehicleIndex==4?TEXT("/Game/Meshes/detail_airstrut"):TEXT("/Game/Meshes/detail_coil");
    const FString SpringName=Monster?TEXT("detail_nitrogenstrut"):VehicleIndex==4?TEXT("detail_airstrut"):TEXT("detail_coil");
    if(!Coil->GetStaticMesh()||Coil->GetStaticMesh()->GetName()!=SpringName)Coil->SetStaticMesh(LoadObject<UStaticMesh>(nullptr,SpringMesh));
    Coil->SetVisibility(!Tracks&&!Leaf);
    if(Monster){
      const FVector Upper=At(Front?67.f:-89.f,Side*17.6f,(Front?104.9f:98.9f)-100.f*CG);
      Coil->SetWorldLocationAndRotation(Top,GetActorQuat());
      Coil->SetWorldScale3D(FVector::OneVector);
      TerraMonster::Dampers(I,Top,LinkAxle,Up,GetActorForwardVector(),Upper,LinkAxle+Up*8.,
        ArmA,ArmB,Link,Rod,Ball);
      const FVector Center=(AxleHub+Wheels[I^1]->GetComponentLocation()+Up*PortalCM)*.5;
      TerraMonster::WheelEnd(Center,LinkAxle,AxleHub,Steering,Side,Front,Width,Up,GetActorForwardVector(),Rod,Ball);
    }else{
      Link(I*4,Lower,FMath::Lerp(Lower,Top,.68f),3.2f);
      Link(I*4+1,FMath::Lerp(Lower,Top,.45f),Top,1.4f);
      // Live axle coils sit beside the shock. The van uses transverse
      // front and longitudinal rear leaf springs.
      const FVector SpringOffset=Beam?Transform.TransformVectorNoScale(FVector(Front?-10.f:10.f,-Side*7.f,0)):FVector::ZeroVector;
      const FVector SpringTop=Six?At(BracketX+CoilX,Side*CoilY,ShockTopZ-.8f):Top+SpringOffset;
      const FVector SpringLow=Six?BeamPickup(CoilX,CoilY)+Up*4.8f:Lower+SpringOffset,D=SpringTop-SpringLow;
      if(Six){
        const FVector Pin=GetActorRightVector()*3.7f,SpringAxis=D.GetSafeNormal();
        // Fixed upper eyes meet the hoses from the body-mounted reservoirs.
        // Lower saddles ride the beam, including the tilt at cross axle.
        Rod(0,BeamPickup(0,EyeY),Lower,3.1f);
        Rod(0,Top-Pin,Top+Pin,2.2f);
        Rod(1,Top-Pin*1.12,Top+Pin*1.12,1.05f);
        Rod(0,BeamPickup(0,CoilY),SpringLow,3.2f);
        Rod(0,SpringLow-SpringAxis*1.3,SpringLow+SpringAxis*.4,Front?6.4f:7.2f);
        Rod(0,SpringTop-SpringAxis*.4,SpringTop+SpringAxis*1.1,Front?6.4f:7.2f);
        Rod(0,ArmB,LinkAxle+Up*8.,3.5f);
        const float Rail=Side*(Front?40.f:54.f);
        const FVector SpringTower=At(BracketX+CoilX,Rail,ShockTopZ);
        const FVector ShockTower=At(BracketX+EyeX,Rail,ShockTopZ);
        Rod(0,SpringTower,SpringTop,2.1f);
        Rod(0,ShockTower,Top,1.8f);
        Rod(0,SpringTower,At(BracketX+CoilX,Rail,AxleRestZ+9.f),3.1f);
        Rod(0,ShockTower,At(BracketX+EyeX,Rail,AxleRestZ+9.f),2.6f);
      }
      Coil->SetWorldLocationAndRotation((SpringTop+SpringLow)*.5f,FRotationMatrix::MakeFromZ(D).ToQuat());
      const float CoilWidth=Six?(Front?.79f:.89f):VehicleIndex==2?.78f:VehicleIndex==4?1.10f:1.f;
      Coil->SetWorldScale3D(FVector(CoilWidth,CoilWidth,FMath::Max(.12f,D.Size()/100.f)));
    }
    Link(I*4+3,ArmA,ArmB,Monster?3.1f:VehicleIndex==4?2.4f:1.9f);
    for(int K=0;K<2;++K)SuspensionParts[I*4+K]->SetVisibility(!Tracks);
    SuspensionParts[I*4+3]->SetVisibility(!Tracks&&!(Expedition&&Leaf));
    if(HubDetails.Num()!=WheelCount()*4)continue;
    for(int Branch=0;Branch<2;++Branch){
      auto *Part=HubDetails[I*4+Branch].Get();Part->SetVisibility(!Tracks&&FrameMount.Split);
      const FVector A=Pivot(true,Branch!=0);
      const FVector Upper=FiveLink?Joint+Up*16.-Steering.GetAxisY()*(Side*5.)+AxisX*(Branch?4.:-4.):Joint+Up*11.f;
      const FVector UD=Upper-A;Part->SetWorldLocationAndRotation((A+Upper)*.5f,FRotationMatrix::MakeFromZ(UD).ToQuat());
      Part->SetWorldScale3D(FVector(.038,.038,UD.Size()/100.f));
    }
    auto *Caliper=HubDetails[I*4+2].Get();
    Caliper->SetVisibility(!Tracks&&(!ShaftBrake||I%2==0));
    if(!Tracks&&!ShaftBrake){
      // The opposite hub has its hat facing outward. The half turn is
      // local to the disc, after the wheel's roll around the axle.
      const FQuat Flip=I%2?FQuat(FVector::UpVector,PI):FQuat::Identity;
      Instance(Front?6:7,Hub,Wheels[I]->GetComponentQuat()*Flip,FVector::OneVector);
      Caliper->SetWorldLocationAndRotation(Hub,Steering);
    }
    auto *Knuckle=HubDetails[I*4+3].Get();Knuckle->SetVisibility(!Tracks&&!Beam);
    Knuckle->SetWorldLocationAndRotation(Joint,Steering);Knuckle->SetWorldScale3D(FVector(.11,.10,.22));
    if(Tracks)continue;
    if(Expedition&&Front&&Rims.IsValidIndex(I)){
      // Same flange as the rear. Only the fronts have the projecting
      // manual hub. Read the rim pose so widening the tire does not bury
      // the dial and the raised selector turns with the wheel.
      const FTransform Rim=Rims[I]->GetComponentTransform();
      const FVector Mount=Rim.TransformPosition(FVector(0,Side*(Number(TEXT("tireWidth"),.3429f)*39.f+2.35f),0));
      const FVector Out=Rim.GetRotation().GetAxisY()*Side;
      Rod(0,Mount-Out*1.2f,Mount+Out*6.5f,4.4f);
      Rod(5,Mount+Out*3.7f,Mount+Out*5.3f,4.65f);
      Rod(1,Mount+Out*6.4f,Mount+Out*8.3f,4.1f);
      Rod(0,Mount+Out*8.2f,Mount+Out*8.6f,3.35f);
      Rod(1,Mount+Out*8.5f,Mount+Out*8.9f,2.8f);
      Box(Mount+Out*8.97f,Rim.GetRotation(),FVector(4.1f,.54f,1.05f));
    }
    // The spindle runs through the open bearing bore on every assembly.
    // Wider tire kits and the staggered rear rim use a hub-centric extension.
    const FVector Out=Steering.GetAxisY()*Side;
    const float Pad=WheelSeatCM[Front?0:1];
    const float Seat=Pad*Rims[I]->GetComponentScale().Y;
    Rod(0,Hub-Out*(Width*22.f),Hub+Out*Seat,JournalRadiusCM);
    if(ShaftBrake||Seat-Pad>.1f)
      Rod(0,Hub+Out*(ShaftBrake?0.f:Pad),Hub+Out*Seat,JournalRadiusCM+1.3f);
    if(!ShaftBrake){
      const FVector Port=CaliperPort[Front?0:1];
      const FVector HoseEnd=Hub+Steering.RotateVector(FVector(Port.X,-Side*Port.Y,Port.Z));
      const FVector HoseMid=FMath::Lerp(HoseEnd,Lower,.5f)-Out*6.f+Up*7.f;
      Rod(5,HoseEnd,HoseMid,.48f);Rod(5,HoseMid,Lower,.38f);
    }
    // Lower wishbone fork, separate rear links and ball-joint ends.
    if(!Beam){
      const FVector LowerBall=ArmB,Ahead=Pivot(false,true);
      Rod(0,Ahead,ForwardBall,VehicleIndex==4?2.4f:1.8f);
      if(FiveLink){
        // Separate inboard bushes and outer ball joints. A clevis carries
        // the lower end of the strut around the shaft and onto one arm.
        const FVector Across=(Ahead-ForwardBall).GetSafeNormal();
        const FVector ForkAxis=FVector::CrossProduct(Across,Up).GetSafeNormal();
        for(double Sign:{-1.,1.}){
          const FVector Eye=SpringFoot+Across*(Sign*3.65);
          const FVector Bend=FMath::Lerp(Eye,Lower,.48)+ForkAxis*(Sign*2.);
          Rod(0,Eye,Bend,1.7f);
          Rod(0,Bend,Lower,1.95f);
          Rod(1,Eye-Across*.95,Eye+Across*.95,1.56f);
        }
        Rod(5,SpringFoot-Across*4.4,SpringFoot+Across*4.4,3.1f);
        Rod(0,LowerBall,ForwardBall,2.75f);
        Rod(0,(LowerBall+ForwardBall)*.5,Joint,2.65f);
        const FVector ArmCentre=Joint+Up*16.-Out*5.;
        Rod(0,Joint,ArmCentre,2.65f);
        Rod(0,ArmCentre-AxisX*4.,ArmCentre+AxisX*4.,2.45f);
        Ball(2,ForwardBall,FVector(6.2));
        for(double Sign:{-1.,1.})Ball(2,ArmCentre+AxisX*(Sign*4.),FVector(5.4));
      }
      if(Wishbone){
        // The damper pin lies on a bridge spanning the moving fork. Use
        // the same fraction on each branch, including at full steering.
        const FVector A=FMath::Lerp(ArmA,LowerBall,.71),B=FMath::Lerp(Ahead,LowerBall,.71);
        const FVector Pin=(B-A).GetSafeNormal();
        Rod(0,A-Pin*2.5,B+Pin*2.5,3.7f);
        Rod(5,SpringFoot-Pin*3.,SpringFoot+Pin*3.,4.05f);
        for(const FVector& Tip:{A-Pin*3.,B+Pin*3.})Rod(1,Tip-Pin*.95,Tip+Pin*.95,1.56f);
        for(const FVector& Eye:{ArmA,Ahead}){
          const FVector BranchSpan=LowerBall-Eye;
          const auto Q=FRotationMatrix::MakeFromXZ(BranchSpan,Up).ToQuat();
          Box(Eye+BranchSpan*.48,Q,FVector(BranchSpan.Size()*.84,5.2,4.6));
          for(float S:{-1.f,1.f})
            Box(Eye+BranchSpan*.48+Q.GetAxisZ()*(S*2.12),Q,FVector(BranchSpan.Size()*.82,6.4,.91));
        }
      }
      Ball(2,LowerBall,FVector(7));
      if(Wishbone)Ball(2,Joint+Up*11.f,FVector(6));
      if(!Front&&!FiveLink){
        Rod(0,At(X-27.f,Side*StockTrack*31.f,-3.f),Joint+Steering.RotateVector(FVector(9,0,6)),1.65f);
        Rod(0,At(X+32.f,Side*StockTrack*30.f,-11.f),Joint+Steering.RotateVector(FVector(-9,0,-1)),1.7f);
      }
    }else if(!Monster&&!(Expedition&&Leaf)){
      Rod(0,At(X+(Front?-38.f:38.f),Side*ArmY,ModernG?AxleRestZ+10.f:0.f),LinkAxle+Up*8.f,1.9f);
      for(const FVector &P:{ArmA,ArmB})Ball(3,P,FVector(6,7,6));
    }
    // MacPherson struts have no upper wishbone. A real steering arm and
    // rack tie rod follows the upright angle and vertical wheel travel.
    if(!Monster&&(Front||FiveLink||FMath::Abs(WheelState[I].Angle)>.001f)){
      const FVector Rack=At(X-20.f,Side*StockTrack*22.f,Beam&&!ModernG?-7.f:AxleRestZ+9.f);
      const FVector SteeringArm=Joint+Steering.RotateVector(FVector(-12,-Side*1.5f,3));
      if(!Expedition){Rod(1,Rack,SteeringArm,1.10f);Ball(2,SteeringArm,FVector(4.2f));
        const FVector BootEnd=FMath::Lerp(Rack,SteeringArm,.34f);Boot(Rack,BootEnd,2.2f);}
      if(!FiveLink)Rod(0,Joint-Up*7.f,Joint+Up*10.f,2.3f);
      else Rod(0,Joint,SteeringArm,1.95f);
    }
    // Configured driven axles retain their hardware when a transfer case is
    // shifted into 2H. A factory FWD Civic has no decorative rear halfshafts.
    // CV boots follow the shaft direction through the actual wheel travel.
    if((!Solid||IndependentWheel(I))&&(Drive.FourDrive||(Front==Drive.FrontPrimary))){
      const FVector Inner=At(X,Side*(IndependentWheel(I)?36.f:18.f),AxleRestZ+3.f),Outer=Joint;
      Rod(0,Inner,Outer,VehicleIndex==4?2.4f:1.65f);
      const FVector A=FMath::Lerp(Inner,Outer,.18f),B=FMath::Lerp(Inner,Outer,.79f);
      Boot(Inner,A,4.1f);Boot(B,Outer,4.5f);Ball(2,Inner,FVector(7));
    }
    if(PortalCM>.1f){
      const FVector Case=Hub+Up*(PortalCM*.5f)+Steering.RotateVector(FVector(0,-Side*Width*28.f,0));
      Box(Case,Steering,FVector(14,10,PortalCM+11));
      for(float Z:{0.f,PortalCM}){
        const FVector C=Hub+Up*Z+Steering.RotateVector(FVector(0,-Side*Width*28.f,0));
        const FVector Axis=Steering.RotateVector(FVector(0,Side*7.f,0));
        Rod(0,C-Axis*.65f,C+Axis*.65f,6.8f);
        Rod(1,C+Axis*.74f,C+Axis*.85f,5.2f);
      }
      // Six fasteners on the outboard cover make the drop housing readable.
      for(int K=0;K<6;++K){const float A=K*PI/3.f;
        const FVector C=Case+Steering.RotateVector(FVector(FMath::Cos(A)*5.4f,Side*5.8f,FMath::Sin(A)*(PortalCM*.5f+3.f)));
        const FVector Axis=Steering.RotateVector(FVector(0,1.3f,0));Rod(1,C-Axis*.5f,C+Axis*.5f,.75f);}
    }
  }
  FVector TandemOutput=FVector::ZeroVector;
  for(int Axle=0;Axle<AxleCount();++Axle){
    const FString Type=Suspension->GetStringField(Axle?TEXT("rearType"):TEXT("frontType"));
    const bool Solid=Type.Contains(TEXT("solid"))||Type.Contains(TEXT("live axle"))||Type.Contains(TEXT("live rear axle"));
    const bool DeDion=Type.Contains(TEXT("de-dion"),ESearchCase::IgnoreCase)||Type.Contains(TEXT("de dion"),ESearchCase::IgnoreCase);
    const bool Leaf=Type.Contains(TEXT("leaf"));
    const bool IndependentPair=IndependentWheel(Axle*2)&&IndependentWheel(Axle*2+1);
    SuspensionParts[WheelCount()*4+Axle*2]->SetVisibility(!Tracks&&Solid);
    SuspensionParts[WheelCount()*4+1+Axle*2]->SetVisibility(!Tracks&&Solid&&!IndependentPair);
    const FVector A=AxleJoints[Axle*2],B=AxleJoints[Axle*2+1];
    if(Monster)Link(WheelCount()*4+Axle*2,
      TerraMonster::Seat(A,B,Axle==0,AxleTrackM(Axle)),
      TerraMonster::Seat(B,A,Axle==0,AxleTrackM(Axle)),9.f);
    else Link(WheelCount()*4+Axle*2,A,B,5.5f);
    const FVector Center=(A+B)*.5f;
    const FVector AxleDir=(B-A).GetSafeNormal(),Forward=FVector::CrossProduct(AxleDir,Up).GetSafeNormal();
    const FQuat AxleRotation=FRotationMatrix::MakeFromXY(Forward,AxleDir).ToQuat();
    SuspensionParts[WheelCount()*4+1+Axle*2]->SetWorldLocationAndRotation(Center,AxleRotation);
    SuspensionParts[WheelCount()*4+1+Axle*2]->SetWorldScale3D(Monster?FVector(.42,.48,.44):FVector(.27,.34,.31));
    if(Tracks)continue;
    const float X=AxleOffsetM(Axle)*100.f;
    const FVector DiffCenter=Solid?Center:At(X,0,AxleRestZ+3.f);
    if(ShaftBrake||((Drive.FourDrive||((Axle==0)==Drive.FrontPrimary))&&!IndependentPair)){
      if(!Solid)Ball(2,DiffCenter,FVector(VehicleIndex==4?37.f:28.f,30.f,23.f));
      const FVector Nose=DiffCenter+GetActorForwardVector()*(Axle?20.f:-20.f);
      Rod(0,DiffCenter,Nose,7.f);
      if(Axle==0?Drive.FrontLocker:Drive.RearLocker){
        const FVector Actuator=DiffCenter+Up*8.f+AxleDir*9.f;
        Rod(1,Actuator-AxleDir*2.f,Actuator+AxleDir*4.f,2.6f);
        Rod(5,Actuator+AxleDir*4.f,Actuator+Up*5.f+AxleDir*7.f,.65f);
      }
      // The leading rear drive unit can pass torque to the last axle.
      // Each shaft ends at the moving input flange, or the frame housing
      // for an independent axle, rather than a shared floating point.
      if(Axle==2)PropShaft(TandemOutput,Nose,3.4f);
      else if(ShaftDrive&&!(Transverse&&Axle==0))PropShaft(TransferOutput,Nose,Monster?4.4f:3.1f);
      if(ShaftBrake){
        // The pinion is driven by the carrier, not by the faster tire.
        // Use opposite conventions on the two inward-facing shafts.
        const FVector ToTransfer=(TransferOutput-Nose).GetSafeNormal();
        const FVector BrakeCenter=Nose+ToTransfer*14.f;
        const FQuat Carrier=FRotationMatrix::MakeFromYZ(ToTransfer,Up).ToQuat();
        const float Mean=.5f*(WheelState[Axle*2].Rotation+WheelState[Axle*2+1].Rotation);
        const float Phase=Mean*Number(TEXT("finalDrive"),12.f)*PortalReduction()*(Axle?1.f:-1.f);
        Instance(8,BrakeCenter,Carrier*FQuat(FVector::RightVector,Phase),FVector::OneVector);
        auto* Clamp=HubDetails[Axle*8+2].Get();
        Clamp->SetWorldLocationAndRotation(BrakeCenter,Carrier);
        const FVector Vertical=Carrier.GetAxisZ(),Along=Carrier.GetAxisX();
        for(float S:{-1.f,1.f}){
          const FVector Ear=BrakeCenter-ToTransfer*3.2f+Vertical*12.6f+Along*(S*5.4f);
          Rod(0,Nose+Vertical*5.f+Along*(S*4.f),Ear,1.35f);
        }
        const FVector Socket=BrakeCenter+Vertical*12.55f+Along*2.48f+ToTransfer*5.235f;
        const FVector Loop=BrakeCenter+Vertical*23.f+ToTransfer*7.f;
        Rod(5,Socket,Loop,.5f);
        Rod(5,Loop,Center+Vertical*21.f,.5f);
      }
      if(Monster)TerraMonster::Cover(Center,AxleRotation,Axle==0,Rod);
      else if(Solid){
        const FVector Cover=Center-Forward*12.f;
        for(int K=0;K<10;++K){const float Angle=K*PI/5.f;
          const FVector P=Cover+AxleDir*FMath::Cos(Angle)*12.f+Up*FMath::Sin(Angle)*11.f;
          Rod(1,P-Forward*.6f,P+Forward*.6f,.8f);}
        // Panhard rod across the live axle, and differential cover flange.
        if(!Leaf)Rod(0,At(X-11.f,-StockTrack*32.f,ModernG?AxleRestZ+7.f:4.f),B+Up*7.f,1.65f);
        Rod(0,Center-Forward*12.f,Center-Forward*14.f,12.5f);
      }
    }
    if(Axle==1&&AxleCount()==3){
      TandemOutput=(IndependentPair?Center+Up*6.f:DiffCenter)-GetActorForwardVector()*17.f;
      Rod(0,Center,TandemOutput,7.f);
    }
    if(DeDion){
      // A shallow dogleg beam ties the hubs while clearing the frame-mounted
      // paired motors. There is no mechanical differential in this tube.
      const FVector RearA=A-GetActorForwardVector()*12.f,RearB=B-GetActorForwardVector()*12.f;
      Rod(0,A,RearA,4.2f);Rod(0,RearA,RearB,4.2f);Rod(0,RearB,B,4.2f);
      Rod(0,At(X+52.f,-StockTrack*31.f,AxleRestZ+17.f),A+Up*5.f,2.2f);
      Rod(0,At(X+52.f,StockTrack*31.f,AxleRestZ+17.f),B+Up*5.f,2.2f);
      Rod(0,At(X-9.f,-StockTrack*32.f,AxleRestZ+7.f),B+Up*6.f,1.65f);
    }
    if(Axle==0&&!Monster){
      if(Expedition){
        const FVector SteeringBox=At(X-28.f,-StockTrack*30.f,AxleRestZ+25.f);
        const FVector Pitman=SteeringBox+GetActorForwardVector()*7.f-Up*10.f;
        const FVector DragEnd=B-GetActorForwardVector()*12.f+Up*3.f;
        Box(SteeringBox,GetActorQuat(),FVector(16,13,20));Rod(0,SteeringBox,Pitman,2.2f);
        Rod(1,Pitman,DragEnd,1.7f);Ball(2,DragEnd,FVector(5));
      }else{
        const float RackZ=Solid&&!ModernG?-7.f:AxleRestZ+9.f;
        Rod(0,At(X-20.f,-StockTrack*22.f,RackZ),At(X-20.f,StockTrack*22.f,RackZ),2.8f);
      }
      if(Solid)Rod(0,A+GetActorForwardVector()*-12.f+Up*3.f,B+GetActorForwardVector()*-12.f+Up*3.f,1.7f);
    }
    if(VehicleIndex==3){
      if(Axle==0){
        // Bowed transverse composite spring: ends follow the lower arms.
        for(int K=0;K<8;++K){const float T0=K/8.f,T1=(K+1)/8.f;
          const FVector P0=FMath::Lerp(A,B,T0)+Up*(2.f+13.f*FMath::Sin(T0*PI));
          const FVector P1=FMath::Lerp(A,B,T1)+Up*(2.f+13.f*FMath::Sin(T1*PI));
          const FVector D=P1-P0;Instance(4,(P0+P1)*.5f,FRotationMatrix::MakeFromY(D).ToQuat(),FVector(.08f,D.Size()/100.f,.016f));}
      }else for(int SideIndex=0;SideIndex<2;++SideIndex){
        const float Side=SideIndex?1.f:-1.f;const FVector Hub=AxleJoints[2+SideIndex];
        const FVector Middle=Hub+Transform.TransformVectorNoScale(FVector(0,-Side*7.f,6.f));
        const FVector EndA=At(X-61.f,Side*StockTrack*38.f,-1.f),EndB=At(X+61.f,Side*StockTrack*38.f,-1.f);
        for(int Layer=0;Layer<3;++Layer)for(int K=0;K<8;++K){
          auto LeafPoint=[&](float T){const FVector Chord=FMath::Lerp(EndA,EndB,T);
            return Chord+(Middle-(EndA+EndB)*.5f)*FMath::Sin(T*PI)-Up*(Layer*1.05f);};
          const float Trim=Layer*.10f,T0=FMath::Lerp(Trim,1-Trim,K/8.f),T1=FMath::Lerp(Trim,1-Trim,(K+1)/8.f);
          const FVector P0=LeafPoint(T0),P1=LeafPoint(T1),D=P1-P0;
          Instance(4,(P0+P1)*.5f,FRotationMatrix::MakeFromX(D).ToQuat(),FVector(D.Size()/100.f,.075f,.009f));}
        for(const FVector &P:{EndA,EndB}){Ball(3,P,FVector(6.5f));
          Rod(0,P-Up*3.f,P+Up*3.f,2.4f);}
        for(float DX:{-6.f,6.f}){
          const FVector P=Middle+GetActorForwardVector()*DX;
          Rod(1,P-Up*8.f,P+Up*6.f,.8f);Box(P-Up*8.f,GetActorQuat(),FVector(3,12,2));}
      }
    }
    if(Expedition&&Leaf)for(int SideIndex=0;SideIndex<2;++SideIndex){
      const float Side=SideIndex?1.f:-1.f,Span=Axle?68.f:58.f;
      const FVector Hub=AxleJoints[Axle*2+SideIndex];
      const FVector SpringLine=At(X,Side*StockTrack*31.f,0);
      const FVector Middle=SpringLine+Up*(FVector::DotProduct(Hub-SpringLine,Up)+6.f);
      const float HangerZ=AxleRestZ+16.f;
      const FVector EndA=At(X-Span,Side*StockTrack*31.f,HangerZ),EndB=At(X+Span,Side*StockTrack*31.f,HangerZ);
      for(int Layer=0;Layer<3;++Layer)for(int K=0;K<8;++K){
        auto LeafPoint=[&](float T){return FMath::Lerp(EndA,EndB,T)+(Middle-(EndA+EndB)*.5f)*FMath::Sin(T*PI)-Up*(Layer*.90f);};
        const float Trim=Layer*.10f,T0=FMath::Lerp(Trim,1-Trim,K/8.f),T1=FMath::Lerp(Trim,1-Trim,(K+1)/8.f);
        const FVector P0=LeafPoint(T0),P1=LeafPoint(T1),D=P1-P0;
        Instance(4,(P0+P1)*.5f,FRotationMatrix::MakeFromX(D).ToQuat(),FVector(D.Size()/100.f,.085f,.008f));
      }
      for(const FVector& P:{EndA,EndB}){Ball(3,P,FVector(7));Rod(0,P-Up*3.f,P+Up*6.f,2.5f);}
      for(float DX:{-6.f,6.f}){
        const FVector P=Middle+GetActorForwardVector()*DX;
        Rod(1,P-Up*7.f,P+Up*6.f,.9f);Box(P-Up*7.f,GetActorQuat(),FVector(3,13,2));
      }
    }
  }
  // Existing instances are updated in place; capacity changes only when a
  // vehicle/upgrade changes topology. World inputs convert into chassis-local
  // instances, so the final physics movement carries them with the attached
  // wheels in the same frame instead of leaving absolute instances one step behind.
  for(int G=0;G<RunningGearMeshes.Num()&&G<9;++G){
    auto *C=RunningGearMeshes[G].Get();const int Wanted=GearTransforms[G].Num();
    while(C->GetInstanceCount()>Wanted)C->RemoveInstance(C->GetInstanceCount()-1);
    while(C->GetInstanceCount()<Wanted)C->AddInstance(FTransform::Identity,true);
    if(Wanted)C->BatchUpdateInstancesTransforms(0,GearTransforms[G],true,true,true);
    C->SetVisibility(!Tracks&&Wanted>0);
  }
}
