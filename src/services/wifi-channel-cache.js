const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const cacheFile =
  process.env.NETSCAN_WIFI_CHANNEL_CACHE_FILE ||
  path.join(__dirname, '../../.local-cache/wifi-channel-scan.json');

let pendingWrite = Promise.resolve();

async function readWifiChannelCache() {
  try {
    const contents = await fs.readFile(cacheFile, 'utf8');
    const cache = JSON.parse(contents);
    if (cache?.schemaVersion !== 1 || typeof cache.savedAt !== 'string') {
      throw new Error('El archivo de caché Wi-Fi no tiene un formato compatible.');
    }
    return cache;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function getWifiChannelCacheResponse() {
  const cache = await readWifiChannelCache();
  return {
    ok: true,
    demo: false,
    status: cache
      ? cache.networkCount > 0
        ? 'completed'
        : 'empty'
      : 'empty',
    savedAt: cache?.savedAt ?? null,
    source: cache?.source ?? null,
    connected: cache?.connected ?? false,
    currentConnection: cache?.currentConnection ?? null,
    networkCount: cache?.networkCount ?? 0,
    networks: cache?.networks ?? [],
    channelAnalysis: cache?.channelAnalysis ?? null,
    localAnalysis: cache?.localAnalysis ?? null,
  };
}

function saveWifiChannelCache(cache) {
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
  getWifiChannelCacheResponse,
  readWifiChannelCache,
  saveWifiChannelCache,
};
