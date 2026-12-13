#include "TerraWorld.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"

// Keep a local window of bunches. Each root belongs to a fixed cell in
// world coordinates. Leaving a tile recycles its draw slots, while only the
// sparse set of pressed roots has to survive a round trip across the park.
struct FTerraMeadow {
  static constexpr float Pitch=55.f;
  static constexpr int Span=10;
  static constexpr int Range=7;
  static constexpr float Tile=Pitch*Span;
  static constexpr int Habits=3;
  struct FRoot {
    FTransform Upright;
    int Kind=0,Slot=INDEX_NONE;
  };
  struct FPress {
    FVector Axis;
    float Load=0;
  };

  TWeakObjectPtr<UInstancedStaticMeshComponent> Mesh[Habits];
  TArray<int> Spare[Habits];
  bool Dirty[Habits]={};
  FIntPoint Anchor{MAX_int32,MAX_int32};
  TMap<FIntPoint,TArray<FIntPoint>> Tiles;
  TMap<FIntPoint,FRoot> Roots;
  TMap<FIntPoint,FPress> Pressed;

  static FIntPoint Cell(FVector P,float Width=Pitch){
    return {FMath::FloorToInt32(P.X/Width),FMath::FloorToInt32(P.Y/Width)};
  }

  bool Install(ATerraWorld& Park){
    const TCHAR* Names[]={TEXT("meadow_fine"),TEXT("meadow_bunch"),TEXT("meadow_margin")};
    for(int Kind=0;Kind<Habits;++Kind){
      const FString Path=FString(TEXT("/Game/Meshes/"))+Names[Kind];
      UStaticMesh* Blade=LoadObject<UStaticMesh>(nullptr,*Path);
      if(!Blade){UE_LOG(LogTemp,Error,TEXT("Missing pasture mesh %s"),*Path);return false;}
      auto* Batch=NewObject<UInstancedStaticMeshComponent>(&Park);
      Batch->SetupAttachment(Park.GetRootComponent());
      Batch->SetMobility(EComponentMobility::Movable);
      Batch->SetStaticMesh(Blade);
      Batch->SetCollisionEnabled(ECollisionEnabled::NoCollision);
      Batch->SetGenerateOverlapEvents(false);
      Batch->SetCanEverAffectNavigation(false);
      Batch->SetCastShadow(false);
      Batch->SetCullDistances(3500,3600);
      Batch->ComponentTags.Add(TEXT("TerraMeadow"));
      Batch->RegisterComponent();
      Mesh[Kind]=Batch;
    }
    return true;
  }

  void Fit(ATerraWorld& Park,FIntPoint Key,FRoot& Plant){
    FTransform Pose=Plant.Upright;
    FVector P=Pose.GetLocation();
    P.Z=Park.Height(P.X,P.Y);
    Pose.SetLocation(P);
    if(const auto* Scar=Pressed.Find(Key)){
      FVector Size=Pose.GetScale3D();
      Size.Z*=1-.56f*Scar->Load;
      Pose.SetScale3D(Size);
      Pose.SetRotation(FQuat(Scar->Axis,1.24f*Scar->Load)*Pose.GetRotation());
    }
    const int Kind=Plant.Kind;
    auto* Batch=Mesh[Kind].Get();
    if(Plant.Slot==INDEX_NONE&&!Spare[Kind].IsEmpty())Plant.Slot=Spare[Kind].Pop(EAllowShrinking::No);
    if(Plant.Slot==INDEX_NONE)Plant.Slot=Batch->AddInstance(Pose,true);
    else Batch->UpdateInstanceTransform(Plant.Slot,Pose,true,false,true);
    Dirty[Kind]=true;
  }

