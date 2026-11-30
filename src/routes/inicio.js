const express = require('express');
const requireAuth = require('../middleware/require-auth');
const { getLatestWifiChannelCache } = require('../services/wifi-repository');

const router = express.Router();

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    return res.json(await getLatestWifiChannelCache(req.auth.userId));
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
