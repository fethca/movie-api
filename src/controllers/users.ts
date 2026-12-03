import { SensCritiqueAccount, fetchSensCritiqueUserId, syncSensCritique } from '@fethcat/shared/senscritique'
import { Request, Response } from 'express'
import { z } from 'zod'
import { User } from '../models/user.js'
import { getUsersWatched, getWatchers as watchers } from '../services/watched.js'
import { settings } from '../settings.js'

const schemas = {
  updatePreferences: z.object({ preferences: z.record(z.string(), z.unknown()) }),
  movieId: z.object({ id: z.coerce.number() }),
  markWatched: z.object({ date: z.coerce.date().optional() }),
  updateSensCritique: z.object({
    usernames: z.array(z.string().trim().min(1)).transform((usernames) => [...new Set(usernames)]),
  }),
}

export async function getMe(req: Request, res: Response) {
  const { success, failure } = req.logger.action('get_me')
  try {
    const user = await User.findOneAndUpdate(
      { name: req.user },
      { $setOnInsert: { name: req.user } },
      { upsert: true, new: true },
    )
    const [{ watched }] = await getUsersWatched([user.name])
    res.json({ user: { ...user, watched } })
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
    const added = usernames.filter((username) => !known.includes(username))
    for (const username of added) await fetchSensCritiqueUserId(settings.senscritique.url, username)
    await User.updateOne({ name: req.user }, { senscritique: usernames }, { upsert: true })
    await SensCritiqueAccount.insertMany(added.map((username) => ({ username })))
    const imported = await SensCritiqueAccount.distinct('username', { syncedAt: { $exists: true } })
    res.sendStatus(202)
    success()
    for (const username of usernames.filter((username) => !imported.includes(username))) {
      void importSensCritique(req, username)
    }
  } catch (error) {
    res.status(500).send(failure(error).message)
  }
}

async function importSensCritique(req: Request, username: string) {
  const { success, failure } = req.logger.action('import_senscritique', { username })
  try {
    await syncSensCritique(settings.senscritique.url, username)
    success()
  } catch (error) {
    failure(error)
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
