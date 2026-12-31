/* Written by Grok (AI coding agent) for Ombrine. Apache-2.0. */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.RainLogic = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var CITY_MAX = 80;
  var LANGUAGE_MAX = 32;
  var PLACE_NAME_MAX = 120;
  var CITY_LABEL_MAX = 400;
  var GEOCODE_KEEP = 5;
  var GEOCODE_SCAN = 20;
  var HOURLY_CAP = 168;
  var DAILY_CAP = 16;
  var NEXT_HOURS = 12;
  var DAILY_SHOW = 7;
  var RESPONSE_MAX = 80000;
  var SETTINGS_MAX = 2048;
  var TEMP_C_MIN = -90;
  var TEMP_C_MAX = 60;
  var TEMP_F_MIN = -130;
  var TEMP_F_MAX = 140;
  var PRECIP_MAX = 500;
  var RAIN_YES = 60;
  var RAIN_MAYBE = 30;
  var RAIN_NOW_MM = 0.1;
  var GEOCODE_HOST = "https://geocoding-api.open-meteo.com";
  var FORECAST_HOST = "https://api.open-meteo.com";

  function isSpace(code) {
    return code === 32 || code === 9 || code === 10 || code === 13 || code === 12;
  }

  function trimBounded(text, maxLen) {
    if (typeof text !== "string") return "";
    if (text.length > maxLen) return null;
    var a = 0;
    var b = text.length;
    while (a < b && isSpace(text.charCodeAt(a))) a += 1;
    while (b > a && isSpace(text.charCodeAt(b - 1))) b -= 1;
    return text.slice(a, b);
  }

  function isFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value);
  }

  function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function boundedString(value, maxLen) {
    if (typeof value !== "string") return null;
    if (value.length === 0 || value.length > maxLen) return null;
    return value;
  }

  function languageFromNavigator(raw) {
    if (typeof raw !== "string") return "en";
    if (raw.length === 0 || raw.length > LANGUAGE_MAX) return "en";
    var i = 0;
    while (i < raw.length) {
      var code = raw.charCodeAt(i);
      if (code === 45 || code === 95) break;
      i += 1;
    }
    if (i < 2 || i > 3) return "en";
    var out = "";
    for (var j = 0; j < i; j += 1) {
      var c = raw.charCodeAt(j);
      if (c >= 65 && c <= 90) c += 32;
      if (c < 97 || c > 122) return "en";
      out += String.fromCharCode(c);
    }
    return out;
  }

  function validateCityQuery(text) {
    if (typeof text !== "string") {
      return { ok: false, error: "empty" };
    }
    if (text.length > CITY_MAX) {
      return { ok: false, error: "long" };
    }
    var name = trimBounded(text, CITY_MAX);
    if (!name) {
      return { ok: false, error: "empty" };
    }
    return { ok: true, name: name };
  }

  function encodeQuery(value) {
    return encodeURIComponent(value);
  }

  function buildGeocodeUrl(name, language) {
    var lang = languageFromNavigator(language);
    return (
      GEOCODE_HOST +
      "/v1/search?name=" +
      encodeQuery(name) +
      "&count=" +
      GEOCODE_KEEP +
      "&language=" +
      encodeQuery(lang) +
      "&format=json"
    );
  }

  function unitParam(units) {
    return units === "F" ? "fahrenheit" : "celsius";
  }

  function buildForecastUrl(latitude, longitude, units) {
    var lat = Number(latitude);
    var lon = Number(longitude);
    return (
      FORECAST_HOST +
      "/v1/forecast?latitude=" +
      encodeQuery(String(lat)) +
      "&longitude=" +
      encodeQuery(String(lon)) +
      "&current=temperature_2m,precipitation,weather_code,is_day" +
      "&hourly=precipitation_probability" +
      "&daily=temperature_2m_min,temperature_2m_max" +
      "&forecast_days=7" +
      "&timezone=auto" +
      "&temperature_unit=" +
      unitParam(units)
    );
  }

  function parseJsonText(text, maxLen) {
    var cap = typeof maxLen === "number" ? maxLen : RESPONSE_MAX;
    if (typeof text !== "string") {
      return { ok: false, error: "malformed" };
    }
    if (text.length > cap) {
      return { ok: false, error: "tooLarge" };
    }
    try {
      return { ok: true, value: JSON.parse(text) };
    } catch (err) {
      return { ok: false, error: "malformed" };
    }
  }

  function validLatitude(value) {
    return isFiniteNumber(value) && value >= -90 && value <= 90;
  }

  function validLongitude(value) {
    return isFiniteNumber(value) && value >= -180 && value <= 180;
  }

  function parsePlace(item) {
    if (!isPlainObject(item)) return null;
    var name = boundedString(item.name, PLACE_NAME_MAX);
    if (!name) return null;
    if (!validLatitude(item.latitude) || !validLongitude(item.longitude)) return null;
    var country = "";
    if (item.country !== undefined && item.country !== null) {
      country = boundedString(item.country, PLACE_NAME_MAX);
      if (country === null) return null;
    }
    var admin1 = "";
    if (item.admin1 !== undefined && item.admin1 !== null) {
      admin1 = boundedString(item.admin1, PLACE_NAME_MAX);
      if (admin1 === null) return null;
    }
    return {
      name: name,
      latitude: item.latitude,
      longitude: item.longitude,
      country: country,
      admin1: admin1
    };
  }

  function formatPlace(place) {
    var parts = [place.name];
    if (place.admin1 && place.admin1 !== place.name) parts.push(place.admin1);
    if (place.country) parts.push(place.country);
    return parts.join(", ");
  }

  function parseGeocodeResponse(data) {
    if (!isPlainObject(data)) {
      return { ok: false, error: "malformed", places: [], dropped: 0 };
    }
    if (data.results === undefined || data.results === null) {
      return { ok: true, places: [], dropped: 0 };
    }
    if (!Array.isArray(data.results)) {
      return { ok: false, error: "malformed", places: [], dropped: 0 };
    }
    var dropped = 0;
    var scan = data.results.length;
    if (scan > GEOCODE_SCAN) {
      dropped += scan - GEOCODE_SCAN;
      scan = GEOCODE_SCAN;
    }
    var places = [];
    for (var i = 0; i < scan; i += 1) {
      var place = parsePlace(data.results[i]);
      if (!place) {
        dropped += 1;
        continue;
      }
      if (places.length >= GEOCODE_KEEP) {
        dropped += 1;
        continue;
      }
      places.push(place);
    }
    return { ok: true, places: places, dropped: dropped };
  }

  function isIsoHour(text) {
    if (typeof text !== "string") return false;
    if (text.length !== 16 && text.length !== 19) return false;
    for (var i = 0; i < 16; i += 1) {
      var c = text.charCodeAt(i);
      if (i === 4 || i === 7) {
        if (c !== 45) return false;
      } else if (i === 10) {
        if (c !== 84) return false;
      } else if (i === 13) {
        if (c !== 58) return false;
      } else if (c < 48 || c > 57) {
        return false;
      }
    }
    if (text.length === 19) {
      if (text.charCodeAt(16) !== 58) return false;
      if (text.charCodeAt(17) < 48 || text.charCodeAt(17) > 57) return false;
      if (text.charCodeAt(18) < 48 || text.charCodeAt(18) > 57) return false;
    }
    return true;
  }

  function isIsoDate(text) {
    if (typeof text !== "string" || text.length !== 10) return false;
    for (var i = 0; i < 10; i += 1) {
      var c = text.charCodeAt(i);
      if (i === 4 || i === 7) {
        if (c !== 45) return false;
      } else if (c < 48 || c > 57) {
        return false;
      }
    }
    return true;
  }

  function hourLabel(isoHour) {
    if (!isIsoHour(isoHour)) return "";
    return isoHour.slice(11, 16);
  }

  function weekdayIndex(isoDate) {
    if (!isIsoDate(isoDate)) return -1;
    var y = Number(isoDate.slice(0, 4));
    var m = Number(isoDate.slice(5, 7));
    var d = Number(isoDate.slice(8, 10));
    if (m < 1 || m > 12 || d < 1 || d > 31) return -1;
    var utc = Date.UTC(y, m - 1, d);
    if (!Number.isFinite(utc)) return -1;
    return new Date(utc).getUTCDay();
  }

  function tempRange(units) {
    if (units === "F") return { min: TEMP_F_MIN, max: TEMP_F_MAX };
    return { min: TEMP_C_MIN, max: TEMP_C_MAX };
  }

  function validTemp(value, units) {
    var range = tempRange(units);
    return isFiniteNumber(value) && value >= range.min && value <= range.max;
  }

  function validProbability(value) {
    return isFiniteNumber(value) && value >= 0 && value <= 100;
  }

  function sameLength(a, b) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length;
  }

  function findHourStart(times, currentTime) {
    var start = 0;
    var currentKey = currentTime.length >= 16 ? currentTime.slice(0, 16) : currentTime;
    for (var i = 0; i < times.length; i += 1) {
      var key = times[i].length >= 16 ? times[i].slice(0, 16) : times[i];
      if (key <= currentKey) start = i;
      else break;
    }
    return start;
  }

  function conditions(code, day) {
    switch (code) {
      case 0: return day === 1 ? "Sunny" : "Clear";
      case 1: return day === 1 ? "Mostly sunny" : "Mostly clear";
      case 2: return "Partly cloudy";
      case 3: return "Overcast";
      case 45: case 48: return "Fog";
      case 51: case 53: case 55: return "Drizzle";
      case 56: case 57: return "Freezing drizzle";
      case 61: case 63: case 65: return "Rain";
      case 66: case 67: return "Freezing rain";
      case 71: case 73: case 75: case 77: return "Snow";
      case 80: case 81: case 82: return "Rain showers";
      case 85: case 86: return "Snow showers";
      case 95: case 96: case 99: return "Thunderstorms";
      default: return "Current temperature";
    }
  }

  function parseForecastResponse(data, units) {
    var unit = units === "F" ? "F" : "C";
    if (!isPlainObject(data)) {
      return { ok: false, error: "malformed" };
    }
    if (!isPlainObject(data.current) || !isPlainObject(data.hourly) || !isPlainObject(data.daily)) {
      return { ok: false, error: "malformed" };
    }
    var current = data.current;
    if (!isIsoHour(current.time)) return { ok: false, error: "malformed" };
    if (!validTemp(current.temperature_2m, unit)) {
      return { ok: false, error: "malformed" };
    }
    var precipNow = 0;
    if (current.precipitation !== undefined && current.precipitation !== null) {
      if (!isFiniteNumber(current.precipitation) || current.precipitation < 0 || current.precipitation > PRECIP_MAX) {
        return { ok: false, error: "malformed" };
      }
      precipNow = current.precipitation;
    }

    var hourly = data.hourly;
    if (!sameLength(hourly.time, hourly.precipitation_probability)) {
      return { ok: false, error: "malformed" };
    }
    if (hourly.time.length === 0 || hourly.time.length > HOURLY_CAP) {
      return { ok: false, error: "malformed" };
    }
    var times = [];
    var probs = [];
    for (var h = 0; h < hourly.time.length; h += 1) {
      if (!isIsoHour(hourly.time[h])) return { ok: false, error: "malformed" };
      var p = hourly.precipitation_probability[h];
      if (p === null) {
        times.push(hourly.time[h]);
        probs.push(null);
        continue;
      }
      if (!validProbability(p)) return { ok: false, error: "malformed" };
      times.push(hourly.time[h]);
      probs.push(p);
    }

    var start = findHourStart(times, current.time);
    var hours = [];
    for (var n = 0; n < NEXT_HOURS && start + n < times.length; n += 1) {
      hours.push({
        time: times[start + n],
        label: hourLabel(times[start + n]),
        probability: probs[start + n]
      });
    }
    if (hours.length === 0) return { ok: false, error: "malformed" };

    var daily = data.daily;
    if (
      !Array.isArray(daily.time) ||
      !Array.isArray(daily.temperature_2m_min) ||
      !Array.isArray(daily.temperature_2m_max)
    ) {
      return { ok: false, error: "malformed" };
    }
    if (
      daily.time.length === 0 ||
      daily.time.length > DAILY_CAP ||
      daily.time.length !== daily.temperature_2m_min.length ||
      daily.time.length !== daily.temperature_2m_max.length
    ) {
      return { ok: false, error: "malformed" };
    }
    var days = [];
    var dayCount = daily.time.length < DAILY_SHOW ? daily.time.length : DAILY_SHOW;
    for (var d = 0; d < dayCount; d += 1) {
      if (!isIsoDate(daily.time[d])) return { ok: false, error: "malformed" };
      if (!validTemp(daily.temperature_2m_min[d], unit) || !validTemp(daily.temperature_2m_max[d], unit)) {
        return { ok: false, error: "malformed" };
      }
      if (daily.temperature_2m_min[d] > daily.temperature_2m_max[d]) {
        return { ok: false, error: "malformed" };
      }
      days.push({
        date: daily.time[d],
        weekday: weekdayIndex(daily.time[d]),
        min: daily.temperature_2m_min[d],
        max: daily.temperature_2m_max[d]
      });
    }

    var verdict = rainVerdict(hours, precipNow);
    return {
      ok: true,
      units: unit,
      currentTime: current.time,
      conditions: conditions(current.weather_code, current.is_day),
      temperature: current.temperature_2m,
      precipitation: precipNow,
      hours: hours,
      days: days,
      verdict: verdict.verdict,
      maxProbability: verdict.maxProbability,
      rainingNow: verdict.rainingNow
    };
  }

  function rainVerdict(hours, precipitationNow) {
    var maxProbability = null;
    var valid = 0;
    if (Array.isArray(hours)) {
      var limit = hours.length < NEXT_HOURS ? hours.length : NEXT_HOURS;
      for (var i = 0; i < limit; i += 1) {
        var item = hours[i];
        var p = item && typeof item === "object" ? item.probability : item;
        if (p === null || p === undefined) continue;
        if (!validProbability(p)) continue;
        valid += 1;
        if (maxProbability === null || p > maxProbability) maxProbability = p;
      }
    }
    var rainingNow = isFiniteNumber(precipitationNow) && precipitationNow >= RAIN_NOW_MM;
    var verdict = "maybe";
    if (rainingNow || (maxProbability !== null && maxProbability >= RAIN_YES)) {
      verdict = "yes";
    } else if (maxProbability !== null && maxProbability < RAIN_MAYBE) {
      verdict = "no";
    } else if (maxProbability !== null && maxProbability >= RAIN_MAYBE) {
      verdict = "maybe";
    } else if (valid === 0) {
      verdict = "maybe";
    }
    return {
      verdict: verdict,
      maxProbability: maxProbability,
      rainingNow: rainingNow
    };
  }

  function celsiusToFahrenheit(c) {
    return (c * 9) / 5 + 32;
  }

  function fahrenheitToCelsius(f) {
    return ((f - 32) * 5) / 9;
  }

  function formatTemp(value, units) {
    if (!isFiniteNumber(value)) return "";
    var rounded = Math.round(value);
    return String(rounded) + (units === "F" ? "°F" : "°C");
  }

  function defaultSettings() {
    return {
      city: "",
      latitude: null,
      longitude: null,
      units: "C"
    };
  }

  function parseSettings(data) {
    if (!isPlainObject(data)) return null;
    var units = data.units === "F" ? "F" : data.units === "C" ? "C" : null;
    if (!units) return null;
    var city = "";
    if (data.city !== undefined && data.city !== null && data.city !== "") {
      if (typeof data.city !== "string" || data.city.length > CITY_LABEL_MAX) return null;
      city = data.city;
    }
    var latitude = null;
    var longitude = null;
    var hasLat = data.latitude !== undefined && data.latitude !== null;
    var hasLon = data.longitude !== undefined && data.longitude !== null;
    if (hasLat || hasLon) {
      if (!validLatitude(data.latitude) || !validLongitude(data.longitude)) return null;
      latitude = data.latitude;
      longitude = data.longitude;
    }
    if (city && (latitude === null || longitude === null)) return null;
    return {
      city: city,
      latitude: latitude,
      longitude: longitude,
      units: units
    };
  }

  function serializeSettings(settings) {
    var parsed = parseSettings(settings);
    if (!parsed) return null;
    var raw = JSON.stringify(parsed);
    if (raw.length > SETTINGS_MAX) return null;
    return raw;
  }

  function chartBars(hours) {
    var bars = [];
    if (!Array.isArray(hours)) return bars;
    var limit = hours.length < NEXT_HOURS ? hours.length : NEXT_HOURS;
    for (var i = 0; i < limit; i += 1) {
      var hour = hours[i] || {};
      var p = hour.probability;
      bars.push({
        label: typeof hour.label === "string" ? hour.label : "",
        probability: validProbability(p) ? p : 0,
        known: validProbability(p)
      });
    }
    return bars;
  }

  return {
    CITY_MAX: CITY_MAX,
    CITY_LABEL_MAX: CITY_LABEL_MAX,
    GEOCODE_KEEP: GEOCODE_KEEP,
    GEOCODE_SCAN: GEOCODE_SCAN,
    HOURLY_CAP: HOURLY_CAP,
    DAILY_CAP: DAILY_CAP,
    NEXT_HOURS: NEXT_HOURS,
    DAILY_SHOW: DAILY_SHOW,
    RESPONSE_MAX: RESPONSE_MAX,
    SETTINGS_MAX: SETTINGS_MAX,
    RAIN_YES: RAIN_YES,
    RAIN_MAYBE: RAIN_MAYBE,
    GEOCODE_HOST: GEOCODE_HOST,
    FORECAST_HOST: FORECAST_HOST,
    languageFromNavigator: languageFromNavigator,
    validateCityQuery: validateCityQuery,
    buildGeocodeUrl: buildGeocodeUrl,
    buildForecastUrl: buildForecastUrl,
    parseJsonText: parseJsonText,
    parseGeocodeResponse: parseGeocodeResponse,
    parseForecastResponse: parseForecastResponse,
    rainVerdict: rainVerdict,
    formatPlace: formatPlace,
    formatTemp: formatTemp,
    celsiusToFahrenheit: celsiusToFahrenheit,
    fahrenheitToCelsius: fahrenheitToCelsius,
    defaultSettings: defaultSettings,
    parseSettings: parseSettings,
    serializeSettings: serializeSettings,
    chartBars: chartBars,
    hourLabel: hourLabel,
    weekdayIndex: weekdayIndex,
    isIsoHour: isIsoHour,
    isIsoDate: isIsoDate
  };
});
