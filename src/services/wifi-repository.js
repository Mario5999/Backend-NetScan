const { randomUUID } = require('node:crypto');
const { query, withTransaction } = require('../db/pool');

const latestCaptureSql = `
  SELECT
    capture.id,
    capture.source,
    capture.connected,
    capture.captured_at,
    capture.current_connection,
    capture.measurement,
    capture.network_count,
    local_analysis.result AS local_analysis,
    channel_analysis.result AS channel_analysis,
    COALESCE(
      JSONB_AGG(
        JSONB_BUILD_OBJECT(
          'ssid', network.ssid,
          'bssid', network.bssid,
          'security', network.security,
          'frequencyMhz', network.frequency_mhz,
          'channel', network.channel,
          'signalDbm', network.signal_dbm,
          'band', network.band
        ) ORDER BY network.position
      ) FILTER (WHERE network.id IS NOT NULL),
      '[]'::JSONB
    ) AS networks
  FROM wifi_captures AS capture
  LEFT JOIN local_analyses AS local_analysis ON local_analysis.capture_id = capture.id
  LEFT JOIN channel_analyses AS channel_analysis ON channel_analysis.capture_id = capture.id
  LEFT JOIN wifi_networks AS network ON network.capture_id = capture.id
  WHERE capture.user_id = $1 AND capture.source = $2
  GROUP BY capture.id, local_analysis.result, channel_analysis.result
  ORDER BY capture.captured_at DESC
  LIMIT 1
`;

function mapCapture(row) {
  if (!row) {
    return {
      ok: true,
      demo: false,
      status: 'empty',
      savedAt: null,
      source: null,
      connected: false,
      currentConnection: null,
      networkCount: 0,
      networks: [],
      channelAnalysis: null,
      localAnalysis: null,
    };
  }

  return {
    ok: true,
    demo: false,
    status: row.network_count > 0 ? 'completed' : 'empty',
    savedAt: new Date(row.captured_at).toISOString(),
    source: row.source,
    connected: row.connected,
    currentConnection: row.current_connection,
    networkCount: row.network_count,
    networks: row.networks,
    channelAnalysis: row.channel_analysis,
    localAnalysis: row.local_analysis,
  };
}

async function insertCapture(userId, capture) {
  const id = randomUUID();
  const capturedAt = new Date();

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO wifi_captures
        (id, user_id, source, connected, captured_at, current_connection, measurement, network_count)
       VALUES ($1, $2, $3, $4, $5, $6::JSONB, $7::JSONB, $8)`,
      [
        id,
        userId,
        capture.source,
        capture.connected,
        capturedAt,
        JSON.stringify(capture.currentConnection ?? null),
        JSON.stringify(capture.measurement ?? {}),
        capture.networkCount,
      ],
    );

    if (capture.localAnalysis) {
      await client.query(
        'INSERT INTO local_analyses (capture_id, result) VALUES ($1, $2::JSONB)',
        [id, JSON.stringify(capture.localAnalysis)],
      );
    }

    if (capture.channelAnalysis) {
      await client.query(
        'INSERT INTO channel_analyses (capture_id, result) VALUES ($1, $2::JSONB)',
        [id, JSON.stringify(capture.channelAnalysis)],
      );
    }

    for (const [position, network] of capture.networks.entries()) {
      await client.query(
        `INSERT INTO wifi_networks
          (id, capture_id, position, ssid, bssid, security, frequency_mhz, channel, signal_dbm, band)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          randomUUID(),
          id,
          position,
          network.ssid,
          network.bssid,
          network.security,
          network.frequencyMhz,
          network.channel,
          network.signalDbm,
          network.band,
        ],
      );
    }
  });

  return {
    id,
    savedAt: capturedAt.toISOString(),
    source: capture.source,
    connected: capture.connected,
    currentConnection: capture.currentConnection ?? null,
    measurement: capture.measurement ?? {},
    networkCount: capture.networkCount,
    networks: capture.networks,
    channelAnalysis: capture.channelAnalysis ?? null,
    localAnalysis: capture.localAnalysis ?? null,
  };
}

async function saveWifiChannelScan(userId, scan) {
  return insertCapture(userId, {
    source: 'android-wifi-scan',
    connected: scan.connected,
    currentConnection: scan.currentConnection ?? null,
    measurement: scan.measurement ?? {},
    networkCount: scan.networkCount,
    networks: scan.networks,
    channelAnalysis: scan.channelAnalysis,
    localAnalysis: scan.localAnalysis,
  });
}

