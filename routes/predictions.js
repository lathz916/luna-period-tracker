const express = require('express');
const Cycle = require('../models/Cycle');
const User = require('../models/User');
const { authenticate } = require('../middleware/auth');
const router = express.Router();

// Prediction algorithm
function calculatePredictions(cycles, userSettings) {
  if (!cycles || cycles.length === 0) {
    return { message: 'Log at least one cycle to see predictions.' };
  }

  const sorted = [...cycles].sort((a, b) => new Date(b.startDate) - new Date(a.startDate));
  const lastPeriod = sorted[0];

  // Calculate average cycle length from last 6 cycles
  let avgCycleLength = userSettings?.averageCycleLength || 28;
  let avgPeriodLength = userSettings?.averagePeriodLength || 5;

  if (sorted.length >= 2) {
    const recentCycles = sorted.slice(0, Math.min(6, sorted.length - 1));
    const lengths = recentCycles.filter(c => c.cycleLength >= 21 && c.cycleLength <= 45).map(c => c.cycleLength);
    if (lengths.length > 0) {
      avgCycleLength = Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length);
    }
  }

  if (sorted.length >= 2) {
    const periodsWithLength = sorted.filter(c => c.periodLength >= 2 && c.periodLength <= 10);
    if (periodsWithLength.length > 0) {
      avgPeriodLength = Math.round(periodsWithLength.reduce((a, b) => a + b.periodLength, 0) / periodsWithLength.length);
    }
  }

  const lastStart = new Date(lastPeriod.startDate);

  // Next period prediction
  const nextPeriodStart = new Date(lastStart);
  nextPeriodStart.setDate(nextPeriodStart.getDate() + avgCycleLength);

  const nextPeriodEnd = new Date(nextPeriodStart);
  nextPeriodEnd.setDate(nextPeriodEnd.getDate() + avgPeriodLength - 1);

  // Ovulation (typically 14 days before next period)
  const ovulationDay = new Date(nextPeriodStart);
  ovulationDay.setDate(ovulationDay.getDate() - 14);

  // Fertile window (5 days before ovulation + ovulation day)
  const fertileStart = new Date(ovulationDay);
  fertileStart.setDate(fertileStart.getDate() - 5);
  const fertileEnd = new Date(ovulationDay);
  fertileEnd.setDate(fertileEnd.getDate() + 1);

  // Days until next period
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysUntilNext = Math.round((nextPeriodStart - today) / (1000 * 60 * 60 * 24));

  // Current phase
  let currentPhase = '';
  let phaseDay = 0;
  const dayOfCycle = Math.round((today - lastStart) / (1000 * 60 * 60 * 24));

  if (dayOfCycle >= 0 && dayOfCycle < avgPeriodLength) {
    currentPhase = 'menstrual';
    phaseDay = dayOfCycle + 1;
  } else if (dayOfCycle < Math.round(avgCycleLength * 0.4)) {
    currentPhase = 'follicular';
    phaseDay = dayOfCycle - avgPeriodLength + 1;
  } else if (dayOfCycle >= avgCycleLength - 16 && dayOfCycle <= avgCycleLength - 12) {
    currentPhase = 'ovulation';
    phaseDay = dayOfCycle - (avgCycleLength - 16) + 1;
  } else {
    currentPhase = 'luteal';
    phaseDay = dayOfCycle - Math.round(avgCycleLength * 0.4) + 1;
  }

  // Predictions for next 3 cycles
  const futureCycles = [];
  for (let i = 0; i < 3; i++) {
    const start = new Date(nextPeriodStart);
    start.setDate(start.getDate() + i * avgCycleLength);
    const end = new Date(start);
    end.setDate(end.getDate() + avgPeriodLength - 1);
    futureCycles.push({ start: start.toISOString().split('T')[0], end: end.toISOString().split('T')[0] });
  }

  return {
    nextPeriod: {
      start: nextPeriodStart.toISOString().split('T')[0],
      end: nextPeriodEnd.toISOString().split('T')[0],
      daysUntil: daysUntilNext
    },
    ovulation: {
      date: ovulationDay.toISOString().split('T')[0],
      fertileWindowStart: fertileStart.toISOString().split('T')[0],
      fertileWindowEnd: fertileEnd.toISOString().split('T')[0]
    },
    currentPhase,
    phaseDay,
    dayOfCycle,
    avgCycleLength,
    avgPeriodLength,
    futureCycles,
    cycleRegularity: sorted.length >= 3 ? calculateRegularity(sorted) : 'insufficient_data'
  };
}

