import { Request, Response } from 'express'
import { z } from 'zod'
import { User } from '../models/user.js'

const schemas = {
  updatePreferences: z.object({ preferences: z.record(z.string(), z.unknown()) }),
  movieId: z.object({ id: z.coerce.number() }),
  markWatched: z.object({ date: z.coerce.date().optional() }),
}

export async function getMe(req: Request, res: Response) {
  const { success, failure } = req.logger.action('get_me')
  try {
    const user = await User.findOneAndUpdate(
      { name: req.user },
      { $setOnInsert: { name: req.user } },
      { upsert: true, new: true },
    )
    res.json({ user })
    success()
  } catch (error) {
    res.status(500).send(failure(error).message)
  }
}

export async function updatePreferences(req: Request, res: Response) {
  const { success, failure } = req.logger.action('update_preferences')
  try {
    const { preferences } = schemas.updatePreferences.parse(req.body)
    await User.updateOne({ name: req.user }, { preferences }, { upsert: true })
    res.sendStatus(200)
    success()
  } catch (error) {
    res.status(500).send(failure(error).message)
  }
}

export async function markWatched(req: Request, res: Response) {
  const { success, failure } = req.logger.action('mark_watched')
  try {
    const { id } = schemas.movieId.parse(req.params)
    const { date = new Date() } = schemas.markWatched.parse(req.body ?? {})
    await User.updateOne({ name: req.user }, { $set: { [`watched.${id}`]: date } }, { upsert: true })
    res.sendStatus(200)
    success()
  } catch (error) {
    res.status(500).send(failure(error).message)
  }
}

export async function unmarkWatched(req: Request, res: Response) {
  const { success, failure } = req.logger.action('unmark_watched')
  try {
    const { id } = schemas.movieId.parse(req.params)
    await User.updateOne({ name: req.user }, { $unset: { [`watched.${id}`]: 1 } })
    res.sendStatus(200)
    success()
  } catch (error) {
    res.status(500).send(failure(error).message)
  }
}
