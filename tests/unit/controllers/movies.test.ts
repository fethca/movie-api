import { Movie } from '@fethcat/shared/mongo'
import { Request } from 'express'
import { getLanguages, getMovies, getVersions, updateMovie } from '../../../src/controllers/movies.js'
import { getWatchedFilter } from '../../../src/services/watched.js'
import { mockReqRes } from '../../mock.js'

vi.mock('../../../src/services/watched.js')

const senscritique = {
  actors: [],
  category: 'Film',
  countries: [],
  dateRelease: '2024-03-21',
  dateReleaseOriginal: '2024-03-21',
  directors: [],
  duration: 6840,
  frenchReleaseDate: '2024-03-21',
  genresInfos: [],
  id: 1,
  originalTitle: 'Unfound',
  pictures: { backdrops: [], posters: [], screenshots: [] },
  polls: [],
  popularity: 0,
  rating: 5,
  slug: 'unfound',
  stats: { ratingCount: 0, wishCount: 0, recommendCount: 0, reviewCount: 0 },
  synopsis: '',
  title: 'Unfound',
  yearOfProduction: 2022,
}

const tmdb = {
  cleanTitle: 'found',
  genres: [],
  images: [],
  imdbId: 'tt1',
  originalLanguage: { id: 1, name: 'English' },
  originalTitle: 'Found',
  popularity: 1,
  ratings: {},
  runtime: 0,
  searchQuery: 42,
  sortTitle: 'found',
  studio: 'studio',
  title: 'Found',
  tmdbId: 42,
  year: 2022,
}

const opsDatas = { lastJobDate: 1000, lastUpdateDate: 1000, unfound: true }

describe('getMovies', () => {
  beforeEach(() => {
    vi.spyOn(Movie, 'countDocuments').mockResolvedValue(1 as never)
    const query = { sort: vi.fn(), skip: vi.fn(), limit: vi.fn().mockResolvedValue([]) }
    query.sort.mockReturnValue(query)
    query.skip.mockReturnValue(query)
    vi.spyOn(Movie, 'find').mockReturnValue(query as never)
  })

  it('should only return unfound movies when unfound is true', async () => {
    const { req, res } = mockReqRes({ query: { unfound: 'true' } } as unknown as Request)
    await getMovies(req, res)
    expect(Movie.find).toHaveBeenCalledWith({ 'opsDatas.unfound': true, edition: { $ne: true } })
  })

  it('should not filter on unfound when unfound is false', async () => {
    const { req, res } = mockReqRes({ query: { unfound: 'false' } } as unknown as Request)
    await getMovies(req, res)
    expect(Movie.find).toHaveBeenCalledWith({ edition: { $ne: true } })
  })

  it('should hide movies watched within the given days by the chosen watchers', async () => {
    vi.mocked(getWatchedFilter).mockResolvedValue({ id: { $nin: [7] } })
    const query = { watched: 'hide:90', watchedBy: 'jay,zoe' }
    const { req, res } = mockReqRes({ query } as unknown as Request)
    await getMovies(req, res)
    expect(getWatchedFilter).toHaveBeenCalledWith(['hide', 90], ['jay', 'zoe'])
    expect(Movie.find).toHaveBeenCalledWith({ id: { $nin: [7] }, edition: { $ne: true } })
  })

  it('should hide every watched movie', async () => {
    const { req, res } = mockReqRes({ query: { watched: 'hide:all' } } as unknown as Request)
    await getMovies(req, res)
    expect(getWatchedFilter).toHaveBeenCalledWith(['hide', 'all'], undefined)
  })

  it('should only show movies watched before the given days', async () => {
    vi.mocked(getWatchedFilter).mockResolvedValue({ id: { $in: [7] } })
    const { req, res } = mockReqRes({ query: { watched: 'before:365', watchedBy: '' } } as unknown as Request)
    await getMovies(req, res)
    expect(getWatchedFilter).toHaveBeenCalledWith(['before', 365], [])
    expect(Movie.find).toHaveBeenCalledWith({ id: { $in: [7] }, edition: { $ne: true } })
  })

  it('should not filter on watched movies by default', async () => {
    const { req, res } = mockReqRes({ query: {} } as unknown as Request)
    await getMovies(req, res)
    expect(getWatchedFilter).not.toHaveBeenCalled()
  })

  const sourceQuery = { genres: 'Action', rating: '7,10', ratingOrder: 'gte,lte' }

  it('should filter genres and rating on senscritique data by default', async () => {
    const { req, res } = mockReqRes({ query: sourceQuery } as unknown as Request)
    await getMovies(req, res)
    expect(Movie.find).toHaveBeenCalledWith({
      'senscritique.genresInfos': { $in: ['Action'] },
      'senscritique.rating': { $gte: 7, $lte: 10 },
      edition: { $ne: true },
    })
  })

  it('should filter on the tmdb original language', async () => {
    const { req, res } = mockReqRes({ query: { languages: 'English,French' } } as unknown as Request)
    await getMovies(req, res)
    expect(Movie.find).toHaveBeenCalledWith({
      'tmdb.originalLanguage.name': { $in: ['English', 'French'] },
      edition: { $ne: true },
    })
  })

  it('should filter genres and rating on tmdb data when tmdb is their source', async () => {
    const query = { ...sourceQuery, genresSource: 'tmdb', ratingSource: 'tmdb' }
    const { req, res } = mockReqRes({ query } as unknown as Request)
    await getMovies(req, res)
    expect(Movie.find).toHaveBeenCalledWith({
      'tmdb.genres': { $in: ['Action'] },
      'tmdb.ratings.tmdb.value': { $gte: 7, $lte: 10 },
      edition: { $ne: true },
    })
  })

  it('should filter rating on letterboxd data when letterboxd is its source', async () => {
    const query = { rating: '7,10', ratingOrder: 'gte,lte', ratingSource: 'letterboxd' }
    const { req, res } = mockReqRes({ query } as unknown as Request)
    await getMovies(req, res)
    expect(Movie.find).toHaveBeenCalledWith({
      'letterboxd.value': { $gte: 7, $lte: 10 },
      edition: { $ne: true },
    })
  })
})

