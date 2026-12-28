importScripts('patterns.js', 'parser.js');
self.onmessage = function (e) {
  self.RDRead(e.data, function (f) { self.postMessage({ progress: f }); })
    .then(function (r) { self.postMessage({ result: r }); })
    .catch(function (err) { self.postMessage({ error: String(err && err.message || err) }); });
};
