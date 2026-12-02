import mongoose, { Schema } from 'mongoose'

export const UserDBSchema = new Schema({
  name: { type: String, required: true, index: true, unique: true },
  preferences: { type: Schema.Types.Mixed, default: {} },
  watched: { type: Map, of: Date, default: {} },
})

export const User = mongoose.model('user', UserDBSchema)

export async function getWatchedSince(days: number): Promise<number[]> {
  const since = Date.now() - days * 24 * 60 * 60 * 1000
  const users = await User.find({}, { watched: 1 }).lean<{ watched: Record<string, Date> }[]>()
  return users
    .flatMap(({ watched }) => Object.entries(watched))
    .filter(([, date]) => date.getTime() >= since)
    .map(([id]) => Number(id))
}
