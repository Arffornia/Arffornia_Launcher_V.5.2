import { defaultEnvironment, environmentConfig } from '../../../shared/channel'

let current = environmentConfig(defaultEnvironment())

/** Called once before the app mounts; the build's default if main can't answer. */
export async function loadEnvironment() {
  try {
    current = (await window.api.getEnvironment()) || current
  } catch {
    // keep the default
  }
  return current
}

export function currentEnvironment() {
  return current
}