  bool Sprout(const ATerraWorld& Park,FIntPoint Key,FRoot& Out)const{
    FRandomStream Dice(int32(uint32(Key.X)*73856093u ^ uint32(Key.Y)*19349663u ^ 0x238be019u));
    Dice.GetUnsignedInt();
    const float X=(Key.X+.5f+Dice.FRandRange(-.43f,.43f))*Pitch;
    const float Y=(Key.Y+.5f+Dice.FRandRange(-.43f,.43f))*Pitch;
    const float Low=Park.Origin*100+40,High=(Park.Origin+(Park.N-1)*Park.Step)*100-40;
    if(X<Low||X>High||Y<Low||Y>High)return false;
    // Granite is a constructed overlay on top of the base field.
    if(X>9600&&X<25400&&Y>-30400&&Y<-17100)return false;
    const uint8 Surface=Park.SurfaceAt(X,Y);
    if((Surface!=0&&Surface!=3)||Park.DeepMudWeight(X,Y)>.02f)return false;
    const auto Mix=Park.SurfaceBlend(X,Y);
    const float Cover=Mix.Weight[0]+Mix.Weight[3];
    if(Cover<.66f||Mix.Weight[1]>.035f||Mix.Weight[6]>.16f)return false;
    const int I=FMath::RoundToInt((X/100-Park.Origin)/Park.Step);
    const int J=FMath::RoundToInt((Y/100-Park.Origin)/Park.Step);
    if(Park.Water[I*Park.N+J]>.04f)return false;
    const bool Damp=Mix.Weight[3]>.46f;
    // Break the meadow into patches, with taller dry clusters along ridges
    // and gaps on exposed earth. A root keeps its identity as ruts develop.
    const float Across=FMath::Sin(X*.0027f+FMath::Sin(Y*.0022f)*1.3f);
    const float Along=FMath::Sin(Y*.0049f-X*.0017f);
    const float Patch=.5f+.33f*Across+.17f*Along;
    const float Open=Damp?.09f:Park.LooseDirt(X,Y);
    const float Density=Cover*(.19f+.80f*FMath::SmoothStep(.06f,.91f,Patch))*(1-.92f*Open);
    if(Dice.FRand()>Density)return false;
    const FVector Normal=FVector(Park.BaseHeight(X-20,Y)-Park.BaseHeight(X+20,Y),
        Park.BaseHeight(X,Y-20)-Park.BaseHeight(X,Y+20),40).GetSafeNormal();
    if(Normal.Z<.78f)return false;
    const FVector Up=(FVector::UpVector+Normal).GetSafeNormal();
    const FQuat Rotation=FQuat(Up,Dice.FRand()*UE_TWO_PI)*FQuat::FindBetweenNormals(FVector::UpVector,Up);
    const float Radius=Dice.FRandRange(.88f,1.49f);
    const float Height=Dice.FRandRange(.62f,1.21f)*(.71f+.38f*Patch)*(1-.49f*Open);
    Out.Kind=Damp?2:(Dice.FRand()<.18f+.23f*Patch?1:0);
    Out.Upright=FTransform(Rotation,FVector(X,Y,Park.BaseHeight(X,Y)),FVector(Radius,Radius,Height));
    return true;
  }

  void Stream(ATerraWorld& Park,FVector Eye){
    const FIntPoint Here=Cell(Eye,Tile);
    if(Here==Anchor)return;
    Anchor=Here;
    int ParkedCount[Habits];
    for(int K=0;K<Habits;++K)ParkedCount[K]=Spare[K].Num();
    for(auto It=Tiles.CreateIterator();It;++It){
      const auto D=It.Key()-Here;
      if(FMath::Abs(D.X)<=Range&&FMath::Abs(D.Y)<=Range)continue;
      for(FIntPoint Key:It.Value()){
        const auto& Plant=Roots.FindChecked(Key);
        const int Kind=Plant.Kind;
        Spare[Kind].Add(Plant.Slot);
        Roots.Remove(Key);
      }
      It.RemoveCurrent();
    }
    for(int X=Here.X-Range;X<=Here.X+Range;++X)for(int Y=Here.Y-Range;Y<=Here.Y+Range;++Y){
      const FIntPoint Patch(X,Y);
      if(Tiles.Contains(Patch))continue;
      auto& Entries=Tiles.Add(Patch);
      for(int I=0;I<Span;++I)for(int J=0;J<Span;++J){
        const FIntPoint Key(X*Span+I,Y*Span+J);
        FRoot Plant;
        if(!Sprout(Park,Key,Plant))continue;
        Fit(Park,Key,Plant);
        Entries.Add(Key);
        Roots.Add(Key,Plant);
      }
    }
    // An empty slot may come back into the frustum long before a new
    // plant uses it. Park newly unused slots below the map.
    for(int K=0;K<Habits;++K)if(Spare[K].Num()>ParkedCount[K]){
      const FTransform Parked(FQuat::Identity,FVector(0,0,-12000.),FVector(.001));
      for(int I=ParkedCount[K];I<Spare[K].Num();++I)Mesh[K]->UpdateInstanceTransform(Spare[K][I],Parked,true,false,true);
      Dirty[K]=true;
    }
  }

  void Flush(){
    for(int K=0;K<Habits;++K)if(Dirty[K]){
      Mesh[K]->MarkRenderStateDirty();Dirty[K]=false;
    }
  }

