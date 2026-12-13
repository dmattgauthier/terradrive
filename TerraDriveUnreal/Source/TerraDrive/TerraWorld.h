#pragma once
#include "CoreMinimal.h"
#include "Dom/JsonObject.h"
#include "TerraImprint.h"
#include "GameFramework/Actor.h"
#include "TerraWorld.generated.h"
class UProceduralMeshComponent;
class UInstancedStaticMeshComponent;
class UStaticMeshComponent;
class UCapsuleComponent;
class UMaterialInterface;
struct FTerraWakeState;
struct FTerraDisturbance {
  FVector Position=FVector::ZeroVector,Velocity=FVector::ZeroVector;
  float Strength=0,HalfWidth=0,WaveSpeed=0;
};
struct FTerraSample {
  float Height = 0, Water = 0, Mu = .7f, Rolling = .025f, Softness = .05f,
        MaxSink = .025f, Packing = 0, RutDepth = 0, Displacement = 0,Churn=0;
  uint8 Surface = 0;
  float PavementCoverage = 0, SnowCoverage = 0;
  float MudCoverage = 0, DustCoverage = 0;
  FVector Normal = FVector::UpVector;
};
struct FTerraSurfaceBlend { float Weight[7]={0,0,0,0,0,0,0}; };
struct FTerraSoilCollisionStats {
  int FullTriangles=0,LiveTriangles=0,SparseTiles=0;
  int RenderVertices=0,CollisionVertices=0,RenderSections=0,CoarseSections=0;
  double MaximumHeightErrorCM=0;
};
struct FTerraSupport {
  FVector Point = FVector::ZeroVector, Normal = FVector::UpVector;
  float Distance = 0;
  bool Hit = false, Constructed = false;
  uint8 Surface = 0;
};
struct FTerraRoute {
  FString Name, Hint;
  FVector Spawn;
  float Yaw = 0, GateWidth = 5;
  int Zone = 6;
  bool TerrainStart = false;
  TArray<FVector> Gates;
  TArray<int> GateDirections;
  TArray<float> GateHeadings;
  TArray<FString> GateNotes;
};
// No allocation on untouched ground. Only deformed tiles and their
// border copies need extra data, retained alongside the soil itself.
struct FTerraPrintMap {
  TArray<uint32> Packed;
  uint32 Read(int I) const {return Packed.IsEmpty()?0:Packed[I];}
  void Write(int I,int Size,uint32 Word){
    if(!Word&&Packed.IsEmpty())return;
    if(Packed.IsEmpty())Packed.SetNumZeroed(Size);
    Packed[I]=Word;
  }
};
struct FTerraTile {
  FTerraPrintMap Prints;
  UProceduralMeshComponent *Mesh = nullptr;
  TArray<FVector> Vertices, Normals;
  TArray<FVector2D> UV;
  TArray<FLinearColor> Colors;
  TArray<float> Delta, Packing, Churn,SinkLimit;
  FIntPoint Key;
  bool Dirty = true,CoarseReplaced=false;
};
struct FTerraRetiredSoilMesh {
  UProceduralMeshComponent* Mesh=nullptr;
  FIntPoint Key,Coarse;
  uint64 AfterTick=0;
};
struct FTerraSoilState {
  FTerraPrintMap Prints;
  // Churn is accumulated physical shear work as well as a shading input.
  // Preserve it in full precision along with height/packing offscreen.
  TArray<float> Delta,Packing,Churn;
  TArray<uint16> Heading;
};
struct FTerraTree {
  FVector Base, Direction = FVector::UpVector, Push = FVector::ForwardVector;
  float Radius = 25, Height = 1000, Damage = 0, Angle = 0, Omega = 0;
  bool Falling = false;
  UCapsuleComponent *Collider = nullptr;
  TArray<TPair<UInstancedStaticMeshComponent *, int32>> Parts;
  TArray<FTransform> Original;
};
struct FTerraTireMark {
  FVector A,B,StartEdge,EndEdge;
  float Phase=0,StartInk=0,EndInk=0,Smear=0;
  bool FeatherStart=true,FeatherEnd=true,Burn=false;
};
struct FTerraCrushable {
  UInstancedStaticMeshComponent *Mesh=nullptr;
  int32 Index=0;
  FTransform Original;
  float Flattened=0;
};
struct FTerraBodyMark {
  FVector Point=FVector::ZeroVector,Forward=FVector::ForwardVector;
  float Width=60,Length=100;
  uint8 Surface=0;
  uint32 Seed=0;
};
UCLASS()
class TERRADRIVE_API ATerraWorld : public AActor {
  GENERATED_BODY()
public:
  ATerraWorld();
  virtual void BeginPlay() override;
  virtual void Tick(float Dt) override;
  FTerraSample Sample(FVector P) const;
  // Centimetres above world datum, or zero outside the flooded triangles.
  float StandingLevel(double X,double Y) const;
  void EnterWater(int32 Index,const FTerraDisturbance& Hit);
  int32 VisibleWakes() const;
  int32 ActiveRipples() const;
  bool HasGardenGeology() const {return GardenGeologyLoaded;}
  FTerraSurfaceBlend SurfaceBlend(float X,float Y) const;
  bool HasSurfaceBlend() const { return N>1&&BlendWeights.Num()==N*N*7&&GroundBlendMaterial!=nullptr; }
  TSharedPtr<FJsonObject> TransitionData;
  FTerraSupport CastSupport(FVector Mount, FVector Up, float RadiusCM,
                            float MinCM, float MaxCM, const AActor *Ignore,
                            bool *RigidEncountered=nullptr) const;
  FTerraSupport CastTireSupport(FVector Mount,FVector Up,FVector Forward,
      float RadiusCM,float WidthCM,float MinCM,float MaxCM,const AActor *Ignore) const;
  FTerraSupport CastBedrockTread(const FVector& Mount,const FVector& Up,const FVector& Forward,
      float RadiusCM,float WidthCM,float MinCM,float MaxCM,const FVector& Near,const FVector& Normal,bool* NearBedrock=nullptr) const;
  FTerraSupport CastNaturalTread(const FVector& Mount,const FVector& Up,const FVector& Forward,
      float RadiusCM,float WidthCM,float MinCM,float MaxCM) const;
  void BuildTreadHeightPatch(const FVector& Hub,float* PatchData) const;
  bool TraceRaisedGround(FVector Point,FHitResult& Hit,int32& TraceCount) const;
  float Height(float X, float Y) const;
  float SnowDrift(float X,float Y) const;
  float DeepMudWeight(float X,float Y) const;
  void Deform(FVector P, FVector Forward, float Load, float Pressure,
              float Width, float Length, float Slip, float Speed, float Dt,bool BodyContact=false,
              TerraSim::TirePrint Print={});
  void BodyGroundContact(FVector Point,FVector Forward,float Load,float Width,float Length,float Speed,float Dt);
  int BodyMarkCount() const { return BodyMarks.Num(); }
  const TArray<FTerraBodyMark>& BodyGroundMarks() const { return BodyMarks; }
  bool HasRenderedBodyImpression(FVector Point,float RadiusCM=180) const;
  int BodyScrapeCount=0,BodyImpressionCount=0;
  UPROPERTY() TObjectPtr<UProceduralMeshComponent> BodyMarkMesh;
  void HitTree(UPrimitiveComponent *Component, FVector Impulse, FVector Point);
  void SetRain(bool Enabled);
  void ResetSoil();
  void ActivateSoil(FVector P,float RadiusCM=350);
  bool HasVisibleSoilCoverage(FVector P,float RadiusCM=350) const;
  void TireMark(int Wheel,FVector Point,FVector Forward,float Width,float Slip,
      float LongSpeed,float LateralSpeed,bool Grounded,bool Constructed,float Dt,
      float RelativeLoad=1.f,float Footprint=.18f);
  void BreakTireMarks();
  int TireMarkCount() const { return TireMarks.Num(); }
  int SkidMarkCount=0,SoftMarkCount=0;
  int CrushedPlantCount=0;
  UPROPERTY() TObjectPtr<UProceduralMeshComponent> TireMarkMesh;
  TSharedPtr<FJsonObject> Data;
  TArray<FTerraTree> Trees;
  TArray<FVector> Spawns;
  TArray<FString> ZoneNames;
  TArray<FTerraRoute> Routes;
  int ConstructedMeshCount = 0;
  bool HasBlendedGraniteApproach() const;
  int DetailInstanceCount = 0, SolidDetailCount = 0;
  int FabAssetCount = 0, FabInstanceCount = 0;
  double DepressedVolume = 0, DisplacedVolume = 0, CompactedVolume = 0;
  bool Rain = false, Ready = false;
  int32 DetailCount() const { return Detail.Num(); }
  FTerraSoilCollisionStats SoilCollisionStats() const;
  bool UsesSharedGroundSections() const { return GroundBlendMaterial&&MergeGroundSections; }
  int ProbePrint(FVector P,FVector2D& Phase,FVector2D& Casing)const;
  bool ProbeSoilCollision(int& Samples,float& MaximumErrorCM) const;
  int CoarseChunkCount() const { return Ground.Num(); }
  int LastSoilResetRebuiltChunks=0;
  int32 CachedSoilCount() const { return SoilCache.Num(); }
  int ActiveTileLimit=768;
  int32 FindAnchorTree(FVector P, float MaxDistance = 4500) const;
  FVector NearestCrushable(FVector P) const;
  float VegetationCoverage(FVector P) const;
  bool IsLooseGround(FVector P) const;

private:
  friend struct FTerraMeadow;
  TSharedPtr<struct FTerraMeadow> Meadow;
  void UpdateMeadow();
  float MeadowCover(FVector P) const;
  void PressMeadow(FVector P,FVector F,float HalfW,float HalfL,float Strength);
  void RecoverMeadow();