async function saveWifiMeasurement(userId, measurement) {
  const saved = await insertCapture(userId, {
    source: 'android-wifi-measurement',
    connected: measurement.connected,
    currentConnection: null,
    measurement: {
      connected: measurement.connected,
      ...(measurement.signalDbm === undefined ? {} : { signalDbm: measurement.signalDbm }),
      ...(measurement.frequencyMhz === undefined ? {} : { frequencyMhz: measurement.frequencyMhz }),
    },
    networkCount: 0,
    networks: [],
    channelAnalysis: null,
    localAnalysis: measurement.localAnalysis,
  });

  return {
    ok: true,
    demo: false,
    status: 'saved',
    ...saved,
  };
}

async function saveNetworkAnalysis(userId, analysis) {
  const analysisId = randomUUID();
  const captureId = randomUUID();
  const deviceScanId = randomUUID();
  const startedAt = new Date(analysis.startedAt);
  const completedAt = new Date(analysis.completedAt);
  const capture = analysis.wifiCapture;
  const devices = analysis.deviceScan.devices;

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO analysis_runs
        (id, user_id, started_at, completed_at, status, wifi_status, device_status, errors)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::JSONB)`,
      [
        analysisId,
        userId,
        startedAt,
        completedAt,
        analysis.status,
        analysis.wifiStatus,
        analysis.deviceScan.status,
        JSON.stringify(analysis.errors ?? {}),
      ],
    );

    await client.query(
      `INSERT INTO wifi_captures
        (id, user_id, analysis_run_id, source, connected, captured_at,
         current_connection, measurement, network_count)
       VALUES ($1, $2, $3, $4, $5, $6, $7::JSONB, $8::JSONB, $9)`,
      [
        captureId,
        userId,
        analysisId,
        capture.source,
        capture.connected,
        completedAt,
        JSON.stringify(capture.currentConnection ?? null),
        JSON.stringify(capture.measurement ?? {}),
        capture.networkCount,
      ],
    );

    if (capture.localAnalysis) {
      await client.query(
        'INSERT INTO local_analyses (capture_id, result) VALUES ($1, $2::JSONB)',
        [captureId, JSON.stringify(capture.localAnalysis)],
      );
    }

    if (capture.channelAnalysis) {
      await client.query(
        'INSERT INTO channel_analyses (capture_id, result) VALUES ($1, $2::JSONB)',
        [captureId, JSON.stringify(capture.channelAnalysis)],
      );
    }

    for (const [position, network] of capture.networks.entries()) {
      await client.query(
        `INSERT INTO wifi_networks
          (id, capture_id, position, ssid, bssid, security, frequency_mhz, channel, signal_dbm, band)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          randomUUID(),
          captureId,
          position,
          network.ssid,
          network.bssid,
          network.security,
          network.frequencyMhz,
          network.channel,
          network.signalDbm,
          network.band,
        ],
      );
    }

    await client.query(
      `INSERT INTO device_scans (id, user_id, analysis_run_id, captured_at, device_count)
       VALUES ($1, $2, $3, $4, $5)`,
      [deviceScanId, userId, analysisId, completedAt, devices.length],
    );

    for (const device of devices) {
      await client.query(
        `INSERT INTO detected_devices (id, scan_id, ip, name, ports, is_gateway)
         VALUES ($1, $2, $3::INET, $4, $5::INTEGER[], $6)`,
        [randomUUID(), deviceScanId, device.ip, device.name, device.ports, device.isGateway],
      );
    }
  });

  return {
    ok: true,
    demo: false,
    analysisId,
    status: analysis.status,
    savedAt: completedAt.toISOString(),
  };
}

async function getLatestWifiChannelCache(userId) {
  const { rows } = await query(latestCaptureSql, [userId, 'android-wifi-scan']);
  return mapCapture(rows[0]);
}

async function getLatestWifiMeasurementCache(userId) {
  const { rows } = await query(
    `SELECT captured_at, source, connected, measurement, local_analysis.result AS local_analysis
     FROM wifi_captures AS capture
     LEFT JOIN local_analyses AS local_analysis ON local_analysis.capture_id = capture.id
     WHERE capture.user_id = $1 AND source = 'android-wifi-measurement'
     ORDER BY captured_at DESC
     LIMIT 1`,
    [userId],
  );
  const row = rows[0];
  return {
    ok: true,
    demo: false,
    status: row ? (row.connected ? 'completed' : 'disconnected') : 'empty',
    savedAt: row ? new Date(row.captured_at).toISOString() : null,
    source: row?.source ?? null,
    connected: row?.connected ?? false,
    measurement: row?.measurement ?? null,
    localAnalysis: row?.local_analysis ?? null,
  };
}

