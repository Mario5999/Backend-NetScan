const express = require('express');
const requireAuth = require('../middleware/require-auth');
const {
  getNetworkAnalysisDetail,
  getWifiScanHistory,
} = require('../services/wifi-repository');

const router = express.Router();

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    return res.json(await getWifiScanHistory(req.auth.userId));
  } catch (error) {
    return next(error);
  }
});

router.get('/:analysisId', async (req, res, next) => {
  const { analysisId } = req.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(analysisId)) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_ANALYSIS_ID',
        message: 'El identificador del análisis no es válido.',
      },
    });
  }

  try {
    const result = await getNetworkAnalysisDetail(req.auth.userId, analysisId);
    if (!result) {
      return res.status(404).json({
        ok: false,
        error: {
          code: 'ANALYSIS_NOT_FOUND',
          message: 'No se encontró un análisis de esta cuenta con ese identificador.',
        },
      });
    }
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
