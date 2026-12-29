// Every part the app can name. `nodes` are object names in the 3D model.
import details from './details.js';

const parts = {
  hood: { name: 'Hood', nodes: ['hood'], shell: true },
  body: { name: 'Body', nodes: ['body'], shell: true, specs: [['Paint', 'designo Patagonia Red metallic, code 993', 'check'], ['Length', '4436 mm'], ['Width', '1797 mm'], ['Height', '1405 mm'], ['Wheelbase', '2729 mm']] },
  frontBumper: { name: 'Front bumper', nodes: ['front_bumper'], shell: true },
  rearBumper: { name: 'Rear bumper', nodes: ['rear_bumper'], shell: true },
  grille: { name: 'Grille', nodes: ['grille'], shell: true },
  headlights: { name: 'Headlights', nodes: ['headlight', 'headlight_r'], shell: true },
  taillights: { name: 'Taillights', nodes: ['taillight', 'taillight_r'], shell: true },
  windshield: { name: 'Windshield', nodes: ['windshield'], shell: true },
  rearGlass: { name: 'Rear window', nodes: ['rear_glass'], shell: true },
  sideGlass: { name: 'Side windows', nodes: ['side_glass', 'side_glass_r'], shell: true },
  mirrors: { name: 'Outside mirrors', nodes: ['mirror', 'mirror_r'], shell: true },
  spoiler: { name: 'Roof spoiler', nodes: ['spoiler'], shell: true },
  exhaust: { name: 'Exhaust tips', nodes: ['exhaust'], shell: true, specs: [['Tips', 'Round tailpipe trims; the model shows two pairs', 'check']] },
  skirts: { name: 'Side skirts', nodes: ['skirt', 'skirt_r'], shell: true },
  frontWheelL: { name: 'Left front wheel', nodes: ['wheel_fl'], specs: [['Wheel', '8.0 J × 18, 5-twin-spoke'], ['Tire', '235/40 R18'], ['Track, front', '1573 mm'], ['Bolt torque', '96 lb-ft (130 N·m)']] },
  frontWheelR: { name: 'Right front wheel', nodes: ['wheel_fr'], specs: [['Wheel', '8.0 J × 18, 5-twin-spoke'], ['Tire', '235/40 R18'], ['Bolt torque', '96 lb-ft (130 N·m)']] },
  rearWheelL: { name: 'Left rear wheel', nodes: ['wheel_rl'], specs: [['Wheel', '8.0 J × 18, 5-twin-spoke'], ['Tire', '235/40 R18'], ['Track, rear', '1570 mm'], ['Bolt torque', '96 lb-ft (130 N·m)']] },
  rearWheelR: { name: 'Right rear wheel', nodes: ['wheel_rr'], specs: [['Wheel', '8.0 J × 18, 5-twin-spoke'], ['Tire', '235/40 R18'], ['Bolt torque', '96 lb-ft (130 N·m)']] },
  frontBrakeL: { name: 'Left front brake', nodes: ['brake_fl'], specs: [['Disc', '350 mm, ventilated and perforated'], ['Caliper', '4-piston fixed monoblock']] },
  frontBrakeR: { name: 'Right front brake', nodes: ['brake_fr'], specs: [['Disc', '350 mm, ventilated and perforated'], ['Caliper', '4-piston fixed monoblock']] },
  rearBrakeL: { name: 'Left rear brake', nodes: ['brake_rl'], specs: [['Disc', '330 mm, ventilated and perforated'], ['Caliper', '1-piston sliding']] },
  rearBrakeR: { name: 'Right rear brake', nodes: ['brake_rr'], specs: [['Disc', '330 mm, ventilated and perforated'], ['Caliper', '1-piston sliding']] },
  chassis: { name: 'Chassis', nodes: ['chassis'] },
  engine: { name: 'Engine', nodes: ['engine'], specs: [['Engine', 'M260'], ['Displacement', '1991 cm³'], ['Power', '225 kW (306 PS)'], ['Torque', '400 N·m']] },
  engineCover: { name: 'Engine cover', nodes: ['engine_cover'] },
  oilCap: { name: 'Oil fill cap', nodes: ['oil_cap'], specs: [['Oil', 'MB-Approval 229.51, 229.52, 229.61 or 229.71'], ['With filter', '5.5 litres']] },
  oilFilter: { name: 'Oil filter', nodes: ['oil_filter'], specs: [['Cap torque', '18 ft-lb (25 N·m)', 'check'], ['Replace', 'With every oil change']] },
  oilDrainPlug: { name: 'Oil drain plug', nodes: ['oil_drain_plug'], specs: [['Torque', '30 ft-lb (40 N·m)', 'check'], ['Seal', 'Replace the sealing ring']] },
  oilPan: { name: 'Oil pan', nodes: ['oil_pan'] },
  battery: { name: 'Battery', nodes: ['battery'] },
  coolantTank: { name: 'Coolant expansion tank', nodes: ['coolant_tank'] },
  airBox: { name: 'Air filter housing', nodes: ['air_box'] },
  intake: { name: 'Intake duct', nodes: ['intake'] },
  turbo: { name: 'Turbocharger', nodes: ['turbo'] },
  radiator: { name: 'Radiator', nodes: ['radiator'] },
  undertray: { name: 'Engine undertray', nodes: ['undertray'] },
};

for (const id in parts) Object.assign(parts[id], details[id]);
export default parts;
