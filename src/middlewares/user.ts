import { NextFunction, Request, Response } from 'express'
import { settings } from '../settings.js'

export function user(req: Request, res: Response, next: NextFunction) {
  const name = req.header(settings.auth.userHeader) || settings.auth.devUser
  if (!name) {
    res.sendStatus(401)
    return
  }
  req.user = name
  next()
}
