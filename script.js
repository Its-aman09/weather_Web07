// Enhanced Weather App JavaScript with Backend Simulation

// Configuration with multiple API fallbacks
const CONFIG = {
    // Multiple API configurations for better reliability
    APIS: {
        OPENWEATHER: {
            key: 'demo_key', // You need to get your own key from openweathermap.org
            baseUrl: 'https://api.openweathermap.org/data/2.5/weather',
            enabled: false // Disabled until you add your key
        },
        NINJA: {
            key: '225e4c1168msh32c2b7349c308a8p1428bcjsn4b1a9bdeca90',
            baseUrl: 'https://weather-by-api-ninjas.p.rapidapi.com/v1/weather',
            host: 'weather-by-api-ninjas.p.rapidapi.com',
            enabled: true
        }
    },
    DEFAULT_CITIES: ['Delhi', 'Mumbai', 'Bangalore', 'Chennai', 'Kolkata', 'Hyderabad'],
    UPDATE_INTERVAL: 300000, // 5 minutes
    MOCK_MODE: true // Enable mock data when APIs fail
};

// DOM Elements
const elements = {
    cityName: document.getElementById('cityName'),
    countryName: document.getElementById('countryName'),
    temp: document.getElementById('temp'),
    temp2: document.getElementById('temp2'),
    feels_like: document.getElementById('feels_like'),
    humidity: document.getElementById('humidity'),
    humidity2: document.getElementById('humidity2'),
    min_temp: document.getElementById('min_temp'),
    max_temp: document.getElementById('max_temp'),
    wind_speed: document.getElementById('wind_speed'),
    wind_speed2: document.getElementById('wind_speed2'),
    wind_degrees: document.getElementById('wind_degrees'),
    cloud_pct: document.getElementById('cloud_pct'),
    sunrise: document.getElementById('sunrise'),
    sunset: document.getElementById('sunset'),
    cityInput: document.getElementById('city'),
    submitBtn: document.getElementById('submit'),
    loadingSpinner: document.getElementById('loadingSpinner'),
    weatherAlert: document.getElementById('weatherAlert'),
    alertMessage: document.getElementById('alertMessage'),
    currentDateTime: document.getElementById('currentDateTime'),
    timezone: document.getElementById('timezone'),
    lastUpdated: document.getElementById('lastUpdated'),
    citiesTableBody: document.getElementById('citiesTableBody'),
    forecast: document.getElementById('forecast'),
    locationBtn: document.getElementById('locationBtn')
};

// Weather Data Storage (Simulating Backend)
class WeatherDataStore {
    constructor() {
        this.cache = new Map();
        this.lastUpdated = new Map();
        this.favorites = JSON.parse(localStorage.getItem('weatherFavorites') || '[]');
    }

    set(city, data) {
        this.cache.set(city.toLowerCase(), data);
        this.lastUpdated.set(city.toLowerCase(), new Date());
    }

    get(city) {
        return this.cache.get(city.toLowerCase());
    }

    isExpired(city, maxAge = 300000) { // 5 minutes default
        const lastUpdate = this.lastUpdated.get(city.toLowerCase());
        if (!lastUpdate) return true;
        return (new Date() - lastUpdate) > maxAge;
    }

    addToFavorites(city) {
        if (!this.favorites.includes(city)) {
            this.favorites.push(city);
            localStorage.setItem('weatherFavorites', JSON.stringify(this.favorites));
        }
    }

    removeFromFavorites(city) {
        this.favorites = this.favorites.filter(c => c !== city);
        localStorage.setItem('weatherFavorites', JSON.stringify(this.favorites));
    }
}

// Initialize data store
const weatherStore = new WeatherDataStore();

