const express = require('express');
const { body, validationResult } = require('express-validator');
const Cycle = require('../models/Cycle');
const User = require('../models/User');
const { authenticate } = require('../middleware/auth');
const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  try {
    const cycles = await Cycle.find({ userId: req.userId }).sort({ startDate: -1 }).limit(24);
    res.json({ cycles });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch cycles.' });
  }
});

router.post('/', authenticate, [
  body('startDate').isISO8601(),
  body('flowIntensity').optional().isIn(['spotting', 'light', 'medium', 'heavy', 'very_heavy'])
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { startDate, endDate, flowIntensity, symptoms, notes } = req.body;

    const lastCycle = await Cycle.findOne({ userId: req.userId }).sort({ startDate: -1 });
    let cycleLength = null;
    if (lastCycle) {
      const diff = new Date(startDate) - new Date(lastCycle.startDate);
      cycleLength = Math.round(diff / (1000 * 60 * 60 * 24));
    }

    const periodLength = endDate
      ? Math.round((new Date(endDate) - new Date(startDate)) / (1000 * 60 * 60 * 24)) + 1
      : null;

    const cycle = new Cycle({
      userId: req.userId, startDate, endDate, cycleLength,
      periodLength, flowIntensity, symptoms: symptoms || [], notes, isActive: !endDate
    });
    await cycle.save();

    await User.findByIdAndUpdate(req.userId, { lastPeriodStart: startDate });
    res.status(201).json({ message: 'Cycle logged successfully! 🌸', cycle });
  } catch (error) {
    res.status(500).json({ error: 'Failed to log cycle.' });
  }
});

router.put('/:id', authenticate, async (req, res) => {
  try {
    const cycle = await Cycle.findOne({ _id: req.params.id, userId: req.userId });
    if (!cycle) return res.status(404).json({ error: 'Cycle not found.' });

    const { endDate, flowIntensity, symptoms, notes } = req.body;
    if (endDate) {
      cycle.endDate = endDate;
      cycle.isActive = false;
      cycle.periodLength = Math.round((new Date(endDate) - new Date(cycle.startDate)) / (1000 * 60 * 60 * 24)) + 1;
    }
    if (flowIntensity) cycle.flowIntensity = flowIntensity;
    if (symptoms) cycle.symptoms = symptoms;
    if (notes !== undefined) cycle.notes = notes;

    await cycle.save();
    res.json({ message: 'Cycle updated!', cycle });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update cycle.' });
  }
});

router.delete('/:id', authenticate, async (req, res) => {
  try {
    const cycle = await Cycle.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!cycle) return res.status(404).json({ error: 'Cycle not found.' });
    res.json({ message: 'Cycle deleted.' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete cycle.' });
  }
});

module.exports = router;