#include "TerraVehicle.h"
#include "TerraUnits.h"
#include "Components/BoxComponent.h"

int ATerraVehicle::FactoryMotorCount() const {return int(Number(TEXT("electricMotors"),VehicleIndex==4?3:0));}
TerraSim::MotorLayout ATerraVehicle::ElectricLayout() const {return TerraSim::ResolveMotorLayout(UpgradeStage(TerraSim::EVSwap),FactoryMotorCount());}
bool ATerraVehicle::IsElectric() const {return ElectricLayout()!=TerraSim::MotorLayout::None;}
bool ATerraVehicle::IsFactoryElectric() const {return FactoryMotorCount()>0;}
bool ATerraVehicle::IsICEConversion() const {return IsFactoryElectric()&&UpgradeStage(TerraSim::EVSwap)>0;}
TerraSim::CombustionConfiguration ATerraVehicle::CombustionConfig() const {
  return TerraSim::MakeCombustionSwap(UpgradeStage(TerraSim::EVSwap),FactoryMotorCount(),
    Number(TEXT("batteryKWh"),VehicleIndex==4?170.f:116.f),Number(TEXT("electricHardwareMassKg"),0));
}
bool ATerraVehicle::IndependentWheel(int Index) const {return TerraSim::IndependentElectricWheel(ElectricLayout(),Index);}
bool ATerraVehicle::DrivenWheel(int Index) const {
  if(Index<0||Index>=WheelCount())return false;
  const auto Layout=ElectricLayout();
  if(TerraSim::ElectricAllWheelDrive(Layout))return true;
  return TerraSim::DrivenAxle(DriveCapabilities(),FourDrive,Index<2);
}
TerraSim::ElectricConfiguration ATerraVehicle::ElectricConfig() const {
  const int Stage=UpgradeStage(TerraSim::EVSwap),Factory=FactoryMotorCount();
  const float StockMass=Number(TEXT("mass"),2100),StockPower=Number(TEXT("powerHP"),285)*745.7f;
  if(Factory>0&&Stage>0)return {}; // Factory EV conversion stages are gasoline kits.
  auto C=Stage?TerraSim::MakeElectricSwap(Stage,StockPower,StockMass):
    TerraSim::FactoryElectricConfig(Factory,StockPower,Number(TEXT("wheelTorqueNm"),Number(TEXT("torqueNm"),350)*Number(TEXT("electricReduction"),9.f)*.95f),
      Number(TEXT("electricReduction"),9.f),Number(TEXT("motorMaxRPM"),16000));
  if(C.Layout==TerraSim::MotorLayout::None)return C;
  if(!Stage){C.BatteryKWh=Number(TEXT("batteryKWh"),VehicleIndex==4?170.f:116.f);C.BatteryMassKg=C.BatteryKWh/.185f;}
  C.FrontShare=Number(TEXT("frontTorqueFraction"),C.Layout==TerraSim::MotorLayout::Triple?1.f/3.f:.5f);
  if(Stage)C.FrontShare=C.Layout==TerraSim::MotorLayout::Single?.5f:.45f;
  C.PowerW*=Tuning.Power*Tuning.ElectricalPower;C.PeakWheelTorqueNm*=Tuning.Power*Tuning.ElectricalPower;
  C.RegenPowerW*=FMath::Sqrt(Tuning.Power*Tuning.ElectricalPower);
  // Govern vehicle speed separately from the physical motor speed on
  // each axle. A motor at its voltage limit need not saturate its peers.
  C.TopMph=Number(TEXT("topSpeedMPH"),VehicleIndex==4?106.f:130.f);
  if(!Stage)C.LowMph=Number(TEXT("lowLimitMPH"),0);
  if(!Stage&&Factory==3){
    C.Reduction=Number(TEXT("finalDriveFront"),C.Reduction);
    C.RearReduction=Number(TEXT("finalDriveRear"),C.Reduction);
    const float RearBase=Number(TEXT("normalBaseMPH"),0)*.44704f;
    C.NormalBaseOmega=RearBase*C.RearReduction/FMath::Max(.15f,Number(TEXT("tireRadius"),.42f));
  }
  return C;
}
float ATerraVehicle::PowerHP() const {return IsElectric()?ElectricConfig().PowerW/745.7f:(IsICEConversion()?CombustionConfig().PowerW:Power)/745.7f*Tuning.Power;}
FString ATerraVehicle::PowertrainDescription() const {
  const auto C=ElectricConfig();
  if(IsICEConversion())return FString::Printf(TEXT("Gasoline V8 / 8-speed / %.0f hp"),PowerHP());
  if(C.Layout==TerraSim::MotorLayout::None){
    FString Transmission;
    if(Spec.IsValid()&&Spec->TryGetStringField(TEXT("transmissionName"),Transmission))return Transmission;
    return TEXT("Factory combustion");
  }
  const int Motors=TerraSim::ElectricMotorCount(C.Layout);
  return FString::Printf(TEXT("%s %d motor EV / %.0f kWh / %.0f%% charge"),IsFactoryElectric()?TEXT("Factory"):TEXT("Converted"),Motors,C.BatteryKWh,BatterySOC*100);
}
bool ATerraVehicle::StockSixAir() const {
  return VehicleIndex==9&&!Tracks&&UpgradeStage(TerraSim::TireSize)==0&&
      UpgradeStage(TerraSim::Tires)==0&&Number(TEXT("factoryAirCircuits"),0)==3;
}
FString ATerraVehicle::PressureCircuit() const {
  static const TCHAR* const Labels[]={TEXT("ALL"),TEXT("FRONT"),TEXT("MIDDLE"),TEXT("REAR")};
  return Labels[FMath::Clamp(AxleAir.Selection+1,0,3)];
}
void ATerraVehicle::PressureStep(int Step,bool Select){
  if(StockSixAir()&&!Garage){
    if(Select){
      AxleAir.Select(Step);
      Notice=FString::Printf(TEXT("CTIS %s / %s and %s adjust this circuit"),
          *PressureCircuit(),*ControlLabel(TerraControls::Action::PressureDown),*ControlLabel(TerraControls::Action::PressureUp));
      return;
    }
    if(AxleAir.Change(2.f*Step,Pressure,PressureTarget,TireAirBounds())){
      // Individual target offsets are for this outing. Do not write a
      // different axle's setpoint to the player's single stored target.
      TireAirRequested=true;
      Notice=TireAirDescription();
      return;
    }
  }
  RequestTirePressure(PressureTarget+2.f*Step);
  if(StockSixAir())Notice=TireAirDescription();
}
float ATerraVehicle::WheelPressure(int Index) const {
  if(StockSixAir()){
    const float Actual=AxleAir.Split?AxleAir.Actual[FMath::Clamp(Index/2,0,2)]:Pressure;
    return FMath::Clamp(Actual,TerraSim::ThreeCircuitAir::Sand,65.f);
  }
  const float Front=Number(TEXT("stockPSIFront"),Number(TEXT("stockPSI"),35));
  const float Rear=Number(TEXT("stockPSIRear"),Front);
  return FMath::Clamp(Pressure*(Index>=2?Rear/FMath::Max(8.f,Front):1.f),8.f,TerraSim::PressureCeiling(Index>=2?Rear:Front));
}
TerraSim::TirePressureBounds ATerraVehicle::TireAirBounds() const {
  if(StockSixAir())return {TerraSim::ThreeCircuitAir::Sand,65.f,TerraSim::ThreeCircuitAir::Road};
  if(Number(TEXT("monsterTruck"),0)>0)return {15.f,30.f,Number(TEXT("stockPSIFront"),23.f)};
  const float StockMass=Number(TEXT("mass"),2100),Front=Number(TEXT("stockPSIFront"),Number(TEXT("stockPSI"),35));
  const float Rear=Number(TEXT("stockPSIRear"),Front),Scale=Rear/FMath::Max(8.f,Front);
  const auto F=TerraSim::PressureBounds(Front,Mass*9.81f*FrontWeight*.5f,StockMass*9.81f*FrontWeight*.5f);
  const auto R=TerraSim::PressureBounds(Rear,Mass*9.81f*AxleLoadFraction(1)*.5f,StockMass*9.81f*AxleLoadFraction(1)*.5f);
  const float Minimum=FMath::Max(F.MinimumPSI,R.MinimumPSI/Scale);
  const float Maximum=FMath::Min(F.MaximumPSI,R.MaximumPSI/Scale);
  return {Minimum,Maximum,FMath::Clamp(F.RoadPSI,Minimum,Maximum)};
}
TerraSim::PressureEffects ATerraVehicle::TirePressureHandling(bool Front) const {
  const float Share=AxleLoadFraction(Front?0:1)*.5f,Placard=Number(Front?TEXT("stockPSIFront"):TEXT("stockPSIRear"),Number(TEXT("stockPSI"),35));
  return TerraSim::EvaluateTirePressure(WheelPressure(Front?0:2),Placard,Mass*9.81f*Share,Number(TEXT("mass"),2100)*9.81f*Share,Speed,0,Tracks);
}
void ATerraVehicle::RequestTirePressure(float Target,bool Persist){
  if(!Spec.IsValid()||!FMath::IsFinite(Target))return;
  TireAirRequested=true;
  PressureTarget=TerraSim::ClampTirePressure(Target,TireAirBounds());PressureProfiles[VehicleIndex]=PressureTarget;
  if(StockSixAir()){
    AxleAir.Link(PressureTarget);
    if(Garage){AxleAir.Selection=-1;AxleAir.Split=false;}
  }
  if(Garage){
    Pressure=PressureTarget;
    RefreshGarageTirePose();
    UpdateVisualDetails();
  }
  if(!Garage&&TireAirHardwareStage()==0&&PressureTarget>Pressure)Notice=TEXT("Fit tire air control or return to the garage to inflate");
  if(Persist&&!AutoTest)SaveSetup();
}
void ATerraVehicle::UpdateTireAir(float Dt){
  if(!Spec.IsValid())return;
  if(StockSixAir()){
    if(!AxleAir.Split)AxleAir.Prime(Pressure,TireAirRequested?PressureTarget:Pressure);
    const float MPS=Chassis->GetPhysicsLinearVelocity().Size2D()*.01f;
    AxleAir.Advance(Dt,MPS,TireAirPowered(),TireAirBounds());
    Pressure=AxleAir.Actual[0];
    if(AxleAir.Split){
      bool Linked=true;
      for(int I=0;I<3;++I)Linked&=AxleAir.Goal[I]==PressureTarget&&FMath::Abs(AxleAir.Actual[I]-PressureTarget)<.001f;
      if(Linked)AxleAir.Split=false;
    }
    return;
  }
  if(!TireAirRequested)return;
  const auto Hardware=TerraSim::ResolveTireAirHardware(TireAirHardwareStage());
  const float ActualSpeed=Chassis->GetPhysicsLinearVelocity().Size2D()/100;
  Pressure=TerraSim::AdvanceTirePressure(Pressure,PressureTarget,Dt,Hardware,ActualSpeed,TireAirPowered(),TireAirBounds(),TerraSim::TireAirVolumeScale(Radius,Width));
}
FString ATerraVehicle::TireAirDescription() const {
  if(StockSixAir()){
    const float Target=AxleAir.Split&&AxleAir.Selection>=0?AxleAir.Goal[AxleAir.Selection]:PressureTarget;
    return FString::Printf(TEXT("%s %.1f PSI / tanks %.0f%% / %s + %s or %s selects axle"),*PressureCircuit(),
        Target,100.f*float(AxleAir.Storage)/(TerraSim::ThreeCircuitAir::TankL*TerraSim::ThreeCircuitAir::FullPSI),
        *ControlLabel(TerraControls::Action::Crawl),*ControlLabel(TerraControls::Action::PressureUp),
        *ControlLabel(TerraControls::Action::PressureDown));
  }
  const auto H=TerraSim::ResolveTireAirHardware(TireAirHardwareStage());
  if(FMath::Abs(PressureTarget-Pressure)<.04f)return FString::Printf(TEXT("%.0f PSI target / %s"),PressureTarget,H.Stage?TEXT("air ready"):TEXT("manual valves"));
  const bool Inflating=PressureTarget>Pressure;
  const bool Operating=TerraSim::TireAirCanOperate(H,Chassis->GetPhysicsLinearVelocity().Size2D()/100,TireAirPowered(),Inflating);
  return FString::Printf(TEXT("%.0f PSI target / %s%s"),PressureTarget,Operating?(Inflating?TEXT("inflating"):TEXT("deflating")):TEXT("air paused"),Operating?TEXT(""):!TireAirPowered()?TEXT(" - no power"):H.Stage?*FString::Printf(TEXT(" above %.0f mph"),TerraUnits::MPH(H.MaximumSpeedMPS)):TEXT(" - stop / garage"));
}