// Mock Weather Data Generator (for when APIs fail)
const MockWeatherAPI = {
    generateWeatherData(city) {
        const baseTemps = {
            'delhi': 25, 'mumbai': 28, 'bangalore': 22, 'chennai': 30,
            'kolkata': 26, 'hyderabad': 27, 'new york': 15, 'london': 12,
            'paris': 16, 'tokyo': 18, 'sydney': 20, 'dubai': 35
        };

        const baseTemp = baseTemps[city.toLowerCase()] || 20;
        const variation = (Math.random() - 0.5) * 10;
        const temp = Math.round(baseTemp + variation);
        
        return {
            temp: temp,
            feels_like: temp + Math.round((Math.random() - 0.5) * 5),
            temp_min: temp - Math.round(Math.random() * 8),
            temp_max: temp + Math.round(Math.random() * 8),
            min_temp: temp - Math.round(Math.random() * 8),
            max_temp: temp + Math.round(Math.random() * 8),
            humidity: Math.round(40 + Math.random() * 40),
            pressure: Math.round(1000 + Math.random() * 50),
            wind_speed: Math.round(Math.random() * 25),
            wind_degrees: Math.round(Math.random() * 360),
            cloud_pct: Math.round(Math.random() * 100),
            sunrise: Date.now() / 1000 - (Date.now() / 1000) % 86400 + 6 * 3600,
            sunset: Date.now() / 1000 - (Date.now() / 1000) % 86400 + 18 * 3600,
            description: temp > 30 ? 'Hot' : temp < 10 ? 'Cold' : 'Pleasant'
        };
    }
};

// Enhanced API Manager
class WeatherAPI {
    constructor() {
        this.currentAPI = 'NINJA';
        this.requestCount = 0;
        this.lastRequest = 0;
        this.rateLimitDelay = 1000; // 1 second between requests
    }

    async makeRequest(url, options = {}) {
        // Rate limiting
        const now = Date.now();
        if (now - this.lastRequest < this.rateLimitDelay) {
            await new Promise(resolve => setTimeout(resolve, this.rateLimitDelay));
        }
        this.lastRequest = Date.now();

        // Add timeout to prevent hanging requests
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

        try {
            const response = await fetch(url, {
                ...options,
                signal: controller.signal
            });
            clearTimeout(timeoutId);
            
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
            
            return await response.json();
        } catch (error) {
            clearTimeout(timeoutId);
            if (error.name === 'AbortError') {
                throw new Error('Request timeout - please try again');
            }
            throw error;
        }
    }

    async fetchWithNinjaAPI(city) {
        const api = CONFIG.APIS.NINJA;
        if (!api.enabled) throw new Error('Ninja API disabled');

        const url = `${api.baseUrl}?city=${encodeURIComponent(city)}`;
        const options = {
            method: 'GET',
            headers: {
                'X-RapidAPI-Key': api.key,
                'X-RapidAPI-Host': api.host
            }
        };

        const data = await this.makeRequest(url, options);
        
        // Validate response data
        if (!data || typeof data.temp === 'undefined') {
            throw new Error('Invalid weather data received');
        }

        return data;
    }

    async fetchWithOpenWeatherAPI(city) {
        const api = CONFIG.APIS.OPENWEATHER;
        if (!api.enabled) throw new Error('OpenWeather API disabled');

        const url = `${api.baseUrl}?q=${encodeURIComponent(city)}&appid=${api.key}&units=metric`;
        const data = await this.makeRequest(url);

        // Transform OpenWeather data to match our format
        return {
            temp: Math.round(data.main.temp),
            feels_like: Math.round(data.main.feels_like),
            min_temp: Math.round(data.main.temp_min),
            max_temp: Math.round(data.main.temp_max),
            humidity: data.main.humidity,
            wind_speed: Math.round(data.wind.speed * 3.6), // Convert m/s to km/h
            wind_degrees: data.wind.deg || 0,
            cloud_pct: data.clouds.all,
            sunrise: data.sys.sunrise,
            sunset: data.sys.sunset,
            description: data.weather[0].description
        };
    }

