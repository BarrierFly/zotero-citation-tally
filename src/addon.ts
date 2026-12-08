import { config } from '../package.json'

import hooks from './hooks'
import { api } from './modules/api'
import { createZToolkit } from './utils/ztoolkit'

import type { ColumnOptions, DialogHelper } from 'zotero-plugin-toolkit'

class Addon {
  public data: {
    alive: boolean
    config: typeof config
    // Env type, see build.js
    env: 'development' | 'production'
    initialized?: boolean
    ztoolkit: ZToolkit
    locale?: {
      current: any
    }
    prefs?: {
      window: Window
      columns?: ColumnOptions[]
      rows?: Record<string, string>[]
    }
    dialog?: DialogHelper
    failureDialogs?: Set<DialogHelper>
  }
  // Lifecycle hooks
  public hooks: typeof hooks
  // APIs
  public api: typeof api

  constructor() {
    this.data = {
      alive: true,
      config,
      env: __env__,
      initialized: false,
      ztoolkit: createZToolkit(),
      failureDialogs: new Set(),
    }
    this.hooks = hooks
    this.api = api
  }
}

export default Addon
