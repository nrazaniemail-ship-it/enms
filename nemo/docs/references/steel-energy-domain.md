# Steel Energy Domain Reference (indicative, verify per plant)

Contents: 1 EAF · 2 DRI · 3 BF-BOF · 4 Reheating & rolling · 5 Utilities · 6 Conversion & reference conditions · 7 Economics · 8 Supply-chain scope

> All numeric ranges below are orientation values from general industry experience. Treat as hypotheses for sanity checks (outlier detection), never as customer facts.

## 1. Electric Arc Furnace (EAF)
- Main driver: electricity (furnace transformer). Typical specific electricity roughly 350–500 kWh/t liquid steel depending on charge mix (HBI/DRI raises it, scrap lowers), chemical energy use, tap-to-tap time, and practice.
- Other inputs: oxygen (≈ 25–50 Nm³/t), natural gas for burners (≈ 3–15 Nm³/t), injected carbon, electrodes (≈ 1.5–3 kg/t), lime/dolomite, cooling water, fume-extraction power.
- Key time structure: charge → melt → refine → tap; **tap-to-tap**, **power-on**, **power-off** times. Power-off time is a primary savings lever.
- Drivers for models: tapped tonnage, heat count, charge mix %, HBI/DRI %, hot heel, O₂/C inputs, tap temperature, transformer tap/ratio, delays.
- Power quality: flicker, harmonics, power factor (penalties in many tariffs), demand peaks.
- Typical levers: foamy slag, charge preheating, optimized O₂/burners, reduced power-off time, transformer tap strategy, scheduling to off-peak tariffs, electrode practice.

## 2. DRI/HBI (Midrex/HYL)
- Main inputs: natural gas (reformer + process gas), electricity (compressors, fans), water, pellets/lump ore.
- Specific gas use roughly 2.3–2.8 Gcal/t DRI (≈ 9.5–11.7 GJ/t) is common orientation; verify.
- Drivers: DRI tonnage, metallization %, carbon %, pellet quality, reformer temperature, top-gas recycling.
- Gas curtailment in winter is a major operational risk in many regions: model as event/constraint.

## 3. Blast furnace – BOF
- Inputs: coke/coal, PCI, hot blast (stoves), oxygen enrichment, BOF oxygen, recovered gases (BFG, COG, LDG) credited as energy by-products.
- Energy balance requires by-product gas accounting: generation, flaring, use in power/heating; avoid double counting.

## 4. Reheating furnace and rolling mill
- Reheating: fuel (natural gas) per tonne charged; strongly dependent on charging temperature (hot charging vs cold), throughput, idle/hold time, excess air, skid cooling, scale loss. Orientation ≈ 1.0–1.6 GJ/t but wide variation.
- Rolling: electricity per tonne (main drives, hydraulics, descaling, cooling bed); depends on product section, speed, reduction schedule, utilization, idle running.
- Drivers: tonnage, product size/grade, billet temperature in/out, rolling hours, stoppages.
- Levers: reduce idle burners, air/fuel ratio control, insulation, recuperator condition, shut-down procedures, hot charging, motor efficiency/VSD.

## 5. Utilities
- Air separation (O₂/N₂/Ar): high electricity per Nm³; matches oxygen demand with possible liquid-product backup. Specific kWh/Nm³ is a key indicator.
- Compressed air: kW/(Nm³/min), leak rate, pressure setpoint, idle load.
- Pumps/fans: VSD, throttling losses, cooling tower performance.
- Water: m³/t and associated pumping energy.

## 6. Conversions and reference conditions
- Always store: native unit, reference conditions (Nm³ at 0 °C/1 atm vs Sm³ at 15/20 °C), LHV vs HHV, calorific value as time-versioned parameter.
- Common: 1 kWh = 3.6 MJ; 1 Gcal = 4.1868 GJ; 1 toe ≈ 41.868 GJ. Electricity primary-energy and CO₂ factors are country/year-specific: parameterize.

## 7. Economics
- Electricity tariff components to model: energy charge by TOU period, demand charge (kW), power-factor penalty/bonus, standby/connection fees, special industrial-sector rules, curtailment/peak shaving programs, exchange/market prices where applicable.
- Gas: price per Nm³ or per GJ, curtailment/interruptible terms, penalties for exceeding contract.
- Output every saving in **energy, cost (Rial), and CO₂e**, with tariff version used.
- Value ledger states: *identified → validated → implemented → verified*.

## 8. Steel supply-chain scope (expansion path)
Iron-ore mining & pelletizing → DRI/HBI or BF → steelmaking (EAF/BOF) → casting (CCM) → reheating & rolling → finishing/coating → logistics. Plan the data model so each stage is a "unit template" and product tonnage flows can link stages (energy intensity cascades: kWh/t billet → kWh/t rebar). Scope 3 / product carbon footprint (EPD, CBAM for exports) is a medium-term differentiator: design the data model so embedded emissions can be allocated along the chain.
