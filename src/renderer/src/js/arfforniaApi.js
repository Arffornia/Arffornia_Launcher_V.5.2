import axios from 'axios'

import { currentEnvironment } from './environment'
import i18n from '../i18n/translator'
import { acceptLanguage } from '../i18n/localized'

const endpoint = () => currentEnvironment().api

/**
 * Asks the API for text in the launcher's UI language (not the OS language Chromium would send).
 * @param {import('axios').InternalAxiosRequestConfig} config
 */
export function withUiLocale(config) {
  config.headers.set('Accept-Language', acceptLanguage(i18n.global.locale.value))
  return config
}

const api = axios.create()
api.interceptors.request.use(withUiLocale)

export async function fetchPlayerProfile(pseudo) {
  try {
    const response = await api.get(`${endpoint()}profile/${pseudo}`)
    return response.data
  } catch (err) {
    if (err.response && err.response.data) {
      throw new Error(err.response.data.error || 'An error occurred while fetching the profile.', {
        cause: err
      })
    } else {
      throw new Error('An error occurred while fetching the profile.', { cause: err })
    }
  }
}

export async function fetchBestPlayersByPoint(size) {
  try {
    const response = await api.get(`${endpoint()}best_player_point/${size}`)
    return response.data
  } catch (err) {
    if (err.response && err.response.data) {
      throw new Error(
        err.response.data.error || 'An error occurred while fetching best players by point.',
        { cause: err }
      )
    } else {
      throw new Error('An error occurred while fetching best players by point.', { cause: err })
    }
  }
}

export async function fetchBestSellers(size) {
  try {
    const response = await api.get(`${endpoint()}shop/bestSallers/${size}`)
    return response.data
  } catch (err) {
    if (err.response && err.response.data) {
      throw new Error(err.response.data.error || 'An error occurred while fetching best seller.', {
        cause: err
      })
    } else {
      throw new Error('An error occurred while fetching best seller.', { cause: err })
    }
  }
}

export async function fetchNewestItems(size) {
  try {
    const response = await api.get(`${endpoint()}shop/newest/${size}`)
    return response.data
  } catch (err) {
    if (err.response && err.response.data) {
      throw new Error(err.response.data.error || 'An error occurred while fetching newest items.', {
        cause: err
      })
    } else {
      throw new Error('An error occurred while fetching newest items.', { cause: err })
    }
  }
}

export async function fetchSaleItems(size) {
  try {
    const response = await api.get(`${endpoint()}shop/sales/${size}`)
    return response.data
  } catch (err) {
    if (err.response && err.response.data) {
      throw new Error(err.response.data.error || 'An error occurred while fetching sale items.', {
        cause: err
      })
    } else {
      throw new Error('An error occurred while fetching sale items.', { cause: err })
    }
  }
}

export async function fetchLauncherImages() {
  try {
    const response = await api.get(`${endpoint()}launcherImages`)
    return response.data
  } catch (err) {
    if (err.response && err.response.data) {
      throw new Error(
        err.response.data.error || 'An error occurred while fetching launcher images.',
        { cause: err }
      )
    } else {
      throw new Error('An error occurred while fetching launcher images.', { cause: err })
    }
  }
}

/**
 * Latest news for the home page, in the UI language. Items without a title or a link are dropped.
 * @returns {Promise<Array<{id: number, title: string, excerpt: string, image_url: string, published_at: string, url: string}>>}
 */
export async function fetchLatestNews(size) {
  try {
    const response = await api.get(`${endpoint()}news/latest/${size}`)
    const items = Array.isArray(response.data) ? response.data : []
    return items.filter(
      (n) => n && typeof n.title === 'string' && n.title && typeof n.url === 'string' && n.url
    )
  } catch (err) {
    throw new Error('An error occurred while fetching the latest news.', { cause: err })
  }
}

/** Thrown when the API answers 404: the player or the progression does not exist (yet). */
export class NotFoundError extends Error {}

async function getJson(path, what) {
  try {
    const response = await api.get(`${endpoint()}${path}`)
    return response.data
  } catch (err) {
    if (err.response?.status === 404) throw new NotFoundError(`${what} not found.`, { cause: err })
    throw new Error(`An error occurred while fetching ${what}.`, { cause: err })
  }
}

let modelRequest = null

/** The published progression model (stages, milestones, unlocks). Large: fetched once per session. */
export function fetchProgressionModel() {
  modelRequest ??= getJson('progression/model', 'the progression model').catch((err) => {
    modelRequest = null
    throw err
  })
  return modelRequest
}

/** State of a player's active progression: open stage, completed milestones, available ones. */
export function fetchPlayerProgressionState(uuid) {
  return getJson(
    `players/${encodeURIComponent(uuid)}/progression/state`,
    'the player progression state'
  )
}

/** Stage view of a player; the launcher only uses its milestone unlock images. */
export function fetchPlayerStages(uuid) {
  return getJson(`stages/player/get/${encodeURIComponent(uuid)}`, 'the player stages')
}

/** Profile by name, with `uuid`; NotFoundError when the website does not know the player. */
export function fetchProfileByName(name) {
  return getJson(`profile/${encodeURIComponent(name)}`, 'the player profile')
}
