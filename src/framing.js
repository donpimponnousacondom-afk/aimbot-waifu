// Camera-space positions for the shooter, rifle and companion.
// Keep a single source for the live range and the reference captures.
export const cameraRig = Object.freeze({
  rangeFov:60, weaponFov:51, eyeHeight:1.65, pitch:.108,
  zoom:1.58, raiseSeconds:.195, releaseSeconds:.16,
  hip:Object.freeze({
    // Measure from the shoulder to the saddle, not the end of the stock.
    // Bound the offset in screen space on narrower windows.
    x:.765,y:-.248,z:-1.61,rifle:.735,convergence:6.49,
    seatX:.028,seatY:.104,rider:.154,turn:-.59
  }),
  sights:Object.freeze({
    eyeDistance:2.62,rifle:.688,convergence:7.12,
    seatX:1.15,seatY:-.735,rider:.176,turn:-.578
  })
})
