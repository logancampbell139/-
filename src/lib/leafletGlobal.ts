import L from 'leaflet';

// leaflet.markercluster is a UMD plugin that expects a global L. Vite evaluates
// the ES module first, so expose the same Leaflet instance before loading it.
(window as unknown as { L: typeof L }).L = L;

export default L;
