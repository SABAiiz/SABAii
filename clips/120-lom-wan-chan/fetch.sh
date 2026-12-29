#!/bin/sh
# เฟรมวิดีโอจริงจาก NASA · รันจากโฟลเดอร์ clips
V=120-lom-wan-chan/build/v; S="jsc2020m000244_Spacesuits for the Next Explorers_Full Feature_1080_MP4"; C=crop=1360:1040:280:20
sh engine/nasa.sh $V/hop "$S" 203 7.3 $C; sh engine/nasa.sh $V/fall "$S" 210.4 24.5 $C