    async fetchWeatherData(city) {
        const errors = [];

        // Try Ninja API first
        if (CONFIG.APIS.NINJA.enabled) {
            try {
                console.log(`Trying Ninja API for ${city}...`);
                return await this.fetchWithNinjaAPI(city);
            } catch (error) {
                console.warn(`Ninja API failed: ${error.message}`);
                errors.push(`Ninja API: ${error.message}`);
            }
        }

        // Try OpenWeather API
        if (CONFIG.APIS.OPENWEATHER.enabled) {
            try {
                console.log(`Trying OpenWeather API for ${city}...`);
                return await this.fetchWithOpenWeatherAPI(city);
            } catch (error) {
                console.warn(`OpenWeather API failed: ${error.message}`);
                errors.push(`OpenWeather: ${error.message}`);
            }
        }

        // If all APIs fail and mock mode is enabled
        if (CONFIG.MOCK_MODE) {
            console.log(`All APIs failed, using mock data for ${city}`);
            utils.showAlert(`Using demo data for ${city} (API unavailable)`, 'info');
            return MockWeatherAPI.generateWeatherData(city);
        }

        // If everything fails
        throw new Error(`All weather APIs failed: ${errors.join(', ')}`);
    }
}

// Initialize weather API
const weatherAPI = new WeatherAPI();

// Utility Functions
const utils = {
    formatTime: (timestamp) => {
        const date = new Date(timestamp * 1000);
        return date.toLocaleTimeString('en-US', { 
            hour: '2-digit', 
            minute: '2-digit',
            hour12: true 
        });
    },

    formatDate: (date = new Date()) => {
        return date.toLocaleDateString('en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
    },

    getWeatherIcon: (temp, humidity, cloudPct) => {
        if (cloudPct > 80) return 'fas fa-cloud-rain';
        if (cloudPct > 60) return 'fas fa-cloud';
        if (temp > 30) return 'fas fa-sun';
        if (temp < 10) return 'fas fa-snowflake';
        return 'fas fa-cloud-sun';
    },

    getWindDirection: (degrees) => {
        const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
        const index = Math.round(degrees / 22.5) % 16;
        return directions[index];
    },

    showAlert: (message, type = 'warning') => {
        elements.alertMessage.textContent = message;
        elements.weatherAlert.className = `alert alert-${type} alert-dismissible fade show position-fixed top-0 start-50 translate-middle-x`;
        elements.weatherAlert.style.display = 'block';
        elements.weatherAlert.style.zIndex = '1050';
        elements.weatherAlert.style.marginTop = '20px';
        
        // Auto-hide after 5 seconds
        setTimeout(() => {
            elements.weatherAlert.style.display = 'none';
        }, 5000);
    },

    showLoading: (show = true) => {
        elements.loadingSpinner.style.display = show ? 'flex' : 'none';
    },

    animateValue: (element, start, end, duration = 1000) => {
        const startTime = performance.now();
        const animate = (currentTime) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const current = start + (end - start) * progress;
            element.textContent = Math.round(current);
            if (progress < 1) requestAnimationFrame(animate);
        };
        requestAnimationFrame(animate);
    }
};

// Main Weather Functions
async function fetchWeatherData(city) {
    if (!city || city.trim() === '') {
        throw new Error('City name is required');
    }

    // Check cache first
    if (!weatherStore.isExpired(city)) {
        console.log(`Using cached data for ${city}`);
        return weatherStore.get(city);
    }

    try {
        utils.showLoading(true);
        
        // Use the enhanced API manager
        const data = await weatherAPI.fetchWeatherData(city);
        
        // Store in cache
        weatherStore.set(city, data);
        
        console.log(`Weather data fetched successfully for ${city}:`, data);
        return data;

    } catch (error) {
        console.error('Weather fetch error:', error);
        
        // Try to get cached data even if expired as fallback
        const cachedData = weatherStore.get(city);
        if (cachedData) {
            console.log(`Using expired cache data for ${city}`);
            utils.showAlert(`Using cached data for ${city} (${error.message})`, 'warning');
            return cachedData;
        }

        // Show user-friendly error message
        let errorMessage = `Unable to fetch weather for "${city}".`;
        
        if (error.message.includes('timeout')) {
            errorMessage += ' Request timed out. Please try again.';
        } else if (error.message.includes('404')) {
            errorMessage += ' City not found. Please check the spelling.';
        } else if (error.message.includes('403') || error.message.includes('401')) {
            errorMessage += ' API access issue. Using demo data.';
            // Return mock data for API key issues
            if (CONFIG.MOCK_MODE) {
                const mockData = MockWeatherAPI.generateWeatherData(city);
                weatherStore.set(city, mockData);
                return mockData;
            }
        } else {
            errorMessage += ' Please try again later.';
        }
        
        utils.showAlert(errorMessage, 'danger');
        throw error;
    } finally {
        utils.showLoading(false);
    }
}

