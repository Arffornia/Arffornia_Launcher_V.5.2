import { getMainWindow, logger } from '.'

export const StepName = Object.freeze({
  IDLE: 'IDLE',
  PREPARING: 'PREPARING',
  CHECK_JAVA: 'CHECK_JAVA',
  INSTALL_JAVA: 'INSTALL_JAVA',
  CHECK_MODLOADER: 'CHECK_MODLOADER',
  DOWNLOAD_MODLOADER: 'DOWNLOAD_MODLOADER',
  FETCHING_MODS: 'FETCHING_MODS',
  UPDATING_MODS: 'UPDATING_MODS',
  DOWNLOAD_MC: 'DOWNLOAD_MC',
  DOWNLOAD_ASSETS: 'DOWNLOAD_ASSETS',
  LAUNCHING: 'LAUNCHING'
})

// Display labels for each step live in the renderer locale files under `progress.steps.<StepName>`
// (src/renderer/src/i18n/locales/{en,fr}.json). Only the step name is sent to the renderer.

const stepsConfig = [
  { name: StepName.IDLE, weight: 0 },
  { name: StepName.PREPARING, weight: 3 },
  { name: StepName.CHECK_JAVA, weight: 3 },
  { name: StepName.INSTALL_JAVA, weight: 24 },
  { name: StepName.CHECK_MODLOADER, weight: 2 },
  { name: StepName.DOWNLOAD_MODLOADER, weight: 6 },
  { name: StepName.FETCHING_MODS, weight: 2 },
  { name: StepName.UPDATING_MODS, weight: 27 },
  { name: StepName.DOWNLOAD_MC, weight: 3 },
  { name: StepName.DOWNLOAD_ASSETS, weight: 27 },
  { name: StepName.LAUNCHING, weight: 3 }
]

class ProgressManager {
  constructor(steps, emitCallback) {
    this.originalSteps = steps
    this.steps = steps.map((step) => ({ ...step, progress: 0 }))
    this.emitCallback = emitCallback
    this.lastEmittedPercent = -1
    this.lastEmittedFile = null
    this.currentFile = null
    this.retry = null
    this.currentStep = StepName.IDLE
  }

  clearCurrentFile() {
    this.currentFile = null
    this.lastEmittedFile = null
  }

  updateStep(name, progress) {
    progress = Math.max(0, Math.min(1, progress))

    const index = this.steps.findIndex((s) => s.name === name)
    if (index === -1) return

    const step = this.steps[index]

    if (progress < step.progress && name === this.steps.find((s, i) => i === index)?.name) return

    for (let i = 0; i < index; i++) {
      if (this.steps[i].progress < 1) {
        this.steps[i].progress = 1
      }
    }

    step.progress = progress
    this.currentStep = name
    const hadRetry = this.retry !== null
    this.retry = null

    const current = this.getGlobalProgress()
    const currentPercent = Math.floor(current * 200) / 2

    if (
      hadRetry ||
      currentPercent !== this.lastEmittedPercent ||
      this.currentFile?.name !== this.lastEmittedFile?.name
    ) {
      this.lastEmittedPercent = currentPercent
      this.lastEmittedFile = this.currentFile

      this.emit()
    }
  }

  emit() {
    this.emitCallback(this.getGlobalProgress(), this.currentStep, {
      file: this.currentFile,
      retry: this.retry
    })
  }

  /**
   * Shows that a network call of the current step is being retried. Cleared by the next
   * progress update of any step, and by `clearRetry`.
   * @param {{ attempt: number, max: number, host: string | null }} info
   */
  setRetry({ attempt, max, host }) {
    this.retry = { attempt, max, host: host ?? '' }
    this.emit()
  }

  clearRetry() {
    if (this.retry === null) return
    this.retry = null
    this.emit()
  }

  /**
   * @param {{ name: string, displayName?: string | null, kind: 'mods' | 'files', index: number, total: number }} file
   *   displayName: what players call the mod; the file name never leaves the log
   */
  setCurrentFile(file) {
    this.currentFile = file
  }

  getGlobalProgress() {
    const totalWeight = this.steps.reduce((sum, step) => sum + step.weight, 0)
    const current = this.steps.reduce((sum, step) => sum + step.progress * step.weight, 0)
    return current / totalWeight
  }

  reset() {
    this.steps = this.originalSteps.map((step) => ({ ...step, progress: 0 }))
    this.lastEmittedPercent = -1
    this.retry = null
    this.currentStep = StepName.IDLE
    this.clearCurrentFile()
    this.updateStep(StepName.IDLE, 0)
  }
}

export const progressManager = new ProgressManager(stepsConfig, (value, stepName, extra) => {
  const retry = extra.retry ? ` retrying ${extra.retry.attempt}/${extra.retry.max}` : ''
  logger.info(`Global Progress [${stepName}] (${extra.file?.name ?? ''}): ${value}${retry}`)

  const mainWindow = getMainWindow()
  if (mainWindow && mainWindow.webContents) {
    mainWindow.webContents.send('globalProgress', {
      value,
      stepName,
      count: extra.file && {
        kind: extra.file.kind,
        index: extra.file.index,
        total: extra.file.total,
        name: extra.file.displayName ?? null
      },
      retry: extra.retry
    })
  }
})

export const handleJavaCallback = {
  onStep(step) {
    progressManager.clearCurrentFile()
    let progress
    let stepName = StepName.INSTALL_JAVA

    switch (step) {
      case 'FETCHING':
        progress = 0.0
        break
      case 'DOWNLOADING':
        progress = 0.1
        break
      case 'EXTRACTING':
        progress = 0.5
        break
      case 'CLEANING':
        progress = 0.8
        break
      default:
        return
    }

    progressManager.updateStep(stepName, progress)
  }
}

export function handleNexusModLoaderCallback(step) {
  progressManager.clearCurrentFile()
  let progress
  let stepName = StepName.DOWNLOAD_MODLOADER

  switch (step) {
    case 'CHECKING':
      stepName = StepName.CHECK_MODLOADER
      progress = 0.1
      break
    case 'DOWNLOADING':
      progress = 0.5
      break
    default:
      return
  }

  progressManager.updateStep(stepName, progress)
}

export const handleNexusModsCallback = {
  onStep(step) {
    let stepName
    let progress

    switch (step) {
      case 'UPDATING':
        stepName = StepName.UPDATING_MODS
        progress = 0
        break
      default:
        return
    }

    progressManager.updateStep(stepName, progress)
  },

  /** @param {number} share of the pack already on the disk, by size, from 0 to 1 */
  onProgress(share, name, { displayName, kind, index, total }) {
    progressManager.setCurrentFile({ name, displayName, kind, index, total })
    progressManager.updateStep(StepName.UPDATING_MODS, share)
  }
}

export function handleMCLCEvent(e) {
  progressManager.clearCurrentFile()
  let percent = 0
  let stepName = StepName.DOWNLOAD_MC

  switch (e.type) {
    case 'classes-maven-custom':
      percent = 0.1
      break
    case 'classes-custom':
      percent = 0.3
      break
    case 'classes':
      percent = 0.6
      break
    case 'assets': {
      stepName = StepName.DOWNLOAD_ASSETS
      percent = e.total === 0 ? 0 : e.task / e.total
      break
    }
  }

  if (percent === 1) {
    progressManager.updateStep(StepName.LAUNCHING, 1)
    setTimeout(() => {
      progressManager.reset()
    }, 5 * 1000)
    return
  }

  progressManager.updateStep(stepName, percent)
}
