#!/bin/bash
mkdir -p /tmp/owdl/cw/h /tmp/owdl/cw/c
for s in ana anran ashe baptiste bastion brigitte cassidy dmon doctrine domina doomfist dva echo emre freja genji hanzo hazard hudson illari jetpackcat junker-queen junkrat juno kiriko lifeweaver lucio mauga mei mercy mizuki moira orisa pharah ramattra reaper reinhardt roadhog shion sierra sigma sojourn soldier76 sombra symmetra torbjorn tracer vendetta venture widowmaker winston wrecking-ball wuyang zarya zenyatta; do
  curl -sL -A "Mozilla/5.0" "https://www.counterwatch.gg/stats/overwatch/heroes/$s" -o /tmp/owdl/cw/h/$s.html; sleep 1.5
  curl -sL -A "Mozilla/5.0" "https://www.counterwatch.gg/stats/overwatch/counters/$s" -o /tmp/owdl/cw/c/$s.html; sleep 1.5
done
echo done