function updateWeatherDisplay(data, city) {
    try {
        // Animate main display values
        const currentTemp = parseInt(elements.temp2.textContent) || 0;
        const newTemp = data.temp || 0;
        utils.animateValue(elements.temp2, currentTemp, newTemp);

        const currentHumidity = parseInt(elements.humidity2.textContent) || 0;
        const newHumidity = data.humidity || 0;
        utils.animateValue(elements.humidity2, currentHumidity, newHumidity);

        const currentWind = parseInt(elements.wind_speed2.textContent) || 0;
        const newWind = data.wind_speed || 0;
        utils.animateValue(elements.wind_speed2, currentWind, newWind);

        // Update all elements
        elements.cityName.textContent = city;
        elements.temp.textContent = `${data.temp}°C`;
        elements.feels_like.textContent = `${data.feels_like}°C`;
        elements.humidity.textContent = `${data.humidity}%`;
        elements.min_temp.textContent = `${data.min_temp}°C`;
        elements.max_temp.textContent = `${data.max_temp}°C`;
        elements.wind_speed.textContent = `${data.wind_speed} km/h`;
        elements.wind_degrees.textContent = `${data.wind_degrees}° ${utils.getWindDirection(data.wind_degrees)}`;
        elements.cloud_pct.textContent = `${data.cloud_pct}%`;
        elements.sunrise.textContent = utils.formatTime(data.sunrise);
        elements.sunset.textContent = utils.formatTime(data.sunset);

        // Update last updated time
        elements.lastUpdated.textContent = new Date().toLocaleTimeString();

        // Add visual feedback
        document.querySelector('.weather-card').classList.add('fade-in-up');
        
        // Generate weather advice
        generateWeatherAdvice(data);

    } catch (error) {
        console.error('Display update error:', error);
        utils.showAlert('Error updating weather display', 'danger');
    }
}

function generateWeatherAdvice(data) {
    let advice = [];
    
    if (data.temp > 35) advice.push("🌡️ Very hot! Stay hydrated and avoid outdoor activities.");
    else if (data.temp < 5) advice.push("❄️ Very cold! Dress warmly and be careful of ice.");
    else if (data.temp > 25 && data.temp <= 35) advice.push("☀️ Pleasant weather! Great for outdoor activities.");
    
    if (data.humidity > 80) advice.push("💧 High humidity! You might feel uncomfortable.");
    if (data.wind_speed > 25) advice.push("💨 Windy conditions! Secure loose objects.");
    if (data.cloud_pct > 80) advice.push("☁️ Very cloudy! Rain might be possible.");

    if (advice.length > 0) {
        setTimeout(() => {
            utils.showAlert(advice.join(' '), 'info');
        }, 2000);
    }
}

