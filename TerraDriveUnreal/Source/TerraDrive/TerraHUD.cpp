#include "TerraGameMode.h"
#include "TerraVehicle.h"
#include "TerraControls.h"
#include "TerraUnits.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/World.h"

void ATerraHUD::DrawHUD() {
  Super::DrawHUD();
  VisibleStatusIds.Reset();VisibleNotice.Reset();LastStatusBottom=LastStatusTop=0;
  auto* V=Cast<ATerraVehicle>(GetOwningPawn());
  if(!bShowHUD||!V||!Canvas||V->Garage||V->PauseMenuOpen)return;
  using A=TerraControls::Action;
  const FLinearColor White(.94f,.97f,.96f),Muted(.61f,.70f,.72f),Mint(.48f,.94f,.72f),Amber(1.f,.76f,.30f);
  const bool Seated=V->UsingCockpit();
  const float S=FMath::Min(1.35f,Canvas->SizeX/1280.f),H=(Seated?49:82)*S,Gap=(Seated?1:6)*S;
  struct Card {FString Id,Title,Value,Key;int Icon;bool On;float Width;};
  TArray<Card> Cards;
  auto Add=[&](FString Id,FString Title,FString Value,FString Key,int Icon,bool On,float Width){Cards.Add({Id,Title,Value,Key,Icon,On,Width*S});};
  Add(TEXT("speed"),TEXT("SPEED"),FString::Printf(TEXT("%.0f mph"),TerraUnits::MPH(FMath::Abs(V->Speed))),V->ControlLabel(A::Forward)+TEXT(" / ")+V->ControlLabel(A::Reverse),0,false,126);
  const FString RatioLabel=V->Direction<0?FString(TEXT("R")):
    V->IsElectric()?FString(TEXT("D")):V->BeltRatio>0?FString(TEXT("CVT")):FString::Printf(TEXT("D%d"),V->Gear+1);
  Add(TEXT("rpm"),V->IsElectric()?TEXT("MOTOR RPM"):TEXT("ENGINE RPM"),FString::Printf(TEXT("%.0f"),V->RPM),RatioLabel,1,false,110);
  const bool Front=V->DrivenWheel(0),Rear=V->DrivenWheel(2);
  const auto Drive=V->DriveCapabilities();
  const FString Mode=Front&&Rear?(V->AxleCount()==3?TEXT("6WD"):(V->CenterLockActive()||V->HasRigidTransfer()||(!Drive.Permanent&&!Drive.CenterLocker))?TEXT("4WD"):TEXT("AWD")):Front?TEXT("FWD"):TEXT("RWD");
  Add(TEXT("drive"),TEXT("DRIVE"),Mode,V->HasFourDrive()?(V->DriveCapabilities().Permanent?TEXT("FIXED"):V->ControlLabel(A::FourDrive)):TEXT("STOCK"),2,Front&&Rear,96);
  if(V->HasLowRange())Add(TEXT("range"),TEXT("RANGE"),V->LowRange?TEXT("LOW"):TEXT("HIGH"),V->ControlLabel(A::LowRange),3,V->LowRange,86);
  if(V->HasLocker(true))Add(TEXT("frontLock"),V->IndependentWheel(0)?TEXT("FRONT V-LOCK"):TEXT("FRONT DIFF"),V->FrontLocked?TEXT("LOCKED"):TEXT("OPEN"),V->ControlLabel(A::FrontLock),4,V->FrontLocked,98);
  if(V->HasCenterLocker()||V->HasRigidTransfer())Add(TEXT("centerLock"),TEXT("CENTER"),(V->CenterLockActive()||V->HasRigidTransfer())?TEXT("LOCKED"):TEXT("OPEN"),V->HasRigidTransfer()?(Drive.Permanent?TEXT("FIXED"):V->ControlLabel(A::FourDrive)+TEXT(" AUTO")):V->ControlLabel(A::CenterLock),5,V->CenterLockActive()||V->HasRigidTransfer(),98);
  if(V->HasLocker(false))Add(TEXT("rearLock"),V->IndependentWheel(2)?TEXT("REAR V-LOCK"):TEXT("REAR DIFF"),V->RearLocked?TEXT("LOCKED"):TEXT("OPEN"),V->ControlLabel(A::RearLock),6,V->RearLocked,98);
  if(V->AxleCount()==3){
    Add(TEXT("rear2Lock"),TEXT("REAR 2 DIFF"),V->RearLocked?TEXT("LOCKED"):TEXT("OPEN"),V->ControlLabel(A::RearLock),15,V->RearLocked,98);
    Add(TEXT("tandemLock"),TEXT("TANDEM"),V->TandemLockActive()?TEXT("LOCKED"):TEXT("OPEN"),V->IsElectric()?TEXT("GEARED"):V->ControlLabel(A::CenterLock),13,V->TandemLockActive(),98);
  }
  if(V->StockSixAir()){
    Add(TEXT("pressure"),FString(TEXT("CTIS "))+V->PressureCircuit(),
        FString::Printf(TEXT("%.0f/%.0f/%.0f PSI"),V->WheelPressure(0),V->WheelPressure(2),V->WheelPressure(4)),
        V->ControlLabel(A::PressureDown)+TEXT(" / ")+V->ControlLabel(A::PressureUp),7,V->TireAirRequested,137);
  }else Add(TEXT("pressure"),TEXT("TIRE PRESSURE"),FString::Printf(TEXT("%.0f / %.0f PSI"),V->WheelPressure(0),V->WheelPressure(2)),V->ControlLabel(A::PressureDown)+TEXT(" / ")+V->ControlLabel(A::PressureUp),7,V->TireAirRequested,137);
  const float Energy=V->IsElectric()?V->BatterySOC:V->FuelFraction;
  Add(V->IsElectric()?TEXT("battery"):TEXT("fuel"),V->IsElectric()?TEXT("BATTERY"):TEXT("FUEL"),
      V->EnergyUsageEnabled?FString::Printf(TEXT("%.0f%%"),Energy*100):TEXT("UNLIMITED"),
      V->ControlLabel(A::Garage)+TEXT(" SERVICE"),V->IsElectric()?8:11,V->EnergyUsageEnabled&&Energy<.15f,98);
  Add(TEXT("garage"),TEXT("GARAGE"),TEXT("BUILD"),V->ControlLabel(A::Garage),9,false,81);
  Add(TEXT("menu"),TEXT("MENU"),TEXT("PAUSE"),TEXT("Esc"),10,false,81);
  // From the driver's seat leave the lower spoke and hub unobscured.
  // Keep every active control, key and live value at the two lower edges.
  auto Left=[](int Icon){return Icon<=3||Icon==7||Icon==8||Icon==11;};
  float LeftW=0,RightW=0;
  if(Seated)for(auto& Item:Cards){
    const int Icon=Item.Icon;
    Item.Width=S*(Icon==7?106.f:Icon==8||Icon==11?90.f:Icon==9||Icon==10?62.f:72.f);
    (Left(Icon)?LeftW:RightW)+=Item.Width+Gap;
  }
  float Total=Gap*(Cards.Num()-1);for(const auto& C:Cards)Total+=C.Width;
  const float Fit=Seated?FMath::Min(1.f,(Canvas->SizeX*.39f-12*S)/FMath::Max(LeftW,RightW)):
       FMath::Min(1.f,(Canvas->SizeX-24*S)/Total);
  // At 720p every fitted card stays inside the viewport; higher resolutions
  // scale text and line art together rather than stretching bitmap icons.
  const float Q=S*Fit,Y=Canvas->SizeY-12*S-H*Fit;LastStatusTop=Y;VehicleSafeBottom=Y-85*S;float X=(Canvas->SizeX-Total*Fit)*.5f;
  auto Text=[&](const FString& T,FLinearColor Color,float PX,float PY,float Size,float Width,bool Backing=false){
    float TW=0,TH=0;Canvas->StrLen(GEngine->GetSmallFont(),T,TW,TH);
    const float Scale=FMath::Min(Size*Q,Width/FMath::Max(1.f,TW));
    if(Backing)DrawRect(FLinearColor(.018f,.032f,.038f,.84f),PX-4*Q,PY-2*Q,TW*Scale+8*Q,TH*Scale+4*Q);
    DrawText(T,Color,PX,PY,GEngine->GetSmallFont(),Scale);
  };
  float NearEdge=12*S,FarEdge=Canvas->SizeX-12*S-(RightW-Gap)*Fit;
  for(const auto& C:Cards){
    VisibleStatusIds.Add(C.Id);const float CW=C.Width*Fit,CH=H*Fit;
    const auto Accent=C.On?Amber:Mint;
    if(Seated){
      float& Edge=Left(C.Icon)?NearEdge:FarEdge;
      DrawRect(FLinearColor(.009f,.018f,.022f,.78f),Edge,Y,CW,CH);
      DrawRect(Accent,Edge,Y,CW,1.5f*Q);
      Text(C.Title,Muted,Edge+6*Q,Y+4*Q,.71f,CW-12*Q);
      Text(C.Value,C.On?Amber:White,Edge+6*Q,Y+16*Q,1.04f,CW-12*Q);
      Text(C.Key,Mint,Edge+6*Q,Y+34*Q,.75f,CW-12*Q);
      Edge+=CW+Gap*Fit;
      continue;
    }
    DrawRect(FLinearColor(0,0,0,.20f),X+2*Q,Y+3*Q,CW,CH);
    DrawRect(FLinearColor(.018f,.032f,.038f,.89f),X,Y,CW,CH);
    DrawRect(C.On?Amber:FLinearColor(.20f,.35f,.35f),X,Y,CW,2*Q);
    const float IX=X+19*Q,IY=Y+31*Q;
    auto Line=[&](float AX,float AY,float BX,float BY,FLinearColor Col){DrawLine(IX+AX*Q,IY+AY*Q,IX+BX*Q,IY+BY*Q,Col,1.5f*Q);};
    auto Box=[&](float BX,float BY,float BW,float BH,FLinearColor Col){DrawRect(Col,IX+BX*Q,IY+BY*Q,BW*Q,BH*Q);};
    if(C.Icon==0||C.Icon==1){
      for(int I=0;I<16;++I){const float A0=PI+I*PI/16,A1=PI+(I+1)*PI/16;Line(FMath::Cos(A0)*11,FMath::Sin(A0)*11,FMath::Cos(A1)*11,FMath::Sin(A1)*11,Accent);}
      const float F=C.Icon==0?FMath::Clamp(TerraUnits::MPH(FMath::Abs(V->Speed))/100.f,0.f,1.f):FMath::Clamp(V->RPM/8000.f,0.f,1.f);
      Line(0,0,FMath::Cos(PI+F*PI)*9,FMath::Sin(PI+F*PI)*9,White);Box(-1,-1,2,2,White);
    }else if((C.Icon>=2&&C.Icon<=6)||C.Icon==13||C.Icon==15){
      const bool Tandem=V->AxleCount()==3;
      Line(-9,-9,9,-9,Muted);Line(-9,9,9,9,Muted);Line(0,-9,0,9,Muted);if(Tandem)Line(-9,0,9,0,Muted);
      for(int Z=0;Z<V->AxleCount();++Z)for(int Side=-1;Side<=1;Side+=2)Box(Side*10-2,-13+Z*(Tandem?9:18),4,8,(Z?Rear:Front)?Accent:Muted*.45f);
      if(C.Icon>=4){const float LY=C.Icon==4?-9:C.Icon==15?9:C.Icon==13?5:C.Icon==6?(Tandem?0:9):Tandem?-5:0;
        Box(-4,LY-3,8,6,Accent);Line(-3,LY-3,-3,LY-6,Accent);Line(-3,LY-6,3,LY-6,Accent);if(C.On)Line(3,LY-6,3,LY-3,Accent);
      }else if(C.Icon==3){Line(-5,0,5,0,Accent);Line(0,-5,0,5,Accent);}
    }else if(C.Icon==7){
      Line(-8,-12,8,-12,Accent);Line(-8,12,8,12,Accent);Line(-8,-12,-11,-6,Accent);Line(-11,-6,-11,6,Accent);Line(-11,6,-8,12,Accent);Line(8,-12,11,-6,Accent);Line(11,-6,11,6,Accent);Line(11,6,8,12,Accent);Line(-4,-7,-4,7,Muted);Line(4,-7,4,7,Muted);
    }else if(C.Icon==8){Box(-12,-7,23,14,Muted*.35f);Box(-10,-5,19*V->BatterySOC,10,Accent);Box(11,-3,3,6,Accent);
    }else if(C.Icon==9){Line(-12,-2,0,-12,Accent);Line(0,-12,12,-2,Accent);Line(-9,-3,-9,11,Accent);Line(9,-3,9,11,Accent);Line(-9,11,9,11,Accent);for(int J=0;J<3;++J)Line(-5,2+J*3,5,2+J*3,Muted);
    }else if(C.Icon==11){Box(-10,-11,13,21,Muted*.35f);Box(-8,8-17*V->FuelFraction,9,17*V->FuelFraction,Accent);Line(-12,11,5,11,Accent);Line(3,-7,9,-2,Accent);Line(9,-2,9,7,Accent);Line(9,7,5,7,Accent);Line(5,7,5,1,Accent);Line(5,-11,10,-5,Accent);
    }else{Box(-7,-10,4,20,Accent);Box(3,-10,4,20,Accent);}
    Text(C.Title,Muted,X+7*Q,Y+8*Q,.73f,CW-14*Q);
    Text(C.Value,C.On?Amber:White,X+36*Q,Y+28*Q,1.12f,CW-41*Q);
    DrawRect(FLinearColor(.09f,.15f,.17f,.96f),X+7*Q,Y+59*Q,CW-14*Q,17*Q);
    Text(C.Key,White,X+12*Q,Y+60*Q,.80f,CW-24*Q);
    X+=CW+Gap*Fit;
  }
  LastStatusBottom=Y+H*Fit;
  FString Details=V->VehicleName+TEXT("   /   ")+V->SurfaceName+TEXT("   /   ")+(V->DamageEnabled?FString::Printf(TEXT("Condition %.0f%%"),(1-V->Damage)*100):TEXT("FREE RUN"));
  if(V->HasRearModes())Details+=TEXT("   /   ")+V->RearRackLabel();
  if(V->DescentAssist)Details+=TEXT("   /   DESCENT [")+V->ControlLabel(A::DescentAssist)+TEXT("]");
  if(V->FrontBar.Available()&&(V->FourDrive||V->FrontBar.Open)){
    const auto& Bar=V->FrontBar;
    const TCHAR* Status=Bar.Waiting()?TEXT("ALIGN"):Bar.Open?TEXT("FREE"):Bar.Requested?TEXT("STANDBY"):TEXT("ON");
    Details+=FString(TEXT("   /   BAR "))+Status+TEXT(" [")+V->ControlLabel(A::Crawl)+
      TEXT("+")+V->ControlLabel(A::DescentAssist)+TEXT("]");
  }
  if(V->Tracks)Details+=TEXT("   /   TRACKS [")+V->ControlLabel(A::Tracks)+TEXT("]");
  if(V->WinchAttached)Details+=FString::Printf(TEXT("   /   WINCH %.0f lbf ["),TerraUnits::PoundsForce(V->WinchTension))+V->ControlLabel(A::WinchReel)+TEXT("]");
  Text(Details,White,20*S,Y-(Seated&&V->RouteStatus.IsEmpty()?21:38)*S,.83f,
       Canvas->SizeX*(Seated?.38f:1.f)-40*S,true);
  if(!V->RouteStatus.IsEmpty())Text(V->RouteStatus,White,20*S,Y-21*S,.8f,Canvas->SizeX-40*S,true);
  float NoticeY=Y-61*S;
  const FTerraRoute* Route=V->Terrain&&V->Terrain->Routes.IsValidIndex(V->RouteIndex)?&V->Terrain->Routes[V->RouteIndex]:nullptr;
  if(Route&&Route->Gates.IsValidIndex(V->GateIndex)&&Route->GateNotes.IsValidIndex(V->GateIndex)){
    const auto& Tip=Route->GateNotes[V->GateIndex];
    if(!Tip.IsEmpty()){
      Text(Tip,Mint,20*S,NoticeY,.9f,Canvas->SizeX-40*S,true);
      NoticeY-=20*S;
    }
  }
  const double Now=GetWorld()->GetRealTimeSeconds();
  const uint64 RouteNoticeId=V->RouteNoticeId();
  if(LastNotice!=V->Notice||(Route&&V->Notice==Route->Hint&&LastRouteNoticeId!=RouteNoticeId)){
    LastNotice=V->Notice;NoticeChangedAt=Now;
  }
  LastRouteNoticeId=RouteNoticeId;
  const bool RecoveryBlocked=LastNotice==ATerraVehicle::RecoveryBlockedNotice;
  const bool Recent=Now-(RecoveryBlocked?V->RecoveryBlockedAt:NoticeChangedAt)<5;
  VisibleNotice=Recent&&RecoveryBlocked?LastNotice:
    V->Overturned?TEXT("ROLLED OVER  /  Recover [")+V->ControlLabel(A::Recover)+TEXT("]"):!V->HasPropulsionEnergy()?
      TEXT("EMPTY  /  Stop, then charge or refuel [")+V->ControlLabel(A::Garage)+TEXT("] or Esc"):(Recent?LastNotice:FString());
  if(!VisibleNotice.IsEmpty()){
    // A binding change updates the displayed hint without restarting its lifetime.
    if(Route&&VisibleNotice==Route->Hint)VisibleNotice=V->RouteHint(VisibleNotice);
    Text(VisibleNotice,Amber,20*S,NoticeY,.9f,Canvas->SizeX-40*S,true);
  }
}