  // Cars can move independently of a spectator camera. Sample the
  // identical point process when a contact falls outside all live tiles.
  const FRoot* FindPlant(const ATerraWorld& Park,FIntPoint Key,FRoot& Remote)const{
    if(const FRoot* Live=Roots.Find(Key))return Live;
    const FIntPoint Patch(FMath::FloorToInt(float(Key.X)/Span),FMath::FloorToInt(float(Key.Y)/Span));
    if(Tiles.Contains(Patch))return nullptr;
    return Sprout(Park,Key,Remote)?&Remote:nullptr;
  }

  float Cover(const ATerraWorld& Park,FVector P)const{
    const FIntPoint Near=Cell(P);
    float Max=0;
    for(int X=Near.X-1;X<=Near.X+1;++X)for(int Y=Near.Y-1;Y<=Near.Y+1;++Y){
      FRoot Remote;
      const FRoot* Plant=FindPlant(Park,{X,Y},Remote);
      if(!Plant)continue;
      const FVector D=P-Plant->Upright.GetLocation();
      if(FMath::Abs(D.Z)>75)continue;
      const float Radius=Plant->Upright.GetScale3D().X*18.f;
      const float Weight=1.f-FMath::SmoothStep(.39f*Radius,Radius,float(D.Size2D()));
      Max=FMath::Max(Max,Weight);
    }
    return Max;
  }

  void Roll(ATerraWorld& Park,FVector P,FVector F,float HalfW,float HalfL,float Strength){
    const FVector Axis=FVector(-F.Y,F.X,0).GetSafeNormal();
    if(Axis.IsNearlyZero()||Strength<=0)return;
    const FIntPoint Near=Cell(P);
    const int Reach=FMath::CeilToInt((HalfL+HalfW+30)/Pitch)+1;
    for(int X=Near.X-Reach;X<=Near.X+Reach;++X)for(int Y=Near.Y-Reach;Y<=Near.Y+Reach;++Y){
      const FIntPoint Key(X,Y);
      FRoot Remote;
      const FRoot* Plant=FindPlant(Park,Key,Remote);
      if(!Plant)continue;
      const FVector D=Plant->Upright.GetLocation()-P;
      if(FMath::Abs(D.Z)>75)continue;
      const float Radius=Plant->Upright.GetScale3D().X*15.f;
      const float Side=FMath::Abs(FVector::DotProduct(Axis,D));
      const float Along=FMath::Abs(FVector::DotProduct(F,D));
      const float Overlap=1-FMath::SmoothStep(0.f,Radius,FMath::Max(Along-HalfL,Side-HalfW));
      if(Overlap<.06f)continue;
      auto& Scar=Pressed.FindOrAdd(Key);
      if(Strength*Overlap>Scar.Load){
        if(Scar.Load==0)++Park.CrushedPlantCount;
        Scar.Load=Strength*Overlap;
        Scar.Axis=Axis;
      }
      // Even a light pass can change the height of an existing rut.
      if(Plant!=&Remote)Fit(Park,Key,Roots.FindChecked(Key));
    }
  }

  void Recover(ATerraWorld& Park){
    auto Tracks=MoveTemp(Pressed);
    for(const auto& Entry:Tracks)if(auto* Plant=Roots.Find(Entry.Key))Fit(Park,Entry.Key,*Plant);
    Flush();
  }
};

void ATerraWorld::UpdateMeadow(){
  if(!FApp::CanEverRender()||IsRunningCommandlet())return;
  APlayerController* Player=GetWorld()->GetFirstPlayerController();
  if(!Player)return;
  if(!Meadow){
    Meadow=MakeShared<FTerraMeadow>();
    if(!Meadow->Install(*this))return;
  }
  if(!Meadow->Mesh[FTerraMeadow::Habits-1].IsValid())return;
  FVector Eye;
  FRotator View;
  Player->GetPlayerViewPoint(Eye,View);
  Meadow->Stream(*this,Eye);
  Meadow->Flush();
}

float ATerraWorld::MeadowCover(FVector P)const{
  return Meadow?Meadow->Cover(*this,P):0.f;
}

void ATerraWorld::PressMeadow(FVector P,FVector F,float HalfW,float HalfL,float Strength){
  if(Meadow)Meadow->Roll(*this,P,F,HalfW,HalfL,Strength);
}

void ATerraWorld::RecoverMeadow(){
  if(Meadow)Meadow->Recover(*this);
}
