import mongoose, { Schema } from 'mongoose'

export const UserDBSchema = new Schema({
  name: { type: String, required: true, index: true, unique: true },
  preferences: { type: Schema.Types.Mixed, default: {} },
  watched: { type: Map, of: Date, default: {} },
  senscritique: { type: [String], default: [] },
})

export const User = mongoose.model('user', UserDBSchema)
