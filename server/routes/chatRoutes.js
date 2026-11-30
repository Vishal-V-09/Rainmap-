
const express = require('express');
const router = express.Router();
// Calculate distance between two geographical points.
function getDistanceKm(lat1, lon1, lat2, lon2) {
    const toRadians = value => value * Math.PI / 180

    const earthRadiusKm = 6371

    const dLat = toRadians(lat2 - lat1)
    const dLon = toRadians(lon2 - lon1)

    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(dLon / 2) ** 2

    return earthRadiusKm * 2 *
        Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}
// Find the nearest sampled point on an active route.
function getDistanceFromRouteKm(latitude, longitude, coordinates) {
    if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        !Array.isArray(coordinates) ||
        coordinates.length === 0
    ) {
        return null
    }

    let minimumDistance = Infinity

    for (const point of coordinates) {
        if (
            !Array.isArray(point) ||
            point.length < 2
        ) {
            continue
        }

        const routeLongitude = Number(point[0])
        const routeLatitude = Number(point[1])

        if (
            !Number.isFinite(routeLatitude) ||
            !Number.isFinite(routeLongitude)
        ) {
            continue
        }

        const distance = getDistanceKm(
            latitude,
            longitude,
            routeLatitude,
            routeLongitude
        )

        minimumDistance = Math.min(
            minimumDistance,
            distance
        )
    }

    return Number.isFinite(minimumDistance)
        ? Number(minimumDistance.toFixed(2))
        : null
}

const { GoogleGenAI } = require('@google/genai');

// Initialize Gemini
const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

