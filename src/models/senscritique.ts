import mongoose, { Schema } from 'mongoose'

export const SensCritiqueAccountDBSchema = new Schema({
  username: { type: String, required: true, index: true, unique: true },
  watched: { type: Map, of: Date, default: {} },
  syncedAt: { type: Date },
})

export const SensCritiqueAccount = mongoose.model('senscritique_account', SensCritiqueAccountDBSchema)
