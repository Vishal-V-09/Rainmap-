
const mysql = require('mysql2/promise')
const fs = require('fs')
require('dotenv').config()

// Render production must always use SSL for TiDB Cloud.
const isProduction = process.env.NODE_ENV === 'production'

let sslConfig

if (isProduction || process.env.DB_SSL?.trim().toLowerCase() === 'true') {
    const caPath = process.env.DB_CA_PATH

    if (!caPath || !fs.existsSync(caPath)) {
        throw new Error(
            `Database SSL certificate not found. DB_CA_PATH: ${caPath || 'NOT SET'}`
        )
    }

    sslConfig = {
        minVersion: 'TLSv1.2',
        ca: fs.readFileSync(caPath)
    }
}

const db = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 4000),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: sslConfig,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
})

module.exports = db
