#include "TerraWorld.h"
#include "TerraPavement.h"
#include "ProceduralMeshComponent.h"
#include "Materials/MaterialInterface.h"

void ATerraWorld::BreakTireMarks(){for(bool &Connected:MarkConnected)Connected=false;}

void ATerraWorld::TireMark(int Wheel,FVector P,FVector Forward,float Width,float Slip,
    float Speed,float Lateral,bool Grounded,bool Constructed,float Dt,float RelativeLoad,float Footprint){
  if(Wheel<0||Wheel>5)return;
  // Only substantial sliding contact on pavement deposits rubber. Loose
  // surfaces already record their own packing and displaced soil.
  if(!Grounded||Constructed||(FMath::Abs(Speed)<=1.2f&&FMath::Abs(Slip)<=1.2f&&FMath::Abs(Lateral)<=1.2f)){
    MarkConnected[Wheel]=false;return;
  }
  const float Ink=TerraSim::RubberTransfer(Slip,Speed,Lateral,RelativeLoad,Rain);
  if(Ink<=.012f){MarkConnected[Wheel]=false;return;}
  const auto S=Sample(P);
  if(S.Surface!=1){MarkConnected[Wheel]=false;return;}
  auto Begin=[&](){LastMark[Wheel]=P;LastPatch[Wheel]=INDEX_NONE;MarkConnected[Wheel]=true;};
  if(!MarkConnected[Wheel]){Begin();return;}
  const FVector Delta=P-LastMark[Wheel];
  const float Distance=Delta.Size2D();
  if(Distance>180||FMath::Abs(Delta.Z)>100){Begin();return;}
  // A spinning wheel should darken one spot, not burn through the entire
  // history buffer with hundreds of coplanar transparent patches.
  const bool Spin=FMath::Abs(Slip)>1.2f&&Distance<3;
  if(Distance<6&&!Spin)return;
  FTerraTireMark* Previous=TireMarks.IsValidIndex(LastPatch[Wheel])?&TireMarks[LastPatch[Wheel]]:nullptr;
  if(Previous&&Spin&&Previous->Burn){
    const float Old=Previous->EndInk;
    Previous->StartInk=Previous->EndInk=FMath::Max(Old,FMath::Lerp(Old,Ink,FMath::Min(1.f,Dt*6)));
    MarksDirty|=Previous->EndInk!=Old;
    return;
  }
  const FVector Travel=Spin?Forward.GetSafeNormal():Delta.GetSafeNormal();
  const FVector Side=FVector::CrossProduct(S.Normal,Travel).GetSafeNormal();
  if(Side.IsNearlyZero()){Begin();return;}
  const float Alignment=FVector::DotProduct(Travel,Forward);
  const float Span=100*TerraSim::RubberSpanM(Width,Footprint,Alignment);
  FTerraTireMark Mark;
  Mark.A=LastMark[Wheel];Mark.B=P;
  Mark.StartEdge=Mark.EndEdge=Side*(Span*.5f);
  Mark.StartInk=Mark.EndInk=Ink;
  Mark.Smear=FMath::Clamp(1.f-Alignment*Alignment,0.f,1.f);
  Mark.Phase=MarkPhase[Wheel];
  Mark.Burn=Spin;
  if(Spin){
    const float Half=FMath::Clamp(Footprint*50.f,5.f,55.f);
    Mark.A=P-Travel*Half;Mark.B=P+Travel*Half;
    Mark.StartInk=Mark.EndInk=Ink*.5f;
  }else if(Previous&&!Previous->Burn&&FVector::DotProduct(Side,Previous->EndEdge.GetSafeNormal())>.8){
    // Share exactly the same edge and colour at each step on a curve.
    Mark.StartEdge=Previous->EndEdge;
    Mark.StartInk=Previous->EndInk;
    Previous->FeatherEnd=Mark.FeatherStart=false;
  }
  MarkPhase[Wheel]=FMath::Fmod(Mark.Phase+float(FVector::Dist(Mark.A,Mark.B))*.01f,128.f);
  if(TireMarks.Num()<4096)LastPatch[Wheel]=TireMarks.Add(Mark);
  else{
    for(int& Prior:LastPatch)if(Prior==NextMark)Prior=INDEX_NONE;
    LastPatch[Wheel]=NextMark;TireMarks[NextMark]=Mark;NextMark=(NextMark+1)%4096;
  }
  ++SkidMarkCount;
  LastMark[Wheel]=P;MarksDirty=true;
}

void ATerraWorld::RebuildTireMarks(){
  if(!TireMarkMesh){
    TireMarkMesh=NewObject<UProceduralMeshComponent>(this);
    TireMarkMesh->SetupAttachment(RootComponent);
    TireMarkMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    TireMarkMesh->SetCastShadow(false);TireMarkMesh->RegisterComponent();
    TireMarkMesh->SetWorldTransform(FTransform::Identity);
    TireMarkMesh->SetMaterial(1,LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Materials/TireSkid")));
  }
  TArray<FVector> P,Normals;TArray<int32> Index;TArray<FVector2D> UV;TArray<FLinearColor> Color;
  for(const auto& M:TireMarks){
    const float Length=FVector::Dist(M.A,M.B)*.01f;
    int Base=INDEX_NONE;
    auto Section=[&](float T,float Taper){
      const int Row=P.Num();
      const FVector Axis=FMath::Lerp(M.StartEdge,M.EndEdge,T);
      const float Density=FMath::Lerp(M.StartInk,M.EndInk,T);
      for(int Sign:{-1,1}){
        FVector V=FMath::Lerp(M.A,M.B,T)+Axis*double(Sign);
        const auto S=Sample(V);
        V.Z=S.Height+.32f;
        P.Add(V);Normals.Add(S.Normal);
        UV.Emplace(Sign>0?1.f:0.f,M.Phase+Length*T);
        Color.Emplace(Density,S.Surface==1?Taper:0.f,M.Smear,1.f);
      }
      if(Base>=0)Index.Append({Base,Row,Base+1,Base+1,Row,Row+1});
      Base=Row;
    };
    Section(0,M.FeatherStart?0:1);
    const float Inset=FMath::Min(.5f,.085f/FMath::Max(.001f,Length));
    if(M.FeatherStart)Section(Inset,1);
    if(M.FeatherEnd&&(!M.FeatherStart||Inset<.5f))Section(1-Inset,1);
    Section(1,M.FeatherEnd?0:1);
  }
  TireMarkMesh->CreateMeshSection_LinearColor(1,P,Index,Normals,UV,Color,{},false);
  MarksDirty=false;
}
