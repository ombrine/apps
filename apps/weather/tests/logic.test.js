/* Written by Grok (AI coding agent) for Ombrine. Apache-2.0. */
"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const logic = require("../files/logic.js");

/* Hand-written sample: geocoding search for "Berlin". */
const SAMPLE_GEOCODE_BERLIN = {
  results: [
    {
      id: 2950159,
      name: "Berlin",
      latitude: 52.52437,
      longitude: 13.41053,
      elevation: 74,
      feature_code: "PPLC",
      country_code: "DE",
      admin1: "Land Berlin",
      timezone: "Europe/Berlin",
      population: 3426354,
      country: "Germany"
    },
    {
      id: 5083330,
      name: "Berlin",
      latitude: 44.46867,
      longitude: -71.18508,
      elevation: 311,
      feature_code: "PPL",
      country_code: "US",
      admin1: "New Hampshire",
      timezone: "America/New_York",
      population: 9367,
      country: "United States"
    }
  ],
  generationtime_ms: 0.42
};

/* Hand-written sample: no city matched. */
const SAMPLE_GEOCODE_EMPTY = {
  generationtime_ms: 0.31
};

/* Hand-written sample: dry stretch in Berlin, current hour 09:00. */
const SAMPLE_FORECAST_DRY = {
  latitude: 52.52,
  longitude: 13.419998,
  generationtime_ms: 0.18,
  utc_offset_seconds: 3600,
  timezone: "Europe/Berlin",
  timezone_abbreviation: "CET",
  elevation: 38,
  current_units: {
    time: "iso8601",
    interval: "seconds",
    temperature_2m: "°C",
    precipitation: "mm"
  },
  current: {
    time: "2026-12-30T09:00",
    interval: 900,
    temperature_2m: 3.4,
    precipitation: 0
  },
  hourly_units: {
    time: "iso8601",
    precipitation_probability: "%"
  },
  hourly: {
    time: [
      "2026-12-30T00:00",
      "2026-12-30T01:00",
      "2026-12-30T02:00",
      "2026-12-30T03:00",
      "2026-12-30T04:00",
      "2026-12-30T05:00",
      "2026-12-30T06:00",
      "2026-12-30T07:00",
      "2026-12-30T08:00",
      "2026-12-30T09:00",
      "2026-12-30T10:00",
      "2026-12-30T11:00",
      "2026-12-30T12:00",
      "2026-12-30T13:00",
      "2026-12-30T14:00",
      "2026-12-30T15:00",
      "2026-12-30T16:00",
      "2026-12-30T17:00",
      "2026-12-30T18:00",
      "2026-12-30T19:00",
      "2026-12-30T20:00",
      "2026-12-30T21:00",
      "2026-12-30T22:00",
      "2026-12-30T23:00"
    ],
    precipitation_probability: [
      8, 6, 5, 5, 4, 6, 7, 9, 10, 12, 11, 10, 9, 8, 7, 8, 10, 12, 14, 11, 9, 8, 7, 6
    ]
  },
  daily_units: {
    time: "iso8601",
    temperature_2m_min: "°C",
    temperature_2m_max: "°C"
  },
  daily: {
    time: ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"],
    temperature_2m_min: [0.4, -0.6, 1.1, 0.2, -1.4],
    temperature_2m_max: [4.8, 5.2, 6.0, 3.9, 2.7]
  }
};

/* Hand-written sample: mixed chance, peak 45% in the next 12 hours. */
const SAMPLE_FORECAST_MAYBE = {
  latitude: 48.8566,
  longitude: 2.3522,
  current: {
    time: "2026-12-30T09:15",
    temperature_2m: 7.1,
    precipitation: 0
  },
  hourly: {
    time: [
      "2026-12-30T08:00",
      "2026-12-30T09:00",
      "2026-12-30T10:00",
      "2026-12-30T11:00",
      "2026-12-30T12:00",
      "2026-12-30T13:00",
      "2026-12-30T14:00",
      "2026-12-30T15:00",
      "2026-12-30T16:00",
      "2026-12-30T17:00",
      "2026-12-30T18:00",
      "2026-12-30T19:00",
      "2026-12-30T20:00"
    ],
    precipitation_probability: [20, 22, 28, 35, 40, 45, 38, 30, 24, 18, 16, 14, 12]
  },
  daily: {
    time: ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"],
    temperature_2m_min: [4.0, 3.5, 5.0, 4.2, 3.8],
    temperature_2m_max: [8.4, 9.1, 10.0, 8.8, 7.6]
  }
};

