const express = require('express');
const HealthLog = require('../models/HealthLog');
const { authenticate } = require('../middleware/auth');
const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  try {
    const { days = 90 } = req.query;
    const since = new Date();
    since.setDate(since.getDate() - parseInt(days));
    const logs = await HealthLog.find({ userId: req.userId, date: { $gte: since } }).sort({ date: -1 });
    res.json({ logs });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch health logs.' });
  }
});

router.post('/', authenticate, async (req, res) => {
  try {
    const { date, mood, moodScore, sleepHours, sleepQuality, physicalActivity,
            activityMinutes, painLevel, painLocations, bodyTemperature, weight, waterIntake, notes } = req.body;

    const logDate = new Date(date || Date.now());
    logDate.setHours(0, 0, 0, 0);

    const existingLog = await HealthLog.findOne({ userId: req.userId, date: logDate });
    let log;
    if (existingLog) {
      Object.assign(existingLog, { mood, moodScore, sleepHours, sleepQuality, physicalActivity,
        activityMinutes, painLevel, painLocations, bodyTemperature, weight, waterIntake, notes });
      log = await existingLog.save();
    } else {
      log = new HealthLog({
        userId: req.userId, date: logDate, mood, moodScore, sleepHours, sleepQuality,
        physicalActivity, activityMinutes, painLevel, painLocations, bodyTemperature, weight, waterIntake, notes
      });
      await log.save();
    }
    res.status(201).json({ message: 'Health data logged! 💪', log });
  } catch (error) {
    res.status(500).json({ error: 'Failed to log health data.' });
  }
});

router.get('/trends', authenticate, async (req, res) => {
  try {
    const logs = await HealthLog.find({ userId: req.userId }).sort({ date: -1 }).limit(90);
    const moodMap = { very_happy: 5, happy: 4, energetic: 4, neutral: 3, tired: 2, anxious: 2, sad: 2, irritable: 2, very_sad: 1 };
    const trends = { averageSleep: 0, averagePain: 0, averageMood: 0, mostCommonMood: '', totalLogs: logs.length, moodDistribution: {} };

    if (logs.length > 0) {
      let sleepSum = 0, sleepCount = 0, painSum = 0, painCount = 0, moodSum = 0, moodCount = 0;
      const moodCounts = {};
      logs.forEach(log => {
        if (log.sleepHours != null) { sleepSum += log.sleepHours; sleepCount++; }
        if (log.painLevel != null) { painSum += log.painLevel; painCount++; }
        if (log.mood) {
          moodCounts[log.mood] = (moodCounts[log.mood] || 0) + 1;
          if (moodMap[log.mood]) { moodSum += moodMap[log.mood]; moodCount++; }
        }
      });
      trends.averageSleep = sleepCount ? (sleepSum / sleepCount).toFixed(1) : 0;
      trends.averagePain = painCount ? (painSum / painCount).toFixed(1) : 0;
      trends.averageMood = moodCount ? (moodSum / moodCount).toFixed(1) : 0;
      trends.moodDistribution = moodCounts;
      trends.mostCommonMood = Object.entries(moodCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    }
    res.json({ trends, logs: logs.slice(0, 30) });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch trends.' });
  }
});

module.exports = router;