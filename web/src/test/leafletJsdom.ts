// TEST HELPER. Import it before any module that imports Leaflet.
// jsdom has no SVGSVGElement.createSVGRect, so Leaflet would think that the
// browser has no SVG and would draw on a canvas (which jsdom does not have).
// A real browser has the method. This stub makes Leaflet draw SVG paths, so
// tests can read them. It changes nothing in the app.
if (typeof SVGSVGElement !== 'undefined' && !('createSVGRect' in SVGSVGElement.prototype)) {
  Object.defineProperty(SVGSVGElement.prototype, 'createSVGRect', {
    configurable: true,
    value: () => ({ x: 0, y: 0, width: 0, height: 0 }),
  })
}
export {}
