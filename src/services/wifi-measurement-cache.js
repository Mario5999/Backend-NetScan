const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const cacheFile =
  process.env.NETSCAN_WIFI_MEASUREMENT_CACHE_FILE ||
  path.join(__dirname, '../../.local-cache/wifi-measurement-scan.json');

let pendingWrite = Promise.resolve();

async function readWifiMeasurementCache() {
  try {
    const contents = await fs.readFile(cacheFile, 'utf8');
    const cache = JSON.parse(contents);
    if (cache?.schemaVersion !== 1 || typeof cache.savedAt !== 'string') {
      throw new Error('El archivo de medición Wi-Fi no tiene un formato compatible.');
    }
    return cache;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function getWifiMeasurementCacheResponse() {
  const cache = await readWifiMeasurementCache();
  return {
    ok: true,
    demo: false,
    status: cache ? (cache.connected ? 'completed' : 'disconnected') : 'empty',
    savedAt: cache?.savedAt ?? null,
    source: cache?.source ?? null,
    connected: cache?.connected ?? false,
    measurement: cache?.measurement ?? null,
    localAnalysis: cache?.localAnalysis ?? null,
  };
}

function saveWifiMeasurementCache(cache) {
  const writeOperation = pendingWrite.then(async () => {
    const directory = path.dirname(cacheFile);
    await fs.mkdir(directory, { recursive: true });
    const temporaryFile = `${cacheFile}.${randomUUID()}.tmp`;
    await fs.writeFile(temporaryFile, `${JSON.stringify(cache, null, 2)}\n`, 'utf8');
    await fs.rename(temporaryFile, cacheFile);
  });

  pendingWrite = writeOperation.catch(() => undefined);
  return writeOperation;
}

module.exports = {
  getWifiMeasurementCacheResponse,
  readWifiMeasurementCache,
  saveWifiMeasurementCache,
};