async function loadCitiesWeather() {
    const cities = CONFIG.DEFAULT_CITIES;
    const tbody = elements.citiesTableBody;
    tbody.innerHTML = '<tr><td colspan="10" class="text-center"><i class="fas fa-spinner fa-spin me-2"></i>Loading weather data...</td></tr>';

    try {
        // Load cities one by one to avoid rate limiting
        const cityWeatherData = [];
        
        for (let i = 0; i < cities.length; i++) {
            const city = cities[i];
            try {
                // Add small delay between requests to avoid rate limiting
                if (i > 0) {
                    await new Promise(resolve => setTimeout(resolve, 500));
                }
                
                const data = await fetchWeatherData(city);
                cityWeatherData.push({ city, data, success: true });
                
                // Update progress
                const progress = Math.round(((i + 1) / cities.length) * 100);
                tbody.innerHTML = `<tr><td colspan="10" class="text-center">
                    <i class="fas fa-spinner fa-spin me-2"></i>Loading... ${progress}%
                </td></tr>`;
                
            } catch (error) {
                console.warn(`Failed to load weather for ${city}:`, error);
                cityWeatherData.push({ city, error: error.message, success: false });
            }
        }

        // Clear loading message
        tbody.innerHTML = '';

        // Populate table with results
        cityWeatherData.forEach((result, index) => {
            const row = document.createElement('tr');
            row.className = 'table-row-animated';
            row.style.animationDelay = `${index * 0.1}s`;
            
            if (result.success) {
                const { city, data } = result;
                row.innerHTML = `
                    <th scope="row" class="text-start">
                        <i class="${utils.getWeatherIcon(data.temp, data.humidity, data.cloud_pct)} me-2 text-warning"></i>
                        ${city}
                    </th>
                    <td><span class="badge bg-secondary">${data.cloud_pct}%</span></td>
                    <td><span class="text-info">${data.feels_like}°C</span></td>
                    <td><span class="text-primary">${data.humidity}%</span></td>
                    <td><span class="text-danger">${data.max_temp}°C</span></td>
                    <td><span class="text-info">${data.min_temp}°C</span></td>
                    <td><small class="text-warning">${utils.formatTime(data.sunrise)}</small></td>
                    <td><small class="text-info">${utils.formatTime(data.sunset)}</small></td>
                    <td><strong class="text-light">${data.temp}°C</strong></td>
                    <td><span class="badge bg-info">${data.wind_speed} km/h</span></td>
                `;
                
                // Add hover effect and click handler
                row.style.cursor = 'pointer';
                row.title = `Click to view ${city}'s weather`;
                
                row.addEventListener('click', () => {
                    elements.cityInput.value = city;
                    getWeather(city);
                    // Scroll to top smoothly
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                });

                row.addEventListener('mouseenter', () => {
                    row.style.transform = 'translateX(5px)';
                    row.style.backgroundColor = 'rgba(255,255,255,0.1)';
                });

                row.addEventListener('mouseleave', () => {
                    row.style.transform = 'translateX(0)';
                    row.style.backgroundColor = 'transparent';
                });
                
            } else {
                const { city, error } = result;
                row.innerHTML = `
                    <th scope="row" class="text-start text-muted">
                        <i class="fas fa-exclamation-triangle me-2 text-warning"></i>
                        ${city}
                    </th>
                    <td colspan="9" class="text-muted">
                        <small><i class="fas fa-times me-1"></i>Failed to load: ${error}</small>
                    </td>
                `;
                row.style.opacity = '0.6';
            }
            
            tbody.appendChild(row);
        });

        // Show summary
        const successCount = cityWeatherData.filter(r => r.success).length;
        const totalCount = cityWeatherData.length;
        
        if (successCount < totalCount) {
            utils.showAlert(`Loaded ${successCount}/${totalCount} cities successfully`, 'warning');
        } else {
            utils.showAlert(`All ${totalCount} cities loaded successfully!`, 'success');
        }

    } catch (error) {
        console.error('Error loading cities weather:', error);
        tbody.innerHTML = `
            <tr>
                <td colspan="10" class="text-center text-danger">
                    <i class="fas fa-exclamation-triangle me-2"></i>
                    Error loading cities weather. Please try again later.
                    <br><small class="text-muted">${error.message}</small>
                </td>
            </tr>
        `;
        utils.showAlert('Error loading cities weather data', 'danger');
    }
}