/* Hand-written sample: rain likely, peak 82%, and rain falling now. */
const SAMPLE_FORECAST_YES = {
  latitude: 51.5074,
  longitude: -0.1278,
  current: {
    time: "2026-12-30T09:00",
    temperature_2m: 6.6,
    precipitation: 1.4
  },
  hourly: {
    time: [
      "2026-12-30T09:00",
      "2026-12-30T10:00",
      "2026-12-30T11:00",
      "2026-12-30T12:00",
      "2026-12-30T13:00",
      "2026-12-30T14:00",
      "2026-12-30T15:00",
      "2026-12-30T16:00",
      "2026-12-30T17:00",
      "2026-12-30T18:00",
      "2026-12-30T19:00",
      "2026-12-30T20:00"
    ],
    precipitation_probability: [70, 82, 76, 64, 55, 48, 40, 36, 30, 22, 18, 15]
  },
  daily: {
    time: ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"],
    temperature_2m_min: [5.1, 4.4, 3.9, 4.8, 5.0],
    temperature_2m_max: [8.2, 7.7, 7.1, 8.0, 8.6]
  }
};

/* Hand-written sample: same city in Fahrenheit. */
const SAMPLE_FORECAST_FAHRENHEIT = {
  current: {
    time: "2026-12-30T09:00",
    temperature_2m: 38.1,
    precipitation: 0
  },
  hourly: {
    time: [
      "2026-12-30T09:00",
      "2026-12-30T10:00",
      "2026-12-30T11:00",
      "2026-12-30T12:00",
      "2026-12-30T13:00",
      "2026-12-30T14:00",
      "2026-12-30T15:00",
      "2026-12-30T16:00",
      "2026-12-30T17:00",
      "2026-12-30T18:00",
      "2026-12-30T19:00",
      "2026-12-30T20:00"
    ],
    precipitation_probability: [10, 12, 11, 9, 8, 8, 7, 9, 10, 11, 12, 10]
  },
  daily: {
    time: ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"],
    temperature_2m_min: [32.7, 30.9, 34.0, 32.4, 29.5],
    temperature_2m_max: [40.6, 41.4, 42.8, 39.0, 36.9]
  }
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function pad2(n) {
  return n < 10 ? "0" + n : String(n);
}

function hourStamp(dayOffset, hour) {
  const base = Date.UTC(2026, 11, 30 + dayOffset, hour, 0, 0);
  const d = new Date(base);
  return (
    d.getUTCFullYear() +
    "-" +
    pad2(d.getUTCMonth() + 1) +
    "-" +
    pad2(d.getUTCDate()) +
    "T" +
    pad2(d.getUTCHours()) +
    ":00"
  );
}

describe("city query", function () {
  it("accepts a trimmed city name", function () {
    const result = logic.validateCityQuery("  Berlin  ");
    assert.equal(result.ok, true);
    assert.equal(result.name, "Berlin");
  });

  it("rejects an empty name", function () {
    assert.equal(logic.validateCityQuery("   ").ok, false);
    assert.equal(logic.validateCityQuery("").error, "empty");
  });

  it("rejects a name longer than the cap before any further work", function () {
    const tooLong = "A".repeat(logic.CITY_MAX + 1);
    const result = logic.validateCityQuery(tooLong);
    assert.equal(result.ok, false);
    assert.equal(result.error, "long");
  });

  it("accepts a name at the maximum length", function () {
    const name = "B".repeat(logic.CITY_MAX);
    const result = logic.validateCityQuery(name);
    assert.equal(result.ok, true);
    assert.equal(result.name.length, logic.CITY_MAX);
  });
});

describe("language and URLs", function () {
  it("takes the primary language subtag", function () {
    assert.equal(logic.languageFromNavigator("en-US"), "en");
    assert.equal(logic.languageFromNavigator("FR"), "fr");
    assert.equal(logic.languageFromNavigator("de_DE"), "de");
  });

  it("falls back to English for odd or long tags", function () {
    assert.equal(logic.languageFromNavigator(""), "en");
    assert.equal(logic.languageFromNavigator("x"), "en");
    assert.equal(logic.languageFromNavigator("en-US-" + "a".repeat(40)), "en");
    assert.equal(logic.languageFromNavigator("12"), "en");
  });

  it("builds geocode and forecast URLs on the two listed servers", function () {
    const geo = logic.buildGeocodeUrl("São Paulo", "pt-BR");
    assert.equal(geo.indexOf(logic.GEOCODE_HOST + "/v1/search?"), 0);
    assert.match(geo, /count=5/);
    assert.match(geo, /language=pt/);
    assert.equal(geo.indexOf("São"), -1);

    const forecast = logic.buildForecastUrl(52.52, 13.41, "F");
    assert.equal(forecast.indexOf(logic.FORECAST_HOST + "/v1/forecast?"), 0);
    assert.match(forecast, /temperature_unit=fahrenheit/);
    assert.match(forecast, /hourly=precipitation_probability/);
    assert.match(forecast, /forecast_days=7/);
  });
});

describe("geocode parser", function () {
  it("reads the handwritten Berlin sample", function () {
    const parsed = logic.parseGeocodeResponse(SAMPLE_GEOCODE_BERLIN);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.places.length, 2);
    assert.equal(parsed.dropped, 0);
    assert.equal(parsed.places[0].name, "Berlin");
    assert.equal(parsed.places[0].country, "Germany");
    assert.equal(logic.formatPlace(parsed.places[1]), "Berlin, New Hampshire, United States");
  });

  it("treats a missing results list as no matches", function () {
    const parsed = logic.parseGeocodeResponse(SAMPLE_GEOCODE_EMPTY);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.places.length, 0);
  });

  it("drops invalid matches and reports them", function () {
    const data = clone(SAMPLE_GEOCODE_BERLIN);
    data.results.push({ name: "Broken", latitude: 200, longitude: 0 });
    data.results.push({ name: "No coords" });
    const parsed = logic.parseGeocodeResponse(data);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.places.length, 2);
    assert.equal(parsed.dropped, 2);
  });

  it("keeps at most five matches and reports extras", function () {
    const results = [];
    for (let i = 0; i < 8; i += 1) {
      results.push({
        name: "Town " + i,
        latitude: 10 + i,
        longitude: 20 + i,
        country: "Land"
      });
    }
    const parsed = logic.parseGeocodeResponse({ results: results });
    assert.equal(parsed.places.length, 5);
    assert.equal(parsed.dropped, 3);
  });

  it("rejects a non-object payload", function () {
    assert.equal(logic.parseGeocodeResponse(null).ok, false);
    assert.equal(logic.parseGeocodeResponse([]).ok, false);
    assert.equal(logic.parseGeocodeResponse({ results: "nope" }).ok, false);
  });

  it("does not treat user keys as a map", function () {
    const sneaky = JSON.parse(
      '{"results":[{"name":"Safe","latitude":1,"longitude":2,"__proto__":{"polluted":true},"constructor":{"name":"Nope"}}]}'
    );
    const parsed = logic.parseGeocodeResponse(sneaky);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.places[0].name, "Safe");
    assert.equal(Object.prototype.polluted, undefined);
  });
});

