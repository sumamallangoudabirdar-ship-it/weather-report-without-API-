// Simple Weather App - Open-Meteo API + Canvas Sky Animation
// Free API, no key needed. Geolocation + City search + C/F toggle + History

const API_BASE = 'https://api.open-meteo.com/v1/forecast';
const GEOCODE_BASE = 'https://nominatim.openstreetmap.org/search';

// WMO Weather Codes to Icons/Animations
const weatherIcons = {
    0: { icon: '☀️', label: 'Clear sky', sky: 'clear' },
    1: { icon: '🌤️', label: 'Mainly clear', sky: 'partly' },
    2: { icon: '⛅', label: 'Partly cloudy', sky: 'partly' },
    3: { icon: '☁️', label: 'Overcast', sky: 'cloudy' },
    45: { icon: '🌫️', label: 'Fog', sky: 'fog' },
    48: { icon: '🌫️', label: 'Depositing rime fog', sky: 'fog' },
    51: { icon: '🌦️', label: 'Light drizzle', sky: 'drizzle' },
    53: { icon: '🌦️', label: 'Moderate drizzle', sky: 'drizzle' },
    55: { icon: '🌧️', label: 'Dense drizzle', sky: 'rain' },
    61: { icon: '🌧️', label: 'Slight rain', sky: 'rain' },
    63: { icon: '🌧️', label: 'Moderate rain', sky: 'rain' },
    65: { icon: '⛈️', label: 'Heavy rain', sky: 'rain' },
    71: { icon: '🌨️', label: 'Slight snow', sky: 'snow' },
    73: { icon: '❄️', label: 'Moderate snow', sky: 'snow' },
    75: { icon: '❄️', label: 'Heavy snow', sky: 'snow' },
    80: { icon: '🌦️', label: 'Slight rain showers', sky: 'rain' },
    95: { icon: '⛈️', label: 'Thunderstorm', sky: 'storm' }
};

// DOM Elements (match HTML IDs)
const cityInput = document.getElementById('cityInput');
const getWeatherBtn = document.getElementById('getWeatherBtn');
const geoBtn = document.getElementById('geoBtn');
const unitsToggle = document.getElementById('unitsToggle');
const loading = document.getElementById('loading');
const error = document.getElementById('error');
const errorMsg = document.getElementById('errorMsg');
const weatherContainer = document.getElementById('weatherContainer');
const historyContainer = document.getElementById('historyContainer');
const cityHistory = document.getElementById('cityHistory');
const clearHistoryBtn = document.getElementById('clearHistory');
const citySuggestions = document.getElementById('citySuggestions');
const cityNameEl = document.getElementById('cityName');
const currentTempEl = document.getElementById('currentTemp');
const weatherIconEl = document.getElementById('weatherIcon');
const currentDetailsEl = document.getElementById('currentDetails');
const skyCanvas = document.getElementById('skyCanvas');
const ctx = skyCanvas ? skyCanvas.getContext('2d') : null;

// State
let isMetric = true;
let animationId;
let skyParticles = [];
let currentWeatherCode = 0;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    initCanvas();
    createSkyParticles();
    animateSky();
    updateHistoryUI();
    getWeatherByGeo(); // Start with current location
    setupEventListeners();
});

// Event Listeners
function setupEventListeners() {
    getWeatherBtn.addEventListener('click', () => getWeather(cityInput.value.trim()));
    geoBtn.addEventListener('click', getWeatherByGeo);
    cityInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') getWeather(cityInput.value.trim());
    });
    unitsToggle.addEventListener('click', toggleUnits);
    clearHistoryBtn.addEventListener('click', () => {
        localStorage.removeItem('weatherHistory');
        updateHistoryUI();
    });
}

