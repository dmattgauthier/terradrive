#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Pawn.h"
#include "TerraWorld.h"
#include "TerraUpgrades.h"
#include "TerraElectric.h"
#include "TerraEnergy.h"
#include "TerraDriving.h"
#include "TerraRollCoupling.h"
#include "TerraAxleAir.h"
#include "TerraPressure.h"
#include "TerraTireFilm.h"
#include "TerraDamage.h"
#include "TerraControls.h"
#include "TerraCourse.h"
#include "TerraDriveFeedback.h"
#include "TerraWindscreen.h"
#include "TerraRearSteer.h"
#include "TerraVehicle.generated.h"
class UBoxComponent;
class UAudioComponent;
class UTerraDriveSoundWave;
class UStaticMeshComponent;
class USpringArmComponent;
class UCameraComponent;
class UInstancedStaticMeshComponent;
class STerraGarage;
class STerraPauseMenu;
class URectLightComponent;
class USpotLightComponent;
class UMaterialInstanceDynamic;
class UPhysicalMaterial;
class UProceduralMeshComponent;
class UTexture2D;
struct FTerraBodyWeather;
struct FTerraMirrorSet;
struct FTerraDamageVisualCache;
struct FTerraRolledBodySupport {
  FVector BodyLocalPoint=FVector::ZeroVector,SurfaceLocalPoint=FVector::ZeroVector,SurfaceLocalNormal=FVector::UpVector;
  TWeakObjectPtr<UPrimitiveComponent> Surface;
  float Time=0;
};
struct FTerraBodyGroundContact {
  FVector Point=FVector::ZeroVector,Normal=FVector::UpVector,Tangent=FVector::ForwardVector;
  float ImpulseNS=0,Speed=0,Alignment=0;
};
struct FTerraWheel {
  TerraSim::TireFilm Film;
  float Omega = 0, Rotation = 0, Load = 0, Slip = 0, Distance = .4f,
        Pressure = 35, TireDeflection = 0;
  FVector Contact, Center, MountLocal;
  FTerraSample Ground;
  FVector ForceForward, ForceSide, PointVelocity;
  float LongSpeed = 0, LateralSpeed = 0, Angle = 0, Grip = 0,
        Footprint = .14f, RutDepth = 0, FrictionLimit = 0, SideGrip = 0, CorneringResponse = 1;
  bool ContactValid = false, Constructed = false;
  FVector LastSoil=FVector::ZeroVector,LastSoilForward=FVector::ForwardVector;
  float LastSoilRotation=0;
  float SoilLoad=0,SoilSlip=0,LastSoilLoad=0,LastSoilSlip=0;
  float RoadSlipTangent=0;
  bool SoilConnected=false;
};
struct FTerraParcel {
  FVector P, V;
  float Age = 0, Life = 2, Radius = 2;
  FVector Aspect=FVector(1,1,.65f),Spin=FVector::ZeroVector;
  float Drag=.45f;
  uint8 Bounces=0;
  uint8 Kind = 0, Surface = 0;
};
UCLASS()
class TERRADRIVE_API ATerraVehicle : public APawn {
  GENERATED_BODY()
public:
  ATerraVehicle();
  virtual void BeginPlay() override;
  virtual void Tick(float Dt) override;
  virtual void EndPlay(const EEndPlayReason::Type EndPlayReason) override;
  void SelectVehicle(int Index, bool StoreCurrentProfile = true);
  void TeleportZone(int Index);
  void TeleportRoute(int Index);
  FString RouteHint(const FString& Hint)const;
  FTerraCourseRun Course;
  FTerraDriveCue DriveCue;
  bool DriveFeedbackPlaying()const;
  int64 DriveFeedbackRenderedSamples()const;
  uint64 DriveFeedbackRumblePulse()const{return DriveRumbleHandle;}
  double CourseBest(int Index)const;
  void LoadCourseRecords();
  uint64 RouteNoticeId() const { return RouteNoticeSerial; }
  void ToggleLocker(bool Front);
  UFUNCTION()
  void OnBodyHit(UPrimitiveComponent *Hit, UPrimitiveComponent *Other,
                 FVector Impulse, const FHitResult &Result);
  // Actual OnComponentHit includes the other actor argument.
  UFUNCTION()
  void BodyHit(UPrimitiveComponent *Hit, AActor *OtherActor,
               UPrimitiveComponent *Other, FVector Impulse,
               const FHitResult &Result);
  UPROPERTY(VisibleAnywhere) TObjectPtr<UBoxComponent> Chassis;
  UPROPERTY(VisibleAnywhere) TObjectPtr<UBoxComponent> RoofCollision;
  UPROPERTY(VisibleAnywhere) TObjectPtr<UBoxComponent> FrontCollision;
  UPROPERTY(VisibleAnywhere) TObjectPtr<UBoxComponent> RearCollision;
  UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> CoachworkCollision;
  int CoachworkHullCount=0;
  bool CoachworkCollisionReady=false;
  FString CoachworkCollisionSource;
  UPROPERTY() TObjectPtr<UPhysicalMaterial> UndertrayMaterial;
  UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Body;
  UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Handwheel;
  UPROPERTY(Transient) TObjectPtr<UMaterialInstanceDynamic> Instruments;
  UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> DamageBody;
  UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> DamageScars;
  bool DamageEnabled=true;
  TerraSim::DamageState StructuralDamage;
  int DamageEventCount=0,DeformedVertexCount=0;
  float MaximumDentCM=0;
  UPROPERTY(Transient) TObjectPtr<UProceduralMeshComponent> DentedLayer;
  UPROPERTY(Transient) TObjectPtr<UMaterialInstanceDynamic> BodyLayer;
  UPROPERTY(Transient) TObjectPtr<UTexture2D> BodyDepositMap;
  void ClearCoachworkWeather();
  FTerraWindscreen Windscreen,TailGlass;
  bool HasTailBlade=false;
  UPROPERTY() TObjectPtr<UInstancedStaticMeshComponent> WinchLine;
  bool ConnectWinch(int32 TreeIndex);
  void ReleaseWinch();
  FVector WinchExit() const;
  FVector WinchTarget() const {return Anchor;}
  float PaidOut() const {return WinchLength;}
  // Peak channel coverage on the indicated side, for the native contact test.
  FLinearColor PanelFilm(bool Right,bool Total=false) const;
  void RepairDamage();
  void SetDamageEnabled(bool Enabled,bool Persist=true);
  FString DamageDescription() const;
  float DamageDriveFactor() const;
  float DamageBrakeFactor() const;
  float DamageSteeringOffset() const;
  void RegisterDamageImpact(FVector Impulse,const FHitResult& Hit,bool Ground);
  void UpdateDamageVisuals();
  UPROPERTY(VisibleAnywhere) TObjectPtr<USpringArmComponent> CameraArm;
  UPROPERTY(VisibleAnywhere) TObjectPtr<UCameraComponent> Camera;
  UPROPERTY() TObjectPtr<ATerraWorld> Terrain;
  UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Wheels;
  UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Rims;
  UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> HubDetails;
  UPROPERTY() TArray<TObjectPtr<URectLightComponent>> GarageLights;
  UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> SprayMeshes;
  UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> SuspensionParts;
  // Bounded instancing groups for articulated links, CV joints and portal hardware.
  UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> RunningGearMeshes;
  UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> UnderbodyMeshes;
  UPROPERTY() TObjectPtr<UStaticMeshComponent> Protection;
  UPROPERTY() TObjectPtr<UStaticMeshComponent> TrailEquipment;
  static constexpr int MaxWheels=6;
  static constexpr int VehicleCount=12;
  static constexpr float SteeringLockDegrees=34.f;
  static constexpr float MonsterRearSteerRatio=-.65f;
  FTerraWheel WheelState[MaxWheels];
  // Diagnostic budget for the rolled tire contact solver; zero in normal driving.
  int RolledTireCandidates=0,RolledTireTraces=0,RolledTireContacts=0;
  float RolledTireImpulseNS=0;
  int WheelCount()const;
  int AxleCount()const{return WheelCount()/2;}
  TerraSim::FrontStabilizer FrontBar;
  float FrontBarRate=0,RearBarRate=0,LastStabilizerN[MaxWheels/2]={};
  void ToggleFrontBar();
  float AxleOffsetM(int Axle)const;
  float SteeringSpanM()const;
  float RearSteering(float FrontAngle,float SpeedMps)const;
  TerraSim::RearRack RearRack;
  bool HasRearModes()const;
  void UpdateRearRack(float Dt,float RackSpeed);
  FString RearRackLabel()const;
  float AxleLoadFraction(int Axle)const;
  // Electric conversions remove the shafts that carry the truck's brakes.
  bool PinionBrakes()const{return VehicleIndex==10&&!IsElectric();}
  bool AxleLocked(int Axle)const{return Axle==0?FrontLocked:RearLocked;}
  bool TandemLockActive()const;
  float WheelShaftCouplingNm(int Wheel)const;
  float LastTandemCouplingNm=0;
  bool RecoverInPlace();
  static constexpr const TCHAR* RecoveryBlockedNotice=TEXT("No safe recovery nearby. Use Restart route in the pause menu.");
  double RecoveryBlockedAt=0;
  float TireKitSteeringDegrees=SteeringLockDegrees;
  float LoadedBumpM[2]={.11f,.11f},LoadedReboundM[2]={.13f,.13f};
  float TrackWidthsM[2]={1.63f,1.63f};
  float AxleTrackM(int Axle)const{return TrackWidthsM[Axle?1:0];}
  FString VehicleName, SurfaceName, Notice;
  float Mass = 2100, Speed = 0, RPM = 700, Steer = 0, Throttle = 0, Brake = 0,
        Pressure = 35, Damage = 0, WinchTension = 0;
  bool Tracks = false, FourDrive = true, LowRange = false,
       WinchAttached = false, Reeling = false, Garage = false;
  bool FrontLocked = false, RearLocked = false, Overturned = false,
       DescentAssist = false;
  bool CenterLocked=false;
  bool HasCenterLocker() const;
  bool HasFactoryCenterLocker() const;
  int SavedVehicleSelection() const {return LastVehicle;}
  void RestoreValidationSelection(int Index){if(AutoTest&&Index>=0&&Index<VehicleCount)LastVehicle=Index;}
  bool CenterLockActive() const;
  bool CenterLockUpgradeAvailable() const;
  bool HasRigidTransfer() const;
  void ToggleCenterLocker();
  float LastCenterCouplingNm=0;
  int ContactCount = 0, RouteIndex = -1, GateIndex = 0;
  int TerrainBodyHits=0,ObjectBodyHits=0;
  float TerrainImpactMPS=0,ObjectImpactMPS=0;
  float BodyGroundSlidingFriction=.10f,BodyGroundStaticFriction=.12f;
  int BodyGroundContactCount=0;
  float RouteTime = 0, LastTireForceN = 0;
  struct FFordReadback {
    float UpliftN=0,WheelUpliftN=0,BodyUpliftN=0,DragW=0,ImmersionM=0;
    float TorqueLoss=0;
    float SpinNm[MaxWheels]={};
    int WetWheels=0;
  };
  FFordReadback Ford;
  FString RouteStatus;
  int SprayEmitted = 0, SprayExpired = 0;
  int SprayKindEmitted[6]={};
  uint32 SpraySequence=0;
  void AdvanceSprayForValidation(float Dt){if(AutoTest)UpdateSpray(Dt);}
  float SprayTravelCM = 0;
  int SprayCount() const { return Parcels.Num(); }
  TArray<FVector2f> TorqueSamples;
  float BeltRatio=0;
  TerraSim::EngineFilling Filling;
  TerraSim::LaunchClutch DryClutch;
  TerraSim::ShiftSchedule Shift;
  void ResetDriveMemory() { BeltRatio=0;Filling={};DryClutch={};Shift={}; }
  int VehicleIndex = 0, Zone = 0, Gear = 0, Direction = 1, EngineUpgrade = 0,
      LiftUpgrade = 0;
  bool AutoTest = false, Initialized = false;
  float TestThrottle = 0, TestSteer = 0, TestBrake = 0;
  bool TestDriverInput=false, TestForward=false, TestReverse=false, TestStop=false;
  bool TestRearMode=false;
  float TestRearToggle=0;
  bool TestMarkCamera=false;
  void SetTracks(bool Enabled);
  void SetGarage(bool Open);
  bool PauseMenuOpen=false;
  void SetPauseMenu(bool Open);
  bool HandleMenuKey(FKey Key);
  TSharedPtr<STerraPauseMenu> GetPauseMenuWidget()const{return PauseMenuWidget;}
  FKey ControlKey(TerraControls::Action Action)const{return Controls.Key(Action);}
  FString ControlLabel(TerraControls::Action Action)const{return TerraControls::KeyLabel(ControlKey(Action));}
  bool ControlDown(TerraControls::Action Action)const;
  bool ControlPressed(TerraControls::Action Action)const;
  bool RebindControl(TerraControls::Action Action,FKey Key,FString& Error,bool Persist=true);
  bool ResetControls(bool Persist=true);
  bool LoadControls(const FString& Path);
  bool SaveControls(const FString& Path)const;
  FString ControlsPath()const;
  void SetUpgrade(int Part, int Stage, bool Persist = true);
  void ResetUpgrades(bool Persist = true);
  void ApplyUpgrades();
  bool LoadGarage(const FString &Path);
  bool SaveGarage(const FString &Path) const;
  FString GaragePath() const;
  FString UpgradeEffect(int Part) const;
  FString UpgradeName(int Part) const;
  FString UpgradeDescription(int Part) const;
  FString UpgradeStageName(int Part,int Stage) const;
  TerraSim::DriveCapabilities DriveCapabilities() const;
  bool HasFourDrive() const {return DriveCapabilities().FourDrive;}
  bool HasLowRange() const {return DriveCapabilities().LowRatio>1.05f;}
  bool HasLocker(bool Front) const {const auto C=DriveCapabilities();return Front?C.FrontLocker:C.RearLocker;}
  float EffectiveLowRatio() const {return LowRange?DriveCapabilities().LowRatio:1.f;}
  float PortalLift() const {return Number(TEXT("factoryPortalLiftM"),0)+Tuning.PortalLift;}
  float PortalReduction() const {return Tuning.PortalReduction;}
  bool DrivenWheel(int Index) const;
  int FactoryMotorCount() const;
  bool IsFactoryElectric() const;
  bool IsICEConversion() const;
  TerraSim::CombustionConfiguration CombustionConfig() const;
  TerraSim::MotorLayout ElectricLayout() const;
  TerraSim::ElectricConfiguration ElectricConfig() const;
  bool IsElectric() const;
  bool IndependentWheel(int Index) const;
  float SpecValue(const TCHAR* Key,float Default=0)const{return Number(Key,Default);}
  bool TireAirRequested=false;
  float PressureTarget=35,BatterySOC=.75f,LastRegenPowerW=0;
  bool EnergyUsageEnabled=true;
  float FuelFraction=.75f,LastFuelGPH=0,LastElectricDrawW=0;
  float FuelProfiles[VehicleCount]={.75f,.75f,.75f,.75f,.75f,.75f,.75f,.75f,.75f,.75f,.75f,.75f};
  bool HasPropulsionEnergy()const{return TerraSim::PropulsionEnergyAvailable(EnergyUsageEnabled,IsElectric()?BatterySOC:FuelFraction);}
  float FuelCapacityGallons()const;
  FString EnergyDescription()const;
  bool CanServiceEnergy()const;
  bool ServiceEnergy(bool Persist=true);
  void SetEnergyUsageEnabled(bool Enabled,bool Persist=true);
  void AdvanceEnergyForValidation(float Dt){if(AutoTest)UpdateEnergy(Dt);}
  float LastWheelDriveNm[MaxWheels]={},LastWheelRegenNm[MaxWheels]={};
  void RequestTirePressure(float Target,bool Persist=true);
  void AdvanceTireAirForValidation(float Dt){if(AutoTest)UpdateTireAir(Dt);}
  bool TireAirPowered()const{return Damage<.99f&&(!IsElectric()||HasPropulsionEnergy());}
  int TireAirHardwareStage()const{return FMath::Max(UpgradeStage(TerraSim::TireAir),int(Number(TEXT("factoryTireAirStage"),0)));}
  float WheelPressure(int Index) const;
  TerraSim::ThreeCircuitAir AxleAir;
  bool StockSixAir() const;
  FString PressureCircuit() const;
  void PressureStep(int Step,bool Select);
  TerraSim::TirePressureBounds TireAirBounds() const;
  TerraSim::PressureEffects TirePressureHandling(bool Front=true) const;
  FString PowertrainDescription() const;
  FString TireAirDescription() const;
  float PressureProfiles[VehicleCount]={};
  float BatteryProfiles[VehicleCount]={.75f,.75f,.75f,.75f,.75f,.75f,.75f,.75f,.75f,.75f,.75f,.75f};
  FString DriveDescription() const;
  int UpgradeMaxStage(int Part) const;
  int RequiredTireSuspensionStage(int Stage) const;
  FString UpgradeUnavailableReason(int Part,int Stage) const;
  int UpgradeStage(int Part) const { return Builds[VehicleIndex].Stage[Part]; }
  bool HasElectrical() const { return VehicleIndex != 2||IsElectric(); }
  float PowerHP() const;
  float SuspensionTravel() const { return BumpTravel(true)+ReboundTravel(0); }
  float TireDiameter() const { return Radius*200/2.54f; }
  float GripMultiplier() const { return Tuning.Grip; }
  float WheelInertia(int Axle=0) const {
    const float Front=Number(TEXT("wheelInertia"),3.f);
    const float Stock=Axle==0?Front:Number(TEXT("rearWheelInertia"),Front);
    return Stock*Tuning.WheelInertia*FMath::Pow(Tuning.TireRadius,2.6f)+Tuning.RotatingMass;
  }
  float ImpactDamage(float Impulse) const;
  void OrbitGarageCamera(float YawDelta,float PitchDelta);
  void ZoomGarageCamera(float Steps);
  void SetGarageView(int View);
  void SetNearCamera(bool Near){NearCamera=Near;DriverView=false;}
  void CycleCamera();
  void SetDriverLook(float Yaw,float Pitch){
    LookYaw=FMath::Clamp(Yaw,-78.f,78.f);
    LookPitch=FMath::Clamp(Pitch,-40.f,54.f);
  }
  bool UsingCockpit() const {return DriverView&&!Garage&&CockpitReady;}
  TSharedPtr<STerraGarage> GetGarageWidget() const { return GarageWidget; }
  void UpdateWheelVisuals();
  void UpdateTrackShoes();
  UPROPERTY(Transient) TArray<TObjectPtr<UInstancedStaticMeshComponent>> TrackShoes;
  TArray<FTransform> ShoePoses;
  FVector GarageViewState() const { return FVector(GarageYaw,GaragePitch,GarageDistance); }
  float ExpectedRideHeight() const { return CG+Tuning.Lift+Radius-Number(TEXT("tireRadius"),.42f); }
  float BumpTravel(bool Front) const { return LoadedBumpM[Front?0:1]; }
  float ReboundTravel(int Axle) const { return LoadedReboundM[Axle?1:0]; }
  void ResetContactTelemetry() { RackRadians=MotorLoad=0;TerrainBodyHits=ObjectBodyHits=0;TerrainImpactMPS=ObjectImpactMPS=0;NextBodyDiagnosticTime=0;BodyGroundContactCount=0;PendingBodyGroundContacts.Reset();RolledBodySupports.Reset(); }
  TerraSim::UpgradeSetup Builds[VehicleCount];
  UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> BrakeLamps;
  UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> ReverseLamps;
  float BrakeLampLevel=0,ReverseLampLevel=0;
  UPROPERTY(Transient) TArray<TObjectPtr<UMaterialInstanceDynamic>> DippedLamps;
  UPROPERTY(Transient) TArray<TObjectPtr<USpotLightComponent>> DippedBeams;
  float DippedLevel=0,TailLevel=0,BeamIntensity=0;
  float BeamTransmission[2]{1,1};
  void ConfigureDipped();
  void SetDipped(int Index,float Gain);
  void UpdateLamps();
  void ConfigureLamps();
  TerraSim::UpgradeTuning Tuning;

private:
  void CoupleStabilizers(float Dt,float LoadSum,const FVector* NormalArms,
    const FVector& Inertia,float ResponseMass,const float* Minimum);
  TerraControls::Bindings Controls;
  TSharedPtr<STerraPauseMenu> PauseMenuWidget;
  TMap<FString,double> CourseRecords;
  UPROPERTY(Transient) TObjectPtr<UAudioComponent> DriveAudio;
  UPROPERTY(Transient) TObjectPtr<UTerraDriveSoundWave> DriveWave;
  uint64 DriveRumbleHandle=0;
  float PendingFeedbackImpact=0,LastFeedbackLoad=0,FeedbackInterval=0;
  void UpdateDriveFeedback(float Dt);
  void StopDriveFeedback();
  FString CourseRecordKey(int Index)const;
  bool SaveCourseRecords()const;
  void CompleteCourse(const FTerraRoute& Route);
  bool RequireControlRelease=false,RecoveryBrakeHold=false;
  TSharedPtr<FTerraDamageVisualCache> DamageVisualCache;
  TSharedPtr<FTerraBodyWeather> BodyWeather;
  FTerraBodyWeather& WeatherState();
  void CoatFromWheel(int I,const FTerraParcel& P,float Fan,float Release);
  void CoatAtImpact(const FTerraParcel& P,const FVector& Point,const FVector& Normal);
  void RefreshWeatherPanels();
  void BindWeatherPanels();
  void UpdateWindscreen(float Dt);
  void UpdateCoachworkWeather(float Dt);
  bool PrepareDamageMesh();
  bool TireCarcassEnabled=true;
  float TireSectionWidth(int Wheel) const;
  float CabinWater=0;
  void SimulateFording(float Dt);
  float WaterAtIntake() const;
  void SetTireCarcassVisual(int Wheel,const FVector& Normal,float PlaneDistanceCM,float DeflectionM,bool ConformToTerrain=false);
  void RefreshGarageTirePose();
  struct FPanelImpact {
    FVector Point,Normal;
    TerraSim::DamageResponse Shape;
  };
  TArray<FPanelImpact> PanelImpacts;
  int ApplyPanelImpact(const FPanelImpact& Impact,bool UploadBody=true);
  void RebuildDamageVisuals();
  void ConfigureCoachworkCollision();
  float NextBodyDiagnosticTime=0;
  TArray<FTerraBodyGroundContact> PendingBodyGroundContacts;
  void UpdateBodyGroundGrip();
  void UpdateRolledTireContacts(float Dt);
  void CacheRolledBodyContact(UPrimitiveComponent* Other,const FHitResult& Hit);
  TArray<FTerraRolledBodySupport> RolledBodySupports;
  void RolledTireProfile(int Wheel,TArray<FVector2D>& Profile) const;
  void QueueBodyGroundContact(FVector Impulse,const FHitResult& Hit);
  void ProcessBodyGroundContacts(float Dt);
  TSharedPtr<FJsonObject> Spec;
  TArray<FTerraParcel> Parcels;
  void CreateWinchLine();
  void ApplyWinchPull(float Dt);
  void PresentWinch();
  int32 WinchTree=INDEX_NONE;
  FVector Anchor=FVector::ZeroVector,WinchExitLocal=FVector::ZeroVector;
  TArray<FTransform> WinchSegments;
  FVector PreviousRoutePosition;
  uint64 RouteNoticeSerial=0;
  FVector RouteSpawnPosition(const FTerraRoute& Route) const;
  // The driver's eye and handwheel refer to the same body frame as
  // the baked interior, including the per-model axle and deck offsets.
  enum class EInstrumentUnit : uint8 { RoadSpeed, EngineRPM, MotorPower };
  TSharedPtr<FTerraMirrorSet> Mirrors;
  void ResetMirrors();
  void ReadMirrors(const FJsonObject& Config);
  void UpdateMirrors();
  void UpdateInclinometer();
  void ReadCockpit();
  void UpdateCockpit();
  FVector DriverEye=FVector::ZeroVector;
  EInstrumentUnit DialType[2]={};
  float DialScale[2]={};
  float HandwheelTilt=0,HandwheelTurns=0,RackRadians=0,MotorLoad=0;
  float LookPitch=0,LookYaw=0,DriverPitch=0,DriverFOV=90;
  bool DriverView=false,CockpitReady=false,MetricSpeed=false;
  double TripMeters=0;
  bool NearCamera = false;
  bool ReverseReleaseRequired=false;
  float GarageYaw=145,GaragePitch=-12,GarageDistance=1050;
  bool GarageTireFitUnavailable=false;
  TSharedPtr<STerraGarage> GarageWidget;
  int LastVehicle = 0;
  float TireVisualScale = 1, WidthVisualScale = 1, TireBeadM = .216f;
  float WinchLength = 0, ReverseHold = 0, SpawnCooldown = 1, CameraYaw = 0,
        CameraPitch = -16, SoilTimer = 0, SprayBudget[MaxWheels] = {};
  float Radius = .42f, Width = .285f, Wheelbase = 3, Track = 1.63f, CG = .76f,
        FrontWeight = .53f, Spring = 32000, Damping = 3900, Rest = .41f,
        Power = 210000, FullServiceBrakeNm = 0;
  float Number(const TCHAR *Name, float Default = 0) const;
  void Input(float Dt);
  void Simulate(float Dt);
  void UpdateSpray(float Dt);
  void CreateVisualDetails();
  void FitBrakeMeshes(bool ShaftBrake);
  int BrakeVisualKey=INDEX_NONE;
  FVector CaliperPort[2]={};
  float WheelSeatCM[2]={},JournalRadiusCM=0;
  bool StaggeredRims=false;
  void ResizeWheelComponents();
  void RegisterActorTickFunctions(bool bRegister) override;
  void PresentWheels();
  struct FWheelPresentationTick final : FTickFunction {
    ATerraVehicle* Vehicle=nullptr;
    void ExecuteTick(float DeltaTime,ELevelTick TickType,ENamedThreads::Type CurrentThread,
        const FGraphEventRef& Completion) override;
    FString DiagnosticMessage() override;
  } WheelPresentationTick;
  bool WheelPresentationPending=false;
  void UpdateVisualDetails();
  void UpdateUnderbodyDetails(const FString& BodyStyle,TerraSim::MotorLayout Layout,bool TransferCase);
  uint32 UnderbodyVisualConfig=MAX_uint32;
  void SaveSetup();
  void UpdateTireAir(float Dt);
  void UpdateEnergy(float Dt);
  float EnergySaveTimer=0;
  double BatteryEnergyRemainder=0,FuelEnergyRemainder=0;
  void UpdateRoute(float Dt);
};