async function getWifiScanHistory(userId) {
  const { rows } = await query(
    `WITH history_entries AS (
       SELECT
         run.id::TEXT AS id,
         run.started_at AS captured_at,
         run.status,
         run.wifi_status,
         run.device_status,
         run.errors,
         capture.connected,
         capture.network_count,
         capture.current_connection,
         channel_analysis.result AS channel_analysis,
         COALESCE(device_scan.device_count, 0)::INTEGER AS device_count,
         COALESCE(device_preview.devices, '[]'::JSONB) AS devices
       FROM analysis_runs AS run
       LEFT JOIN wifi_captures AS capture ON capture.analysis_run_id = run.id
       LEFT JOIN channel_analyses AS channel_analysis ON channel_analysis.capture_id = capture.id
       LEFT JOIN device_scans AS device_scan ON device_scan.analysis_run_id = run.id
       LEFT JOIN LATERAL (
         SELECT JSONB_AGG(
           JSONB_BUILD_OBJECT(
             'ip', preview.ip,
             'name', preview.name,
             'ports', preview.ports,
             'isGateway', preview.is_gateway
           ) ORDER BY preview.ip
         ) AS devices
         FROM (
           SELECT detected.ip::TEXT AS ip, detected.name, detected.ports, detected.is_gateway
           FROM detected_devices AS detected
           WHERE detected.scan_id = device_scan.id
           ORDER BY detected.ip
           LIMIT 2
         ) AS preview
       ) AS device_preview ON TRUE
       WHERE run.user_id = $1

       UNION ALL

       SELECT
         capture.id::TEXT AS id,
         capture.captured_at,
         'legacy'::TEXT AS status,
         'unknown'::TEXT AS wifi_status,
         'unknown'::TEXT AS device_status,
         '{}'::JSONB AS errors,
         capture.connected,
         capture.network_count,
         capture.current_connection,
         channel_analysis.result AS channel_analysis,
         0::INTEGER AS device_count,
         '[]'::JSONB AS devices
       FROM wifi_captures AS capture
       LEFT JOIN channel_analyses AS channel_analysis ON channel_analysis.capture_id = capture.id
       WHERE capture.user_id = $1
         AND capture.source = 'android-wifi-scan'
         AND capture.analysis_run_id IS NULL

       UNION ALL

       SELECT
         device_scan.id::TEXT AS id,
         device_scan.captured_at,
         'legacy'::TEXT AS status,
         'unknown'::TEXT AS wifi_status,
         'unknown'::TEXT AS device_status,
         '{}'::JSONB AS errors,
         FALSE AS connected,
         0::INTEGER AS network_count,
         NULL::JSONB AS current_connection,
         NULL::JSONB AS channel_analysis,
         device_scan.device_count,
         COALESCE(device_preview.devices, '[]'::JSONB) AS devices
       FROM device_scans AS device_scan
       LEFT JOIN LATERAL (
         SELECT JSONB_AGG(
           JSONB_BUILD_OBJECT(
             'ip', preview.ip,
             'name', preview.name,
             'ports', preview.ports,
             'isGateway', preview.is_gateway
           ) ORDER BY preview.ip
         ) AS devices
         FROM (
           SELECT detected.ip::TEXT AS ip, detected.name, detected.ports, detected.is_gateway
           FROM detected_devices AS detected
           WHERE detected.scan_id = device_scan.id
           ORDER BY detected.ip
           LIMIT 2
         ) AS preview
       ) AS device_preview ON TRUE
       WHERE device_scan.user_id = $1 AND device_scan.analysis_run_id IS NULL
     )
     SELECT COUNT(*) OVER ()::INTEGER AS total_count, history_entries.*
     FROM history_entries
     ORDER BY captured_at DESC
     LIMIT 100`,
    [userId],
  );

  return {
    ok: true,
    demo: false,
    savedScanCount: rows[0]?.total_count ?? 0,
    savedAnalysisCount: rows[0]?.total_count ?? 0,
    scans: rows.map((row) => ({
      id: row.id,
      savedAt: new Date(row.captured_at).toISOString(),
      status: row.status,
      wifiStatus: row.wifi_status,
      deviceStatus: row.device_status,
      errors: row.errors,
      connected: row.connected,
      networkCount: row.network_count,
      currentChannel: row.current_connection?.channel ?? null,
      recommendedChannel: row.channel_analysis?.recommendedChannel ?? null,
      deviceCount: row.device_count,
      devices: row.devices,
    })),
  };
}