// Canvas Setup
function initCanvas() {
    if (!skyCanvas || !ctx) return;
    const resizeCanvas = () => {
        skyCanvas.width = skyCanvas.offsetWidth;
        skyCanvas.height = skyCanvas.offsetHeight;
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
}

// Animated Sky Particles (clouds, rain, snow based on weather)
function createSkyParticles() {
    skyParticles = [];
    const numParticles = 100;
    for (let i = 0; i < numParticles; i++) {
        skyParticles.push({
            x: Math.random() * (skyCanvas?.width || 800),
            y: Math.random() * -100,
            size: Math.random() * 4 + 1,
            speed: Math.random() * 2 + 0.5,
            type: 'cloud' // Will change based on weather
        });
    }
}

function animateSky() {
    if (!ctx) return;
    
    // Gradient sky based on time/weather
    const gradient = ctx.createLinearGradient(0, 0, 0, skyCanvas.height);
    if (currentWeatherCode === 0 || currentWeatherCode === 1) {
        gradient.addColorStop(0, '#87CEEB');
        gradient.addColorStop(1, '#E0F6FF');
    } else if (currentWeatherCode >= 61 && currentWeatherCode <= 65) {
        gradient.addColorStop(0, '#B0C4DE');
        gradient.addColorStop(1, '#708090');
    } else {
        gradient.addColorStop(0, '#87CEEB');
        gradient.addColorStop(1, '#4682B4');
    }
    
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, skyCanvas.width, skyCanvas.height);

    // Animate particles
    skyParticles.forEach(particle => {
        particle.y += particle.speed;
        if (particle.y > skyCanvas.height) particle.y = -20;

        ctx.save();
        ctx.globalAlpha = 0.7;
        if (particle.type === 'rain') {
            ctx.fillStyle = '#4A90E2';
            ctx.fillRect(particle.x, particle.y, 2, 10);
        } else if (particle.type === 'snow') {
            ctx.fillStyle = '#FFF';
            ctx.beginPath();
            ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
            ctx.fill();
        } else { // cloud
            ctx.fillStyle = 'rgba(255,255,255,0.8)';
            ctx.beginPath();
            ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    });

    animationId = requestAnimationFrame(animateSky);
}

// Update Sky based on Weather Code
function updateSkyAnimation(code) {
    currentWeatherCode = code;
    skyParticles.forEach(p => {
        if (code >= 61 && code <= 65) p.type = 'rain';
        else if (code >= 71 && code <= 75) p.type = 'snow';
        else p.type = 'cloud';
    });
}

// Get Weather (main function)
async function getWeather(cityName) {
    if (!cityName || cityName.length < 2) {
        showError('Enter a city name');
        return;
    }

    showLoading();

    try {
        // Geocode city
        const geoRes = await fetch(`${GEOCODE_BASE}?q=${encodeURIComponent(cityName)}&format=json&limit=1`);
        const geoData = await geoRes.json();
        
        if (!geoData[0]) {
            showError(`City "${cityName}" not found`);
            return;
        }

        const { lat, lon } = geoData[0];
        const weatherData = await fetchWeather(lat, lon);
        displayWeather(weatherData, geoData[0].display_name);
        addToHistory(geoData[0].display_name);
        
    } catch (err) {
        showError('Weather fetch failed: ' + err.message);
    } finally {
        hideLoading();
    }
}

// Get Weather by Geolocation
async function getWeatherByGeo() {
    showLoading();

    if (!navigator.geolocation) {
        showError('Geolocation not supported');
        return;
    }

    navigator.geolocation.getCurrentPosition(
        async (position) => {
            const { latitude: lat, longitude: lon } = position.coords;
            try {
                const weatherData = await fetchWeather(lat, lon);
                const reverseGeo = await fetch(`${GEOCODE_BASE}?lat=${lat}&lon=${lon}&format=json`);
                const place = await reverseGeo.json();
                const city = place[0]?.display_name.split(',')[0] || `Lat ${lat.toFixed(2)}`;
                displayWeather(weatherData, city);
                addToHistory(city);
            } catch (err) {
                showError('Weather fetch failed');
            }
            hideLoading();
        },
        () => {
            showError('Location access denied');
            hideLoading();
        },
        { timeout: 10000 }
    );
}

// Fetch Weather Data from Open-Meteo
async function fetchWeather(lat, lon) {
    const url = `${API_BASE}?latitude=${lat}&longitude=${lon}&current_weather=true&hourly=temperature_2m&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode&timezone=auto&forecast_days=5`;
    
    const res = await fetch(url);
    if (!res.ok) throw new Error('API error');
    
    return await res.json();
}

// Display Weather
function displayWeather(data, cityName) {
    const current = data.current_weather;
    const daily = data.daily;
    
    cityNameEl.textContent = cityName;
    currentTempEl.textContent = isMetric ? 
        `${Math.round(current.temperature)}°C` : 
        `${Math.round(current.temperature * 9/5 + 32)}°F`;
    const code = daily.weathercode[0];
    const iconData = weatherIcons[code] || weatherIcons[3];
weatherIconEl.innerHTML = `<i class="fas fa-${iconData.icon === '☀️' ? 'sun' : iconData.icon === '🌧️' ? 'cloud-rain' : 'cloud'}"></i> ${iconData.label}`;
    // Add city image (Picsum fallback to Unsplash-like)
    const imgEl = document.getElementById('cityImage');
    imgEl.src = `https://source.unsplash.com/300x200/?${encodeURIComponent(cityName.split(',')[0])}`;
    imgEl.onerror = () => imgEl.src = 'https://source.unsplash.com/300x200/?city';
    imgEl.style.display = 'block';
    weatherIconEl.className = `weather-icon ${iconData.sky}`;
    
    // Details (metric only for simplicity, toggle updates temp)
    currentDetailsEl.innerHTML = `
        Feels like: ${Math.round(current.temperature)}°C | 
        Wind: ${current.windspeed.toFixed(0)} km/h | 
        Precip: --
    `;
    
    updateSkyAnimation(code);
    
    // Forecast
    displayForecast(daily);
    
    weatherContainer.classList.remove('hidden');
}

// Forecast Grid
function displayForecast(daily) {
    const grid = document.getElementById('forecastGrid');
    grid.innerHTML = '';
    
    for (let i = 1; i < daily.time.length; i++) {
        const date = new Date(daily.time[i]);
        const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
        const maxT = isMetric ? Math.round(daily.temperature_2m_max[i]) : Math.round(daily.temperature_2m_max[i] * 9/5 + 32);
        const minT = isMetric ? Math.round(daily.temperature_2m_min[i]) : Math.round(daily.temperature_2m_min[i] * 9/5 + 32);
        const code = daily.weathercode[i];
        const iconData = weatherIcons[code] || weatherIcons[3];
        
        const card = document.createElement('div');
        card.className = 'forecast-card';
        card.innerHTML = `
            <div class="forecast-day">${dayName}</div>
            <div class="forecast-icon">${iconData.icon}</div>
            <div class="forecast-temps">${maxT}° / ${minT}°</div>
            <div class="forecast-precip">${daily.precipitation_sum[i] ? daily.precipitation_sum[i].toFixed(1) + 'mm' : '0mm'}</div>
        `;
        grid.appendChild(card);
    }
}

// Units Toggle
function toggleUnits() {
    isMetric = !isMetric;
    unitsToggle.textContent = isMetric ? '°F' : '°C';
    localStorage.setItem('weatherUnits', isMetric);
    // Re-display if weather loaded
    if (weatherContainer.classList.contains('hidden') === false && window.lastWeatherData) {
        displayWeather(window.lastWeatherData, cityNameEl.textContent);
    }
}

// History
function addToHistory(city) {
    let history = JSON.parse(localStorage.getItem('weatherHistory') || '[]');
    history = history.filter(h => h !== city).slice(0, 8);
    history.unshift(city);
    localStorage.setItem('weatherHistory', JSON.stringify(history));
    updateHistoryUI();
}

function updateHistoryUI() {
    const history = JSON.parse(localStorage.getItem('weatherHistory') || '[]');
    cityHistory.innerHTML = '';
    citySuggestions.innerHTML = '';
    
    history.forEach(city => {
        const div = document.createElement('div');
        div.className = 'history-item';
        div.textContent = city;
        div.onclick = () => {
            cityInput.value = city;
            getWeather(city);
        };
        cityHistory.appendChild(div);
        
        const opt = document.createElement('option');
        opt.value = city;
        citySuggestions.appendChild(opt);
    });
    
    historyContainer.classList.toggle('hidden', history.length === 0);
}

// UI Helpers
function showLoading() {
    hideError();
    weatherContainer.classList.add('hidden');
    loading.classList.remove('hidden');
}

function hideLoading() {
    loading.classList.add('hidden');
}

function showError(msg) {
    hideLoading();
    errorMsg.textContent = msg;
    error.classList.remove('hidden');
}

function hideError() {
    error.classList.add('hidden');
}

// Settings
function loadSettings() {
    isMetric = localStorage.getItem('weatherUnits') !== 'false';
    unitsToggle.textContent = isMetric ? '°F' : '°C';
}
