// Jobs: id: { name, part, parts, procedures, view }.
export default {
  oilChange: {
    name: 'Engine oil and filter',
    part: 'oilFilter',
    parts: ['oilFilter', 'oilDrainPlug'],
    procedures: ['openForOil', 'raiseFront', 'drainOil', 'changeOilFilter', 'lowerFront', 'refillOil', 'checkOilLevel'],
  },
  wheelChange: {
    name: 'Change a road wheel',
    part: 'frontWheelL',
    parts: ['frontWheelL'],
    procedures: ['raiseForWheel', 'swapWheel', 'lowerAfterWheel'],
    sides: true,
  },
};
