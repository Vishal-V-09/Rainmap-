const express = require('express')
const cors = require('cors')
const cookieParser = require('cookie-parser')
require('dotenv').config()

const db = require('./db')

const reportRoutes = require('./routes/reportRoutes')
const chatRoutes = require('./routes/chatRoutes')
const authRoutes = require('./routes/authRoutes')

const app = express()

const allowedOrigins = [
    'http://localhost:5173',
    'http://localhost:5174',
    'https://wrdwn1c9-5173.inc1.devtunnels.ms',
    'https://rainmapchennai.vercel.app',
    process.env.CLIENT_URL?.trim().replace(/\/$/, '')
].filter(Boolean)

// Middleware
app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true)
        } else {
            callback(new Error('Not allowed by CORS'))
        }
    },
    credentials: true
}))

app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())

// API routes
app.use('/api/reports', reportRoutes)
app.use('/api/chat', chatRoutes)
app.use('/api/auth', authRoutes)

// Basic API test
app.get('/', (req, res) => {
    res.send('RainMap Backend is running!')
})

// MySQL connection test
app.get('/api/health', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT 1 AS result')

        res.json({
            success: true,
            message: 'RainMap backend connected to MySQL successfully!',
            database: process.env.DB_NAME,
            test: rows[0].result
        })
    } catch (error) {
        console.error('Database connection error:', error.message)

        res.status(500).json({
            success: false,
            message: 'Database connection failed.'
        })
    }
})

// Start server
const PORT = process.env.PORT || 5000

app.listen(PORT, () => {
    console.log(`RainMap Backend running at http://localhost:${PORT}`)
})