function calculateRegularity(cycles) {
  const lengths = cycles.filter(c => c.cycleLength >= 21 && c.cycleLength <= 45).map(c => c.cycleLength);
  if (lengths.length < 3) return 'insufficient_data';
  const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
  const variance = lengths.reduce((sum, l) => sum + Math.pow(l - avg, 2), 0) / lengths.length;
  const stdDev = Math.sqrt(variance);
  if (stdDev <= 2) return 'very_regular';
  if (stdDev <= 4) return 'regular';
  if (stdDev <= 7) return 'slightly_irregular';
  return 'irregular';
}

// GET /api/predictions
router.get('/', authenticate, async (req, res) => {
  try {
    const [cycles, user] = await Promise.all([
      Cycle.find({ userId: req.userId }).sort({ startDate: -1 }).limit(12),
      User.findById(req.userId)
    ]);

    const predictions = calculatePredictions(cycles, user);

    // Generate health insights
    const insights = generateInsights(predictions, cycles);

    res.json({ predictions, insights });
  } catch (error) {
    console.error('Predictions error:', error);
    res.status(500).json({ error: 'Failed to generate predictions.' });
  }
});

function generateInsights(predictions, cycles) {
  const insights = [];

  if (!predictions.nextPeriod) return insights;

  if (predictions.daysUntil !== undefined) {
    if (predictions.nextPeriod.daysUntil <= 3 && predictions.nextPeriod.daysUntil >= 0) {
      insights.push({ type: 'warning', icon: '🌸', message: `Your period is expected in ${predictions.nextPeriod.daysUntil} day(s). Consider preparing!` });
    }
  }

  if (predictions.currentPhase === 'menstrual') {
    insights.push({ type: 'info', icon: '💆', message: 'You\'re in your menstrual phase. Rest is important. Try light yoga or walking.' });
    insights.push({ type: 'tip', icon: '🥗', message: 'Eat iron-rich foods like leafy greens, beans, and lean meats to replenish iron levels.' });
  } else if (predictions.currentPhase === 'follicular') {
    insights.push({ type: 'info', icon: '⚡', message: 'Follicular phase: Energy levels rise! Great time for new projects and exercise.' });
  } else if (predictions.currentPhase === 'ovulation') {
    insights.push({ type: 'info', icon: '🌟', message: 'Ovulation phase: You may feel at your best! Social energy peaks.' });
  } else if (predictions.currentPhase === 'luteal') {
    insights.push({ type: 'info', icon: '🌙', message: 'Luteal phase: You may experience PMS. Practice self-care and reduce stress.' });
    insights.push({ type: 'tip', icon: '🧘', message: 'Magnesium-rich foods (dark chocolate, nuts, avocado) may help reduce PMS symptoms.' });
  }

  if (predictions.cycleRegularity === 'irregular') {
    insights.push({ type: 'alert', icon: '⚕️', message: 'Your cycles show some irregularity. Consider speaking with a healthcare provider.' });
  }

  if (cycles.length > 0) {
    const commonSymptoms = {};
    cycles.forEach(c => c.symptoms?.forEach(s => { commonSymptoms[s] = (commonSymptoms[s] || 0) + 1; }));
    const topSymptom = Object.entries(commonSymptoms).sort((a, b) => b[1] - a[1])[0];
    if (topSymptom) {
      insights.push({ type: 'pattern', icon: '📊', message: `Your most frequent symptom is ${topSymptom[0].replace(/_/g, ' ')}. Track this with your doctor if severe.` });
    }
  }

  return insights;
}

module.exports = router;
