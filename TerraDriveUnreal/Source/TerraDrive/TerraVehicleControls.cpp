#include "TerraVehicle.h"
#include "TerraPauseMenu.h"
#include "TerraGarage.h"
#include "TerraGraphics.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Framework/Application/SlateApplication.h"
#include "GameFramework/PlayerController.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"

FString ATerraVehicle::ControlsPath()const{
  FString Path=FPaths::ProjectSavedDir()/(AutoTest?TEXT("Validation/controls-settings.json"):TEXT("controls-settings.json"));
  FParse::Value(FCommandLine::Get(),TEXT("TerraControls="),Path);return Path;
}
bool ATerraVehicle::LoadControls(const FString& Path){return Controls.Load(Path);}
bool ATerraVehicle::SaveControls(const FString& Path)const{return Controls.Save(Path);}
bool ATerraVehicle::ResetControls(bool Persist){
  const auto Before=Controls;Controls.Reset();
  if(Persist&&!SaveControls(ControlsPath())){Controls=Before;return false;}return true;
}
bool ATerraVehicle::RebindControl(TerraControls::Action Action,FKey Key,FString& Error,bool Persist){
  const auto Before=Controls;
  if(!Controls.Assign(Action,Key,Error))return false;
  if(Persist&&!SaveControls(ControlsPath())){Controls=Before;Error=TEXT("Controls could not be saved. The previous binding has been kept.");return false;}
  return true;
}
bool ATerraVehicle::ControlDown(TerraControls::Action Action)const{
  const auto* PC=Cast<APlayerController>(GetController());return PC&&PC->IsInputKeyDown(ControlKey(Action));
}
bool ATerraVehicle::ControlPressed(TerraControls::Action Action)const{
  const auto* PC=Cast<APlayerController>(GetController());return PC&&PC->WasInputKeyJustPressed(ControlKey(Action));
}
bool ATerraVehicle::HasRearModes() const{
  return (VehicleIndex==4||VehicleIndex==10)&&!Tracks;
}

void ATerraVehicle::UpdateRearRack(float Dt,float RackSpeed){
  using A=TerraControls::Action;
  using Mode=TerraSim::RearMode;
  if(!HasRearModes()||Overturned||Garage){RearRack={};return;}
  if(PauseMenuOpen||RequireControlRelease){RearRack.ResetInput();return;}
  const bool Hydraulic=VehicleIndex==10;
  const bool Button=AutoTest?TestRearMode:ControlDown(A::RearMode);
  const float Toggle=AutoTest?TestRearToggle:float(ControlDown(A::TailRight))-float(ControlDown(A::TailLeft));
  const auto Before=RearRack.Mode;
  const bool Tapping=RearRack.Pressed;
  const bool Completed=RearRack.Hold>=5.9999f;
  RearRack.Step(Dt,RackSpeed,Steer,true,Hydraulic,Button,Toggle);
  if(Before!=RearRack.Mode){
    if(RearRack.Mode==Mode::Crab)Notice=TEXT("CrabWalk engaged. Match the axles below 20 mph.");
    else if(RearRack.Mode==Mode::FrontOnly)Notice=TEXT("Rear steering off. Hold ")+ControlLabel(A::RearMode)+TEXT(" for 6 seconds to use CrabWalk.");
    else if(RearRack.Mode==Mode::Independent)Notice=TEXT("Independent rear switch. Hold ")+ControlLabel(A::TailLeft)+TEXT(" to turn left or ")+ControlLabel(A::TailRight)+TEXT(" to turn right.");
    else Notice=Hydraulic?TEXT("Rear steering assist on"):TEXT("Automatic rear steering");
  }else if(Tapping&&!Button&&!Completed){
    Notice=RearRack.WaitForCenter?TEXT("Center the steering to return to automatic."):TEXT("Slow to a crawl and center the steering before switching.");
  }
}

FString ATerraVehicle::RearRackLabel() const{
  using A=TerraControls::Action;
  using Mode=TerraSim::RearMode;
  const auto Key=ControlLabel(A::RearMode);
  if(RearRack.WaitForCenter)return TEXT("CENTER TO RESUME AUTO");
  if(VehicleIndex==10){
    if(RearRack.Mode!=Mode::Independent)return TEXT("REAR ASSIST [")+Key+TEXT("]");
    return TEXT("REAR [")+Key+TEXT("]  ")+ControlLabel(A::TailLeft)+TEXT(" / ")+ControlLabel(A::TailRight)+
        FString::Printf(TEXT("   %+.0f%%"),100.f*RearRack.Rocker);
  }
  if(RearRack.Hold>0&&!RearRack.Blocked)return FString::Printf(TEXT("CRABWALK  %.1f / 6 s"),RearRack.Hold);
  if(RearRack.Mode==Mode::Crab)return (FMath::Abs(Speed)>20*.44704f?TEXT("CRABWALK LIMITED ["):TEXT("CRABWALK ["))+Key+TEXT("]");
  const FString Status=RearRack.Mode==Mode::FrontOnly?TEXT("REAR OFF"):TEXT("4WS AUTO");
  return Status+TEXT(" [")+Key+TEXT("]  HOLD FOR CRAB");
}

bool ATerraVehicle::HandleMenuKey(FKey Key){
  if(Key==EKeys::Escape){SetPauseMenu(true);return true;}
  if(Key==EKeys::Tab||Key==ControlKey(TerraControls::Action::Garage)){SetGarage(!Garage);return true;}
  return false;
}
void ATerraVehicle::SetPauseMenu(bool Open){
  if(Open==PauseMenuOpen)return;
  auto* PC=Cast<APlayerController>(GetController());
  if(!PC||!GEngine||!GEngine->GameViewport)return;
  if(Open){
    // Preserve velocities and pose: pausing is not a hidden brake or recovery.
    if(!PC->SetPause(true)){Notice=TEXT("Pause is unavailable right now");return;}
    StopDriveFeedback();
    Throttle=Brake=Steer=0;Reeling=false;
    PauseMenuWidget=SNew(STerraPauseMenu).Vehicle(this);
    GEngine->GameViewport->AddViewportWidgetContent(PauseMenuWidget.ToSharedRef(),100);
    PauseMenuOpen=true;PC->bShowMouseCursor=true;
    if(!AutoTest)SaveGarage(GaragePath());
    TerraGraphics::Tick(true,false);
    FInputModeUIOnly Mode;Mode.SetWidgetToFocus(PauseMenuWidget).SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock);PC->SetInputMode(Mode);
    FSlateApplication::Get().SetKeyboardFocus(PauseMenuWidget);
  }else{
    if(PauseMenuWidget.IsValid())GEngine->GameViewport->RemoveViewportWidgetContent(PauseMenuWidget.ToSharedRef());
    PauseMenuWidget.Reset();PauseMenuOpen=false;
    PC->FlushPressedKeys();RequireControlRelease=true;
    ReverseHold=0;ReverseReleaseRequired=false;Throttle=Brake=Steer=0;Reeling=false;
    PC->SetPause(false);
    TerraGraphics::Tick(Garage,false);
    if(Garage&&GarageWidget.IsValid()){
      PC->bShowMouseCursor=true;FInputModeGameAndUI Mode;Mode.SetWidgetToFocus(GarageWidget).SetHideCursorDuringCapture(false).SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock);PC->SetInputMode(Mode);
      FSlateApplication::Get().SetKeyboardFocus(GarageWidget);
    }else{
      PC->bShowMouseCursor=false;PC->SetInputMode(FInputModeGameOnly());FSlateApplication::Get().SetAllUserFocusToGameViewport();
    }
  }
}
