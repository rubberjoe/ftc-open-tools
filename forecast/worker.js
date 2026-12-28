/* Fits the model and runs the simulation off the main thread. */
importScripts('../simulator/model.js', 'engine.js');
onmessage = e => {
  const { id, season, rows, asOf, cfg } = e.data;
  try {
    const M = self.FTCSim.fit(rows, season, asOf);
    if (!rows.some(m => m[1] < asOf)) throw new Error('No earlier played matches to learn from yet. Move the slider forward, or try again after the first event in this region.');
    const result = self.FTCForecast.run(self.FTCSim, M, cfg, p => postMessage({ id, progress: p }));
    postMessage({ id, result });
  } catch (err) { postMessage({ id, error: err.message || String(err) }); }
};
