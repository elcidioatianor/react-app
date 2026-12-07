require('dotenv').config()

// Railway (e outros PaaS) dão a ligação MySQL num único URL: mysql://user:pass@host:port/db
const dbUrl = process.env.MYSQL_URL || process.env.DATABASE_URL
const fromUrl = (() => {
  if (!dbUrl) return {}
  try {
    const u = new URL(dbUrl)
    return {
      username: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      host: u.hostname,
      port: u.port ? Number(u.port) : undefined,
      database: u.pathname.replace(/^\//, ''),
    }
  } catch {
    return {}
  }
})()

module.exports = {
  "use_env_variable": false,
  "development": {
    "username": process.env.DB_USERNAME || "root",
    "password": process.env.DB_PASSWORD || "fdsms@2025",
    "database": process.env.DEV_DATABASE || "dubaning_db",
    "host": process.env.DB_HOST,
    "dialect": process.env.DB_DIALECT || 'sqlite',
    "storage": process.env.DB_DIALECT === 'sqlite' ? './database.sqlite' : undefined,
    dialectOptions: {
      allowPublicKeyRetrieval: true
    },
    define: {
      freezeTableName: true,
      underscored: true
    }
  },
  "test": {
    "username": process.env.DB_USERNAME,
    "password": process.env.DB_PASSWORD,
    "database": process.env.TEST_DATABASE,
    "host": process.env.DB_HOST,
    "dialect": process.env.DB_DIALECT,
    dialectOptions: {
      allowPublicKeyRetrieval: true
    }
  },
  "production": {
    "username": process.env.DB_USERNAME || fromUrl.username,
    "password": process.env.DB_PASSWORD || fromUrl.password,
    "database": process.env.PROD_DATABASE || fromUrl.database,
    "host": process.env.DB_HOST || fromUrl.host || 'localhost',
    "port": process.env.DB_PORT ? Number(process.env.DB_PORT) : fromUrl.port,
    "dialect": process.env.DB_DIALECT || 'mysql',
    logging: false,
    dialectOptions: {
      allowPublicKeyRetrieval: true
    },
    // Tem de ser igual ao de desenvolvimento, senão os nomes das tabelas/colunas mudam
    define: {
      freezeTableName: true,
      underscored: true
    }
  }
}