describe('updateMovie', () => {
  beforeEach(() => {
    vi.spyOn(Movie, 'findOneAndUpdate').mockResolvedValue(null)
  })

  function request(movie: object) {
    const { req, res } = mockReqRes({ params: { id: '1' }, body: { movie } } as unknown as Request)
    res.sendStatus = vi.fn()
    return { req, res }
  }

  it('should mark the movie as found and queue it for the next scrapper run when a tmdb match is given', async () => {
    const { req, res } = request({ id: 1, senscritique, tmdb, opsDatas })
    await updateMovie(req, res)
    expect(Movie.findOneAndUpdate).toHaveBeenCalledWith(
      { id: 1 },
      expect.objectContaining({ opsDatas: { lastJobDate: 0, lastUpdateDate: 1000, unfound: false } }),
    )
  })

  it('should keep the movie unfound when it has no tmdb match', async () => {
    const { req, res } = request({ id: 1, senscritique, opsDatas })
    await updateMovie(req, res)
    expect(Movie.findOneAndUpdate).toHaveBeenCalledWith(
      { id: 1 },
      expect.objectContaining({ opsDatas: { lastJobDate: 0, lastUpdateDate: 1000, unfound: true } }),
    )
  })
})

describe('getVersions', () => {
  it('should return the other editions sharing its tmdb id as versions', async () => {
    const versions = [{ id: 2 }]
    vi.spyOn(Movie, 'findOne').mockResolvedValue({ id: 1, tmdb: { tmdbId: 42 } })
    vi.spyOn(Movie, 'find').mockResolvedValue(versions)
    const { req, res } = mockReqRes({ params: { id: '1' } } as unknown as Request)

    await getVersions(req, res)

    expect(Movie.find).toHaveBeenCalledWith({ 'tmdb.tmdbId': 42, id: { $ne: 1 } })
    expect(res.json).toHaveBeenCalledWith({ versions })
  })

  it('should return no versions for a movie without tmdb match', async () => {
    vi.spyOn(Movie, 'findOne').mockResolvedValue({ id: 1 })
    const { req, res } = mockReqRes({ params: { id: '1' } } as unknown as Request)

    await getVersions(req, res)

    expect(res.json).toHaveBeenCalledWith({ versions: [] })
  })
})

describe('getLanguages', () => {
  it('should return the sorted tmdb original languages', async () => {
    vi.spyOn(Movie, 'distinct').mockResolvedValue(['French', null, 'English'] as never)
    const { req, res } = mockReqRes({} as unknown as Request)
    await getLanguages(req, res)
    expect(Movie.distinct).toHaveBeenCalledWith('tmdb.originalLanguage.name')
    expect(res.json).toHaveBeenCalledWith({ languages: ['English', 'French'] })
  })
})