async function getNetworkAnalysisDetail(userId, analysisId) {
  const { rows } = await query(
    `SELECT
       run.id,
       run.started_at,
       run.completed_at,
       run.status,
       run.wifi_status,
       run.device_status,
       run.errors,
       capture.id AS capture_id,
       capture.source,
       capture.connected,
       capture.current_connection,
       capture.measurement,
       capture.network_count,
       local_analysis.result AS local_analysis,
       channel_analysis.result AS channel_analysis,
       COALESCE(network_rows.networks, '[]'::JSONB) AS networks,
       COALESCE(device_scan.device_count, 0)::INTEGER AS device_count,
       COALESCE(device_rows.devices, '[]'::JSONB) AS devices
     FROM analysis_runs AS run
     LEFT JOIN wifi_captures AS capture ON capture.analysis_run_id = run.id
     LEFT JOIN local_analyses AS local_analysis ON local_analysis.capture_id = capture.id
     LEFT JOIN channel_analyses AS channel_analysis ON channel_analysis.capture_id = capture.id
     LEFT JOIN LATERAL (
       SELECT JSONB_AGG(
         JSONB_BUILD_OBJECT(
           'ssid', network.ssid,
           'bssid', network.bssid,
           'security', network.security,
           'frequencyMhz', network.frequency_mhz,
           'channel', network.channel,
           'signalDbm', network.signal_dbm,
           'band', network.band
         ) ORDER BY network.position
       ) AS networks
       FROM wifi_networks AS network
       WHERE network.capture_id = capture.id
     ) AS network_rows ON TRUE
     LEFT JOIN device_scans AS device_scan ON device_scan.analysis_run_id = run.id
     LEFT JOIN LATERAL (
       SELECT JSONB_AGG(
         JSONB_BUILD_OBJECT(
           'ip', detected.ip::TEXT,
           'name', detected.name,
           'ports', detected.ports,
           'isGateway', detected.is_gateway
         ) ORDER BY detected.ip
       ) AS devices
       FROM detected_devices AS detected
       WHERE detected.scan_id = device_scan.id
     ) AS device_rows ON TRUE
     WHERE run.id = $1::UUID AND run.user_id = $2
     LIMIT 1`,
    [analysisId, userId],
  );

  const row = rows[0];
  if (!row) return null;

  return {
    ok: true,
    demo: false,
    analysis: {
      id: row.id,
      startedAt: new Date(row.started_at).toISOString(),
      completedAt: new Date(row.completed_at).toISOString(),
      status: row.status,
      wifiStatus: row.wifi_status,
      deviceStatus: row.device_status,
      errors: row.errors,
      wifiCapture: row.capture_id
        ? {
            source: row.source,
            connected: row.connected,
            currentConnection: row.current_connection,
            measurement: row.measurement,
            networkCount: row.network_count,
            localAnalysis: row.local_analysis,
            channelAnalysis: row.channel_analysis,
            networks: row.networks,
          }
        : null,
      deviceScan: {
        deviceCount: row.device_count,
        devices: row.devices,
      },
    },
  };
}

async function saveDeviceScan(userId, devices) {
  const scanId = randomUUID();
  const capturedAt = new Date();

  await withTransaction(async (client) => {
    await client.query(
      'INSERT INTO device_scans (id, user_id, captured_at, device_count) VALUES ($1, $2, $3, $4)',
      [scanId, userId, capturedAt, devices.length],
    );

    for (const device of devices) {
      await client.query(
        `INSERT INTO detected_devices (id, scan_id, ip, name, ports, is_gateway)
         VALUES ($1, $2, $3::INET, $4, $5::INTEGER[], $6)`,
        [randomUUID(), scanId, device.ip, device.name, device.ports, device.isGateway],
      );
    }
  });

  return { ok: true, saved: true, count: devices.length, scanId };
}

async function getDevices(userId, queryText = '') {
  const normalizedQuery = queryText.trim();
  const { rows } = await query(
    `WITH latest_scan AS (
       SELECT id FROM device_scans WHERE user_id = $1 ORDER BY captured_at DESC LIMIT 1
     )
     SELECT
       COUNT(*) OVER ()::INTEGER AS total_count,
       detected.ip::TEXT AS ip,
       detected.name,
       detected.ports,
       detected.is_gateway AS "isGateway"
     FROM detected_devices AS detected
     JOIN latest_scan ON latest_scan.id = detected.scan_id
     WHERE $2 = ''
        OR detected.ip::TEXT ILIKE '%' || $2 || '%'
        OR detected.name ILIKE '%' || $2 || '%'
        OR EXISTS (
          SELECT 1 FROM UNNEST(detected.ports) AS open_port(port_number)
          WHERE open_port.port_number::TEXT ILIKE '%' || $2 || '%'
        )
     ORDER BY detected.ip`,
    [userId, normalizedQuery],
  );

  return {
    ok: true,
    demo: false,
    returnedCount: rows[0]?.total_count ?? 0,
    devices: rows.map(({ ip, name, ports, isGateway }) => ({ ip, name, ports, isGateway })),
  };
}

module.exports = {
  getDevices,
  getNetworkAnalysisDetail,
  saveNetworkAnalysis,
  getLatestWifiChannelCache,
  getLatestWifiMeasurementCache,
  getWifiScanHistory,
  saveDeviceScan,
  saveWifiChannelScan,
  saveWifiMeasurement,
};
