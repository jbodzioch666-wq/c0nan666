#!/bin/sh
# Depthcrawl AFK heroes: the finish masks of the seven other classes' present files (looked at 2026-12-23), by mask.py. sh masks7.sh [name ...]: only those.
# VIEW=dir: a sheet of each there; DRY=1: the files stay as they are. What each channel means goes by the piece's family (finish3d.js famOf).
cd "$(dirname "$0")/../../afk/art/heroes" || exit 1
want="$*"
m() {   # name, options
  n=$1; shift; case " $want " in "  "|*" $n "*) ;; *) return;; esac
  python ../../../tools/afk-heroes/mask.py $n.js "$@" ${VIEW:+--view "$VIEW/m_$n.png"} ${DRY:+--dry} &
}
A=-1,-1,-1,1,2,1
# --- Vowblade (metal)
m vow --bones hand --smooth 0.004 --like steel:#8c8c8c,#6a6a6a,#b4b4b4,#4c4a48 --like trim:#8f7d50,#a8935c,#6e5f38 --like cloth:#a5b8bc,#8fa2a8,#5f7896,#465a74 --like none:#4a2e26,#5c3a2e,#b07a68,#7a4028,#8c5038,#2e1f1a --box 'cloth:@hips;-1,0.42,-1,1,0.86,1:steel' --box 'cloth:@hip;-1,0.5,-1,1,0.86,1:steel' --box 'cloth:@torsoIn,hips;-1,0.98,-1,-0.135,1.2,1:steel' --box 'cloth:@torsoIn,hips;0.135,0.98,-1,1,1.2,1:steel' --box 'steel:@knee,ankle:cloth' --box 'none:@hips,hip;-1,0.74,-1,-0.13,0.985,1:steel' --box 'none:@hips,hip;0.13,0.74,-1,1,0.985,1:steel' --box 'none:@hips,torsoIn;-1,0.74,-1,1,1,1:h0-32' --box none:-0.17,1.34,0,0.17,2,1:trim --box none:-1,-1,-1,1,0.1,1:steel
m vow_helm --like steel:#8c8c8c,#b0b0b0,#5c5854,#7a7672 --like trim:#a8946c,#8c7a58,#bca67c --smooth 0.004 --box steel:-0.075,-1,-0.115,0.075,0.03,0.12
m vow_hammer --fill --box trim:-1,-0.14,-1,1,-0.08,1 --box none:-1,-0.08,-1,1,0.45,1 --box trim:-1,0.45,-1,1,1,1:yellow
m vow_shield --like cloth:#8fa8b8,#a5b8c4,#6f8698 --like trim:#8a7848,#a08c54,#6c5c34,#4c4024 --like none:#3a2618,#2a1c12 --smooth 0.004 --near 0.007 --box none:-0.23,-0.23,-1,0.23,0.23,-0.012 --box 'trim:~0.284,1' --box 'steel:~0,0.112' --box none:-0.2,-0.2,-1,0.2,0.2,-0.012
# --- Lanternbearer (metal)
m lantern --bones hand,neck --hue cloth:300:300 --box 'steel:@torsoIn,sh,el,hip,knee,ankle' --box 'cloth:@hips,hip;-1,0.455,-1,1,1.045,1' --box 'none:@hips,torsoIn;-1,1.04,-1,1,1.12,1' --box none:-0.33,0.78,-1,-0.17,1.06,1:none --box 'trim:@hips,hip;-0.33,0.78,-1,-0.17,1.06,1:yellow' --box trim:-0.07,1.3,0.05,0.07,1.46,1:yellow --box none:-0.12,1.5,-1,0.12,1.9,1:h5-45
m lantern_helm
m lantern_mace --box none:-1,-0.075,-1,1,0.137,1 --box trim:-1,-1,-1,1,-0.075,1
m lantern_relic --box trim:-1,-0.032,-1,1,1,1 --box none:-0.075,-0.33,-1,0.075,-0.2,1:bright
# --- Bloodreaver (hide)
m reaver --bones hand --smooth 0.012 --like main:#4a2a26,#5a3a34,#3a2220,#6a4a46 --like cloth:#2c2c30,#4a4a46,#5c5a54,#1c1c20 --like none:#8a7450,#a08a60,#6c5a3c,#7c6846,#b09870 --box 'main:@torsoIn,hips;-1,0.5,0,1,1.33,1:cloth' --box 'main:@torsoIn,hips;-1,0.5,-1,1,1.05,1:cloth' --box 'none:@sh;-1,-1,-1,1,1.29,1' --box 'cloth:@sh,torsoIn;-1,1.36,-1,-0.1,2,1' --box 'cloth:@sh,torsoIn;0.1,1.36,-1,1,2,1' --box 'cloth:@sh,torsoIn;-1,1.36,-1,1,2,-0.03' --box 'none:@el;-1,1.07,-1,1,2,1' --box 'main:@el;-1,-1,-1,1,1.045,1' --box 'none:@hip,knee,hips;-1,0.41,-1,1,0.6,1' --box 'main:@hip;-1,0.6,-1,1,1,1' --box 'cloth:@knee;-1,0.26,-1,1,0.41,1' --box 'main:@knee,ankle;-1,-1,-1,1,0.26,1'
m reaver_helm --like trim:#8a8a8a,#b0b0b0,#707070 --like cloth:#2c2c2e,#161618,#444446 --smooth 0.004 --box trim:-1,0.055,-1,1,1,1
m reaver_axe --box none:-0.07,-1,-1,0.07,0.6,1 --box trim:-1,-1,-1,1,-0.38,1 --box steel:-1,0.6,-1,1,1,1 --box steel:0.07,0.4,-1,1,1,1 --box steel:-1,0.4,-1,-0.07,1,1
# --- Cutpurse (hide)
m purse --bones hand --smooth 0.01 --like main:#3c302c,#54443e,#5c4038,#2c2422,#6c5c54 --like cloth:#40444a,#555a60,#30323a,#262636 --like none:#c08a74,#8a5c4c --box 'main:@torsoIn,hips;-1,0.505,-1,1,0.86,1' --box 'main:@torsoIn;-0.1,0.86,0.03,0.1,0.93,1' --box 'cloth:@torsoIn;-1,0.68,-1,-0.147,0.87,1' --box 'cloth:@torsoIn;0.147,0.68,-1,1,0.87,1' --box 'main:@hip;-1,0.56,-1,1,1,1' --box 'cloth:@torsoIn,neck;-1,0.875,-1,1,2,-0.03' --box 'cloth:@torsoIn,neck;-1,0.97,-1,1,2,1:main' --box 'cloth:@sh' --box 'main:@sh;-0.135,0.5,-1,0.135,0.865,1' --box 'cloth:@el;-1,0.655,-1,1,2,1' --box 'main:@el;-1,-1,-1,1,0.655,1' --box 'none:@hip,knee,ankle;-1,0.165,-1,1,0.555,1' --box 'main:@knee,ankle;-1,-1,-1,1,0.165,1' --box none:-0.05,0.95,0.03,0.05,2,1:h0-40 --box trim:-0.03,0.62,0.05,0.045,0.69,1:h15-60
m purse_helm --box main:$A --box trim:$A:pale
m purse_dagger --box none:-0.03,-0.1,-1,0.03,0.071,1 --box trim:-1,0.071,-1,1,0.081,1
m purse_dirk --box none:-0.03,-0.032,-1,0.03,0.083,1 --box trim:-1,0.083,-1,1,0.106,1 --box trim:-1,-1,-1,1,-0.032,1
# --- Stalker (hide; bow and arrow wood)
m stalker --bones hand,neck --like main:#6c4028,#8a5434,#502e1c,#a06a44,#3c2418 --like cloth:#3c4a30,#546640,#2a3622,#64784c --like none:#d0a088,#b08468 --box 'none:@hips,hip,knee;-0.2,0.4,-1,0.2,0.69,1:main' --box main:-1,-1,-1,1,0.1,1:cloth --box none:-0.05,1.34,0.03,0.05,1.43,1:main
m stalker_bow --like main:#5c3820,#84542e,#a87444,#3c2414 --like trim:#8a7030,#b09044,#6a5424,#d0b060 --box cloth:-1,-0.07,-1,1,0.07,1:main
m stalker_arrow --box trim:-1,1.1,-1,1,2,1 --box main:-0.008,0.31,-0.008,0.008,1.1,0.008
m stalker_quiver --like main:#6c4028,#8a5434,#502e1c,#3c2418,#a0683c --like trim:#8a7038,#a88c50 --box none:-1,0.15,-1,1,1,1
m stalker_cloak --smooth 0.015 --like main:#6c4a34,#5a3a28,#8a6248 --like cloth:#3c4630,#52604a,#66705c,#2a3222 --box cloth:-1,-2,-1,1,-0.26,1 --box main:-1,-0.16,-1,1,1,-0.04:cloth --box main:0.09,-0.13,-1,1,1,1:cloth --box main:-1,-0.13,-1,-0.09,1,1:cloth
m stalker_hood_up --only cloth --box cloth:$A
m stalker_hood_down --only cloth --box cloth:$A
m stalker_strap --only steel --box main:$A
# --- Pyromancer (cloth; staff wood, censer metal)
m pyro --bones hand,neck --smooth 0.005 --like main:#4a1c22,#5c242a,#36161a,#6c3034 --like cloth:#1e1e22,#2e2e32,#141416,#3c3a3c --like none:#c08a70,#e0b090,#a8a49c --box 'main:@sh,el;-1,0.6,-1,1,2,1:cloth' --box 'none:@el;-1,-1,-1,1,0.6,1' --box none:-1,-1,-1,1,0.17,1 --box 'none:@hips,torsoIn;-1,0.56,-1,1,0.605,1' --box none:-0.16,0.46,-0.01,-0.09,0.58,1 --box none:0.08,0.46,-0.01,0.15,0.58,1 --box trim:-0.025,0.56,0.03,0.025,0.605,1:pale
m pyro_helm --like main:#5c2426,#401a1c,#7a3234 --like cloth:#1c1818,#2a2424,#100c0c
m pyro_staff --smooth 0.004 --like main:#050403,#0c0906 --like trim:#1e2022,#303436,#4a4e50 --box none:-0.07,0.79,-0.07,0.07,0.96,0.07:h8-50 --box none:-0.038,0.8,-0.038,0.038,0.95,0.038
m pyro_censer --box main:$A --box trim:-1,-0.172,-1,1,1,1
# --- Hexbinder (cloth; wand wood)
m hex --bones hand,neck --smooth 0.008 --like main:#4c3048,#5e3e5a,#38243a,#70506c --like cloth:#3a3c48,#4e5260,#26242a,#1c1a1e --like none:#c05c48,#a04838 --box 'main:@sh,el' --box 'main:@torsoIn,hips;-1,0.4,-1,1,1.485,-0.02' --box 'main:@torsoIn,hips;-1,0.4,-1,-0.145,1.5,1' --box 'main:@torsoIn,hips;0.145,0.4,-1,1,1.5,1' --box 'cloth:@torsoIn,neck;-0.1,1.05,0,0.1,1.5,1:main' --box 'main:@torsoIn,neck;-1,1.3,-1,-0.125,1.6,1' --box 'main:@torsoIn,neck;0.125,1.3,-1,1,1.6,1' --box 'none:@hip,knee,ankle;-1,-1,-1,1,0.6,1' --box 'main:@hip;-1,0.6,-1,1,0.985,1' --box 'none:-0.085,0.4,-1,0.085,0.745,1:cloth' --box 'none:@hips,torsoIn;-1,0.985,-1,1,1.045,1' --box 'trim:@hips,torsoIn;-1,0.93,-1,1,1.045,1:pale' --box 'none:@hips;0.13,0.82,0,0.3,0.985,1:h12-50'
m hex_helm --like main:#30203a,#443052,#20142a --like trim:#1e1e20,#50504e,#7a7a78 --like none:#d0bc98,#a89478 --box main:-1,-1,-1,1,0.056,1 --box none:-0.016,0.05,0.045,0.016,1,1:main
m hex_wand --like main:#3a2618,#5a3c24,#1e140e --box cloth:-1,-0.07,-1,1,0.02,1 --box cloth:-1,0.2,-1,1,0.302,1 --box trim:-1,-1,-1,1,-0.07,1 --box trim:-1,0.302,-1,1,0.32,1 --box none:-1,0.32,-1,1,1,1
m hex_grimoire --smooth 0.004 --like main:#5a2a1a,#401e14,#74402a,#2c140e --like trim:#1c1a18,#2e2c28,#48443c --like none:#b8986c,#8a6c48
wait