describe("forecast parser", function () {
  it("reads the dry handwritten sample and answers no", function () {
    const view = logic.parseForecastResponse(SAMPLE_FORECAST_DRY, "C");
    assert.equal(view.ok, true);
    assert.equal(view.verdict, "no");
    assert.equal(view.temperature, 3.4);
    assert.equal(view.hours.length, 12);
    assert.equal(view.hours[0].time, "2026-12-30T09:00");
    assert.equal(view.hours[0].probability, 12);
    assert.equal(view.days.length, 5);
    assert.equal(view.days[0].weekday, 3);
    assert.equal(view.maxProbability, 14);
    assert.equal(view.rainingNow, false);
  });

  it("starts the next hours at the current hour when minutes are past", function () {
    const view = logic.parseForecastResponse(SAMPLE_FORECAST_MAYBE, "C");
    assert.equal(view.ok, true);
    assert.equal(view.hours[0].time, "2026-12-30T09:00");
    assert.equal(view.verdict, "maybe");
    assert.equal(view.maxProbability, 45);
  });

  it("answers yes when rain is falling or the chance is high", function () {
    const view = logic.parseForecastResponse(SAMPLE_FORECAST_YES, "C");
    assert.equal(view.ok, true);
    assert.equal(view.verdict, "yes");
    assert.equal(view.rainingNow, true);
    assert.equal(view.maxProbability, 82);
  });

  it("accepts Fahrenheit temperatures in range", function () {
    const view = logic.parseForecastResponse(SAMPLE_FORECAST_FAHRENHEIT, "F");
    assert.equal(view.ok, true);
    assert.equal(view.units, "F");
    assert.equal(view.verdict, "no");
    assert.equal(logic.formatTemp(view.temperature, "F"), "38°F");
  });

  it("rejects out-of-range numbers and mismatched arrays", function () {
    const hot = clone(SAMPLE_FORECAST_DRY);
    hot.current.temperature_2m = 99;
    assert.equal(logic.parseForecastResponse(hot, "C").ok, false);

    const badProb = clone(SAMPLE_FORECAST_DRY);
    badProb.hourly.precipitation_probability[10] = 140;
    assert.equal(logic.parseForecastResponse(badProb, "C").ok, false);

    const mismatch = clone(SAMPLE_FORECAST_DRY);
    mismatch.hourly.precipitation_probability.pop();
    assert.equal(logic.parseForecastResponse(mismatch, "C").ok, false);

    const inverted = clone(SAMPLE_FORECAST_DRY);
    inverted.daily.temperature_2m_min[0] = 20;
    inverted.daily.temperature_2m_max[0] = 1;
    assert.equal(logic.parseForecastResponse(inverted, "C").ok, false);
  });

  it("rejects hourly or daily arrays past the cap", function () {
    const hourly = clone(SAMPLE_FORECAST_DRY);
    hourly.hourly.time = [];
    hourly.hourly.precipitation_probability = [];
    for (let i = 0; i < logic.HOURLY_CAP + 1; i += 1) {
      hourly.hourly.time.push(hourStamp(Math.floor(i / 24), i % 24));
      hourly.hourly.precipitation_probability.push(10);
    }
    assert.equal(logic.parseForecastResponse(hourly, "C").ok, false);

    const daily = clone(SAMPLE_FORECAST_DRY);
    daily.daily.time = [];
    daily.daily.temperature_2m_min = [];
    daily.daily.temperature_2m_max = [];
    for (let i = 0; i < logic.DAILY_CAP + 1; i += 1) {
      daily.daily.time.push("2026-12-" + pad2((i % 28) + 1));
      daily.daily.temperature_2m_min.push(1);
      daily.daily.temperature_2m_max.push(2);
    }
    assert.equal(logic.parseForecastResponse(daily, "C").ok, false);
  });

  it("rejects malformed JSON text and oversized bodies", function () {
    assert.equal(logic.parseJsonText("{", 100).ok, false);
    const big = "x".repeat(logic.RESPONSE_MAX + 1);
    const parsed = logic.parseJsonText(big, logic.RESPONSE_MAX);
    assert.equal(parsed.ok, false);
    assert.equal(parsed.error, "tooLarge");
  });
});

