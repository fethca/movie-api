import { Router } from 'express'
import {
  getActors,
  getCategories,
  getCountries,
  getDirectors,
  getGenres,
  getLanguages,
  getMax,
  getMovie,
  getMovies,
  getPolls,
  getVersions,
  searchActors,
  searchDirectors,
  searchMovie,
  searchPolls,
  updateMovie,
} from './controllers/movies.js'
import { getTMDB } from './controllers/radarr.js'
import { getStatus } from './controllers/status.js'
import {
  getMe,
  getWatchers,
  markWatched,
  unmarkWatched,
  updatePreferences,
  updateSensCritique,
} from './controllers/users.js'
import { user } from './middlewares/user.js'

export function router(): Router {
  const router = Router()

  router.get('/status', getStatus)

  router.get('/movies', getMovies)
  router.put('/movies/:id', updateMovie)
  router.get('/movies/:id', getMovie)
  router.get('/movies/:id/versions', getVersions)
  router.get('/movies/max/:property', getMax)
  router.get('/directors', getDirectors)
  router.get('/actors', getActors)
  router.get('/polls', getPolls)
  router.get('/directors/search', searchDirectors)
  router.get('/actors/search', searchActors)
  router.get('/polls/search', searchPolls)
  router.get('/categories', getCategories)
  router.get('/countries', getCountries)
  router.get('/genres', getGenres)
  router.get('/languages', getLanguages)
  router.get('/list', searchMovie)
  router.get('/tmdb', getTMDB)

  router.get('/me', user, getMe)
  router.put('/me/preferences', user, updatePreferences)
  router.put('/me/senscritique', user, updateSensCritique)
  router.get('/watchers', user, getWatchers)
  router.put('/movies/:id/watched', user, markWatched)
  router.delete('/movies/:id/watched', user, unmarkWatched)

  return router
}
