#!/bin/bash
mkdir -p /tmp/owdl/raw && cd /tmp/owdl/raw
B="https://overwatch.blizzard.com/en-us/rates/?input=PC&region=Americas&role=All&rq=1"
for t in All Bronze Silver Gold Platinum Diamond Emerald Master Grandmaster; do
  curl -sL -A "Mozilla/5.0" "$B&map=all-maps&tier=$t" -o "tier_$t.html"; sleep 1.5
done
for m in aatlis antarctic-peninsula blizzard-world busan circuit-royal colosseo dorado eichenwalde esperanca grimsvotn havana hollywood ilios junkertown kings-row lijiang-tower midtown neon-junction nepal new-junk-city new-queen-street numbani oasis paraiso rialto route-66 runasapi samoa shambali-monastery suravasa watchpoint-gibraltar; do
  curl -sL -A "Mozilla/5.0" "$B&map=$m&tier=All" -o "map_$m.html"; sleep 1.5
done
echo done