describe("rain verdict", function () {
  it("uses the stated thresholds", function () {
    assert.equal(logic.rainVerdict([{ probability: 29 }], 0).verdict, "no");
    assert.equal(logic.rainVerdict([{ probability: 30 }], 0).verdict, "maybe");
    assert.equal(logic.rainVerdict([{ probability: 59 }], 0).verdict, "maybe");
    assert.equal(logic.rainVerdict([{ probability: 60 }], 0).verdict, "yes");
    assert.equal(logic.rainVerdict([{ probability: 10 }], 0.2).verdict, "yes");
  });
});

describe("settings", function () {
  it("round-trips city, coordinates and units", function () {
    const raw = logic.serializeSettings({
      city: "Berlin, Land Berlin, Germany",
      latitude: 52.52437,
      longitude: 13.41053,
      units: "F"
    });
    assert.ok(raw);
    assert.ok(raw.length < 16000);
    const parsed = logic.parseSettings(JSON.parse(raw));
    assert.equal(parsed.city, "Berlin, Land Berlin, Germany");
    assert.equal(parsed.units, "F");
    assert.equal(parsed.latitude, 52.52437);
  });

  it("rejects settings with a city but no coordinates", function () {
    assert.equal(logic.parseSettings({ city: "Berlin", units: "C" }), null);
    assert.equal(logic.parseSettings({ units: "K" }), null);
    assert.equal(logic.parseSettings({ units: "C", latitude: 100, longitude: 0 }), null);
  });

  it("keeps a formatted place label within the settings cap", function () {
    const label = logic.formatPlace({
      name: "N".repeat(120),
      admin1: "A".repeat(120),
      country: "C".repeat(120)
    });
    assert.ok(label.length <= logic.CITY_LABEL_MAX);
    const raw = logic.serializeSettings({
      city: label,
      latitude: 1,
      longitude: 2,
      units: "C"
    });
    assert.ok(raw);
    assert.equal(logic.parseSettings(JSON.parse(raw)).city, label);
  });
});

