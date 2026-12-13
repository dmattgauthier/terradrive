#include "../Source/TerraDrive/TerraSimCore.h"
#include "../Source/TerraDrive/TerraTireCarcass.h"
#include "../Source/TerraDrive/TerraTireFilm.h"
#include "../Source/TerraDrive/TerraTreadContact.h"
#include "../Source/TerraDrive/TerraPavement.h"
#include "../Source/TerraDrive/TerraUpgrades.h"
#include "../Source/TerraDrive/TerraImprint.h"
#include "../Source/TerraDrive/TerraContact.h"
#include "../Source/TerraDrive/TerraUnits.h"
#include "../Source/TerraDrive/TerraFord.h"
#include "../Source/TerraDrive/TerraWetPavement.h"
#include "../Source/TerraDrive/TerraDriving.h"
#include "../Source/TerraDrive/TerraRoadLoad.h"
#include "../Source/TerraDrive/TerraRollCoupling.h"
#include "../Source/TerraDrive/TerraPressure.h"
#include "../Source/TerraDrive/TerraTandem.h"
#include "../Source/TerraDrive/TerraSoilVariation.h"
#include "../Source/TerraDrive/TerraBodyFilm.h"
#include "../Source/TerraDrive/TerraWindscreen.h"
#include "../Source/TerraDrive/TerraRearSteer.h"
#include "../Source/TerraDrive/TerraMonsterMass.h"
#include "../Source/TerraDrive/TerraRecoveryLine.h"
#include <memory>
#include <array>
#include <utility>
#include <cstdlib>
#include <iostream>
#include <limits>
#include <vector>