function updateDateTime() {
    const now = new Date();
    elements.currentDateTime.textContent = utils.formatDate(now) + ' • ' + now.toLocaleTimeString();
    
    // Update timezone info
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    elements.timezone.textContent = `Timezone: ${timezone}`;
}

function generateMockForecast(currentData) {
    const forecast = [];
    const today = new Date();
    
    for (let i = 1; i <= 5; i++) {
        const date = new Date(today);
        date.setDate(today.getDate() + i);
        
        // Generate mock data based on current weather with some variation
        const tempVariation = (Math.random() - 0.5) * 10;
        const humidityVariation = (Math.random() - 0.5) * 20;
        
        forecast.push({
            date: date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
            temp: Math.round(currentData.temp + tempVariation),
            humidity: Math.max(0, Math.min(100, currentData.humidity + humidityVariation)),
            description: currentData.cloud_pct > 70 ? 'Cloudy' : currentData.cloud_pct > 40 ? 'Partly Cloudy' : 'Clear',
            icon: utils.getWeatherIcon(currentData.temp + tempVariation, currentData.humidity, currentData.cloud_pct)
        });
    }
    
    return forecast;
}

function updateForecastDisplay(forecastData) {
    const forecastContainer = elements.forecast;
    forecastContainer.innerHTML = '';
    
    forecastData.forEach((day, index) => {
        const forecastCard = document.createElement('div');
        forecastCard.className = 'col-md-2 col-6';
        forecastCard.innerHTML = `
            <div class="forecast-card" style="animation-delay: ${index * 0.1}s">
                <div class="forecast-date text-light opacity-75">${day.date}</div>
                <div class="forecast-icon my-2">
                    <i class="${day.icon} weather-icon text-warning" style="font-size: 2rem;"></i>
                </div>
                <div class="forecast-temp text-light fw-bold">${day.temp}°C</div>
                <div class="forecast-desc text-light opacity-75 small">${day.description}</div>
                <div class="forecast-humidity text-info small">${day.humidity}% humidity</div>
            </div>
        `;
        forecastContainer.appendChild(forecastCard);
    });
}

async function getWeather(city) {
    if (!city) {
        utils.showAlert('Please enter a city name', 'warning');
        return;
    }

    try {
        const data = await fetchWeatherData(city);
        updateWeatherDisplay(data, city);
        
        // Generate and display forecast
        const forecast = generateMockForecast(data);
        updateForecastDisplay(forecast);
        
        // Add to recent searches
        weatherStore.addToFavorites(city);
        
        utils.showAlert(`Weather updated for ${city}`, 'success');
        
    } catch (error) {
        console.error('Weather fetch failed:', error);
    }
}

// Geolocation Functions
async function getCurrentLocation() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error('Geolocation is not supported'));
            return;
        }

        utils.showLoading(true);
        navigator.geolocation.getCurrentPosition(
            position => {
                resolve({
                    lat: position.coords.latitude,
                    lon: position.coords.longitude
                });
            },
            error => {
                let message = 'Location access denied';
                switch(error.code) {
                    case error.PERMISSION_DENIED:
                        message = 'Location access denied by user';
                        break;
                    case error.POSITION_UNAVAILABLE:
                        message = 'Location information unavailable';
                        break;
                    case error.TIMEOUT:
                        message = 'Location request timeout';
                        break;
                }
                reject(new Error(message));
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 300000
            }
        );
    });
}

