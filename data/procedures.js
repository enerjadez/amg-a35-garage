// Reusable blocks of steps.
const plugTorque = ['Torque', '30 ft-lb (40 N·m)', 'check'];
const filterTorque = ['Torque', '18 ft-lb (25 N·m)', 'check'];
const wheelFirst = ['Torque', '59 lb-ft (80 N·m) maximum'];
const wheelFinal = ['Torque', '96 lb-ft (130 N·m)'];
const bayView = { from: [1.3, 1.65, 2.5], at: [0, 0.82, 1.15] };
const plugView = { from: [0.9, 0.25, 1.7], at: [0.1, 0.22, 1.2] };
const filterView = { from: [0.7, 1.35, 1.55], at: [0.15, 0.78, 0.95] };
const wheelView = { from: [-3.1, 0.72, 1.36], at: [-0.79, 0.34, 1.36] };

export default {
  openForOil: {
    name: 'Get ready', safety: ['coldOil'],
    steps: [
      { do: 'Park on hard, level ground. Shift to Park and set the parking brake.', specs: [['Ground', 'Clean, hard, dry and level']] },
      { part: 'hood', do: 'Open the hood.', tools: [], view: bayView },
      { part: 'engineCover', do: 'Lift the engine cover off and set it aside.', tools: [], view: bayView },
      { part: 'oilCap', do: 'Take the oil fill cap off.', tools: [], stuck: ['Lay a clean rag over the opening so nothing falls in.'], view: bayView },
      { part: 'oilFilter', do: 'Unscrew the oil filter cap far enough that oil can drain from the housing back into the engine.', tools: ['socket27?', 'ratchet'], stuck: ['Leave the cap sitting on the housing. Do not lift the filter out yet.'], view: filterView },
    ],
  },
  raiseFront: {
    name: 'Raise the front', safety: ['wheels', 'onlyStands', 'jackPoints'],
    steps: [
      { part: 'rearWheelL', do: 'Chock both rear wheels, in front and behind.', tools: ['chocks'], view: { from: [-2.2, 0.6, -1.8], at: [-0.7, 0.3, -1.36] } },
      { part: 'chassis', do: 'Put the jack under the front jacking point on one side.', tools: ['jack'], specs: [['Jack at', 'Marked jacking point', 'check']], stuck: ['Keep the jack off the floor pan and the side skirt.'], view: plugView },
      { part: 'chassis', do: 'Raise that side. Set a stand under the support point and lower the car onto it.', tools: ['jack', 'stands'], view: plugView },
      { part: 'chassis', do: 'Do the same on the other side, with the stand at the same height.', tools: ['jack', 'stands'], view: plugView },
      { part: 'undertray', do: 'Remove the lower engine compartment lining.', tools: ['socket?', 'ratchet'], view: plugView },
    ],
  },
  drainOil: {
    name: 'Drain the oil', safety: ['onlyStands', 'coldOil', 'usedOil'],
    steps: [
      { part: 'oilDrainPlug', do: 'Put the drain pan under the drain plug. Loosen the plug.', tools: ['drainPan', 'gloves', 'glasses', 'socket12?', 'ratchet'], stuck: ['Turn it counterclockwise as you face the plug.'], view: plugView },
      { part: 'oilDrainPlug', do: 'Unscrew the plug by hand and let the oil drain completely.', tools: [], stuck: ['The oil comes out in an arc at first. Place the pan for that.'], view: plugView },
      { part: 'oilDrainPlug', do: 'Fit a new sealing ring on the drain plug.', tools: [], specs: [['Seal', 'New sealing ring']], view: plugView },
      { part: 'oilPan', do: 'Wipe the drain hole and the surface around it.', tools: ['rags'], view: plugView },
      { part: 'oilDrainPlug', do: 'Screw the plug in by hand until it is snug.', tools: [], stuck: ['If the plug binds, back it out and start again.'], view: plugView },
      { part: 'oilDrainPlug', do: 'Tighten the drain plug.', tools: ['socket12?', 'torqueNm'], specs: [plugTorque], view: plugView },
    ],
  },
  changeOilFilter: {
    name: 'Change the oil filter', safety: ['onlyStands', 'usedOil'], supplies: ['Oil filter element', 'Oil filter sealing rings'],
    steps: [
      { part: 'oilFilter', do: 'Put a rag under the housing and take the oil filter cap off.', tools: ['rags', 'socket27?', 'ratchet'], view: filterView },
      { part: 'oilFilter', do: 'Pull the old filter element out of the cap or the housing.', tools: ['gloves'], stuck: ['Check that the old element came out complete, including any retainer plate.'], view: filterView },
      { part: 'oilFilter', do: 'Replace the sealing rings on the cap.', tools: [], view: filterView },
      { part: 'oilFilter', do: 'Fit the new filter element.', tools: [], view: filterView },
      { part: 'oilFilter', do: 'Screw the cap on and tighten it.', tools: ['socket27?', 'torqueNm'], specs: [filterTorque], view: filterView },
      { part: 'undertray', do: 'Install the lower engine compartment lining.', tools: ['socket?', 'ratchet'], view: plugView },
    ],
  },
  lowerFront: {
    name: 'Lower the front', safety: ['onlyStands', 'jackPoints'],
    steps: [
      { part: 'chassis', do: 'Take the drain pan, tools and rags out from under the car.', tools: [], specs: [['Check', 'Nobody and nothing under the car']], view: plugView },
      { part: 'chassis', do: 'Raise one side at the jacking point, take the stand out and lower that side.', tools: ['jack'], view: plugView },
      { part: 'chassis', do: 'Do the same on the other side.', tools: ['jack'], view: plugView },
      { part: 'rearWheelL', do: 'Take the chocks away from the rear wheels.', tools: [], specs: [['Parking brake', 'Leave it on']] },
    ],
  },
  refillOil: {
    name: 'Fill in the new oil', safety: ['running'], supplies: ['Engine oil, 5.5 litres, MB-Approval 229.51, 229.52, 229.61 or 229.71'],
    steps: [
      { part: 'oilCap', do: 'Pour the new oil into the fill opening with a funnel.', tools: ['funnel', 'rags'], specs: [['Amount', '5.5 litres with filter'], ['Oil', 'MB-Approval 229.51, 229.52, 229.61 or 229.71']], stuck: ['Check that the drain plug and the filter cap are tight before you pour.'], view: bayView },
      { part: 'oilCap', do: 'Put the oil fill cap back on.', tools: [], view: bayView },
      { part: 'engineCover', do: 'Put the engine cover back on.', tools: [], view: bayView },
      { do: 'Start the engine and let it idle. Watch for the oil-pressure warning to go out.', stuck: ['Stop the engine if the warning stays on.'] },
      { part: 'oilFilter', do: 'Look under the car from the side for oil at the filter and the drain plug.', tools: ['flashlight'], specs: [['Look for', 'Drips and wet spots']], stuck: ['If it leaks, stop the engine at once.'], view: plugView },
      { do: 'Stop the engine. Wait a few minutes for the oil to run back down.' },
    ],
  },
  checkOilLevel: {
    name: 'Check the oil level',
    steps: [
      { do: 'Check the engine oil level in the instrument cluster, with the car on level ground.', specs: [['Level', 'Between the minimum and maximum marks']], stuck: ['If it is low, add a little oil and check again. If it is too high, drain some.'] },
      { part: 'engine', do: 'Check once more for oil leaks.', tools: ['flashlight'], specs: [['Look for', 'Drips and wet spots']], view: bayView },
      { part: 'hood', do: 'Close the hood.', tools: [], view: bayView },
      { do: 'Take the used oil and the old filter to a recycling point in a sealed container.' },
    ],
  },
  raiseForWheel: {
    name: 'Raise the car', safety: ['wheels', 'onlyStands', 'jackPoints'],
    steps: [
      { do: 'Park on hard, level ground. Shift to Park and set the parking brake.' },
      { part: 'rearWheelR', do: 'Chock the wheels on the other side of the car.', tools: ['chocks'] },
      { part: 'frontWheelL', do: 'Loosen the wheel bolts about one turn. Do not unscrew them yet.', tools: ['lugWrench'], view: wheelView },
      { part: 'chassis', do: 'Put the jack under the jacking point nearest the wheel.', tools: ['jack'], specs: [['Jack at', 'Marked jacking point', 'check']], view: wheelView },
      { part: 'chassis', do: 'Raise the car until the tire is off the ground. Set a stand under the support point.', tools: ['jack', 'stands'], view: wheelView },
    ],
  },
  swapWheel: {
    name: 'Change the wheel',
    steps: [
      { part: 'frontWheelL', do: 'Unscrew the wheel bolts and take the wheel off.', tools: ['lugWrench'], view: wheelView },
      { part: 'frontBrakeL', do: 'Check the disc and pads while the wheel is off.', tools: ['flashlight'], specs: [['Look for', 'Cracks, heavy scoring, thin pads', 'check']], view: wheelView },
      { part: 'frontWheelL', do: 'Fit the wheel and screw the bolts in by hand until they are snug.', tools: [], stuck: ['If a bolt binds, take it out and start again.'], view: wheelView },
    ],
  },
  lowerAfterWheel: {
    name: 'Lower the car', safety: ['wheelTorque'],
    steps: [
      { part: 'chassis', do: 'Take the stand out and lower the car to the ground.', tools: ['jack'], view: wheelView },
      { part: 'frontWheelL', do: 'Tighten the wheel bolts evenly in a diagonal pattern to the first stage.', tools: ['lugWrench', 'torqueNm'], specs: [wheelFirst], view: wheelView },
      { part: 'frontWheelL', do: 'Tighten the wheel bolts evenly in a diagonal pattern to the specified torque.', tools: ['torqueNm'], specs: [wheelFinal], view: wheelView },
      { part: 'frontWheelL', do: 'Check the tire pressure and correct it if needed.', tools: ['tireGauge'], specs: [['Pressure', 'See the table on the fuel filler flap', 'check']], view: wheelView },
      { do: 'Have the tightening torque checked at a qualified workshop if you are not sure.' },
    ],
  },
};
