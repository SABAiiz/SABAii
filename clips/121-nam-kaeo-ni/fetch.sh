#!/bin/sh
# เฟรมวิดีโอจริงจาก NASA · รันจากโฟลเดอร์ clips
V=121-nam-kaeo-ni/build/v; S=318_ECLSSWaterRec
sh engine/nasa.sh $V/tap $S 15.9 3.2; sh engine/nasa.sh $V/bag $S 19.2 3.6; sh engine/nasa.sh $V/ball $S 45.6 8.4 crop=760:1080:0:0
