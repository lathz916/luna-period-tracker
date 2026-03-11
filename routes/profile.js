const express = require('express');
const User = require('../models/User');
const Cycle = require('../models/Cycle');
const HealthLog = require('../models/HealthLog');
const { authenticate } = require('../middleware/auth');
const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    res.json({ user });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch profile.' });
  }
});

router.put('/', authenticate, async (req, res) => {
  try {
    const { name, dateOfBirth, averageCycleLength, averagePeriodLength, notifications } = req.body;
    const updateData = {};
    if (name) updateData.name = name;
    if (dateOfBirth) updateData.dateOfBirth = dateOfBirth;
    if (averageCycleLength) updateData.averageCycleLength = averageCycleLength;
    if (averagePeriodLength) updateData.averagePeriodLength = averagePeriodLength;
    if (notifications) updateData.notifications = notifications;

    const user = await User.findByIdAndUpdate(req.userId, updateData, { new: true, runValidators: true });
    res.json({ message: 'Profile updated!', user });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

router.get('/export', authenticate, async (req, res) => {
  try {
    const [user, cycles, healthLogs] = await Promise.all([
      User.findById(req.userId).select('-password'),
      Cycle.find({ userId: req.userId }).sort({ startDate: -1 }),
      HealthLog.find({ userId: req.userId }).sort({ date: -1 })
    ]);
    const exportData = {
      exportDate: new Date().toISOString(),
      profile: { name: user.name, email: user.email, averageCycleLength: user.averageCycleLength },
      cycles: cycles.map(c => ({
        startDate: c.startDate, endDate: c.endDate, cycleLength: c.cycleLength,
        periodLength: c.periodLength, flowIntensity: c.flowIntensity,
        symptoms: c.symptoms, notes: c.notes
      })),
      healthLogs: healthLogs.map(h => ({
        date: h.date, mood: h.mood, sleepHours: h.sleepHours,
        physicalActivity: h.physicalActivity, painLevel: h.painLevel,
        bodyTemperature: h.bodyTemperature, notes: h.notes
      }))
    };
    res.setHeader('Content-Disposition', 'attachment; filename="period-tracker-data.json"');
    res.setHeader('Content-Type', 'application/json');
    res.json(exportData);
  } catch (error) {
    res.status(500).json({ error: 'Failed to export data.' });
  }
});

router.delete('/', authenticate, async (req, res) => {
  try {
    await Promise.all([
      Cycle.deleteMany({ userId: req.userId }),
      HealthLog.deleteMany({ userId: req.userId }),
      User.findByIdAndDelete(req.userId)
    ]);
    res.json({ message: 'Account and all data deleted permanently.' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete account.' });
  }
});

module.exports = router;