static int count=0;
void check(bool value,const char* name){++count;if(!value){std::cerr<<"FAIL "<<name<<'\n';std::exit(1);}}
int main(){
    {
        constexpr float m=5443.10844f;
        const auto d=TerraSim::MonsterMassDistribution(m,3.5f,2.72f,.8382f,1.0922f,1.45f,.65f,2.f,3.2004f);
        // Point masses alone give lower bounds, independent of rim profile.
        const float assemblies=4*645*.45359237f;
        check(assemblies*1.36f*1.36f>m*(.84f*.84f+.22f*.22f)/3,"undertray alone underestimates the wheel inertia");
        check(m*d.Roll()>assemblies*(1.36f*1.36f+.6118f*.6118f),"wheels fit roll budget");
        check(m*d.Pitch()>assemblies*(1.75f*1.75f+.6118f*.6118f),"wheels fit pitch budget");
        check(m*d.Yaw()>assemblies*(1.75f*1.75f+1.36f*1.36f),"wheels fit yaw budget");
        const float a=d.BoxScale(d.X2,1.865376f)*1.865376f,b=d.BoxScale(d.Y2,.84f)*.84f,c=d.BoxScale(d.Z2,.22f)*.22f;
        check(std::abs(m*(b*b+c*c)/3-5843.19f)<.05f,"neutral roll inertia from fitted box");
        check(std::abs(m*(a*a+c*c)/3-10330.51f)<.05f,"neutral pitch inertia from fitted box");
        check(std::abs(m*(a*a+b*b)/3-11897.61f)<.05f,"neutral yaw inertia from fitted box");
        check(d.Roll()+d.Pitch()>d.Yaw()&&d.Yaw()+d.Roll()>d.Pitch()&&d.Yaw()+d.Pitch()>d.Roll(),"physically realizable principal moments");
        check(TerraSim::MonsterMassDistribution(0,3,2,1,1,1,0,2,3).X2==0,"bad mass falls back to chassis");
    }
    {
        using TerraSim::RearMode;
        using TerraSim::RearRack;
        for(int hz:{20,30,60,120}){
            const float dt=1.f/hz;
            RearRack rack;
            for(int i=0;i<hz*7;++i)rack.Step(dt,-1,0,true,false,true,0);
            rack.Step(dt,-1,0,true,false,false,0);
            check(rack.Mode==RearMode::Automatic,"rear mode stays automatic above crawl speed in reverse");
            rack.Step(dt,0,0,true,false,true,0);
            rack.Step(dt,0,0,true,false,false,0);
            check(rack.Mode==RearMode::FrontOnly&&rack.ElectricAngle(.45f,-.1f,2,3.218f,1.863f)==0,
                "rear rack straight in front-only mode");
            for(int i=0;i<hz*6-1;++i)rack.Step(dt,0,0,true,false,true,0);
            check(rack.Mode==RearMode::FrontOnly,"short hold cannot engage diagonal drive");
            rack.Step(dt,0,0,true,false,true,0);
            rack.Step(dt,0,0,true,false,false,0);
            check(rack.Mode==RearMode::Crab,"six second steering hold");
            for(float front:{-.665f,-.076f,.076f,.665f}){
                const float rear=rack.ElectricAngle(front,-.19f*front,4,3.218f,1.863f);
                const float inner=TerraSim::AckermannAngle(rear,front,std::copysign(.9315f,front),-3.218f);
                check(std::abs(front)<.17f?rear==front:std::abs(std::abs(inner)-RearRack::MaxAngle)<.00001f,
                    "diagonal to the ten degree inside rear stop in both directions");
                check(std::abs(rack.ElectricAngle(front,front*.04f,14,3.218f,1.863f)-front*.04f)<.00001f,
                    "rear follows automatic map above the operating range");
            }
            for(int i=0;i<hz*7;++i)rack.Step(dt,12,.1f,true,false,false,0);
            rack.Step(dt,0,0,true,false,false,0);
            for(int i=0;i<hz*9;++i)rack.Step(dt,12,.1f,true,false,false,0);
            check(rack.Mode==RearMode::Crab,"brief overspeed intervals do not accumulate");
            for(int i=0;i<hz*2;++i)rack.Step(dt,12,.1f,true,false,false,0);
            check(rack.Mode==RearMode::Automatic,"sustained overspeed exits CrabWalk");
            rack.Step(dt,0,0,true,false,true,0);
            rack.Step(dt,0,0,true,false,false,0);
            rack.Step(dt,4,.66f,true,false,true,0);
            rack.Step(dt,4,.66f,true,false,false,0);
            check(rack.Mode==RearMode::FrontOnly&&rack.WaitForCenter,"no rack snap mid-turn");
            rack.Step(dt,4,0,true,false,false,0);
            check(rack.Mode==RearMode::Automatic&&!rack.WaitForCenter,"automatic resumes on center");
            rack.Step(dt,0,0,true,true,true,0);
            rack.Step(dt,0,0,true,true,false,0);
            for(int i=0;i<hz*3;++i)rack.Step(dt,1,.1f,true,true,false,-1);
            check(rack.Mode==RearMode::Independent&&rack.Rocker<-.999f,
                "independent rocker can turn against the wheel");
            for(int i=0;i<hz;++i)rack.Step(dt,1,0,true,true,false,0);
            check(std::abs(rack.Rocker+2.f/3.f)<.0001f,"time to return to center under hydraulic power");
            for(int i=0;i<hz*3;++i)rack.Step(dt,1,0,true,true,false,0);
            check(rack.Rocker==0,"rear switch returns to center without overshoot");
            rack.Step(dt,0,0,false,false,true,1);
            check(rack.Mode==RearMode::Automatic&&!rack.Pressed,"no rack state carried to another vehicle");
        }
    }

    {
        using TerraSim::ResolveRecovery;
        using TerraSim::RecoverySpeed;
        using TerraSim::RecoveryRatedPull;
        const float speed[]={.171196f,.075692f,.056896f,.04318f,.03302f,.024384f};
        for(int i=0;i<6;i++)check(std::abs(RecoverySpeed(8896.444f*i,1.f)-speed[i])<.00001f,
            "measured recovery curve");
        const auto slack=ResolveRecovery(.02f,11.f,18,12,720,0,1,false);
        const auto closing=ResolveRecovery(.02f,12.01f,-5,12,720,0,1,false);
        check(slack.TensionN==0&&closing.TensionN==0,"no tension on slack, no thrust while closing");
        check(ResolveRecovery(.01f,1.8f,0,1.8f,1600,0,1,true).LengthM==1.8f,"winding never pays out");
        check(ResolveRecovery(.01f,50,0,4,1800,0,1,true).TensionN==RecoveryRatedPull,
              "clutch limits pulling force");
        check(ResolveRecovery(.01f,50,0,4,1800,0,1.9f,true).TensionN>84000,"upgrade preserved");
        for(const int hz:{20,30,60,120}){
            const float dt=1.f/hz;
            float length=18.f,force=0.f;
            for(int i=0;i<4*hz;i++){
                const auto state=ResolveRecovery(dt,14,0,length,1720,force,1,true);
                length=state.LengthM;force=state.TensionN;
            }
            check(force==0&&std::abs(length-17.3152f)<.0015f,"unloaded take-up over four seconds");
            float dist=8.05f,rate=0.f;
            const float initial=dist-8.f;
            for(int i=0;i<3*hz;i++){
                // A fixed anchor cannot add energy to this free body.
                const auto state=ResolveRecovery(dt,dist,rate,8,1320,force,1,false);
                rate-=state.TensionN/1320*dt;
                dist+=rate*dt;
            }
            check(rate<0&&1320*rate*rate<=270000*initial*initial+.001f,"damped eye releases passively");
        }
    }
    {
        FTerraWindscreen reference;
        reference.Step(.9,true,10);
        check(reference.Moving&&reference.Stroke()>.5f&&reference.Stroke()<.8f,"motor starts partway through wetting");
        for(const int hz: {20,30,60,120}){
            FTerraWindscreen screen;
            const double dt=1./hz;
            for(int i=0;i<hz*4/10;i++)screen.Step(dt,true,10);
            check(screen.Water>.30&&screen.Water<.41&&screen.Phase()<0&&screen.Stroke()==0,"water precedes first pass");
            for(int i=0;i<hz/2;i++)screen.Step(dt,true,10);
            check(std::abs(screen.Stroke()-reference.Stroke())<.00001,"rate-independent position on the first outward stroke");
            FTerraWindscreen rear;
            for(int i=0;i<hz*3/5;i++)rear.Step(dt,true,10,true);
            check(rear.Water>.36&&rear.Water<.40&&!rear.Moving&&rear.Phase()<0,"rear wets later than front");
            for(int i=0;i<hz;i++)rear.Step(dt,true,10,true);
            check(rear.Moving&&rear.Stroke()>.999&&rear.Phase()<.5,"rear approaches outer edge at its own rate");
            for(int i=0;i<hz*4/5;i++)rear.Step(dt,false,10,true);
            check(rear.Moving&&rear.Stroke()>0&&rear.Stroke()<.05,"rear follows crank on final return");
            for(int i=0;i<hz/5;i++)rear.Step(dt,false,10,true);
            check(!rear.Moving&&rear.Phase()==1&&rear.Stroke()==0&&rear.Water>.89,"rear parks after complete cycle");
            const auto prior=screen.Stroke();
            screen.Step(dt,false,10);
            check(screen.Stroke()>prior&&screen.Moving,"rising blade does not teleport to the park position");
            for(int i=0;i<hz;i++)screen.Step(dt,false,10);
            check(screen.Stroke()==0&&!screen.Moving&&screen.Phase()==1&&screen.Water>.6,"last pass finishes on retained film");
            for(int i=0;i<hz;i++)screen.Step(dt,true,10);
            check(screen.Moving&&screen.Phase()>2.5f&&screen.Water==1,"restart while still wet counts the previous return stroke");
            for(int i=0;i<hz*17;i++)screen.Step(dt,false,10);
            check(!screen.Moving&&screen.Phase()<0&&screen.Water==0&&screen.Runoff==0,"dry pane returns to rest");
        }
    }
    {
        using namespace TerraBodyFilm;
        const Body b{24,-1,235,102,-70,190};
        const auto left=Project(b,24,-103,-22),right=Project(b,24,101,-22);
        check(std::abs(left.U-.25f)<1e-6f&&std::abs(right.U-.75f)<1e-6f&&std::abs(right.V-48.f/190)<1e-6f,
            "local deposit coordinates respect asymmetric body bounds and ground plane");
        check(std::abs(left.TexelsPerCM-Columns*InvTurn/235)<1e-5f,"side splash width respects the local panel scale");
        check(Project(b,259,-1,0).TexelsPerCM>left.TexelsPerCM,"bumper stamps keep the same physical width");
        check(!Grid::Maximum(Composition(1,0,true))&&!Grid::Maximum(Composition(4,0,false))
            &&!Grid::Maximum(Composition(2,4,false))&&!Grid::Maximum(Composition(0,5,false)),
            "sealed surfaces, rigid rock, stones and blades do not paint the car");
        check(Composition(2,1,false).Water>Composition(2,0,false).Water&&
            Composition(0,0,false).Dust>0&&Composition(5,3,false).Dust>0&&Composition(6,2,false).Snow==1,
            "water, soil, sand and snow keep separate coverage");
        auto g=std::make_unique<Grid>();
        g->Land(b,20,-101,220,{1,0,0,1},1,22,19);
        g->Land(b,20,-101,-210,{1,0,0,1},1,22,19);
        g->Land(b,20,-101,-22,{},1,22,19);
        check(g->Peak==0,"out of bounds and empty deposits leave the map untouched");
        g->Land(b,-211,-1,25,{1,0,0,0},1,22,19);
        check(g->Cells[Rows/2][0].Mud>.9f&&std::abs(g->Cells[Rows/2][0].Mud-g->Cells[Rows/2][Columns-1].Mud)<1e-4f,
            "rear bumper wraps continuously across the UV seam");
        const auto dust=Composition(5,3,false),clay=Composition(2,0,true);
        g->Land(b,24,-103,-22,dust,1,20,11);
        auto& sill=g->Cells[int(left.V*Rows)][int(left.U*Columns)];
        const float dry=sill.Dust;
        check(dry>.6f&&g->Cells[int(right.V*Rows)][int(right.U*Columns)].Dust==0,"deposits stay on the loaded side");
        for(int i=0;i<180;++i)g->Land(b,24,-103,-22,clay,.35f,23,18);
        check(sill.Mud>.68f&&sill.Dust<.01f&&sill.Water>.99f&&g->Peak<=1,"wet mud displaces dust without exceeding the available coverage");
        const auto fresh=sill;
        g->Weather(12,false,15);
        check(sill.Mud>fresh.Mud*.97f&&sill.Water<.37f,"a dry trail leaves the dirt as its water evaporates");
        g->Weather(30,true,11);
        check(sill.Mud<fresh.Mud*.5f,"rain and airflow wash deposits off");
        g->Weather(600,true,12);
        check(g->Peak==0&&sill.Mud==0,"fully rinsed panels release their layer");
        check(TrailingArc(.42f,0,10,.45f,0,1).Spread==0,"a stopped tread has no launch velocity");
        const auto f=TrailingArc(.42f,13,4,.45f,.25f,1),r=TrailingArc(.42f,-13,-4,.45f,.25f,1);
        check(f.Along<-.42f&&f.Above>0&&std::abs(f.Along+r.Along)<1e-6f&&f.Above==r.Above,"reverse wheel direction mirrors the throw in the tread plane");
        const auto q=TrailingArc(.42f,13,0,.45f,.25f,1),h=TrailingArc(.42f,13,4,3,.25f,1);
        check(q.Along>f.Along&&h.Above<f.Above,"translational airflow retards drops, stronger drag lowers the arc");
        const float t=.42f*1.70f/13,k=.45f,vel=13*std::sin(.97f+.38f*.25f);
        const double height=-.42*std::cos(.97+.38*.25)+(vel+9.81/k)*(1-std::exp(-double(k)*t))/k-9.81*t/k;
        check(std::abs(f.Above-height)<.00002,"flight height follows gravity and linear drag in metres");
        check(ExteriorExposure(b,18,-5,1,0,0)==0&&ExteriorExposure(b,-40,91,0,0,-1)==0&&
            ExteriorExposure(b,-12,-101,0,1,0)==0,"floor and inward hits cannot appear on the paint");
        check(ExteriorExposure(b,24,-101,0,-1,0)>.99f&&ExteriorExposure(b,-210,-8,-1,0,0)>.99f&&
            ExteriorExposure(b,24,101,0,1,0)>.99f,"outboard strikes register on both flanks and the tail");
        const auto mist=SideMist(.42f,13,6,.22f,.92f),back=SideMist(.42f,-13,-6,.22f,.92f);
        check(mist.Gain>0&&std::abs(back.Along+mist.Along)<1e-6f&&back.Above==mist.Above&&mist.Along<f.Along,
            "fine spray follows behind the main throw in forward and reverse");
        const auto still=SideMist(.42f,13,0,.22f,.92f);
        check(still.Length<mist.Length&&still.Along>mist.Along&&SideMist(.42f,.30f,6,.22f,.92f).Gain==0,
            "airflow extends the mist and a stopped wheel cannot emit it");
        for(int i=0;i<180;i++){
            const float fan=(i%19-9)/9.f,release=.5f+.9f*(i%11)/10.f;
            const auto near=TrailingArc(.42f,14,6,.65f,fan,release);
            const auto fine=SideMist(.42f,14,6,fan,release);
            g->Land(b,161+near.Along*100,-101,near.Above*100-28,clay,.014f,near.Spread*88,near.Spread*64);
            g->Land(b,161+fine.Along*100,-101,fine.Above*100-28,clay,.014f*fine.Gain,fine.Length*100,fine.Height*100);
        }
        float spread=0,overspray=0;
        for(const auto& row:g->Cells)for(int i=0;i<Columns;i++)(i<Columns/2?spread:overspray)+=row[i].Mud;
        check(spread>10&&overspray==0&&g->Peak<.95f,"wet front tread leaves a graded trace down one rocker");
    }
    {
        using TerraSim::TransmissionWheelSpeed;
        for(float sign:{-1.f,1.f}){
            const float front=(sign*28+sign*12)*.5f,rear=(sign*16+sign*4)*.5f;
            check(TransmissionWheelSpeed(front,rear,.4f,true,false)==sign*20,"FWD carrier speed excludes the free rear wheels");
            check(TransmissionWheelSpeed(front,rear,.4f,false,true)==sign*10,"RWD carrier speed excludes the free front wheels");
            check(TransmissionWheelSpeed(front,rear,.4f,true,true)==sign*14,"asymmetric center speed agrees with shaft power at a 40:60 split");
            const float tandem=TransmissionWheelSpeed(sign*18,sign*4,TerraSim::TandemMiddleShare,true,true);
            check(std::abs(TransmissionWheelSpeed(front,tandem,.3f,true,true)-sign*14.4f)<.0001f,"six-wheel through-drive combines both rear carriers at the installed split");
        }
        using TerraSim::RoadGovernor;
        for(int sign:{-1,1}){
            for(float limit:{82.f,99.419f,100.f,130.488f}){
                const float v=limit*.44704f;
                check(RoadGovernor(sign*(v-1),sign,limit)==1,"unrestricted below road limit");
                check(std::abs(RoadGovernor(sign*(v-.3f),sign,limit)-.5f)<.0001f,"continuous approach to road speed threshold");
                check(RoadGovernor(sign*v,sign,limit)==0,"driving torque ends at factory speed");
                check(RoadGovernor(sign*(v+2),-sign,limit)==1,"opposing torque retained on a downhill overrun");
                check(RoadGovernor(sign*(v+2),sign,0)==1,"no implicit limit from other vehicles");
            }
        }
        const float opposedCarrier=(22.f-22.f)*.5f;
        check(TransmissionWheelSpeed(90,opposedCarrier,.5f,false,true)==0,"opposite half-shaft motion with a stationary carrier cannot rev the engine");
        const float rotorNm=TerraSim::StockServiceBrakeTorque(2100,.42f);
        check(std::abs(rotorNm/(2100*.42f*9.81f)-1.6f)<.00001f,"stock friction brakes preserve original pedal calibration");
        const float stockForce=rotorNm/.42f,largeForce=rotorNm/.635f;
        check(std::abs(largeForce/stockForce-.42f/.635f)<.00001f,"same caliper torque loses leverage at a 50 inch tire");
        check(std::abs((stockForce/2570)/(stockForce/2100)-2100.f/2570.f)<.00001f,"the same wheel-end hardware decelerates a heavier conversion less at equal pedal pressure");
    }
    {
        using TerraSim::TireFilm;
        const auto muddy=[](int steps,float speed,float load){
            TireFilm film;
            for(int i=0;i<steps;i++)film.Roll(1.f/steps,speed,load,5000,1,0,0,0,false);
            return film;
        };
        const auto loaded=muddy(20,8,5000);
        check(loaded.Mud>.96f&&loaded.Snow==0&&loaded.Dust==0&&loaded.Wet>.7f,"loaded mud contact coats tread selectively");
        check(std::abs(loaded.Mud-muddy(120,-8,5000).Mud)<1.e-6f,"film follows distance independent of direction and frame rate");
        check(muddy(20,0,5000).Mud==0&&muddy(20,8,0).Mud==0,"parked and airborne wheels stay clean");
        check(muddy(20,8,500).Mud<loaded.Mud,"lightly supported tire picks up less material");
        TireFilm mixed,dust,wet;
        for(int i=0;i<60;i++){
            mixed.Roll(.05f,5,5000,5000,.25f,.75f,0,0,false);
            dust.Roll(.05f,5,5000,5000,0,0,.85f,0,false);
            wet.Roll(.05f,5,5000,5000,0,0,.85f,0,true);
        }
        check(std::abs(mixed.Mud-.25f)<.001f&&std::abs(mixed.Snow-.75f)<.001f,"terrain blend reaches both film channels");
        check(wet.Wet>.8f&&wet.Dust<dust.Dust*.2f&&dust.Dust>.8f,"rain suppresses dry fines");
        TireFilm rinsed=loaded,road=loaded;
        for(int i=0;i<20;i++){
            rinsed.Roll(.05f,6,5000,5000,0,0,0,.12f,false);
            road.Roll(.05f,6,5000,5000,0,0,0,0,false);
            mixed.Roll(.05f,6,5000,5000,0,0,0,0,false);
        }
        check(rinsed.Mud<.01f&&rinsed.Wet>.99f&&road.Mud>.8f&&road.Mud<loaded.Mud,"water rinses clay faster than clean pavement");
        check(mixed.Snow/.75f<mixed.Mud/.25f,"snow sheds faster than clay on hard ground");
        for(unsigned low=0;low<256;low++)for(unsigned high:{0u,1u,127u,255u}){
            const unsigned packed=unsigned(TireFilm::Pack(low/255.f,high/255.f));
            check((packed&255u)==low&&(packed>>8)==high,"tread film material byte layout");
        }
    }
    {
        const TerraSim::TreadPoint Ledge[]={{-30,-10,-115},{17,0,-72},{35,10,-115}};
        TerraSim::TreadContact Contact;
        TerraSim::ContactAgainstTreadTriangle(Ledge,63.5f,20.f,Contact);
        const float Expected=72.f-std::sqrt(63.5f*63.5f-17.f*17.f);
        check(std::abs(Contact.Travel-Expected)<.001f&&std::abs(Contact.Point.X-17.f)<.001f,
            "sharp triangle crest between tread samples sets suspension contact");
        const TerraSim::TreadPoint Beside[]={{-12,30,-50},{0,25,-40},{14,32,-44}};
        TerraSim::ContactAgainstTreadTriangle(Beside,63.5f,20.f,Contact);
        check(std::abs(Contact.Travel-Expected)<.001f,"rock beyond the tire shoulder supplies no tread support");
        using TerraSim::TreadHeightPatch;
        float Patch[36]={};
        Patch[15]=.02f;
        for(int I=16;I<TreadHeightPatch::DataEnd;++I)Patch[I]=TreadHeightPatch::Pack(0,0);
        Patch[19]=TreadHeightPatch::Pack(0,20);
        check(std::abs(TreadHeightPatch::Height(Patch,12.5f,12.5f))<.001f&&
            std::abs(TreadHeightPatch::Height(Patch,37.5f,37.5f)-10)<.001f,
            "packed tire terrain preserves the two sides of the rendered ground diagonal");
    }
    {
        using TerraSim::FrontStabilizer;
        using TerraSim::RollContact;
        using TerraSim::StabilizerTransfer;
        FrontStabilizer jeep{8.04672f,6.25856f,true};
        check(!jeep.Request(false,0)&&!jeep.Request(true,-9),"range and reverse speed gate the release");
        check(jeep.Request(true,7),"a new request below the upper threshold is accepted");
        jeep.Update(true,7,true,.041f);
        check(jeep.Waiting()&&!jeep.Open,"a wound up jaw clutch must align before opening");
        jeep.Update(true,7,true,.001f);
        check(!jeep.Waiting()&&jeep.Open,"the release succeeds once aligned");
        jeep.Update(true,-9,true,.05f);
        check(jeep.Requested&&jeep.Waiting()&&jeep.Open,"standby also needs alignment");
        jeep.Update(true,-9,true,0);
        jeep.Update(true,-7,true,0);
        check(jeep.Requested&&!jeep.Permitted&&!jeep.Open,"retain standby inside the hysteresis band");
        jeep.Update(true,-6,true,0);
        check(jeep.Open,"reopen below the lower threshold");
        jeep.Update(false,0,true,0);
        check(!jeep.Requested&&!jeep.Open,"leaving 4WD cancels release");
        FrontStabilizer ford{8.9408f,8.9408f,false};
        check(ford.Request(true,0),"Ford request in four-wheel drive");
        ford.Update(true,1,false,-.09f);
        check(ford.Open&&!ford.Waiting(),"hydraulic release tolerates unequal heights");
        ford.Update(true,9,false,-.09f);
        check(!ford.Open&&ford.Requested,"speed reconnects a hydraulic bar");
        ford.Update(true,8.9f,true,0);
        check(ford.Open&&ford.Request(true,0),"resume below 20 mph then toggle off");
        ford.Update(true,0,false,0);
        check(!ford.Requested&&!ford.Open,"manual reconnect clears standby");

        const auto tire=TerraSim::MakeTireCarcass(35,.4f,.2f,.27f);
        RollContact a{4000,24000,1,.2f,.03f,.42f,0,tire,false};
        RollContact b=a;
        check(StabilizerTransfer(a,b,20000,.05f,.002f)==0,"pure heave produces no roll couple");
        b.Length+=.05f;
        check(std::abs(StabilizerTransfer(a,b,20000,0,.002f)-1000)<.01f,"five cm split at 20 N/mm");
        check(StabilizerTransfer(a,b,0,.05f,.002f)==0,"opening a bar removes its force");
        a.Flexible=b.Flexible=true;
        const float k=20000;
        check(std::abs(StabilizerTransfer(a,b,k,0,0)-1000/(1+2*k/tire.StiffnessNPerM))<.01f,
            "two tires in series with the bar reduce the load difference");
        b.Load=0;
        check(StabilizerTransfer(a,b,k,0,0)==0,"no invisible reaction at full droop");
        b.Load=120;
        check(StabilizerTransfer(a,b,k,0,0)==120,"wheel lift limits the couple to the donor load");
        b.Load=5300;b.Alignment=.34f;
        check(StabilizerTransfer(a,b,k,0,0)==0,"a wall cannot support a roll couple");
        for(float dt:{.05f,1/30.f,1/60.f,1/120.f})for(float slope:{.38f,.7f,1.f})
        for(float psi:{10.f,35.f,63.f})for(int offset=-9;offset<=9;++offset){
            a.Tire=TerraSim::MakeTireCarcass(psi,.4f,.2f,.27f);
            a.Load=9300;a.Alignment=slope;a.Speed=.11f;
            b.Alignment=.93f;b.Length=a.Length+offset*.018f;
            const float f=StabilizerTransfer(a,b,k,dt,.002f);
            const float reverse=StabilizerTransfer(b,a,k,dt,.002f);
            const float balance=(a.Normal(f)-a.Load)*a.Alignment+(b.Normal(-f)-b.Load)*b.Alignment;
            check(std::isfinite(f)&&std::abs(balance)<.01f&&std::abs(f+reverse)<.02f,
                "banked transfer conserves support and mirrors from side to side");
            const float target=k*(b.LengthAt(-f)-a.LengthAt(f)+dt*(b.Speed-a.Speed))/(1+k*dt*dt*.002f);
            const float constrained=std::clamp(target,-a.Load*a.Alignment,b.Load*b.Alignment);
            check(std::abs(f-constrained)<.03f,"force closes on the compliant lengths after the impulse");
        }
    }
    {
        using TerraSim::TreadPoint;
        constexpr float Radius=63.5f,HalfWidth=20.f;
        const auto ContactOnIncline=[&](float CrossSlope,bool Reverse){
            const auto P=[&](float X,float Y){return TreadPoint{X,Y,-100.f+.5f*X+CrossSlope*Y};};
            TerraSim::TreadContact Contact;
            const TreadPoint Lower[]={P(-75,-45),P(75,-45),P(-75,35)};
            const TreadPoint Upper[]={P(75,-45),P(-75,35),P(75,35)};
            const TreadPoint UpperReversed[]={Upper[2],Upper[1],Upper[0]};
            const TreadPoint LowerReversed[]={Lower[2],Lower[1],Lower[0]};
            TerraSim::ContactAgainstTreadTriangle(Reverse?UpperReversed:Lower,Radius,HalfWidth,Contact);
            TerraSim::ContactAgainstTreadTriangle(Reverse?LowerReversed:Upper,Radius,HalfWidth,Contact);
            return Contact;
        };
        const float ExpectedTravel=100.f-Radius*std::sqrt(1.25f);
        const float ExpectedX=Radius/std::sqrt(5.f);
        for(bool Reverse:{false,true}){
            const auto Symmetric=ContactOnIncline(0.f,Reverse);
            check(std::abs(Symmetric.Travel-ExpectedTravel)<.001f&&std::abs(Symmetric.Point.X-ExpectedX)<.001f,
                "symmetric incline preserves the exact suspension travel and longitudinal tangent");
            check(std::abs(Symmetric.CenterY())<.001f,
                "symmetric incline centers the support force in either triangle traversal order");
            const auto Banked=ContactOnIncline(.125f,Reverse);
            check(std::abs(Banked.CenterY()-HalfWidth)<.001f&&
                std::abs(Banked.Travel-(ExpectedTravel-.125f*HalfWidth))<.001f,
                "banked incline preserves real shoulder contact");
        }
    }
    {
        // Wheel coordinates, ground z = grade*x + bank*y. At 10 m/s on
        // grade=.5 and bank=.25, the former projected heading reported
        // 1.085 m/s of sideways slip for a wheel rolling straight uphill.
        for(double grade:{-4.,-.5,0.,.5,4.})for(double bank:{-.25,0.,.25}){
            const double length=std::sqrt(1+grade*grade+bank*bank);
            const double nx=-grade/length,ny=-bank/length,nz=1/length;
            const auto roll=TerraSim::TireRollingTangent(nx,nz);
            check(roll.Forward>0&&std::abs(roll.Forward*roll.Forward+roll.Up*roll.Up-1)<1.e-12&&
                  std::abs(roll.Forward*nx+roll.Up*nz)<1.e-12,
                  "rolling line is a forward unit tangent on flat, banked and steep contacts");
            // Same normal x rolling line convention as the vehicle solver.
            const double sx=ny*roll.Up,sy=nz*roll.Forward-nx*roll.Up,sz=-ny*roll.Forward;
            check(sy>0&&std::abs(sx*sx+sy*sy+sz*sz-1)<1.e-12,
                  "contact lateral axis points toward the positive axle and preserves speed");
            // A velocity directly across the grade follows (0,1,bank).
            check(std::abs(sy+bank*sz-length/std::sqrt(1+grade*grade))<1.e-12,
                  "true sideways motion on a bank still creates lateral slip");
            for(double speed:{-10.,10.}){
                const double vx=speed/std::sqrt(1+grade*grade),vz=vx*grade;
                check(std::abs(vx*roll.Forward+vz*roll.Up-speed)<1.e-12&&std::abs(vx*sx+vz*sz)<1.e-12,
                      "forward and reverse pure rolling produce neither drive nor side slip");
            }
        }
        const auto axial=TerraSim::TireRollingTangent(0,0);
        check(axial.Forward==1&&axial.Up==0,"an axial normal has a finite in-plane fallback");
    }
    {
        // Representative loaded passenger tire and a tall off-road fit.
        const auto passenger=TerraSim::MakeTireCarcass(33,.371f,.234f,.235f);
        check(passenger.StiffnessNPerM>160000&&passenger.StiffnessNPerM<220000,
            "representative radial stiffness agrees in scale with measured passenger tire");
        const auto low=TerraSim::MakeTireCarcass(14,.635f,.210f,.345f);
        const auto road=TerraSim::MakeTireCarcass(35,.635f,.210f,.345f);
        const auto high=TerraSim::MakeTireCarcass(55,.635f,.210f,.345f);
        check(low.Deflection(5000)>road.Deflection(5000)+.012f&&road.Deflection(5000)>high.Deflection(5000),
            "airing down increases loaded radial deflection at a matched corner load");
        check(low.Deflection(7000)>low.Deflection(3500)&&low.Deflection(1e7f)<low.DeflectionLimitM&&
            low.Deflection(0)==0,"carcass deflects with load, stiffens at its travel limit and unloads");
        check(TerraSim::TireCarcassBulge(.04f)>TerraSim::TireCarcassBulge(.012f)&&
            TerraSim::TireCarcassBulge(.12f)<.01f,"sidewall growth is pressure-responsive and stays inside the clearance allowance");
        const float k=42000.f, compression=.14f, alignment=.86f;
        auto suspension=[&](float travelLoss){return k*(compression-travelLoss);};
        const float expected=k*compression/(1+k/(road.StiffnessNPerM*alignment));
        const float actual=TerraSim::CompliantTireLoad(road,alignment,20000.f,suspension);
        check(std::abs(actual-expected)<2.f,"loaded tire and suspension share the same normal compression");
        check(TerraSim::CompliantTireLoad(low,alignment,20000.f,suspension)<actual&&
            TerraSim::CompliantTireLoad(low,alignment,20000.f,[](float){return -100.f;})==0,
            "soft tire reduces normal force at equal geometric travel and cannot pull on ground");
    }
    for(float dt:{1.f/20,1.f/30,1.f/60,.1f})for(float direction:{-1.f,1.f})for(float lateral:{0.f,.8f,1.f}){
        const float speed=direction*4,r=.4f,c=9000,limit=4000,drag=160,inertia=3;
        float wheel=speed/r,axle=wheel;
        for(int i=0;i<80;i++){
            wheel=TerraSim::CombinedWheelOmega(wheel,c,speed,r,dt,inertia,limit,lateral,drag);
            axle=TerraSim::CombinedAxleOmega(axle,c,c,speed,speed*.85f,limit,limit,lateral,lateral,r,dt,inertia*2,drag*2);
        }
        check(wheel*direction>std::abs(speed)/r*.90f,"unbraked rolling tire keeps turning at saturated lateral grip");
        check(axle*direction>std::abs(speed)/r*.80f,"locked axle retains rolling speed at full steering demand");
        check(TerraSim::CombinedWheelOmega(wheel,c,speed,r,dt,inertia,limit,lateral,10000)==0,"combined slip still lets the service brake lock a moving tire");
        const auto forces=TerraSim::CombinedTireForces(c*(wheel*r-speed),lateral*limit,limit,limit);
        check(forces.Longitudinal*forces.Longitudinal+forces.Lateral*forces.Lateral<=limit*limit*1.00001f,"combined contact never exceeds its friction ellipse");
        const float next=TerraSim::CombinedWheelOmega(wheel,c,speed,r,dt,inertia,limit,lateral,drag);
        const float balance=(next-wheel)*inertia/dt+TerraSim::CombinedLongitudinal(next,c,speed,r,limit,lateral)*r+direction*drag;
        check(std::abs(balance)<.1f,"implicit rolling solution balances tire and drag torque");
    }
    for(float dt:{1.f/120,1.f/60,1.f/30,.1f})for(float direction:{-1.f,1.f})for(float lateral:{0.f,.9f}){
        const float speed=direction*12,r=.34f,stiffness=6000,limit=4000,passive=20,inertia=2.5f,request=4200;
        float omega=speed/r;
        bool bounded=true;
        for(int i=0;i<40;++i){
            const float brake=TerraSim::AntiLockServiceTorque(request,passive,omega,stiffness,
                speed,r,dt,inertia,limit,lateral,1);
            bounded&=brake>=0&&brake<=request;
            omega=TerraSim::CombinedWheelOmega(omega,stiffness,speed,r,dt,inertia,limit,lateral,brake+passive);
        }
        const float slip=1-omega*r/speed;
        check(bounded,"anti-lock modulation cannot add service torque");
        check(slip>.10f&&slip<.15f,"predictive anti-lock sustains rolling brake slip without locking in forward or reverse");
        const float brakeForce=TerraSim::CombinedLongitudinal(omega,stiffness,speed,r,limit,lateral);
        check(-brakeForce*direction>limit*.68f,"rolling service brake retains useful force while turning");
        const float recoveryBrake=TerraSim::AntiLockServiceTorque(request,passive,0,stiffness,
            speed,r,dt,inertia,limit,lateral,1);
        const float recovered=TerraSim::CombinedWheelOmega(0,stiffness,speed,r,dt,inertia,limit,lateral,recoveryBrake+passive);
        check(recoveryBrake<request&&recovered*direction>0,
            "anti-lock releases enough brake for an already locked tire to recover rolling speed");
        check(TerraSim::AntiLockServiceTorque(request,passive,0,stiffness,1,r,dt,inertia,limit,lateral,1)==request,
            "anti-lock hands off to the full crawl-speed hill hold");
    }
    {
        using TerraSim::EngineFilling;
        const float base=.38f;
        EngineFilling natural,turbo;
        const float avg=natural.Step(.2f,1);
        check(std::abs(natural.Air-.63212056f)<1.e-6f&&std::abs(avg-.36787944f)<1.e-6f,
            "one air-path time constant and its torque integral");
        const float push=turbo.Step(.2f,1,base);
        check(0<push&&push<avg&&turbo.Ceiling>base&&turbo.Ceiling<.55f,
            "boost builds above the unboosted envelope");
        check(turbo.Step(.1f,0,base)==0&&turbo.Air==0&&turbo.Ceiling>base,
            "a pedal lift cuts drive immediately while pressure dissipates");
        EngineFilling cold;
        check(turbo.Step(.05f,1,base)>cold.Step(.05f,1,base),
            "an immediate tip-in still has pressure");
        for(float floor:{.38f,1.f}){
            EngineFilling single;
            const float one=single.Step(1,1,floor);
            for(int hz:{20,30,60,120}){
                EngineFilling motor;
                float total=0;
                for(int i=0;i<hz;++i)total+=motor.Step(1.f/hz,1,floor)/hz;
                check(std::abs(total-one)<.000003f&&std::abs(motor.Air-single.Air)<.000003f,
                    "integrated torque and end state are independent of substeps");
                check(motor.Step(.04f,.21f,floor)<=.21f&&motor.Step(.1f,-1,floor)==0,
                    "stored charge cannot exceed new command");
            }
        }
        TerraSim::LaunchClutch manual;
        check(manual.Speed(20,850,1,3650)==3650&&manual.Speed(3700,850,1,3650)==3700,
            "manual start slips only to the driver launch rpm");
        check(manual.Speed(480,850,0,3650)==850&&!manual.Locked,
            "manual clutch opens before stall");
        check(manual.Speed(940,850,.15f,3650)==940&&manual.Speed(940,850,1,3650)==940,
            "a rolling start stays in gear under full throttle");
    }
    {
        using TerraSim::ShiftRequest;
        using TerraSim::ShiftSchedule;
        const auto ratio=[](int i){return i==0?3.083f:i==1?2.062f:1.545f;};
        const auto motor=[](float rpm){return rpm>6000?328.f-(rpm-6000)*.064f:350.f;};
        const auto next=[&](int i,float shaft,float road,float pedal=1.f){
            return ShiftRequest(i,3,shaft,road,850,7900,pedal,ratio,motor);
        };
        check(next(0,7800,300)==0&&next(0,7750,5400)==0,"hold on a spinning tire");
        const auto low=[&](int i,float shaft,float road,float pedal=1.f){
            return ShiftRequest(i,3,shaft,road,850,7900,pedal,ratio,motor,true);
        };
        check(low(0,3200,3100,.10f)==0&&low(0,5000,4900,.10f)==1,
            "low range holds the crawl ratio until the vehicle has picked up speed");
        check(low(0,7800,300)==0&&low(0,7750,5400)==0,"no 4L upshift from tire spin");
        check(low(0,7830,7650)==1&&low(1,7400,7340)==1,"4L still multiplies higher forward gears");
        check(low(2,1100,800,.2f)==-1&&low(1,1700,1380,.2f)==-1,"downshift in 4L for the next ledge");
        check(next(0,7100,7010)==0&&next(0,7520,7430)==1,
            "next ratio wins after the wheel torque crossover");
        check(next(1,7110,7050)==1&&next(2,7790,7790)==0,"different ratio step and top gear");
        check(next(0,3200,3100,.10f)==1&&next(0,3200,3100)==0,
            "upshift earlier under light demand");
        check(next(1,4200,4200)==-1&&next(1,4600,4620)==0&&next(1,4200,4200,.5f)==0,
            "kickdown under load with overspeed protection");
        check(next(2,900,800,.1f)==-1&&next(2,7300,800,.1f)==0,
            "return from cruise without over-revving a spinning wheel");
        for(bool dry:{false,true})for(int hz:{20,30,60,120}){
            ShiftSchedule state;
            int gear=0;
            const float dt=1.f/hz;
            float loss=0,previous=7800;
            bool smooth=true;
            for(int i=0;i<hz;++i){
                const float scale=state.Step(dt,gear,3,i==0?1:-1,i==0?7800.f:5250.f,5210,850,7900,dry);
                const float display=state.DisplayRPM(5250);
                smooth&=scale>=0&&scale<=1&&display<=previous&&display>=5249;
                previous=display;
                loss+=(1-scale)*dt;
            }
            check(gear==1&&smooth&&previous==5250,"hold ratio through the post-shift window");
            check(std::abs(loss-(dry?.2752f:.066f))<.000003f,
                "integrated interruption has the same duration across frame rates");
            check(state.Step(dt,gear,3,-1,850,0,850,7900,dry)==1&&gear==0,
                "a stop clears the shift and selects first");
        }
        ShiftSchedule state;
        int gear=1;
        for(int i=0;i<4;++i)state.Step(.02f,gear,3,-1,3000,2900,850,7900,false);
        state.Step(.02f,gear,3,0,3000,2900,850,7900,false);
        check(gear==1&&state.Elapsed==0,"a momentary request cannot trigger kickdown");
        for(int i=0;i<5;++i)state.Step(.02f,gear,3,-1,3000,2900,850,7900,false);
        check(gear==0&&state.Elapsed>0,"persistent driver demand initiates kickdown");
    }
    {
        using TerraSim::RoadLoad;
        // EPA EM4T1C and G463E40DETC-Z2367, including opposite signs of B.
        for(const RoadLoad c: {RoadLoad{31.43f,-.1444f,.0192f},RoadLoad{66.32f,.7234f,.066f}}){
            for(float mass: {1331.f,2965.f})for(int mph=0;mph<=80;mph+=2){
                const float speed=mph*.44704f;
                const float roll=c.Rolling(speed,mass,1,.013f);
                const float drag=c.DragPerSpeed(speed,999);
                const float expected=4.448221615f*(c.A+c.B*mph+c.C*mph*mph);
                check(std::abs(roll*9.81f*mass+drag*speed-expected)<.002f,"total is the single target road load");
                check(roll>=0&&drag>=0&&roll==c.Rolling(-speed,mass,1,.013f)&&
                    drag==c.DragPerSpeed(-speed,999),"road resistance opposes both directions");
                const float mixed=c.Rolling(speed,mass,.25f,.25f*.013f+.75f*.11f);
                check(std::abs(mixed-(roll*.25f+.11f*.75f))<1e-6f&&c.Rolling(speed,mass,0,.11f)==.11f,
                    "a tire entering the mud retains the non-pavement share");
            }
        }
        check(RoadLoad{}.Rolling(0,1200,1,.013f)==.013f&&RoadLoad{}.DragPerSpeed(40,18)==18,
            "unlisted chassis retains its original rolling and drag data");
    }
    {
        using TerraSim::ContinuousRatio;
        const auto run=[](float dt,float start,float rpm,float pedal,int count){
            for(int i=0;i<count;++i)start=ContinuousRatio(start,dt,rpm,pedal,6500,.408f,2.526f);
            return start;
        };
        check(run(.01f,0,0,1,1)==2.526f&&run(.01f,0,20000,1,1)==.408f,"forward pulley limits");
        check(ContinuousRatio(0,.01f,0,1,6500,1.552f,2.706f)==2.706f&&
            ContinuousRatio(0,.01f,7000,1,6500,1.552f,2.706f)==1.552f,"reverse pulley limits");
        const float cruise=run(.01f,2.526f,3000,.2f,300),attack=run(.01f,cruise,3000,1,300);
        check(cruise<1&&attack<2.526f&&std::abs(attack*3000-6500)<.01f,"belt permits road speed above the lowest ratio at full load");
        const float kick=run(.01f,cruise,3000,1,1);
        check(kick>cruise&&kick<cruise*1.02f&&run(0,kick,3000,1,1)==kick,"finite shift rate");
        for(int hz:{20,30,60,120}){
            const float pull=run(1.f/hz,cruise,3000,1,hz/2);
            const float release=run(1.f/hz,attack,3000,0,hz/2);
            check(std::abs(pull-cruise*std::exp(.825f))<.00002f&&
                std::abs(release-attack/std::exp(.55f))<.00002f,"continuous ratio slew across fixed intervals");
        }
    }
    {
        const auto f=TerraSim::PressureBounds(47,6100,6100),r=TerraSim::PressureBounds(70,6800,6800);
        const float maximum=std::min(f.MaximumPSI,r.MaximumPSI*47/70);
        check(maximum==47&&r.RoadPSI==70&&TerraSim::ClampTirePressure(82,r)==70,
            "a commercial rear placard survives full pressure and limits the paired front control");
        check(TerraSim::PressureBounds(33,6000,6000).MaximumPSI==65&&
            TerraSim::ClampTirePressure(80,f)==65&&TerraSim::PressureCeiling(900)==80,
            "commercial ranges leave passenger controls untouched");
        check(std::abs(TerraSim::EvaluateTirePressure(70,70,6800,6800,25,0).Ratio-1)<1.e-6f,
            "rear pressure handling uses the same stock value as the tire");
    }
    {
        using namespace TerraSim;
        constexpr float load=4000.f,k=52000.f,peak=3200.f;
        check(RoadBrush(.00001f,k,peak)<0&&std::abs(RoadBrush(.00001f,k,peak)+.52f)<.0001f,
            "brush curve starts at the specified cornering stiffness");
        check(RoadBrush(3*peak/k,k,peak)==-peak&&RoadBrush(-9,k,peak)==peak&&
            RoadBrush(3,0,peak)==0&&RoadBrush(1,k,0)==0,"tire reaches the friction bound continuously");
        check(std::abs(SideRelaxation(15.f,1.f)-.679f)<.00001f&&
            SideRelaxation(10,.5f)<SideRelaxation(10,1.f)&&
            SideRelaxation(-70,1.f)==SideRelaxation(20.f,1.f),"relaxation length in metres and valid input range");
        for(int hz : {20,30,60,120}){
            float lag=0,last=0;
            const float dt=1.f/hz,share=load/9.81f;
            const float steady=RoadBrush(.04f,k,peak);
            bool stable=true;
            for(int frame=0;frame<hz;++frame){
                const float force=SideResponse(lag,.6f,15.f,dt,load,share,k/load,peak);
                stable&=std::isfinite(force)&&force<=last+.001f&&force>=steady-.003f;
                if(frame==0)stable&=force>steady*.90f&&force<0;
                last=force;
            }
            check(stable&&std::abs(last-steady)<.02f,"rolling contact builds side force toward the steady brush result");
            for(int frame=0;frame<hz;++frame)last=SideResponse(lag,-.6f,-15.f,dt,load,share,k/load,peak);
            check(std::abs(last+steady)<.02f,"reversal uses signed lateral motion independently of rolling direction");
            check(SideResponse(lag,1.f,15,dt,0,share,13,0)==0&&lag==0,"unloading clears tire memory");
        }
    }
    {
        auto Front=[](float speed,float grip,float height,int wheels) {
            return TerraSim::FrontServiceBrakeShare(speed,1.6f,grip,.54f,height,3.0f,wheels);
        };
        check(Front(10,.8f,.72f,4)>Front(10,.25f,.72f,4)&&Front(10,.8f,.72f,4)>.7f,
            "brake bias increases the front share as available deceleration transfers load forward");
        check(Front(-10,.8f,.72f,4)<.40f&&Front(10,.8f,1.05f,4)>Front(10,.8f,.72f,4),
            "reverse braking shifts load rearward and a tall chassis transfers more load");
        for(float direction:{-1.f,1.f}){
            const float low=Front(direction*.8001f,.8f,.72f,4),mid=Front(direction*1.65f,.8f,.72f,4);
            const float high=Front(direction*2.5f,.8f,.72f,4);
            check(std::abs(low-.5f)<.0001f&&std::abs(mid-low)>0&&std::abs(high-.5f)>std::abs(mid-.5f)&&
                std::abs(Front(direction*2.4999f,.8f,.72f,4)-high)<.0001f&&high==Front(direction*3,.8f,.72f,4),
                "brake bias ramps smoothly out of hill hold in either direction");
        }
        for(int wheels:{4,6}){
            const float atRest=Front(0,.8f,.72f,wheels),moving=Front(10,.8f,.72f,wheels);
            const float frontWheel=moving*.5f,rearWheel=(1-moving)/(wheels-2);
            check(std::abs(atRest-2.f/wheels)<.00001f&&std::abs(frontWheel*2+rearWheel*(wheels-2)-1)<.00001f,
                "bias preserves per-wheel hill hold and total service authority including tandem axles");
        }
        {
            const auto motor=[](float){return 300.f;};
            using TerraSim::Converter;
            const auto stall=Converter(0,750,6500,2200,300,motor);
            const auto cruise=Converter(3800,750,6500,2200,300,motor);
            const auto partial=Converter(0,750,6500,2200,300,[](float){return 75.f;});
            check(std::abs(stall.EngineRPM-2200)<.5f&&stall.TurbineNm==600.f,
                  "full-load stall fixes impeller speed and doubles torque with zero output power");
            check(std::abs(partial.EngineRPM-1100)<.5f&&partial.TurbineNm==150.f,
                  "quarter-load stall halves impeller speed");
            check(cruise.EngineRPM==3800.f&&cruise.TurbineNm==300.f,
                  "locked converter neither multiplies torque nor changes speed");
            const auto free=Converter(0,750,6500,2200,300,[](float){return 0.f;});
            check(free.EngineRPM==750&&free.TurbineNm==0,"a released throttle adds no driving torque");
            bool stable=true,bounded=true;
            float previous=stall.TurbineNm;
            for(int rpm=0;rpm<=4800;rpm+=5){
                const auto fluid=Converter(float(rpm),750,6500,2200,300,motor);
                stable&=fluid.EngineRPM>=rpm&&std::abs(fluid.TurbineNm-previous)<2.f;
                bounded&=fluid.TurbineNm>=300&&fluid.TurbineNm*rpm<=fluid.EngineRPM*300+.5f;
                previous=fluid.TurbineNm;
            }
            check(stable,"torque stays continuous through stator release and clutch lockup");
            check(bounded,"the turbine never creates power or drives its pump backward");
        }
        const float drag20=20*TerraSim::AirDragPerSpeed(20,.30f,2.0f);
        check(std::abs(drag20-147.f)<.001f&&std::abs(40*TerraSim::AirDragPerSpeed(40,.30f,2)-4*drag20)<.001f&&
            20*TerraSim::AirDragPerSpeed(20,.66f,5)>5*drag20,
            "quadratic aerodynamic drag distinguishes the car from a tall blunt expedition body");
    }
    for(float angle:{-.55f,.55f}){
        const float left=TerraSim::AckermannAngle(angle,0,-.8f,2.89f),right=TerraSim::AckermannAngle(angle,0,.8f,2.89f);
        const float leftRadius=2.89f/std::tan(left),rightRadius=2.89f/std::tan(right);
        check(std::abs((leftRadius-rightRadius)-1.6f)<.00001f,"front steering angles share a turn centre instead of scrubbing in parallel");
        const float rear=-angle*.25f;
        for(float side:{-.8f,.8f}){
            const float f=TerraSim::AckermannAngle(angle,rear,side,2.89f),r=TerraSim::AckermannAngle(rear,angle,side,-2.89f);
            check(std::abs(std::tan(f)/std::tan(angle)-std::tan(r)/std::tan(rear))<.00001f,"counter-steering rear axle shares the front axle turn centre");
        }
    }
    check(TerraSim::AutomaticGear(0,7,7000,100,6800)==0,"stationary wheelspin cannot shift first gear into a cruising ratio");
    check(TerraSim::AutomaticGear(3,7,3500,100,6800)==2,"hill stall downshifts despite spinning wheels");
    check(TerraSim::AutomaticGear(0,7,6000,6000,6800)==1,"road-speed acceleration still upshifts normally");
    check(TerraSim::AutomaticGear(1,7,6500,4200,6800)==1,"large wheelspin cannot trigger a road-speed upshift");
    check(TerraSim::AutomaticGear(7,7,6000,6000,6800)==7,"automatic transmission respects its top ratio");
    check(TerraSim::AutomaticGear(2,7,1400,1400,6800)==1,"low road speed requests a normal downshift");
    check(TerraSim::AutomaticGear(0,7,700,700,6800)==0,"automatic transmission retains first at idle");
    for(float dt:{1.f/30,1.f/60,1.f/120}){
        float locked=24,backward=-24,axle=24;
        for(float time=0;time<.2f;time+=dt){
            locked=TerraSim::BrakedWheelOmega(locked,22000,10,.42f,dt,3,4200,9000);
            backward=TerraSim::BrakedWheelOmega(backward,22000,-10,.42f,dt,3,4200,9000);
            axle=TerraSim::BrakedAxleOmega(axle,22000,18000,10,9,4200,3800,.42f,dt,6,18000);
        }
        check(locked==0,"service brake holds a wheel against the full moving-road contact reaction");
        check(backward==0,"braking holds in reverse without creating reverse wheel torque");
        check(axle==0,"locked differential brakes both contacts together");
        const float coast=TerraSim::LimitedWheelOmega(24,22000,10,.42f,dt,3,4200);
        check(std::abs(TerraSim::BrakedWheelOmega(24,22000,10,.42f,dt,3,4200,0)-coast)<.00001f,"zero braking retains the existing rolling solver");
    }
    {
        int direction=1;float held=0;bool release=false;TerraSim::DriverDemand demand;
        for(int i=0;i<60;++i)demand=TerraSim::DriverControls(direction,false,true,0,0,false,8,1.f/60,held,release);
        check(direction==1&&demand.Brake==1&&demand.Throttle==0,"S is a full brake while traveling forward");
        for(int i=0;i<180;++i)demand=TerraSim::DriverControls(direction,false,true,0,0,false,0,1.f/60,held,release);
        check(direction==-1&&demand.Throttle==1&&demand.Brake==0,"holding S after stopping selects reverse without releasing");
        TerraSim::DriverControls(direction,false,false,0,0,false,0,1.f/60,held,release);
        for(int i=0;i<40;++i)demand=TerraSim::DriverControls(direction,false,true,0,0,false,0,1.f/60,held,release);
        check(direction==-1&&demand.Throttle==1&&demand.Brake==0,"continued S maintains reverse drive");
        demand=TerraSim::DriverControls(direction,false,true,0,0,true,-5,1.f/60,held,release);
        check(demand.Brake==1&&demand.Throttle==0,"Space overrides reverse throttle");
        demand=TerraSim::DriverControls(direction,true,false,0,0,false,-5,1.f/60,held,release);
        check(direction==-1&&demand.Brake==1&&demand.Throttle==0,"W brakes while reversing");
        direction=1;release=false;
        demand=TerraSim::DriverControls(direction,true,false,1,0,true,15,1.f/60,held,release);
        check(demand.Brake==1&&demand.Throttle==0,"Space overrides held W and the accelerator trigger");
        demand=TerraSim::DriverControls(direction,false,false,1,.7f,false,15,1.f/60,held,release);
        check(demand.Brake==.7f&&demand.Throttle==0,"gamepad pedal brake has priority over drive");
    }
    for(float dt:{1.f/30,1.f/60,1.f/120}){
        int direction=1;float held=0;bool release=false;TerraSim::DriverDemand demand;
        for(int i=0;i<int(.5f/dt);++i)demand=TerraSim::DriverControls(direction,false,false,0,.6f,false,0,dt,held,release);
        check(direction==1&&demand.Brake>.5f&&demand.Throttle==0,"left trigger holds a stopped vehicle during reverse dwell");
        for(int i=0;i<int(.3f/dt)+1;++i)demand=TerraSim::DriverControls(direction,false,false,0,.6f,false,0,dt,held,release);
        demand=TerraSim::DriverControls(direction,false,false,0,.6f,false,0,dt,held,release);
        check(direction==-1&&std::abs(demand.Throttle-.6f)<.001f,"left trigger selects proportional reverse at every tested frame rate");
        for(int i=0;i<int(1.f/dt);++i)demand=TerraSim::DriverControls(direction,true,false,1,0,true,0,dt,held,release);
        check(direction==-1&&demand.Brake==1&&demand.Throttle==0,"Space suppresses gear selection while opposite input remains held");
        for(int i=0;i<int(.8f/dt)+1;++i)demand=TerraSim::DriverControls(direction,true,false,1,0,false,0,dt,held,release);
        check(direction==1&&demand.Throttle==1,"forward selection is symmetric after reverse stops");
        direction=1;held=.60f;
        demand=TerraSim::DriverControls(direction,false,true,0,0,false,.3f,dt,held,release);
        check(direction==1&&held==0,"rolling beyond the stop threshold resets reverse dwell");
        const float drive=TerraSim::RevLimitedTorque(10000,3,3,dt,9,420,200);
        const float omega=TerraSim::LimitedWheelOmega(3+(drive-200)*dt/3,20000,0,.42f,dt,3,1000);
        check(omega<=9.00001f&&omega>8.99f,"powered wheelspin reaches but cannot overshoot redline at different frame rates");
    }
    for(float dt:{1.f/20,1.f/30,1.f/60,1.f/120})for(float direction:{1.f,-1.f}){
        // A loaded locked shaft already at redline must retain its contact
        // reaction torque. It must not coast every other frame just because
        // engine RPM reached the cap. Unequal contacts represent one lightly
        // loaded wheel during a slow cross-axle climb.
        constexpr float radius=.4154f,inertia=6,maxOmega=8.948f,drag=60;
        constexpr float c0=3000,c1=650,limit0=5000,limit1=750,requested=4000;
        const float v0=direction*.4f,v1=direction*.1f;
        const float reactionAtLimit=radius*(std::clamp(c0*(direction*maxOmega*radius-v0),-limit0,limit0)+
                                           std::clamp(c1*(direction*maxOmega*radius-v1),-limit1,limit1));
        float omega=direction*maxOmega,minimumGrip=limit0+limit1,maximumOmega=0,maximumResidual=0,maximumDrive=0;
        for(int frame=0;frame<int(2/dt);++frame){
            const float previous=omega;
            const float drive=TerraSim::RevLimitedTorque(direction*requested,previous,inertia,dt,maxOmega,reactionAtLimit,direction*drag);
            omega=TerraSim::BrakedAxleOmega(previous+drive*dt/inertia,c0,c1,v0,v1,limit0,limit1,radius,dt,inertia,drag);
            const float force0=std::clamp(c0*(omega*radius-v0),-limit0,limit0),force1=std::clamp(c1*(omega*radius-v1),-limit1,limit1);
            minimumGrip=std::min(minimumGrip,direction*(force0+force1));
            maximumOmega=std::max(maximumOmega,std::abs(omega));
            maximumDrive=std::max(maximumDrive,std::abs(drive));
            maximumResidual=std::max(maximumResidual,std::abs(inertia*(omega-previous)/dt+(force0+force1)*radius+direction*drag-drive));
        }
        check(maximumOmega<=maxOmega+.0001f,"loaded locked shaft respects redline forward and reverse at 20/30/60/120 FPS");
        check(minimumGrip>(limit0+limit1)*.995f,"loaded locked shaft retains sustained traction at its RPM cap");
        check(maximumResidual<.03f,"sustained locked drive conserves wheel inertia, tire reaction and drag torque");
        check(maximumDrive<=requested+.001f,"redline contact support never exceeds requested engine torque");
    }
    for(float phase:{0.f,.03f,.0625f}){
        float area=0;for(int cell=-5;cell<=5;++cell)area+=TerraSim::FootprintCoverage(cell*.125f-phase,.05f,.0625f)*.125f;
        check(std::abs(area-.10f)<.000001f,"short tire footprints conserve covered area at every grid phase");
    }
    check(std::abs(TerraUnits::MPH(44.704f)-100)<.001f,"speed displays miles per hour");
    check(std::abs(TerraUnits::Feet(.3048f)-1)<.00001f,"distance displays feet");
    check(std::abs(TerraUnits::Inches(.0254f)-1)<.00001f,"small lengths display inches");
    check(std::abs(TerraUnits::Pounds(.45359237f)-1)<.00001f,"weight displays pounds");
    check(std::abs(TerraUnits::PoundsForce(4.4482216f)-1)<.00001f,"winch force displays pounds force");
    const float roadPatch=TerraSim::FootprintLength(5200,37,.285f,.42f,false);
    check(TerraSim::FootprintLength(5200,16,.285f,.42f,false)>roadPatch*1.4f,"airing down expands actual soil footprint");
    check(TerraSim::FootprintLength(5200,16,.285f,.42f,true)==1.35f,"tracks retain their full supported length");
    check(TerraSim::PressureGrip(16,37,true,false)>1.1f&&TerraSim::PressureGrip(16,37,false,false)<1,"low pressure trades road precision for loose terrain grip");
    check(TerraSim::LongitudinalContactScale(0)==5&&TerraSim::LongitudinalContactScale(1)==10,
          "pure pavement and off-road tire stiffness retain their authored limits");
    check(TerraSim::TrackGripScale(0)==.84f&&TerraSim::TrackGripScale(1)==1.5f,
          "pure snow and non-snow track grip retain their authored limits");
    check(TerraSim::LongitudinalContactScale(-.1f)==5&&TerraSim::LongitudinalContactScale(1.1f)==10&&
          TerraSim::TrackGripScale(-.1f)==.84f&&TerraSim::TrackGripScale(1.1f)==1.5f,
          "contact response stays bounded outside the coverage range");
    check(TerraSim::TrackGripScale(.49f)<TerraSim::TrackGripScale(.51f)&&
          TerraSim::TrackGripScale(.51f)-TerraSim::TrackGripScale(.49f)<.014f,
          "track grip changes continuously as snow becomes the dominant surface");
    for(float dt:{1.f/20,1.f/30,1.f/60}){
        constexpr float load=5000, mass=500, speed=12, slipSpeed=1, lateral=1000, limit=4000;
        const auto force=[&](float pavement){
            const float stiffness=TerraSim::ContactStiffness(
                load*TerraSim::LongitudinalContactScale(pavement)/speed,mass,dt);
            return TerraSim::CombinedTireForces(stiffness*slipSpeed,lateral,limit,limit).Longitudinal;
        };
        const float offRoad=force(0),road=force(1),before=force(.49f),after=force(.51f);
        check(offRoad<before&&before<after&&after<road&&after-before<(road-offRoad)*.03f,
              "braking and drive force build gradually across a mixed pavement contact");
    }
    const float grip=TerraSim::TerrainGrip(.6f,5000,5000,37,37,true,false,0,0,0,10);
    check(TerraSim::TerrainGrip(.6f,5000,5000,37,37,true,false,0,2,0,10)<grip,"sustained wheelspin churns loose soil");
    check(TerraSim::TerrainGrip(.6f,5000,5000,37,37,true,false,0,0,.4f,15)<grip,"standing water reduces high speed tire grip");
    check(TerraSim::TerrainGrip(.6f,10000,5000,37,37,true,false,0,0,0,10)<grip,"overloaded tires lose friction coefficient");
    check(TerraSim::RutResistance(.15f,.42f,.8f,0,false)>TerraSim::RutResistance(.15f,.42f,.8f,1,false),"packing reduces repeated-pass rut resistance");
    check(TerraSim::RutResistance(.15f,.42f,.8f,0,true)<TerraSim::RutResistance(.15f,.42f,.8f,0,false),"tracks reduce bulldozing resistance");
    const float spin=TerraSim::LimitedWheelOmega(100,50000,2,.42f,1.f/60,3,1000);
    check(spin>90&&std::abs(3*(100-spin)/(.42f/60)-1000)<.02f,"traction limit permits real wheelspin and bounds reaction force");
    check(std::abs(TerraSim::LimitedWheelOmega(-100,50000,-2,.42f,1.f/60,3,1000)+spin)<.0001f,"limited wheel solver is symmetric in reverse");
    const float coupled=TerraSim::LimitedAxleOmega(12,22000,18000,3,5,1500,2500,.42f,1.f/60,6);
    const float f0=std::clamp(22000*(coupled*.42f-3),-1500.f,1500.f),f1=std::clamp(18000*(coupled*.42f-5),-2500.f,2500.f);
    check(std::abs(coupled+(f0+f1)*.42f/60/6-12)<.0001f,"locked shaft conserves angular momentum across unequal tire contacts");
    TerraSim::UpgradeSetup build;
    auto stock=TerraSim::Tune(build,false,true);
    check(stock.Power==1&&stock.Mass==1&&stock.Travel==0&&stock.Grip==1,"stock tuning preserves the baseline");
    for(int stage=1;stage<=3;++stage){
        for(int &s:build.Stage)s=stage;
        auto t=TerraSim::Tune(build,false,true);
        check(t.Power>stock.Power&&t.Grip>stock.Grip&&t.Travel>stock.Travel,"every stage adds power traction and articulation");
        check(t.Damping>stock.Damping&&t.WheelInertia<stock.WheelInertia,"every stage changes suspension damping and wheel response");
        check(t.Damage<stock.Damage&&t.Drag<stock.Drag&&t.Mass<stock.Mass,"every stage improves impact survival and power to weight");
        check(t.Winch>stock.Winch&&t.WaterDepth>stock.WaterDepth,"electrical stages improve actual recovery and water limits");
        stock=t;
    }
    build={};build.Stage[TerraSim::Electrical]=3;
    auto ev=TerraSim::Tune(build,true,true),ice=TerraSim::Tune(build,false,true),unsupported=TerraSim::Tune(build,false,false);
    check(ev.ElectricalPower>1.25f&&ice.ElectricalPower==1,"EV inverter upgrades affect propulsion without adding ICE horsepower");
    check(unsupported.Winch==1&&unsupported.WaterDepth==.25f,"unsupported electrical upgrades do not alter the vehicle");
    build={};build.Stage[TerraSim::Engine]=3;
    auto engine=TerraSim::Tune(build,false,true);
    check(engine.Power>1.6f&&engine.Grip==1&&engine.Damage==1,"one category does not secretly upgrade unrelated systems");
    build.Stage[TerraSim::Engine]=999;build.Stage[TerraSim::Tires]=-8;
    auto sanitized=TerraSim::Tune(build,false,true);
    check(sanitized.Power==engine.Power&&sanitized.Grip==1,"out of range saved stages are clamped safely");
    check(TerraSim::Electrical==6&&TerraSim::Drivetrain==7&&TerraSim::Differentials==8&&TerraSim::Portals==9&&TerraSim::EVSwap==10&&TerraSim::TireAir==11&&TerraSim::CenterDifferential==12&&TerraSim::TireSize==13&&TerraSim::PartCount==14,"persistent original upgrade indices remain unchanged while electric, tire air, center and diameter append at ten through thirteen");
    const TerraSim::FactoryDrivetrain factories[]={
        {true,false,false,true,true,4}, {true,false,false,true,true,3.06f},
        {false,false,true,false,false,1}, {false,false,false,false,false,1},
        {true,true,false,true,true,1}, {true,true,false,false,false,1}};
    for(const auto factory:factories){
        TerraSim::UpgradeSetup setup;
        const auto base=TerraSim::ResolveDriveCapabilities(setup,factory);
        check(base.FourDrive==factory.FourDrive&&base.LowRatio==factory.LowRatio&&base.FrontLocker==factory.FrontLocker&&base.RearLocker==factory.RearLocker,"factory driveline and lockers survive stock upgrade stage");
        check(TerraSim::DrivenAxle(base,false,factory.FrontPrimary),"stock primary axle remains driven");
        check(TerraSim::DrivenAxle(base,false,!factory.FrontPrimary)==factory.Permanent,"permanent AWD cannot be disabled and two-wheel mode retains its proper axle");
        setup.Stage[TerraSim::Drivetrain]=1;
        auto converted=TerraSim::ResolveDriveCapabilities(setup,factory);
        check(converted.FourDrive&&converted.LowRatio==factory.LowRatio,"drivetrain stage one adds missing high drive without inventing low range");
        check(TerraSim::DrivenAxle(converted,true,true)&&TerraSim::DrivenAxle(converted,true,false),"converted high drive supplies both actual axles");
        setup.Stage[TerraSim::Drivetrain]=2;converted=TerraSim::ResolveDriveCapabilities(setup,factory);
        check(converted.LowRatio>=2.5f&&converted.LowRatio>=factory.LowRatio,"stage two adds selectable low range without weakening factory gearing");
        setup.Stage[TerraSim::Drivetrain]=3;converted=TerraSim::ResolveDriveCapabilities(setup,factory);
        check(converted.LowRatio>=3.5f&&converted.LowRatio>=factory.LowRatio,"crawler stage retains stronger factory low gearing");
        setup.Stage[TerraSim::Differentials]=1;converted=TerraSim::ResolveDriveCapabilities(setup,factory);
        check(factory.FrontPrimary?converted.FrontLocker:converted.RearLocker,"first locker upgrade powers the primary driven axle");
        setup.Stage[TerraSim::Differentials]=2;converted=TerraSim::ResolveDriveCapabilities(setup,factory);
        check(converted.FrontLocker&&converted.RearLocker,"second locker stage equips both axles");
        check(converted.HardwareMass>=25,"added hardware contributes chassis mass");
    }
    TerraSim::UpgradeSetup portals;
    auto previous=TerraSim::Tune(portals,false,true);
    for(int stage=1;stage<=3;stage++){
        portals.Stage[TerraSim::Portals]=stage;auto t=TerraSim::Tune(portals,false,true);
        check(t.PortalLift>previous.PortalLift&&t.Lift==t.PortalLift&&t.PortalReduction>previous.PortalReduction,"portal stages increase real body clearance and wheel-end reduction");
        check(t.HardwareMass>previous.HardwareMass&&t.RotatingMass>previous.RotatingMass&&t.DriveEfficiency<previous.DriveEfficiency,"larger portal hardware has weight inertia and efficiency tradeoffs");
        check(1/t.PortalReduction<1/previous.PortalReduction,"portal reduction trades maximum geared speed for wheel torque");
        check(t.Power==1&&t.Travel==0&&t.TireRadius==1,"portal conversion does not secretly change engine suspension travel or tires");
        previous=t;
    }
    const auto lsd=TerraSim::LimitedSlipTorque(2000,1800,600),reverseLsd=TerraSim::LimitedSlipTorque(-2000,1800,600),liftedLsd=TerraSim::LimitedSlipTorque(2000,1800,0);
    check(lsd.Left>lsd.Right&&lsd.Left<=3*lsd.Right+.001f&&std::abs(lsd.Left+lsd.Right-2000)<.001f,"unlocked competition differentials bias torque within their three-to-one ratio");
    check(reverseLsd.Left==-lsd.Left&&reverseLsd.Right==-lsd.Right,"limited-slip bias remains symmetric in reverse");
    check(liftedLsd.Left+liftedLsd.Right<=120.001f,"unlocked limited slip does not behave as a hard locker with an airborne tire");
    TerraSim::UpgradeSetup compounds;
    for(int stage=0;stage<=3;++stage){
        compounds.Stage[TerraSim::Tires]=stage;
        auto tire=TerraSim::Tune(compounds,false,true);
        check(tire.TireRadius==1&&tire.TireWidth>=1&&tire.Grip>=1,"compound changes leave the factory tire diameter unchanged");
    }
    double legacy[]={3,2,1,0,2,1,3};TerraSim::UpgradeSetup migrated;
    check(TerraSim::DecodeUpgradeStages(legacy,7,1,true,migrated)&&migrated.Stage[TerraSim::Engine]==2&&migrated.Stage[TerraSim::Portals]==0,"v1 seven-category saves migrate with new hardware stock");
    check(TerraSim::DecodeUpgradeStages(legacy,7,2,false,migrated)&&migrated.Stage[TerraSim::Electrical]==0&&migrated.Stage[TerraSim::Drivetrain]==0,"v2 saves retain supported categories and zero missing hardware");
    double modern[]={0,1,2,3,0,1,2,1,2,3};
    check(TerraSim::DecodeUpgradeStages(modern,10,3,true,migrated)&&migrated.Stage[TerraSim::Portals]==3&&migrated.Stage[TerraSim::EVSwap]==0&&migrated.Stage[TerraSim::TireAir]==0,"v3 saves retain all ten original categories and default electric and tire air to stock");
    for(double bad:{-1.,4.,.5,std::numeric_limits<double>::infinity(),std::numeric_limits<double>::quiet_NaN()}){
        modern[7]=bad;const auto before=migrated;
        check(!TerraSim::DecodeUpgradeStages(modern,10,3,true,migrated)&&migrated.Stage[TerraSim::Portals]==before.Stage[TerraSim::Portals]&&migrated.Stage[TerraSim::Drivetrain]==before.Stage[TerraSim::Drivetrain],"malformed stage data is rejected without partial save mutation");
    }
    check(!TerraSim::DecodeUpgradeStages(legacy,7,3,true,migrated)&&!TerraSim::DecodeUpgradeStages(legacy,7,11,true,migrated),"wrong stage count and unknown save versions are rejected");
    check(TerraSim::UpgradeStageCountForVersion(1)==7&&TerraSim::UpgradeStageCountForVersion(2)==7&&TerraSim::UpgradeStageCountForVersion(3)==10&&TerraSim::UpgradeStageCountForVersion(4)==12,"save version lengths remain explicit rather than inheriting the current part count");
    double electricBuild[]={0,1,2,3,0,1,2,1,2,3,3,2};
    check(TerraSim::DecodeUpgradeStages(electricBuild,12,4,true,migrated)&&migrated.Stage[TerraSim::EVSwap]==3&&migrated.Stage[TerraSim::TireAir]==2&&migrated.Stage[TerraSim::Portals]==3&&migrated.Stage[TerraSim::Engine]==1,"v4 saves retain conversion and tire air alongside every original hardware category");
    check(TerraSim::DecodeUpgradeStages(electricBuild,12,4,true,migrated,true)&&migrated.Stage[TerraSim::EVSwap]==0&&migrated.Stage[TerraSim::TireAir]==2&&migrated.Stage[TerraSim::Portals]==3&&migrated.Stage[TerraSim::Engine]==1,"legacy factory EV conversions migrate safely to factory motors while retaining all other upgrade slots");
    check(TerraSim::UpgradeStageCountForVersion(5)==12&&TerraSim::DecodeUpgradeStages(electricBuild,12,5,true,migrated,true)&&migrated.Stage[TerraSim::EVSwap]==3,"v5 records an explicit factory EV to gasoline conversion without losing its stage");
    check(TerraSim::DecodeUpgradeStages(electricBuild,12,5,true,migrated,false)&&migrated.Stage[TerraSim::EVSwap]==3,"v5 keeps combustion donor quad motor swaps independent from gasoline conversion semantics");
    for(int part:{int(TerraSim::EVSwap),int(TerraSim::TireAir)}){
        const double original=electricBuild[part];
        for(double bad:{-1.,4.,.5,std::numeric_limits<double>::infinity(),std::numeric_limits<double>::quiet_NaN()}){
            electricBuild[part]=bad;const auto before=migrated;
            const bool rejected=!TerraSim::DecodeUpgradeStages(electricBuild,12,4,true,migrated);
            bool unchanged=true;for(int i=0;i<TerraSim::PartCount;++i)unchanged&=migrated.Stage[i]==before.Stage[i];
            check(rejected&&unchanged,"invalid electric or air stage rejects the complete v4 build atomically");
        }
        electricBuild[part]=original;
    }
    check(!TerraSim::DecodeUpgradeStages(electricBuild,10,4,true,migrated)&&!TerraSim::DecodeUpgradeStages(electricBuild,12,3,true,migrated),"v4 truncated rows and v3 rows with appended undeclared fields reject without partial migration");
    check(TerraSim::ValidSupport(.25f,-.3f,.57f,1),"upright support within suspension travel");
    check(!TerraSim::ValidSupport(-1,-.3f,.57f,1),"ground behind the suspension cannot support a rolled car");
    check(!TerraSim::ValidSupport(5,-.3f,.57f,1),"airborne wheel cannot reach distant ground");
    check(!TerraSim::ValidSupport(.25f,-.3f,.57f,-1),"back-facing surface cannot supply tire grip");
    check(!TerraSim::ValidSupport(std::numeric_limits<float>::quiet_NaN(),-.3f,.57f,1),"invalid suspension result rejected");
    auto open=TerraSim::SplitAxleTorque(3000,2000,0,false);
    auto locked=TerraSim::SplitAxleTorque(3000,2000,0,true);
    check(open.left==open.right&&open.left<=12,"open axle loses traction when one wheel lifts");
    check(locked.left==3000&&locked.right==0,"locked axle transfers torque to the loaded wheel");
    auto reverseLock=TerraSim::SplitAxleTorque(-3000,500,1500,true);
    check(reverseLock.left==-750&&reverseLock.right==-2250,"reverse locked torque conserves requested torque");
    auto equal=TerraSim::SplitAxleTorque(800,2000,2000,false);
    check(equal.left==400&&equal.right==400,"balanced open axle delivers requested torque");
    for(float dt:{1.f/30,1.f/60,1.f/120}){
        float omega=0;
        for(int i=0;i<300;i++)omega=TerraSim::WheelOmega(omega,50000,12,.42f,dt,3);
        check(std::isfinite(omega)&&std::abs(omega*.42f-12)<.0001f,"implicit wheel converges without high-stiffness oscillation");
        float reverse=0;
        for(int i=0;i<300;i++)reverse=TerraSim::WheelOmega(reverse,50000,-12,.42f,dt,3);
        check(std::abs(reverse+omega)<.0001f,"reverse rotation is symmetric");
    }
    for(float slip:{0.f,.4f,1.f}){
        float tires=TerraSim::SoilTarget(.6f,5000,.285f,.20f,slip);
        float tracks=TerraSim::SoilTarget(.6f,5950,.48f,1.35f,slip);
        check(tracks>0&&tracks<tires*.5f,"tracks float better despite added mass");
    }
    check(TerraSim::SoilTarget(0,10000,.3f,.2f,1)==0,"rigid surfaces cannot excavate");
    for(float speed:{1.f,4.f,12.f}){
        const float passage=.20f/speed;
        const float response=TerraSim::SoilResponse(passage,speed,.20f,0,0);
        check(response>.94f,"a rolling footprint compacts soft ground during one passing contact");
        float remaining=1;
        for(int frame=0;frame<12;++frame)remaining*=1-TerraSim::SoilResponse(passage/12,speed,.20f,0,0);
        check(std::abs((1-remaining)-response)<.00001f,"soil response is stable when the same contact is split into substeps");
    }
    check(TerraSim::SoilTarget(.6f,9000,.32f,.2f,0)>TerraSim::SoilTarget(.6f,3000,.32f,.2f,0),"heavy axles compact deeper snow than light axles without requiring tire spin");
    check(TerraSim::SoilResponse(.04f,2,.2f,0,.9f)<TerraSim::SoilResponse(.04f,2,.2f,0,0),"previously packed ground resists further disturbance");
    for(float sink:{.14f,.30f,.48f})for(float slip:{0.f,1.5f}){
        const auto patch=TerraSim::SoftSoilFootprint(.10f,5500,.32f,.4154f,sink,slip,0);
        const float arc=2*std::sqrt(2*.4154f*patch.Depth-patch.Depth*patch.Depth);
        check(patch.Length>.20f&&patch.Length<.831f&&patch.Depth>0&&patch.Depth<sink,"soft soil contact expands beyond the hard-road patch while respecting the layer");
        check(std::abs(patch.Depth-TerraSim::SoilTarget(sink,5500,.32f,patch.Length,slip))<.000001f&&std::abs(arc-patch.Length)<.002f,"soft contact area and pressure-dependent sink solve the same rolling-circle geometry");
    }
    const auto rigidPatch=TerraSim::SoftSoilFootprint(.12f,5500,.32f,.4154f,0,0,0);
    check(rigidPatch.Length==.12f&&rigidPatch.Depth==0,"rigid ground retains its carcass pressure footprint");
    const auto trackPatch=TerraSim::SoftSoilFootprint(1.35f,5500,.48f,.4154f,.30f,1,0);
    check(trackPatch.Length==1.35f&&trackPatch.Depth>0,"flotation tracks retain their full supported length without an artificial tire arc");
    const auto deepPatch=TerraSim::SoftSoilFootprint(.10f,5500,.32f,.4154f,.30f,1,0,.15f);
    check(deepPatch.Length>1.2f*.4154f,"a tire in an existing deep rut works the leading rolling-envelope wall instead of only digging its centre");
    const auto unloadedPatch=TerraSim::SoftSoilFootprint(.10f,0,.32f,.4154f,.30f,1,0);
    check(unloadedPatch.Length==.10f&&unloadedPatch.Depth==0,"unsupported tires cannot create a soft-contact sink target");
    for(float depth:{.015f,.08f,.18f,.32f}){
        const float halfWidth=.16f,outer=TerraSim::GrooveOuterHalfWidth(halfWidth,depth),core=halfWidth*.64f;
        check(TerraSim::GrooveCrossSection(0,halfWidth,depth)==1&&TerraSim::GrooveCrossSection(outer+.001f,halfWidth,depth)==0,"tire groove has a loaded floor and an exact undisturbed outer boundary");
        float peakSlope=0,previous=1;bool monotone=true,symmetric=true;
        for(int i=1;i<=1000;++i){const float x=outer*i/1000.f,value=TerraSim::GrooveCrossSection(x,halfWidth,depth);
            monotone&=value<=previous+.00001f&&value>=0;
            symmetric&=std::abs(value-TerraSim::GrooveCrossSection(-x,halfWidth,depth))<.00001f;
            peakSlope=std::max(peakSlope,std::abs(value-previous)*depth/(outer/1000.f));previous=value;}
        check(monotone&&symmetric,"rounded tire walls are symmetric and cannot introduce secondary crater teeth");
        const float e=.0002f;
        const float innerSlope=std::abs(TerraSim::GrooveCrossSection(core+e,halfWidth,depth)-TerraSim::GrooveCrossSection(core-e,halfWidth,depth))/(2*e);
        const float outerSlope=std::abs(TerraSim::GrooveCrossSection(outer+e,halfWidth,depth)-TerraSim::GrooveCrossSection(outer-e,halfWidth,depth))/(2*e);
        check(innerSlope<.003f&&outerSlope<.015f,"quintic walls meet the floor and undisturbed ground with flat tangents");
        check(std::isfinite(peakSlope)&&peakSlope<4.5f,"deep soil groove walls remain finite instead of vertical grid cliffs");
    }
    for(int surface:{0,2,3,5,6}){
        const float depth=TerraSim::SoilTarget(surface==6?.6f:surface==5?.28f:.36f,5500,.32f,.30f,.08f);
        const auto bank=TerraSim::SoilBankShape(surface,.32f,depth,.8f,.08f);
        check(bank.fraction>0&&bank.fraction<1&&bank.width>=.14f&&bank.height>0&&bank.height<.1016f,"rolling bank budget and repose cap stay bounded for each loose surface");
        const float inner=TerraSim::GrooveOuterHalfWidth(.16f,depth);
        check(TerraSim::SoilBankProfile(inner,inner,bank.width)==0&&TerraSim::SoilBankProfile(inner+bank.width,inner,bank.width)==0&&std::abs(TerraSim::SoilBankProfile(inner+bank.width*.5f,inner,bank.width)-1)<.00001f,"side banks have compact support and a single smooth unit peak");
        float integral=0,peakSlope=0,previous=0;
        for(int i=1;i<=1000;++i){const float value=TerraSim::SoilBankProfile(inner+bank.width*i/1000.f,inner,bank.width);
            integral+=value*bank.width/1000.f;peakSlope=std::max(peakSlope,std::abs(value-previous)*bank.height/(bank.width/1000.f));previous=value;}
        check(std::abs(integral-bank.width*(16.f/35.f))<.00001f,"side bank cross-section has a stable integrable displacement envelope");
        check(peakSlope<1.7f,"ordinary rolling side banks cannot turn into tire-high pointed mounds");
    }
    const auto snowBank=TerraSim::SoilBankShape(6,.32f,.18f,.8f,.08f),sandBank=TerraSim::SoilBankShape(5,.32f,.18f,.8f,.08f);
    check(snowBank.fraction<sandBank.fraction*.4f&&snowBank.height<sandBank.height,"snow compacts pore volume and leaves lower banks than displaced sand");
    check(TerraSim::SoilBankShape(0,.32f,.02f,0,0).fraction<TerraSim::SoilBankShape(0,.32f,.02f,1,0).fraction,"firm dirt compresses with a light trail while loose dirt bunches sideways");
    for(int surface:{0,2,3,5,6}){
        float w[7]={};w[surface]=1;
        const auto a=TerraSim::SoilBankShape(surface,.32f,.09f,.65f,.9f),b=TerraSim::BlendedSoilBank(w,.32f,.09f,.65f,.9f);
        check(a.fraction==b.fraction&&a.width==b.width&&a.height==b.height,"pure terrain keeps its own compaction budget and bank dimensions");
    }
    for(int other:{2,3,5,6}){
        bool bounded=true,continuous=true;TerraSim::SoilBank last{};
        const auto a=TerraSim::SoilBankShape(0,.32f,.09f,.65f,.9f),b=TerraSim::SoilBankShape(other,.32f,.09f,.65f,.9f);
        for(int i=0;i<=100;++i){float w[7]={};w[0]=1-i*.01f;w[other]=i*.01f;
            const auto bank=TerraSim::BlendedSoilBank(w,.32f,.09f,.65f,.9f);
            bounded&=bank.fraction>=std::min(a.fraction,b.fraction)-.00001f&&bank.fraction<=std::max(a.fraction,b.fraction)+.00001f&&bank.height>0&&bank.height<.1016f;
            if(i)continuous&=std::abs(bank.fraction-last.fraction)<.0081f&&std::abs(bank.width-last.width)<.002f&&std::abs(bank.height-last.height)<.001f;
            last=bank;
        }
        check(bounded,"mixed shoulders cannot create a larger displacement budget than either loose material");
        check(continuous,"compaction and repose vary continuously through each dirt to soft-terrain fringe");
    }
    float rigidCover[7]={};rigidCover[1]=.4f;rigidCover[4]=.6f;
    const auto rigidBank=TerraSim::BlendedSoilBank(rigidCover,.32f,.09f,.65f,.9f);
    check(rigidBank.fraction==0&&rigidBank.width==0&&rigidBank.height==0,"hard substrate contributes no loose displaced soil");
    bool formsBounded=true,formsContinuous=true,formsReproducible=true,formsCrossMaterials=true;
    float rangeMin=10,rangeMax=-10;
    for(int i=0;i<1400;++i){const float x=-39975.f+i*57.13f,y=std::sin(i*1.71f)*39000.f;
        const auto a=TerraSoil::Variation(x,y,0,1,.9f,.3f),b=TerraSoil::Variation(x+.125f,y,0,1,.9f,.3f),c=TerraSoil::Variation(x,y,0,1,.9f,.3f);
        formsBounded&=a.Strength>=.93f&&a.Strength<=1.07f&&a.BankWidth>=.74f&&a.BankWidth<=1.26f&&a.Height>=.66f&&a.Height<=.98f&&a.Weight>=.58f&&a.Weight<=1.42f&&a.Lobe>=0&&a.Lobe<=1;
        formsContinuous&=std::abs(a.Strength-b.Strength)<.001f&&std::abs(a.BankWidth-b.BankWidth)<.003f;
        formsReproducible&=a.Strength==c.Strength&&a.BankWidth==c.BankWidth&&a.Lobe==c.Lobe;
        for(int s:{2,3,5,6}){const auto d=TerraSoil::Variation(x,y,s,1,.9f,.3f);formsCrossMaterials&=a.Strength==d.Strength&&a.Wall==d.Wall&&a.BankWidth==d.BankWidth&&a.Height==d.Height&&a.Weight==d.Weight;}
        rangeMin=std::min(rangeMin,a.BankWidth);rangeMax=std::max(rangeMax,a.BankWidth);
    }
    check(formsBounded,"aperiodic bank and floor fields retain their physical amplitude bounds");
    check(formsContinuous,"immutable world fields have no short grid-scale floor or shoulder jumps");
    check(formsReproducible,"same soil work repeats exactly without per-stamp random height");
    check(formsCrossMaterials,"soft material boundaries do not restart the floor or shoulder spatial phase");
    check(rangeMax-rangeMin>.25f,"physical shoulder width has visible coherent variation across the world");
    for(float frameStep:{1.f/20,1.f/30,1.f/60,1.f/120})for(float phase:{0.f,.021f,.046f}){
        // Independent sampled strip: a continuously rolling contact crosses
        // grid phases at four simulation rates. This does not assert the
        // implementation's own target, but bounds the final longitudinal
        // roughness and minimum supported depth of the resulting profile.
        constexpr float cell=.0625f,speed=2.f,patch=.30f;
        const float target=TerraSim::SoilTarget(.6f,5500,.32f,patch,.08f);
        std::vector<float> height(97,0),packing(97,0);
        float previousPosition=-3.f+phase,previousTime=0;
        for(int frame=1;frame<=int(6.f/speed/frameStep)+1;++frame){
            const float now=std::min(6.f/speed,frame*frameStep),position=-3.f+phase+now*speed;
            const int substeps=std::max(1,int(std::ceil(std::abs(position-previousPosition)/cell)));
            for(int s=1;s<=substeps;++s){
                const float center=previousPosition+(position-previousPosition)*s/substeps,dt=(now-previousTime)/substeps;
                for(int i=0;i<int(height.size());++i){const float x=-3.f+i*cell;
                    const float edge=TerraSim::FootprintCoverage(x-center,patch*.5f,cell*.5f)*TerraSim::GrooveCrossSection(0,.16f,target);
                    const float response=TerraSim::SoilResponse(dt*edge,speed,patch,.08f,packing[i]);
                    height[i]-=TerraSim::SoilCutDepth(height[i],target,1,response);
                    packing[i]=std::clamp(packing[i]+(1-packing[i])*response,0.f,1.f);
                }
            }
            previousPosition=position;previousTime=now;
        }
        float minimum=1,peakStep=0,peakCurvature=0;
        // Ignore contact entry/exit, which are intentionally rounded ramps.
        for(int i=12;i<84;++i){minimum=std::min(minimum,-height[i]);
            peakStep=std::max(peakStep,std::abs(height[i]-height[i-1]));
            peakCurvature=std::max(peakCurvature,std::abs(height[i+1]-2*height[i]+height[i-1]));}
        check(minimum>target*.86f,"swept rolling snow footprint converges to its calibrated loaded target across frame rates and grid phases");
        check(peakStep<.018f&&peakCurvature<.025f,"swept groove avoids repeated longitudinal crater teeth across frame rates and grid phases");
    }
    for(float dt:{1.f/20,1.f/30,1.f/60,1.f/120}){
        const float staticMud=TerraSim::SoilTarget(.36f,5500,.32f,.10f,0);
        const float instantSpin=TerraSim::SoilTarget(.36f,5500,.32f,.10f,1.5f);
        check(staticMud>.05f&&staticMud<.09f,"ordinary static mud compression stays below running-board clearance rather than half the dig layer");
        check(instantSpin>staticMud&&instantSpin<.15f,"brief wheelspin cannot instantly excavate the full loose layer");
        float dose=0;
        for(int i=0;i<int(12.f/dt);++i)dose=TerraSim::SoilChurnDose(dose,2,0,dt,1);
        check(dose>.99f&&TerraSim::SoilTarget(.36f,5500,.32f,.10f,2,dose)>.35f,"sustained stationary shear work can reach the full available mud depth");
        float brief=0;
        for(int i=0;i<int(.10f/dt);++i)brief=TerraSim::SoilChurnDose(brief,2,2,dt,1);
        check(brief<.01f&&TerraSim::SoilTarget(.36f,5500,.32f,.10f,2,brief)<.145f,"a passing high-slip tire leaves a groove instead of an instant deep pit");
        check(TerraSim::SoilChurnDose(.2f,0,0,10,1)==.2f&&TerraSim::SoilChurnDose(.2f,2,0,10,0)==.2f,"parking and zero footprint exposure add no shear-dose excavation");
        float load=0;
        for(int i=0;i<int(2.f/dt);++i)load=TerraSim::FilteredSoilLoad(load,5000,dt);
        check(std::abs(load-5000)<.01f,"supported soil load converges consistently at 20/30/60/120 FPS");
        float low=10000,high=0;
        for(int i=0;i<int(2.f/dt);++i){load=TerraSim::FilteredSoilLoad(load,i%2?10000:0,dt);if(i>int(1.f/dt)){low=std::min(low,load);high=std::max(high,load);}}
        check(high-low<2600&&low>3600&&high<6400,"soil-only load response does not chase alternating contact spikes");
        const float previous=load;
        load=TerraSim::FilteredSoilLoad(load,0,.5f);
        check(load<previous*.01f,"unsupported soil history decays instead of preserving stale load");
    }
    for(float dt:{1.f/20,1.f/30,1.f/60,1.f/120})for(float speed:{2.f,6.f,12.f})for(float phase:{0.f,.021f,.046f}){
        constexpr float cell=.0625f,patch=.10f;
        const float target=TerraSim::SoilTarget(.6f,5500,.32f,patch,.08f);
        std::vector<float> height(161,0),packing(161,0);
        float previous=-5.f+phase,lastTime=0;
        for(int frame=1;frame<=int(10.f/speed/dt)+1;++frame){
            const float time=std::min(10.f/speed,frame*dt),position=-5.f+phase+time*speed;
            const int count=std::max(1,int(std::ceil(std::abs(position-previous)/.025f)));
            for(int k=1;k<=count;++k){const float p=previous+(position-previous)*k/count,step=(time-lastTime)/count;
                for(int i=0;i<int(height.size());++i){
                    const float along=TerraSim::FootprintCoverage(-5.f+i*cell-p,patch*.5f,cell*.5f);
                    const float response=TerraSim::SoilResponse(step*along,speed,patch,.08f,packing[i]);
                    height[i]-=TerraSim::SoilCutDepth(height[i],target,1,response);
                    packing[i]=std::clamp(packing[i]+(1-packing[i])*response,0.f,1.f);
                }
            }
            previous=position;lastTime=time;
        }
        float minimum=1,maximum=0,peakCurvature=0;
        for(int i=16;i<144;++i){minimum=std::min(minimum,-height[i]);maximum=std::max(maximum,-height[i]);peakCurvature=std::max(peakCurvature,std::abs(height[i+1]-2*height[i]+height[i-1]));}
        check(minimum>target*.86f&&maximum<=target+.00001f,"short real-pressure patch leaves continuous bounded depth at real driving speeds and frame rates");
        check(maximum-minimum<.014f&&peakCurvature<.018f,"short-patch sweep has no grid-phase crater or per-stamp cut-cap teeth");
    }
    float s=TerraSim::FrictionScale(5000,6000,.45f,5200);
    check(std::abs(std::hypot(5000*s,6000*s)-.45f*5200)<.001f,"steering and drive share a finite force budget");
    check(TerraSim::FrictionScale(1000,1000,.8f,0)==0,"airborne tire applies no grip");
    float held=0;int d=1;for(int i=0;i<60;i++)d=TerraSim::RequestedDirection(d,false,true,8,1.f/60,held);
    check(d==1&&held==0,"opposite input brakes without reversing at speed");
    for(int i=0;i<20;i++)d=TerraSim::RequestedDirection(d,false,true,0,1.f/60,held);
    check(d==1,"brief opposite input at rest does not reverse");
    for(int i=0;i<10;i++)d=TerraSim::RequestedDirection(d,false,true,0,1.f/60,held);
    check(d==-1,"held opposite input changes direction after stopping");
    check(TerraSim::ConverterEngineRPM(0,750,0,2300)==750,"automatic idles with no launch demand");
    check(TerraSim::ConverterEngineRPM(0,750,1,2300)==2300,"automatic engine can reach converter stall at zero road speed");
    check(TerraSim::ConverterEngineRPM(500,750,.5f,2300)==1525,"partial launch demand has a bounded engine speed");
    check(TerraSim::ConverterEngineRPM(4000,750,1,2300)==4000,"coupled shaft speed takes over above stall");
    check(TerraSim::ConverterEngineRPM(0,750,-1,2300)==750,"negative demand cannot lower idle");
    check(TerraSim::ConverterEngineRPM(0,750,2,2300)==2300,"launch demand cannot exceed configured stall");
    for(float dt:{1.f/120,1.f/30,.1f}){
        const float mass=562.5f,load=mass*9.81f;
        check(std::abs(TerraSim::SuspensionForce(load/47000,0,47000,5100,mass,1,dt)-load)<.01f,"implicit suspension preserves static support across frame times");
        const float c=TerraSim::ContactStiffness(14000,mass,dt);
        check(c>0&&c*dt/mass<1,"contact damping cannot reverse a supported mass in one frame");
    }
    for(float dt:{1.f/120,1.f/30,1.f/20,.1f}){
        const float mass=550,load=mass*9.81f,spring=35000,damping=4300;
        const float preload=load/spring,bump=TerraSim::SuspensionBumpTravel(.24f,0);
        check(std::abs(TerraSim::ProgressiveSuspensionForce(preload,0,spring,damping,mass,1,dt,bump)-load)<.01f,
            "progressive suspension preserves the loaded ride height at capped frame rates");
        const float ordinary=TerraSim::SuspensionForce(preload+.02f,0,spring,damping,mass,1,dt);
        check(std::abs(TerraSim::ProgressiveSuspensionForce(preload+.02f,0,spring,damping,mass,1,dt,bump)-ordinary)<.01f,
            "bump stops do not stiffen ordinary suspension articulation");
        check(TerraSim::ProgressiveSuspensionForce(preload+.02f,-5,spring,damping,mass,1,1.f/120,bump)<
              TerraSim::SuspensionForce(preload+.02f,-5,spring,damping,mass,1,1.f/120),
            "compression blow-off reduces a sharp terrain-edge damper impulse before full bump");
        check(std::abs(TerraSim::ProgressiveSuspensionForce(preload+.02f,2,spring,damping,mass,1,dt,bump)-
              TerraSim::SuspensionForce(preload+.02f,2,spring,damping,mass,1,dt))<.01f,
            "rebound damping remains intact after compression blow-off");
        float compression=preload,velocity=0,peak=preload;
        for(int frame=0;frame<int(5/dt);++frame){
            const float time=frame*dt,external=load*(time<.65f?2.2f:1.f);
            const float force=std::clamp(TerraSim::ProgressiveSuspensionForce(compression,velocity,
                spring,damping,mass,1,dt,bump),0.f,load*6);
            velocity+=(force-external)/mass*dt;compression-=velocity*dt;peak=std::max(peak,compression);
        }
        check(std::isfinite(compression)&&peak-preload<bump+std::max(.0015f,1.25f*9.81f*dt*dt)&&std::abs(compression-preload)<.012f,
            "progressive stops resist a 2.2-g dive and return to ride height without collapse");
    }
    // Measured C2 Grave Digger body inertia. This independently integrates
    // body roll under spring forces plus tire brake holding; the old corner-
    // mass response grows from floating-point noise to alternating unloaded
    // wheels even while all four support rays hit the flat tarmac.
    for(float dt:{1.f/120,1.f/60,1.f/30,1.f/20,.1f}){
        constexpr float mass=5443.108f,share=mass/4,load=share*9.81f;
        constexpr float ix=1368.0361f,iy=6401.158f,iz=7593.5616f,cg=1.45f;
        const float normalMass=TerraSim::EffectiveContactMass(mass,ix,iy,iz,1.36f,1.75f,0);
        const float sideMass=TerraSim::EffectiveContactMass(mass,ix,iy,iz,cg,0,1.75f)/4;
        const float preload=load/105000,bump=TerraSim::SuspensionBumpTravel(.762f,0);
        check(std::abs(TerraSim::ProgressiveSuspensionForce(preload,0,105000,12000,share,1,dt,bump,normalMass)-load)<.01f,
            "actual rotational response mass preserves the monster's static suspension load");
        auto roll=[&](bool actualInertia){float angle=.00002f,rate=.00005f,peak=std::abs(angle);
            for(int frame=0;frame<int(6/dt);++frame){float torque=0;
                for(float y:{-1.36f,1.36f})for(int axle=0;axle<2;++axle){
                    const float force=std::clamp(TerraSim::ProgressiveSuspensionForce(preload-angle*y,rate*y,105000,12000,
                        share,1,dt,bump,actualInertia?normalMass:0),0.f,load*6);
                    const float lateral=std::clamp(-sideMass*rate*cg/dt,-.98f*force,.98f*force);
                    torque+=(force-load)*y+lateral*cg;
                }
                rate=(rate+torque/ix*dt)/(1+.6f*dt);angle+=rate*dt;peak=std::max(peak,std::abs(angle));
                if(!std::isfinite(angle)||peak>1)return 2.f;
            }
            return peak;
        };
        check(roll(true)<.002f,"measured monster suspension and static tire grip decay together across frame times");
        if(dt==1.f/20)check(roll(false)>.01f,"measured monster regression reproduces old upright roll amplification at 20 Hz");
    }
    // A four-wheel rigid body is already pitching into its stop when the
    // service brakes add torque below the COM. Integrate constant queued
    // forces independently through the actual 60-Hz substep schedule. The
    // former isolated stop misses this external torque and crosses its limit.
    for(float dt:{1.f/120,1.f/60,1.f/30,1.f/20,.1f}){
        constexpr float mass=5443.108f,ix=1368.0361f,iy=6401.158f,iz=7593.5616f;
        constexpr float spring=105000,damper=12000,halfWheelbase=1.75f,halfTrack=1.36f,cg=1.45f;
        const float share=mass/4,load=share*9.81f,preload=load/spring,bump=TerraSim::SuspensionBumpTravel(.762f,0);
        const int substeps=std::clamp(int(std::ceil(dt/(1.f/60))),1,6);
        const float normalMass=TerraSim::EffectiveContactMass(mass,ix,iy,iz,halfTrack,halfWheelbase,0);
        auto brakeDive=[&](bool coupled,float initialRate=.5f){
            const float initialPitch=(bump-.005f)/halfWheelbase;
            float force[4],x[4],y[4],matrix[6][6]={},normalVelocity[4],compression[4],brakeMoment=0;
            for(int i=0;i<4;++i){x[i]=i<2?halfWheelbase:-halfWheelbase;y[i]=(i&1)?halfTrack:-halfTrack;
                normalVelocity[i]=-initialRate*x[i];compression[i]=preload+initialPitch*x[i];
                force[i]=std::clamp(TerraSim::ProgressiveSuspensionForce(compression[i],normalVelocity[i],spring,damper,share,1,dt,bump,normalMass),0.f,load*6);
                // Grip-bounded tire braking; no arbitrary external torque.
                brakeMoment+=std::min(.98f*force[i],mass*9.81f*.4f)*cg;
            }
            for(int i=0;i<4;++i)for(int j=0;j<4;++j)matrix[i][j]=1/mass+y[i]*y[j]/ix+x[i]*x[j]/iy;
            if(coupled){TerraSim::SuspensionBumpContact stops[6];
                for(int i=0;i<4;++i){float predicted=normalVelocity[i]-9.81f*dt-brakeMoment/iy*x[i]*dt;
                    for(int j=0;j<4;++j)predicted+=matrix[i][j]*force[j]*dt;
                    stops[i].PredictedVelocity=predicted;
                    stops[i].TargetVelocity=TerraSim::SuspensionBumpTargetVelocity(preload+bump-compression[i],normalVelocity[i],dt,substeps);
                    stops[i].MaximumImpulse=(load*6-force[i])*dt;
                }
                TerraSim::SolveSuspensionBumpContacts(stops,matrix,4);
                for(int i=0;i<4;++i){check(stops[i].Impulse>=0&&stops[i].Impulse<=stops[i].MaximumImpulse,"full-bump projection stays unilateral and within the existing six-load force cap");force[i]+=stops[i].Impulse/dt;}
            }
            float heave=0,heaveVelocity=0,pitch=initialPitch,pitchRate=initialRate,roll=0,rollRate=0,maxCompression=0;
            float vertical=-mass*9.81f,pitchTorque=brakeMoment,rollTorque=0;
            for(int i=0;i<4;++i){vertical+=force[i];pitchTorque-=force[i]*x[i];rollTorque+=force[i]*y[i];}
            for(int step=0;step<substeps;++step){const float h=dt/substeps;
                heaveVelocity+=vertical/mass*h;pitchRate+=pitchTorque/iy*h;rollRate+=rollTorque/ix*h;
                heave+=heaveVelocity*h;pitch+=pitchRate*h;roll+=rollRate*h;
                for(int i=0;i<4;++i)maxCompression=std::max(maxCompression,-heave+pitch*x[i]-roll*y[i]);
            }
            return maxCompression;
        };
        const float corrected=brakeDive(true),old=brakeDive(false);
        std::cout<<"BUMP_REGRESSION dt="<<dt<<" corrected="<<corrected<<" old="<<old<<" limit="<<bump<<"\n";
        check(corrected<=bump+.001f,"coupled brake-pitch stop keeps every actual substep inside full suspension bump");
        if(dt==1.f/20)check(old>bump+.02f,"braking-pitch regression reproduces isolated-stop travel overshoot at20Hz");
        if(dt==1.f/120){const float capped=brakeDive(true,.8f),unconstrained=brakeDive(false,.8f);
            check(std::isfinite(capped)&&capped>bump&&capped<unconstrained,"incoming energy above the bump force cap remains finite and improves without teleporting or exceeding the cap");
        }
        TerraSim::SuspensionBumpContact resting[6];float response[6][6]={};
        for(int i=0;i<4;++i){const float x=i<2?halfWheelbase:-halfWheelbase,y=(i&1)?halfTrack:-halfTrack;
            resting[i].PredictedVelocity=0;resting[i].TargetVelocity=TerraSim::SuspensionBumpTargetVelocity(bump,0,dt,substeps);resting[i].MaximumImpulse=load*5*dt;
            for(int j=0;j<4;++j)response[i][j]=1/mass+y*((j&1)?halfTrack:-halfTrack)/ix+x*(j<2?halfWheelbase:-halfWheelbase)/iy;
        }
        TerraSim::SolveSuspensionBumpContacts(resting,response,4);
        check(resting[0].Impulse==0&&resting[1].Impulse==0&&resting[2].Impulse==0&&resting[3].Impulse==0,"ordinary supported suspension receives no supplemental bump impulse");
        for(int i=0;i<4;++i){resting[i].MaximumImpulse=0;resting[i].PredictedVelocity=-5;resting[i].TargetVelocity=10;}
        TerraSim::SolveSuspensionBumpContacts(resting,response,4);
        check(resting[0].Impulse==0&&resting[1].Impulse==0&&resting[2].Impulse==0&&resting[3].Impulse==0,"unsupported wheels never receive a synthetic bump reaction");
    }
    for(const auto [stroke,compression]:{std::pair{.255f,.105f},std::pair{.160f,.062f},
                                         std::pair{.3302f,.143f},std::pair{.762f,.342f}}){
        const auto stock=TerraSim::SuspensionRange(stroke,compression,0.f,1.f);
        check(std::abs(stock.Bump-compression)<1.e-6f&&std::abs(stock.Bump+stock.Rebound-stroke)<1.e-6f,
            "damper stroke counts static extension once");
        for(int stage=1;stage<=3;stage++){
            const float added=.07f*stage;
            const auto extended=TerraSim::SuspensionRange(stroke,compression,added,1.f);
            const auto kit=TerraSim::SuspensionRange(stroke,compression,added,.1f);
            check(std::abs(extended.Bump+extended.Rebound-stroke-added)<1.e-6f&&
                extended.Bump>stock.Bump&&extended.Rebound>stock.Rebound,
                "each longer damper stage adds 70 mm of usable stroke");
            check(kit.Bump==std::min(.1f,extended.Bump)&&kit.Rebound==extended.Rebound,
                "tire bump stop does not transfer compression to rebound");
        }
    }
    for(float fraction:{.58f,.42f}){
        constexpr float stroke=.180f,rate=29000.f;
        const float cornerMass=1270.f*.5f*fraction,sag=cornerMass*9.81f/rate;
        const float bump=TerraSim::SuspensionBumpTravel(stroke,0,sag);
        check(std::abs(sag+bump-stroke)<1.e-6f&&std::abs(bump-(fraction>.5f?.05541f:.08978f))<.0001f,
            "22B laden position partitions the estimated stroke between compression and rebound");
        check(std::abs(TerraSim::SuspensionBumpTravel(stroke,.07f,sag)-bump-.0315f)<1.e-6f,
            "taller strut adds compression to the stock jounce limit");
        for(float dt:{1.f/120,1.f/60,1.f/30,1.f/20}){
            const float steady=TerraSim::ProgressiveSuspensionForce(sag,0,rate,3200,cornerMass,1,dt,bump);
            const float compressed=TerraSim::ProgressiveSuspensionForce(stroke,-.10f,rate,3200,cornerMass,1,dt,bump);
            check(std::abs(steady-cornerMass*9.81f)<.01f&&compressed>steady&&std::isfinite(compressed),
                "22B strut supports its corner without jounce stop force at rest and resists further compression");
        }
    }
    check(TerraSim::SuspensionBumpTravel(.16f,0)<TerraSim::SuspensionBumpTravel(.3302f,0),
        "a sedan has less physical bump travel than the Hummer");
    check(TerraSim::SuspensionBumpTravel(.24f,.21f)>TerraSim::SuspensionBumpTravel(.24f,0)+.09f,
        "suspension upgrades add usable compression travel as well as droop");
    {
        using TerraSim::RubberTransfer;
        using TerraSim::RubberSpanM;
        const float lock=RubberTransfer(-1,14,0,1,false);
        const float scrub=RubberTransfer(0,0,4,1,false);
        check(RubberTransfer(0,35,0,1,false)==0,"free rolling tire does not stain asphalt");
        check(RubberTransfer(.2f,15,-1.1f,1,false)==0,"contact below either sliding threshold remains clean");
        check(scrub>.1f&&lock>scrub&&lock<.8f,"sideways scrub and braking distribute rubber by sliding speed");
        check(RubberTransfer(-1,14,0,0,false)==0,"an unloaded tire does not leave a trace");
        check(RubberTransfer(-1,-14,0,1,false)==lock,"reverse slide leaves the same optical density");
        check(RubberTransfer(-1,14,0,1,true)<lock,"wet pavement retains less of the sliding rubber");
        check(RubberTransfer(-1,14,0,.25f,false)<lock,"inside wheel unloading lightens its trace");
        check(RubberTransfer(2,0,0,1,false)>0,"spinning at rest can deposit rubber");
        const float w=RubberSpanM(.3f,.14f,1);
        check(std::abs(w-.273f)<1e-5f&&RubberSpanM(.3f,.14f,-1)==w,"forward and reverse show full tread width");
        check(RubberSpanM(.3f,.14f,0)==.14f,"broadside slide leaves a finite ribbon at footprint length");
        const float diagonal=RubberSpanM(.3f,.14f,.5f);
        check(diagonal>.14f&&diagonal<w,"width blends continuously with yaw");
    }
    for(float dt:{1.f/120,1.f/30,1.f/20}){
        // Coast over a road/loose-ground boundary through the actual tire
        // solver. Changing grip/resistance alone must not become an impulse
        // brake, although rolling losses must still remove kinetic energy.
        const float mass=2250,radius=.4154f,inertia=3,load=mass*9.81f*.25f;
        float speed=8,omega=speed/radius,peakDeceleration=0;
        for(int frame=0;frame<int(1.f/dt);++frame){
            const bool loose=frame*dt>=.25f;
            const float rolling=loose?.20f:.013f,mu=loose?.36f:.98f;
            const float stiffness=TerraSim::ContactStiffness(load*(loose?5.f:10.f)/speed,mass*.25f,dt);
            omega=TerraSim::BrakedWheelOmega(omega,stiffness,speed,radius,dt,inertia,mu*load,rolling*load*radius);
            const float force=std::clamp(stiffness*(omega*radius-speed),-mu*load,mu*load);
            const float acceleration=4*force/mass;
            peakDeceleration=std::max(peakDeceleration,-acceleration);speed+=acceleration*dt;
        }
        check(speed>6&&speed<8&&peakDeceleration<2.4f,
            "coasting across a severe rolling-resistance transition preserves momentum without suppressing drag");
    }
    check(TerraSim::SuspensionForce(.12f,1,47000,5100,562.5f,1,.1f)<TerraSim::SuspensionForce(.12f,-1,47000,5100,562.5f,1,.1f),"suspension damps compression and rebound in the proper direction");
    check(TerraSim::TractionControlledTorque(1000,50,5,.4f,3,.03f,3000,3000,30,1)<0,"traction control brakes an overspeeding driven wheel");
    check(TerraSim::TractionControlledTorque(1000,0,0,.4f,3,.03f,3000,3000,30,1)>0,"traction control permits launch torque");
    check(TerraSim::TractionControlledTorque(1000,50,5,.4f,3,.03f,0,0,0,1)==0,"traction control creates no airborne tire torque");
    check(TerraSim::TractionControlledTorque(-1000,-50,-5,.4f,3,.03f,3000,3000,30,-1)>0,"traction control bounds reverse wheelspin too");
    for(float dt:{.01f,.05f,.1f}){
        const float c=TerraSim::ContactStiffness(14000,562.5f,dt),limit=3900,r=.4f,inertia=3,speed=5,omega=speed/r;
        const float drive=TerraSim::TractionControlledTorque(3000,omega,speed,r,inertia,dt,c,limit,60,1);
        const float solved=TerraSim::BrakedWheelOmega(omega+drive*dt/inertia,c,speed,r,dt,inertia,limit,60);
        const float force=c*(solved*r-speed);
        check(force>limit*.6f&&force<=limit,"traction control retains useful bounded drive through the real tire solver across frame times");
    }
    for(float dt:{1.f/30,.1f}){
        float angle=.02f,rate=.05f,peak=.02f;const float mass=2250,share=mass*.25f,load=share*9.81f,inertia=703.13f;
        for(int frame=0;frame<int(6/dt);++frame){
            float torque=0;
            for(float y:{-.84f,.84f})for(int axle=0;axle<2;++axle){
                const float f=TerraSim::SuspensionForce(load/47000-angle*y,rate*y,47000,5100,share,1,dt);
                const float lateral=-TerraSim::ContactStiffness(load*5.5f/2,share,dt)*rate*.65f;
                torque+=(f-load)*y+lateral*.65f;
            }
            rate+=torque/inertia*dt;angle+=rate*dt;peak=std::max(peak,std::abs(angle));
        }
        check(std::isfinite(angle)&&peak<.15f&&std::abs(angle)<.01f,"combined tire and suspension roll response decays at normal and long frame intervals");
    }
    check(TerraSim::EffectiveContactMass(2250,703,3800,4200,0,0,0)==2250,"zero lever arm uses translational contact mass");
    check(TerraSim::EffectiveContactMass(2445,650,5000,5500,1.03f,0,1.83f)<2445*.25f,"high contact lever arms account for body rotation");
    check(std::isfinite(TerraSim::EffectiveContactMass(0,0,0,0,1,1,1)),"degenerate mass data cannot create an infinite brake impulse");
    {
        using TerraSim::TirePrint;
        using TerraSim::BeltPath;
        for(float radius:{.3099f,.4154f,.4699f,.8382f}){
            for(float slope:{.56f,.86f,1.f}){
                for(int direction:{-1,1}){
                    const double start=6.278;
                    const double shift=direction*.021;
                    const auto a=TirePrint::Make(3,start,radius,slope,false);
                    const auto b=TirePrint::Make(3,start+shift/radius,radius,slope,false);
                    const auto x=a.At(float(shift*100*slope),-6.25f,.285f);
                    const auto y=b.At(0,-6.25f,.285f);
                    const double error=std::remainder(TirePrint::Angle(x)-TirePrint::Angle(y),TirePrint::Turn);
                    check(std::abs(error)*radius<.0001,"rolling contact retains tire phase to 0.1 mm at a stationary soil sample");
                    check(TirePrint::Sheet(x)==3&&TirePrint::Sheet(y)==3,"loaded tire supplies its atlas row");
                    check(std::abs(TirePrint::Across(x)*.285f+.0625f)<.00072f,"tread shoulder stored to half a quantization step");
                    check(!a.At(0,18,.285f)&&!a.At(0,-18,.285f),"tire does not repeat outside its shoulder");
                    const auto rear=TirePrint::Make(13,start,radius,slope,false);
                    check(TirePrint::Sheet(rear.At(0,0,.325f))==13,"second axle can carry another mold");
                }
            }
            const BeltPath loop(radius);
            check(loop.Length>3.3f&&loop.Length<5.f,"track path includes both returns");
            for(int shoe=0;shoe<52;shoe++){
                const float pitch=loop.Length/52;
                const float s=shoe*pitch;
                const auto f=loop.At(s),back=loop.At(s-loop.Length);
                check(std::hypot(f.X-back.X,f.Z-back.Z)<.000003f,"belt can reverse through wrap");
                // Pick a different shaft angle that puts each bar at x=10 cm.
                const float travel=BeltPath::Half-.10f-s;
                const auto bar=loop.At(s+travel);
                const auto mark=TirePrint::Make(1,travel/radius,radius,1,true).At(10,0,.48f);
                check(std::abs(bar.X-.1f)<.00001f&&std::abs(bar.Z+radius-.028f)<.00001f,"track shoe follows the contact span");
                check(TirePrint::Sheet(mark)==16&&std::abs(std::remainder(
                    TirePrint::Angle(mark)*52/TirePrint::Turn,1.))<.00041,"belt phase matches visible shoe");
            }
        }
        check(TirePrint{}.At(0,0,.3f)==0,"no phantom impression without a loaded tire");
        check(TirePrint::Make(4,0,0,1,false).At(0,0,.3f)==0,"zero radius is rejected");
    }
    struct BrakeBody {float mass,cg,track,width,length,spring,damping;};
    const BrakeBody brakeBodies[]={{2250,.77f,1.651f,1.938f,4.810f,35000,4300},{2445,1.03f,1.711f,2.024f,6.10f,50000,4900},{4000,.78f,1.863f,2.197f,5.25f,70000,6900}};
    for(const BrakeBody b:brakeBodies)for(float dt:{1.f/60,.1f}){
        const float share=b.mass*.25f,load=share*9.81f,ix=b.mass*(std::pow(b.width*.84f,2)+.44f*.44f)/12,iz=b.mass*(std::pow(b.width*.84f,2)+std::pow(b.length*.86f,2))/12;
        float angle=.02f,rate=.05f,peak=.02f;
        for(int frame=0;frame<int(6/dt);++frame){float torque=0;
            for(float side:{-1.f,1.f})for(float end:{-1.f,1.f}){
                const float y=side*b.track*.5f,pointMass=TerraSim::EffectiveContactMass(b.mass,ix,iz,iz,b.cg,0,end*b.length*.3f)/4;
                const float f=TerraSim::SuspensionForce(load/b.spring-angle*y,rate*y,b.spring,b.damping,share,1,dt);
                const float lateral=-pointMass*rate*b.cg/dt;torque+=(f-load)*y+lateral*b.cg;
            }
            rate+=torque/ix*dt;angle+=rate*dt;peak=std::max(peak,std::abs(angle));
        }
        check(std::isfinite(angle)&&peak<.15f&&std::abs(angle)<.01f,"brake holding and suspension settle together for tall vehicles across frame times");
    }
    check(!TerraSim::OutsideProvingGround(0,0,0),"normal proving-ground positions retain vehicle control");
    check(!TerraSim::OutsideProvingGround(56000,0,-3000),"recovery boundary retains its original inclusive limits");
    check(TerraSim::OutsideProvingGround(0,0,-3001),"a vehicle falling below the proving ground is recovered");
    check(TerraSim::OutsideProvingGround(56001,0,0)&&TerraSim::OutsideProvingGround(-56001,0,0),"recovery covers either horizontal direction");
    check(TerraSim::OutsideProvingGround(40000,40000,0),"recovery uses radial distance rather than a square bound");
    for(const auto loads: {std::array<float,4>{5000,5000,5000,5000},
                          std::array<float,4>{0,10000,10000,0},
                          std::array<float,4>{7000,0,5000,8000},
                          std::array<float,4>{0,0,0,20000}}){
        for(float dt:{.05f,.1f})for(float mu:{.2f,1.f}){
            const float mass=2250,slope=.45f,total=loads[0]+loads[1]+loads[2]+loads[3];
            float speed=0;bool bounded=true;
            for(int frame=0;frame<int(1/dt);++frame){
                float force=0;
                for(float load:loads){
                    const float share=TerraSim::SupportedBrakeMass(mass,load,total);
                    const float grip=mu*load;
                    const float hold=std::clamp(share*9.81f*std::sin(slope)-share*speed/dt,-grip,grip);
                    bounded&=std::abs(hold)<=grip+.001f;force+=hold;
                }
                speed+=(force/mass-9.81f*std::sin(slope))*dt;
            }
            check(mu>.5f?std::abs(speed)<.0001f:speed<-.5f,
                "brakes hold a slope through only the loaded tires, and still slide when available grip is insufficient");
            check(bounded,"slope holding never creates friction beyond the loaded tire budget");
        }
    }
    {
        using namespace TerraWetRoad;
        check(FilmMM(false,1,1)==0&&FilmMM(true,0,1)==0&&FilmMM(true,1,.80f)==0,
              "no rain film on dry, unsealed or steep ground");
        const float film=FilmMM(true,1,1);
        check(film==2&&FilmMM(true,.5f,1)==1,"film scales with the sealed fraction");
        check(Retention(film,20/3.6f,0)==1&&std::abs(Retention(film,100/3.6f,0)-.8715f)<1.e-6f,
              "2 mm wet-asphalt adhesion endpoints");
        check(std::abs(Retention(film,80/3.6f,0)-.9196875f)<1.e-6f&&
              std::abs(Retention(1,80/3.6f,0)-.95984375f)<1.e-6f,
              "film speed and transition coverage applied once");
        float Last=1;
        for(int speed=0;speed<=70;++speed){
            const float k=Retention(film,speed,0);
            check(k<=Last&&k>=.87149f&&Retention(0,speed,0)==1&&
                  std::abs(k-Retention(film,speed*.6f,speed*-.8f))<1.e-6f&&k==Retention(film,-speed,0),
                  "bounded wet penalty along any heading, dry surface unchanged");
            Last=k;
        }
        const auto Roll=Spray(2,.205f,20,3000),Wide=Spray(2,.35f,20,3000);
        check(Spray(0,.205f,20,3000).Rate==0&&Spray(2,.205f,0,3000).Rate==0&&
              Spray(2,.205f,20,0).Rate==0,"water throws require load, film and motion");
        check(Roll.Kind==1&&Roll.Rate>0&&Wide.Rate>Roll.Rate&&Spray(2,.205f,-20,3000).Rate==Roll.Rate,
              "wider tires lift more spray in either direction");
    }
    {
        using namespace TerraFord;
        const double r=.41,h=.206,w=.248,pi=std::acos(-1.);
        check(DiskArea(r,-r)==0&&std::abs(DiskArea(r,0)-pi*r*r*.5)<1.e-10,
              "dry and half submerged circular sections");
        const auto half=Wheel(r,h,w,-r,0),full=Wheel(r,h,w,-r,r);
        check(std::abs(half.UpliftN()*2-full.UpliftN())<1.e-6&&std::abs(full.UpliftN()-885.77636)<.001,
              "immersed tire displaces the annulus and the occupied part of the rim");
        check(Wheel(r,h,w,-2,-r).Volume==0&&Wheel(r,h,w,r,2).Volume==0&&
              Wheel(r,h,w,.2,.1).Volume==0,"clear of water or solid ground above the waterline");
        check(std::abs(Wheel(r,h,w,-r,-.085).Volume+Wheel(r,h,w,-.085,0).Volume-half.Volume)<1.e-10,
              "the bed subtracts the buried circular segment");
        check(std::abs(Wheel(r,h,w*2,-r,0).Volume-2*half.Volume)<1.e-10&&
              std::abs(half.Front-r*w)<1.e-12&&half.Side>half.Front,
              "width scales volume and frontal area, broadside load uses the disk");
        check(Wheel(r,h,w,-r,0,true).UpliftN()<half.UpliftN(),"open track is not an air-filled tire");
        double previous=0;
        for(int i=0;i<=60;++i){
            const double depth=r*2*i/60;
            const auto shape=Wheel(r,h,w,-r,depth-r);
            check(std::isfinite(shape.Volume)&&shape.Volume>=previous&&shape.Volume<=full.Volume+1.e-12,
                  "immersed volume increases with water column and remains bounded");
            previous=shape.Volume;
        }
        check(WaterDrag(0,half.Front,.88,500,.016)==0&&WaterDrag(15,0,1,500,.016)==0,
              "no resistance in still water at rest or without immersion");
        for(double initial:{-18.,-6.,3.,30.,48.}){
            for(int hz:{20,30,60,120}){
                double v=initial;
                for(int j=0;j<hz;++j){
                    const double force=WaterDrag(v,.31,1.1,275,1./hz);
                    v+=force/(275*hz);
                }
                const double exact=initial/(1+.5*Density*.31*1.1*std::abs(initial)/275.);
                check(std::abs(v-exact)<1.e-9&&v*initial>0&&std::abs(v)<std::abs(initial),
                      "quadratic water drag matches closed-form velocity over one second");
            }
        }
        const double block=Shell(1.1,1,.1,1.,1.).UpliftN();
        check(std::abs(block-1077.16)<.1&&Shell(2,.5,.2,.4,1.).UpliftN()<block,
              "partially flooded body displaces less than a sealed volume");
        check(BodyCd(0,1)==0&&BodyCd(.55,1.42)>1.3&&BodyCd(.55,1.42)<1.7&&BodyCd(.55,8.)>=1.1,
              "estimated broadside drag stays within flume coefficient ranges");
        for(int hz:{20,30,60,120}){
            double upright=0,tipped=0;
            for(int j=0;j<10*hz;++j){
                upright=Vent(upright,1.,1.,1./hz);tipped=Vent(tipped,1.,0.,1./hz);
            }
            check(std::abs(upright-(1-std::exp(-10./32.)))<1.e-10&&tipped>upright&&tipped<=1.,
                  "loss of trapped air follows elapsed immersion and attitude");
            check(Vent(tipped,0,1,10)<.20,"draining after exit restores the air volume");
        }
        const Node n[9]={{3.15,.03},{100,77},{3.20,0},{100,77},{100,77},{100,77},
                         {3.21,0},{100,77},{3.28,0}};
        const auto stage=[&](double x,double y){return Level(x,y,3,0,.5,[&](int k){return n[k];});};
        check(std::abs(stage(.2,.2)-3.18)<1.e-7&&stage(.58,.04)==0&&stage(.04,.53)>0,
              "triangle-clipped water uses ground seam, metre nodes and Unreal row order");
        check(stage(.71,.7)==0&&stage(-.1,0)==0&&stage(1,.5)==0,
              "dry triangle and outside grid stay dry after ruts");
    }
    check(TerraSim::SupportedBrakeMass(2250,0,20000)==0,"an unloaded tire supplies no slope holding force");
    check(TerraSim::SupportedBrakeMass(2250,0,0)==0,"an airborne vehicle receives no artificial brake support");
    {
        using TerraSim::OpenPinionBrake;
        using TerraSim::PinionContact;
        constexpr float r=.82f,I=65.f,dt=.01f;
        const auto Air=[](float omega,float drag=0.f) {return PinionContact{omega,0,0,0,0,drag};};
        const auto split=OpenPinionBrake(Air(8),Air(-8),r,dt,I,1.e6f);
        check(split.OmegaA==8&&split.OmegaB==-8&&split.CommonBrakeNm==0,
            "a stationary pinion cannot stop opposite wheel motion");
        const auto idle=OpenPinionBrake(Air(.02f,110),Air(.012f,65),r,dt,I,60);
        check(idle.OmegaA==0&&idle.OmegaB==0&&std::abs(idle.CommonBrakeNm-20)<.001f,
            "unequal passive torque leaves only the common holding demand at the pinion");
        for(float sign:{-1.f,1.f}) {
            const auto held=OpenPinionBrake(Air(sign*4),Air(0),r,dt,I,30000);
            check(held.OmegaA==sign*2&&held.OmegaB==-sign*2&&held.CommonBrakeNm==sign*13000,
                  "holding the carrier leaves the original speed difference between free wheels");
            const auto coast=OpenPinionBrake(Air(sign*4),Air(0),r,dt,I,13000);
            check(coast.OmegaA==sign*3&&coast.OmegaB==-sign&&coast.CommonBrakeNm==sign*6500,
                  "a slipping pinion subtracts equal half impulses in either direction");
            const auto slope=TerraSim::PinionStaticHold(sign*1800,sign*900,8000,4000,120,60,3500);
            check(slope.A==sign*1440&&slope.B==sign*1260,
                  "different loads share static brake force within each rolling resistance budget");
            const auto lifted=TerraSim::PinionStaticHold(sign*2000,0,6000,0,80,0,5000);
            check(lifted.A==sign*80&&lifted.B==0,
                  "an unloaded open side cannot hold the other wheel via a locked pinion");
            const auto ice=TerraSim::PinionStaticHold(sign*2000,sign*1300,6000,110,80,30,5000);
            check(ice.A==sign*220&&ice.B==sign*110,
                  "the less tractive side caps the shared pinion reaction");
        }
        for(float step:{1.f/30,1.f/60,1.f/120,1.f/240})
        for(float speed:{-12.f,-.01f,0.f,.01f,12.f})
        for(float brake:{0.f,700.f,6500.f,65000.f,1.e6f})
        for(bool loaded:{false,true}) {
            const PinionContact a{speed/r+1,28000,speed,9600,.42f,135},
                                 b{speed/r-.8f,loaded?15000.f:0.f,speed*.85f,loaded?3100.f:0.f,-.26f,loaded?38.f:0.f};
            const auto s=OpenPinionBrake(a,b,r,step,I,brake),swapped=OpenPinionBrake(b,a,r,step,I,brake);
            const float sum=s.OmegaA+s.OmegaB;
            check(std::abs(s.CommonBrakeNm)*2<=brake+.01f&&s.CommonBrakeNm*sum>=-.01f&&
                  (std::abs(sum)<.00002f||std::abs(std::abs(s.CommonBrakeNm)*2-brake)<.01f),
                  "pinion brake dissipates shaft work and sticks only within its torque bound");
            check(std::abs(swapped.OmegaA-s.OmegaB)<.0001f&&std::abs(swapped.OmegaB-s.OmegaA)<.0001f,
                  "open-pinion solve is symmetric on split grip and with a lifted tire");
            auto balances=[&](const PinionContact& w,float omega) {
                const float residual=I/step*(omega-w.FreeOmega)+s.CommonBrakeNm+
                    r*TerraSim::CombinedLongitudinal(omega,w.Stiffness,w.Speed,r,w.Limit,w.LateralFraction);
                return omega==0?std::abs(residual)<=w.PassiveDrag+.15f:
                    std::abs(residual+std::copysign(w.PassiveDrag,omega))<.15f;
            };
            check(balances(a,s.OmegaA)&&balances(b,s.OmegaB),
                  "each half-shaft balances inertia, shared brake, drag and combined slip independently");
        }
    }
    std::cout<<"PASS "<<count<<" native simulation core checks\n";
}