// POST /api/chat
router.post('/', async (req, res) => {
    try {
        const {
            message,
            weatherData,
            communityReports,
            activeRoute
        } = req.body;
        console.log('RAIN BUDDY DATA CHECK:', {
            weatherReceived: !!weatherData,
            monitoredLocations: weatherData?.totalMonitored,
            rainyLocations: weatherData?.rainyLocations?.length,
            communityReports: communityReports?.length
        });

        // Validate message
        if (
            typeof message !== 'string' ||
            !message.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: 'Please enter a message.'
            });
        }

        if (message.length > 2000) {
            return res.status(400).json({
                success: false,
                message: 'Message cannot exceed 2000 characters.'
            });
        }

        // Check API key configuration
        if (!process.env.GEMINI_API_KEY) {
            return res.status(500).json({
                success: false,
                message: 'Gemini API key is not configured.'
            });
        }

        // Prepare a limited RainMap weather snapshot
        const safeWeatherData = weatherData && typeof weatherData === 'object'
            ? {
                updatedAt: weatherData.updatedAt || null,
                totalMonitored: Number(weatherData.totalMonitored) || 0,
                knownCount: Number(weatherData.knownCount) || 0,
                rainCount: Number(weatherData.rainCount) || 0,

                rainyLocations: Array.isArray(weatherData.rainyLocations)
                    ? weatherData.rainyLocations.slice(0, 20).map(location => ({
                        street: location.street || '',
                        area: location.area || '',
                        latitude: Number(location.latitude),
                        longitude: Number(location.longitude),
                        status: location.status || '',
                        temperature: location.temperature ?? null,
                        precipitation: location.precipitation ?? null,
                        rain: location.rain ?? null,
                        humidity: location.humidity ?? null,
                        wind: location.wind ?? null,
                        observedAt: location.observedAt || null
                    }))
                    : []
            }
            : null;

        // Prepare community reports
        const safeCommunityReports = Array.isArray(communityReports)
            ? communityReports.slice(0, 20).map(report => ({
                category: report.category || '',
                description: String(report.description || '').slice(0, 500),
                latitude: report.latitude ?? null,
                longitude: report.longitude ?? null
            }))
            : [];

        // Prepare active route data
        const safeActiveRoute = activeRoute &&
            typeof activeRoute === 'object' &&
            Array.isArray(activeRoute.coordinates)
            ? {
                start: activeRoute.start || null,

                destination: activeRoute.destination || null,

                distanceKm: Number(activeRoute.distanceKm) || 0,

                durationMinutes: Number(activeRoute.durationMinutes) || 0,

                coordinates: activeRoute.coordinates
                    .slice(0, 30)
                    .filter(point =>
                        Array.isArray(point) &&
                        point.length >= 2 &&
                        Number.isFinite(Number(point[0])) &&
                        Number.isFinite(Number(point[1]))
                    )
                    .map(point => [
                        Number(point[0]),
                        Number(point[1])
                    ])
            }
            : null;

// Calculate distances from rainfall locations to the active route.
const weatherWithRouteDistances = {
    ...safeWeatherData,

    rainyLocations: (safeWeatherData?.rainyLocations || []).map(location => ({
        ...location,

        distanceFromRouteKm: safeActiveRoute
            ? getDistanceFromRouteKm(
                Number(location.latitude),
                Number(location.longitude),
                safeActiveRoute.coordinates
            )
            : null
    }))
};

// Calculate distances from community reports to the active route.
const communityReportsWithRouteDistances =
    safeCommunityReports.map(report => ({
        ...report,

        distanceFromRouteKm: safeActiveRoute
            ? getDistanceFromRouteKm(
                Number(report.latitude),
                Number(report.longitude),
                safeActiveRoute.coordinates
            )
            : null
    }));

// Combine RainMap data for Gemini.
const rainMapContext = {
    weatherData: weatherWithRouteDistances,
    communityReports: communityReportsWithRouteDistances,
    activeRoute: safeActiveRoute
};

        // Generate AI response
        const response = await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',

            contents: `
RainMap Chennai data snapshot:
${JSON.stringify(rainMapContext)}

User question:
${message.trim()}
            `,

            config: {

                systemInstruction: `
    You are Rain Buddy, the AI assistant of RainMap Chennai.

    Your responsibilities:
    - Answer questions about rainfall and weather.
    - Explain rainfall safety precautions.
    - Help users understand RainMap features.
    - Assist with journey and route information.

    DATA RULES:

    1. WEATHER DATA
    - Use the supplied RainMap weather snapshot.
    - Never invent rainfall readings or weather conditions.
    - Mention the weather data update time when relevant.
    - A rainCount of 0 means no monitored locations are currently marked as raining. It does NOT prove that the entire city or a route is rain-free.

    2. COMMUNITY REPORTS
    - Community reports are submitted by users and are unverified.
    - Use their descriptions and coordinates carefully.
    - Never present an unverified report as confirmed weather information.

    3. ACTIVE ROUTE
    - Check the activeRoute field in the supplied data.
    - If activeRoute is null, explain that the user has not selected a route yet.
    - If a route exists, use its start, destination, distanceKm and durationMinutes to answer route-related questions.
    - Route coordinates are in [longitude, latitude] format.
    - You may use the supplied route coordinates and community report coordinates to identify reports that appear geographically close to the route.
    - Be cautious: approximate proximity does not confirm that a report is directly on the route.
    - The supplied rainyLocations currently may not contain coordinates. Do not claim that you have verified rainfall along the entire route.
    - Never say a route is completely rain-free unless the supplied data genuinely supports that conclusion.

    4. HONEST ANSWERS
    - Clearly distinguish live weather readings, estimated weather values and unverified community reports.
    - If information is missing, say so honestly.
    - Never pretend to have access to information that was not supplied.

    Keep your answers friendly, simple and concise.
    DISTANCE INTERPRETATION:

- Use distanceFromRouteKm to identify
  rainfall locations and reports near the route.

- Treat locations within 1 km as very close
  to the route.

- Treat locations within 3 km as nearby.

- Locations beyond 3 km should not be
  described as directly affecting the route.

- Always mention that these are approximate
  distances from sampled route points.

- Clearly distinguish monitored weather readings
  from unverified community reports.

- Never say the entire route is safe or dry
  based only on the available rainfall points.
`,


                maxOutputTokens: 500
            }
        });

        const reply = response.text;

        if (!reply) {
            return res.status(502).json({
                success: false,
                message: 'Rain Buddy could not generate a response.'
            });
        }

        return res.status(200).json({
            success: true,
            reply
        });

   } catch (error) {
    console.error('RAIN BUDDY ACTUAL ERROR:', error);

    return res.status(500).json({
        success: false,
        message: 'DEBUG: UPDATED CHAT ROUTE IS RUNNING'
    });
}
});

module.exports = router;
