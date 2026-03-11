const mongoose = require('mongoose');

const healthLogSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  date: { type: Date, required: true, default: Date.now },
  mood: {
    type: String,
    enum: ['very_happy', 'happy', 'neutral', 'sad', 'very_sad', 'anxious', 'irritable', 'energetic', 'tired']
  },
  moodScore: { type: Number, min: 1, max: 10 },
  sleepHours: { type: Number, min: 0, max: 24 },
  sleepQuality: {
    type: String,
    enum: ['excellent', 'good', 'fair', 'poor', 'very_poor']
  },
  physicalActivity: {
    type: String,
    enum: ['none', 'light', 'moderate', 'intense', 'very_intense']
  },
  activityMinutes: { type: Number, min: 0, max: 1440 },
  painLevel: { type: Number, min: 0, max: 10 },
  painLocations: [{
    type: String,
    enum: ['none', 'lower_abdomen', 'lower_back', 'upper_back', 'head', 'legs', 'breasts', 'full_body']
  }],
  bodyTemperature: { type: Number, min: 35, max: 42 },
  weight: { type: Number, min: 20, max: 500 },
  waterIntake: { type: Number, min: 0 },
  notes: { type: String, maxlength: 500 }
}, { timestamps: true });

healthLogSchema.index({ userId: 1, date: -1 });

module.exports = mongoose.model('HealthLog', healthLogSchema);