describe("maximum input size", function () {
  it("parses a city name, geocode list and forecast at their caps within a time bound", function () {
    const city = "C".repeat(logic.CITY_MAX);
    const results = [];
    for (let i = 0; i < logic.GEOCODE_SCAN; i += 1) {
      results.push({
        name: "N".repeat(120),
        latitude: 12.5,
        longitude: 45.5,
        country: "C".repeat(120),
        admin1: "A".repeat(120)
      });
    }

    const hourlyTime = [];
    const hourlyProb = [];
    for (let i = 0; i < logic.HOURLY_CAP; i += 1) {
      hourlyTime.push(hourStamp(Math.floor(i / 24), i % 24));
      hourlyProb.push(i % 101);
    }
    const dailyTime = [];
    const dailyMin = [];
    const dailyMax = [];
    for (let i = 0; i < logic.DAILY_CAP; i += 1) {
      dailyTime.push("2027-01-" + pad2((i % 28) + 1));
      dailyMin.push(1);
      dailyMax.push(4);
    }
    const forecast = {
      current: {
        time: hourlyTime[0],
        temperature_2m: 5,
        precipitation: 0
      },
      hourly: {
        time: hourlyTime,
        precipitation_probability: hourlyProb
      },
      daily: {
        time: dailyTime,
        temperature_2m_min: dailyMin,
        temperature_2m_max: dailyMax
      }
    };
    const forecastText = JSON.stringify(forecast);
    assert.ok(forecastText.length < logic.RESPONSE_MAX);

    const started = Date.now();
    const cityResult = logic.validateCityQuery(city);
    const geo = logic.parseGeocodeResponse({ results: results });
    const json = logic.parseJsonText(forecastText, logic.RESPONSE_MAX);
    const view = logic.parseForecastResponse(json.value, "C");
    const elapsed = Date.now() - started;

    assert.equal(cityResult.ok, true);
    assert.equal(geo.ok, true);
    assert.equal(geo.places.length, 5);
    assert.equal(geo.dropped, logic.GEOCODE_SCAN - 5);
    assert.equal(json.ok, true);
    assert.equal(view.ok, true);
    assert.equal(view.hours.length, 12);
    assert.equal(view.days.length, 7);
    assert.ok(elapsed < 200, "parsers took " + elapsed + " ms");
  });
});

describe("chart bars", function () {
  it("caps the chart at 12 hours", function () {
    const view = logic.parseForecastResponse(SAMPLE_FORECAST_DRY, "C");
    const bars = logic.chartBars(view.hours);
    assert.equal(bars.length, 12);
    assert.equal(bars[0].label, "09:00");
    assert.equal(bars[0].known, true);
  });
});

describe("look", function () {
  const fs = require("node:fs");
  const path = require("node:path");
  const dir = path.join(__dirname, "..", "files");

  it("uses the system font stack and colours the three rain answers", function () {
    const css = fs.readFileSync(path.join(dir, "style.css"), "utf8");
    const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
    const app = fs.readFileSync(path.join(dir, "app.js"), "utf8");
    assert.match(css, /font-family:\s*system-ui,\s*sans-serif/);
    assert.equal(css.indexOf("Palatino"), -1);
    assert.equal(css.indexOf("Georgia"), -1);
    assert.match(css, /\.verdict\.yes/);
    assert.match(css, /\.verdict\.no/);
    assert.match(css, /\.verdict\.maybe/);
    assert.match(css, /#chart\s*\{[^}]*height:\s*148px/s);
    assert.match(html, /id="verdict"/);
    assert.match(app, /system-ui, sans-serif/);
  });

  it("keeps the hourly chart in the 320x200 tile rules", function () {
    const css = fs.readFileSync(path.join(dir, "style.css"), "utf8");
    assert.match(css, /max-width:\s*420px\)\s*and\s*\(max-height:\s*280px/);
    assert.match(css, /#chart\s*\{\s*height:\s*52px/);
    assert.match(css, /\.verdict\s*\{\s*font-size:\s*1\.15rem/);
  });
});
it("keeps current conditions separate from the afternoon peak", function () {
  const sample = JSON.parse(JSON.stringify(SAMPLE_FORECAST_DRY));
  sample.current.weather_code = 2;
  sample.current.temperature_2m = 6.1;
  sample.hourly.precipitation_probability.fill(65);
  const view = logic.parseForecastResponse(sample, "C");
  assert.equal(view.conditions, "Partly cloudy");
  assert.equal(view.maxProbability, 65);
  sample.current.weather_code = 0;
  sample.current.is_day = 1;
  assert.equal(logic.parseForecastResponse(sample, "C").conditions, "Sunny");
  sample.current.is_day = 0;
  assert.equal(logic.parseForecastResponse(sample, "C").conditions, "Clear");
});
