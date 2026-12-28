import fs from 'fs'
import path from 'path'
import { readPackState } from './packSync'

/**
 * What an install would still have to download. Only looks at what exists: the install itself checks
 * the hashes.
 * @param {{ settings: object, isJavaInstalled: () => boolean, logger: { warn: Function } }} options
 * @returns {Promise<'ready' | 'update' | 'missing'>}
 */
export async function readInstallState({ settings, isJavaInstalled, logger }) {
  const { GAME_DIR, GAME_VERSION, MOD_LOADER_VERSION, PACK_CONFIG_URL, ENVIRONMENT } = settings
  const gameFiles = [
    path.join('neoforgeInstaller', `forge-${MOD_LOADER_VERSION}-installer.jar`),
    path.join('versions', GAME_VERSION, `${GAME_VERSION}.json`),
    path.join('versions', GAME_VERSION, `${GAME_VERSION}.jar`),
    path.join('forge', GAME_VERSION, 'version.json'),
    path.join('assets', 'indexes', `${GAME_VERSION}.verified.json`)
  ]
  if (!gameFiles.every((file) => fs.existsSync(path.join(GAME_DIR, file)))) return 'missing'
  if (!isJavaInstalled()) return 'missing'
  return readPackState({
    gameDir: GAME_DIR,
    configUrl: PACK_CONFIG_URL,
    environmentId: ENVIRONMENT.id,
    logger
  })
}
