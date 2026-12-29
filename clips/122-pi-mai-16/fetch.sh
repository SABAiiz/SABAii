#!/bin/sh
# เฟรมวิดีโอจริงจาก NASA · รันจากโฟลเดอร์ clips
V=122-pi-mai-16/build/v; E=jsc2023m000111_Earth_in_4K_Space_Station_Expedition_67_68_Edition
sh engine/nasa.sh $V/crew jsc2020m001439_NTV_VF__2020_ISS_Crew_Exp64_New_Years_Eve_Message 20.7 51.3; sh engine/nasa.sh $V/dawn $E 2330 13.9; sh engine/nasa.sh $V/dawn2 $E 2383 13.2
