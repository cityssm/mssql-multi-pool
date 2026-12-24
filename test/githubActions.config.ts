import type { mssql } from '../index.js'

/*
 * SECRETS OK!
 * https://github.com/potatoqualitee/mssqlsuite
 */

export const config: mssql.config = {
  database: 'master',
  server: 'localhost',

  password: 'dbatools.I0',
  user: 'sa',

  options: {
    encrypt: false
  }
}