  TArray<float> Heights, Water;
  TArray<float> GardenHeights;
  bool GardenGeologyLoaded=false;
  TArray<uint8> Surfaces;
  TArray<uint8> BlendWeights;
  TArray<FVector2D> QuarryTrailPolyline;
  int32 N = 0;
  float Step = .5f, Origin = -400, VisualTimer = 0;
  bool DeepMudEnabled=false;
  bool MergeGroundSections=true;
  bool LegacySoilReset=false;
  FVector2D DeepMudCenter=FVector2D::ZeroVector,DeepMudRadii=FVector2D(1,1);
  float DeepMudMaximumSink=.60f;
  TMap<FIntPoint, FTerraTile> Detail;
  TMap<FIntPoint, FTerraSoilState> SoilCache;
  TMap<FIntPoint, UProceduralMeshComponent *> Ground;
  TArray<FTerraRetiredSoilMesh> RetiredSoilMeshes;
  uint64 SoilWorldTick=0;
  TSharedPtr<struct FTerraParkLight> ParkLight;
  void InstallSky();
  void UpdateSky(float Dt);
  UPROPERTY() TArray<TObjectPtr<UMaterialInterface>> Materials;
  UPROPERTY() TObjectPtr<UMaterialInterface> GroundBlendMaterial;
  UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> Scenery;
  UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> ConstructedMeshes;
  float BaseHeight(float X, float Y) const;
  FVector GroundNormal(const FVector& P) const;
  uint8 SurfaceAt(float X, float Y) const;
  float LooseDirt(float X,float Y) const;
  float SoilSinkLimit(float X,float Y,const FTerraSurfaceBlend &Blend,uint8 Surface) const;
  FTerraSupport GroundSupport(FVector Mount,FVector Up,float RadiusCM,float MinCM,float MaxCM) const;
  FTerraTile *EnsureTile(FIntPoint Key);
  void RebuildGround(FIntPoint Key);
  void UpdateTile(FTerraTile &Tile);
  void LoadScenery();
  TSharedPtr<FTerraWakeState> WakeState;
  void BindWater(UInstancedStaticMeshComponent* Surface);
  void UpdateWakes(float Dt);
  void ClearWakes();
  TArray<FTerraTireMark> TireMarks;
  FVector LastMark[6];
  int LastPatch[6]={};
  bool MarkConnected[6]={},MarksDirty=false;
  float MarkPhase[6]={};
  int NextMark=0,ThrottleMarkRefresh=0;
  void RebuildTireMarks();
  TArray<FTerraBodyMark> BodyMarks;
  bool BodyMarksDirty=false;
  TSet<int> DirtyBodyMarkChunks;
  uint32 BodyMarkSequence=0;
  int NextBodyMark=0;
  void RebuildBodyMarks();
  TArray<FTerraCrushable> Crushable;
  TMap<FIntPoint,TArray<int32>> PlantGrid;
  void RegisterCrushable(UInstancedStaticMeshComponent *Mesh,int32 Index);
  void CrushPlants(FVector Point,FVector Forward,float HalfWidth,float HalfLength,float Strength);
};
