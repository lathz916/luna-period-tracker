const mongoose = require('mongoose');

const cycleSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date },
  cycleLength: { type: Number },
  periodLength: { type: Number },
  flowIntensity: {
    type: String,
    enum: ['spotting', 'light', 'medium', 'heavy', 'very_heavy'],
    default: 'medium'
  },
  symptoms: [{
    type: String,
    enum: [
      'cramps', 'headache', 'backache', 'bloating', 'breast_tenderness',
      'mood_swings', 'fatigue', 'nausea', 'acne', 'insomnia',
      'food_cravings', 'anxiety', 'irritability', 'spotting', 'clots'
    ]
  }],
  notes: { type: String, maxlength: 500 },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

cycleSchema.index({ userId: 1, startDate: -1 });

module.exports = mongoose.model('Cycle', cycleSchema);