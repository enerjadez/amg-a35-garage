// Published A35 hatchback sizes used by the procedural model. Metres.
export const DIM = {
  length: 4.436,
  width: 1.797,
  height: 1.405,
  wheelbase: 2.729,
  trackFront: 1.573,
  trackRear: 1.570,
  overhangFront: 0.917,
  overhangRear: 0.790,
  wheel: { rimIn: 18, width: 0.235, aspect: 0.40 },
  paint: 0x9b2434, // screen approximation of designo Patagonia Red metallic, code 993
};

export const axleZ = { front: DIM.wheelbase / 2, rear: -DIM.wheelbase / 2 };
export const noseZ = axleZ.front + DIM.overhangFront;
export const tailZ = axleZ.rear - DIM.overhangRear;
export const tireRadius = (DIM.wheel.rimIn * 0.0254 + 2 * DIM.wheel.width * DIM.wheel.aspect) / 2;