async function getCityFromCoordinates(lat, lon) {
    // This is a simplified version - in a real app, you'd use a reverse geocoding API
    // For demo purposes, we'll return a nearby major city based on coordinates
    const majorCities = [
        { name: 'Delhi', lat: 28.6139, lon: 77.2090 },
        { name: 'Mumbai', lat: 19.0760, lon: 72.8777 },
        { name: 'Bangalore', lat: 12.9716, lon: 77.5946 },
        { name: 'Chennai', lat: 13.0827, lon: 80.2707 },
        { name: 'Kolkata', lat: 22.5726, lon: 88.3639 }
    ];

    let closestCity = majorCities[0];
    let minDistance = Infinity;

    majorCities.forEach(city => {
        const distance = Math.sqrt(
            Math.pow(lat - city.lat, 2) + Math.pow(lon - city.lon, 2)
        );
        if (distance < minDistance) {
            minDistance = distance;
            closestCity = city;
        }
    });

    return closestCity.name;
}

// Enhanced initialization with better error handling
document.addEventListener('DOMContentLoaded', function() {
    console.log('🌤️ Weather App Pro initializing...');
    
    // Initialize the app
    updateDateTime();
    setInterval(updateDateTime, 1000);
    
    // Check API availability and show appropriate message
    if (!CONFIG.APIS.NINJA.enabled && !CONFIG.APIS.OPENWEATHER.enabled) {
        utils.showAlert('APIs not configured. Using demo data for demonstration.', 'info');
    }
    
    // Load default weather with error handling
    setTimeout(async () => {
        try {
            await getWeather('Delhi');
        } catch (error) {
            console.warn('Failed to load default weather, trying mock data');
            if (CONFIG.MOCK_MODE) {
                const mockData = MockWeatherAPI.generateWeatherData('Delhi');
                updateWeatherDisplay(mockData, 'Delhi');
                utils.showAlert('Using demo data for Delhi', 'info');
            }
        }
    }, 500);
    
    // Load cities table with delay to avoid rate limiting
    setTimeout(() => {
        loadCitiesWeather();
    }, 2000);
    
    // Search functionality with improved validation
    elements.submitBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        const city = elements.cityInput.value.trim();
        
        if (!city) {
            utils.showAlert('Please enter a city name', 'warning');
            elements.cityInput.focus();
            return;
        }
        
        if (city.length < 2) {
            utils.showAlert('City name must be at least 2 characters long', 'warning');
            elements.cityInput.focus();
            return;
        }
        
        // Disable button to prevent multiple requests
        elements.submitBtn.disabled = true;
        elements.submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        
        try {
            await getWeather(city);
        } catch (error) {
            console.error('Search failed:', error);
        } finally {
            // Re-enable button
            elements.submitBtn.disabled = false;
            elements.submitBtn.innerHTML = '<i class="fas fa-search"></i>';
        }
    });

    // Enter key search with same validation
    elements.cityInput.addEventListener('keypress', async (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            elements.submitBtn.click();
        }
    });

    // Input validation and suggestions
    elements.cityInput.addEventListener('input', (e) => {
        const value = e.target.value;
        // Remove numbers and special characters except spaces, hyphens, and apostrophes
        const cleaned = value.replace(/[^a-zA-Z\s\-']/g, '');
        if (cleaned !== value) {
            e.target.value = cleaned;
        }
    });

    // Quick city selection with better UX
    document.querySelectorAll('.quick-city').forEach(link => {
        link.addEventListener('click', async (e) => {
            e.preventDefault();
            const city = link.getAttribute('data-city');
            elements.cityInput.value = city;
            
            // Visual feedback
            link.style.backgroundColor = 'rgba(102, 126, 234, 0.3)';
            setTimeout(() => {
                link.style.backgroundColor = '';
            }, 1000);
            
            try {
                await getWeather(city);
            } catch (error) {
                console.error('Quick city selection failed:', error);
            }
        });
    });

    // Enhanced location button with better error handling
    elements.locationBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        
        // Update button state
        const originalHTML = elements.locationBtn.innerHTML;
        elements.locationBtn.innerHTML = '<i class="fas fa-spinner fa-spin me-1"></i>Getting location...';
        elements.locationBtn.disabled = true;
        
        try {
            const coords = await getCurrentLocation();
            const city = await getCityFromCoordinates(coords.lat, coords.lon);
            elements.cityInput.value = city;
            await getWeather(city);
            utils.showAlert(`📍 Using your location: ${city}`, 'success');
        } catch (error) {
            console.error('Location error:', error);
            let message = 'Unable to get your location. ';
            if (error.message.includes('denied')) {
                message += 'Please allow location access or search manually.';
            } else {
                message += 'Please try searching manually.';
            }
            utils.showAlert(message, 'warning');
        } finally {
            // Restore button state
            elements.locationBtn.innerHTML = originalHTML;
            elements.locationBtn.disabled = false;
            utils.showLoading(false);
        }
    });

    // Alert close button
    const closeBtn = document.querySelector('.btn-close');
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            elements.weatherAlert.style.display = 'none';
        });
    }

    // Auto-refresh with smart handling
    let refreshInterval = setInterval(async () => {
        const currentCity = elements.cityName.textContent;
        if (currentCity && currentCity !== '' && currentCity !== '--') {
            try {
                // Only refresh if the page is visible
                if (!document.hidden) {
                    console.log('Auto-refreshing weather data...');
                    await getWeather(currentCity);
                }
            } catch (error) {
                console.warn('Auto-refresh failed:', error);
                // Don't show error alerts for auto-refresh failures
            }
        }
    }, CONFIG.UPDATE_INTERVAL);

    // Pause auto-refresh when page is not visible
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            console.log('Page hidden, pausing auto-refresh');
        } else {
            console.log('Page visible, resuming auto-refresh');
        }
    });

    // Enhanced keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        // Ctrl + / : Focus search
        if (e.ctrlKey && e.key === '/') {
            e.preventDefault();
            elements.cityInput.focus();
            elements.cityInput.select();
        }
        
        // Ctrl + L : Use location
        if (e.ctrlKey && e.key === 'l') {
            e.preventDefault();
            elements.locationBtn.click();
        }
        
        // Escape : Clear search
        if (e.key === 'Escape' && document.activeElement === elements.cityInput) {
            elements.cityInput.value = '';
            elements.cityInput.blur();
        }
    });

    // Add some helpful console messages
    console.log('✅ Weather App Pro initialized successfully!');
    console.log('📋 Available features:');
    console.log('  • Search any city worldwide');
    console.log('  • Use your current location');
    console.log('  • Click on cities in the table');
    console.log('  • Auto-refresh every 5 minutes');
    console.log('  • Fallback to demo data if APIs fail');
    console.log('⌨️  Keyboard shortcuts:');
    console.log('  • Ctrl + / : Focus search');
    console.log('  • Ctrl + L : Use location');
    console.log('  • Escape : Clear search');
    
    if (CONFIG.MOCK_MODE) {
        console.log('🎭 Mock mode enabled - will use demo data if APIs fail');
    }

    // Hide loading spinner
    utils.showLoading(false);
    
    // Show welcome message after everything loads
    setTimeout(() => {
        utils.showAlert('Welcome to Weather App Pro! Try searching for any city or use your location. 🌤️', 'info');
    }, 3000);
});
    
    // Additional error handling for unhandled promise rejections
    window.addEventListener('unhandledrejection', (event) => {
        console.error('Unhandled promise rejection:', event.reason);
        event.preventDefault(); // Prevent the default browser behavior
        utils.showAlert('An unexpected error occurred. Please try again.', 'warning');
    });

    // Network status monitoring
    window.addEventListener('online', () => {
        utils.showAlert('Connection restored! Weather data will be updated.', 'success');
        const currentCity = elements.cityName.textContent;
        if (currentCity && currentCity !== '' && currentCity !== '--') {
            setTimeout(() => getWeather(currentCity), 1000);
        }
    });

    window.addEventListener('offline', () => {
        utils.showAlert('You are offline. Showing cached data.', 'warning');
    });

    // Performance monitoring
    if ('performance' in window && 'measure' in window.performance) {
        performance.mark('app-init-complete');
    }
