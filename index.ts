import process from 'node:process'
import { debuglog } from 'node:util'

import hasPackage from '@cityssm/has-package'
import exitHook from 'exit-hook'
import type mssqlTypes from 'mssql'

import { DEBUG_NAMESPACE } from './debug.config.js'

const debug = debuglog(`${DEBUG_NAMESPACE}:index`)

const hasSqlPackage = await hasPackage('msnodesqlv8')

/**
 * The driver that will be used.
 * - msnodesqlv8 on Windows (if available).
 * - tedious or all other operating systems.
 */
export const driver =
  hasSqlPackage && process.platform === 'win32' ? 'msnodesqlv8' : 'tedious'

debug(`MSSQL driver: ${driver}`)

const mssqlImport =
  driver === 'msnodesqlv8'
    ? await import('mssql/msnodesqlv8.js')
    : await import('mssql')

const mssql = mssqlImport.default

const POOLS = new Map<string, mssqlTypes.ConnectionPool>()

let isExitHookInitialized = false

function getPoolKey(config: mssqlTypes.config): string {
  return `${config.user ?? ''}@${config.server}/${
    config.options?.instanceName ?? ''
  };${config.database ?? ''}`
}

/**
 * Connect to a MSSQL database.
 * Creates a new connection if the configuration does not match a seen configuration.
 * @param config - MSSQL configuration.
 * @returns A MSSQL connection pool.
 */
export async function connect(
  config: mssqlTypes.config
): Promise<mssqlTypes.ConnectionPool> {
  const poolKey = getPoolKey(config)

  let pool = POOLS.get(poolKey)

  if (!(pool?.connected ?? false)) {
    debug(`New database connection: ${poolKey}`)

    pool = new mssql.ConnectionPool(config)

    await pool.connect()

    POOLS.set(poolKey, pool)

    if (!isExitHookInitialized) {
      initializeExitHook()

      isExitHookInitialized = true
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  return pool as mssqlTypes.ConnectionPool
}

/**
 * Release all open connection pools.
 */
export async function releaseAll(): Promise<void> {
  debug(`Releasing ${String(POOLS.size)} pools.`)

  for (const poolKey of POOLS.keys()) {
    debug(`Releasing pool: ${poolKey}`)

    try {
      const pool = POOLS.get(poolKey)
      if (pool !== undefined) {
        // eslint-disable-next-line no-await-in-loop
        await pool.close()
      }
    } catch {
      debug('Error closing connections.')
    }
  }

  POOLS.clear()
}

/**
 * Retrieves the number of managed connection pools.
 * @returns The number of pools.
 */
export function getPoolCount(): number {
  return POOLS.size
}

/**
 * Initialize shutdown.
 */

function initializeExitHook(): void {
  if (isExitHookInitialized) {
    return
  }

  debug('Initializing shutdown hooks.')

  exitHook(() => {
    debug('Running shutdown hooks.')
    void releaseAll()
  })
}

/*
 * Exports
 */

const defaultExports = {
  connect,
  // eslint-disable-next-line @typescript-eslint/naming-convention
  DEBUG_NAMESPACE,
  driver,
  getPoolCount,
  releaseAll
}

export default defaultExports

export * as mssql from 'mssql'
