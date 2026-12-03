import { Request, Response } from 'express'
import { z } from 'zod'
import { SensCritiqueAccount } from '../models/senscritique.js'
import { User } from '../models/user.js'
import { syncSensCritique } from '../services/senscritique.js'
import { getWatchers as watchers } from '../services/watched.js'

const schemas = {
  updatePreferences: z.object({ preferences: z.record(z.string(), z.unknown()) }),
  movieId: z.object({ id: z.coerce.number() }),
  markWatched: z.object({ date: z.coerce.date().optional() }),
  updateSensCritique: z.object({ usernames: z.array(z.string().trim().min(1)) }),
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

export async function updateSensCritique(req: Request, res: Response) {
  const { success, failure } = req.logger.action('update_senscritique')
  try {
    const { usernames } = schemas.updateSensCritique.parse(req.body)
    const known = await SensCritiqueAccount.distinct('username')
    for (const username of usernames.filter((username) => !known.includes(username))) {
      await syncSensCritique(username)
    }
    await User.updateOne({ name: req.user }, { senscritique: usernames }, { upsert: true })
    await SensCritiqueAccount.deleteMany({ username: { $nin: await User.distinct('senscritique') } })
    res.sendStatus(200)
    success()
  } catch (error) {
    res.status(500).send(failure(error).message)
  }
}

export async function getWatchers(req: Request, res: Response) {
  const { success, failure } = req.logger.action('get_watchers')
  try {
    res.json({ watchers: await watchers() })
    success()
  } catch (error) {
    res.status(500).send(failure(error).message)
  }
}
