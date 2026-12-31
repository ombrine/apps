/* Written by Grok (AI coding agent) for Ombrine. Apache-2.0. */
(function () {
  "use strict";

  var STORAGE_KEY = "weather.settings";
  var TIMEOUT_MS = 10000;
  var logic = window.RainLogic;
  var strings = window.STRINGS;

  var els = {
    title: document.getElementById("app-title"),
    cityLabel: document.getElementById("city-label"),
    cityInput: document.getElementById("city-input"),
    lookUp: document.getElementById("look-up"),
    refresh: document.getElementById("refresh"),
    unitsLabel: document.getElementById("units-label"),
    unitC: document.getElementById("unit-c"),
    unitF: document.getElementById("unit-f"),
    status: document.getElementById("status"),
    error: document.getElementById("error"),
    matches: document.getElementById("matches"),
    pickLabel: document.getElementById("pick-label"),
    matchList: document.getElementById("match-list"),
    forecast: document.getElementById("forecast"),
    placeName: document.getElementById("place-name"),
    verdict: document.getElementById("verdict"),
    nowLine: document.getElementById("now-line"),
    rainNow: document.getElementById("rain-now"),
    chartCaption: document.getElementById("chart-caption"),
    chart: document.getElementById("chart"),
    chanceLine: document.getElementById("chance-line"),
    daysCaption: document.getElementById("days-caption"),
    dayList: document.getElementById("day-list"),
    credit: document.getElementById("credit")
  };

  var memorySettings = logic.defaultSettings();
  var requestSeq = 0;
  var activeController = null;
  var lastHours = [];

  function applyStaticStrings() {
    document.title = strings.title;
    els.title.textContent = strings.title;
    els.cityLabel.textContent = strings.cityLabel;
    els.cityInput.setAttribute("placeholder", strings.cityPlaceholder);
    els.lookUp.textContent = strings.lookUp;
    els.refresh.textContent = strings.refresh;
    els.unitsLabel.textContent = strings.unitsLabel;
    els.unitC.textContent = strings.unitC;
    els.unitF.textContent = strings.unitF;
    els.pickLabel.textContent = strings.pickCity;
    els.chartCaption.textContent = strings.nextHours;
    els.daysCaption.textContent = strings.nextDays;
    els.credit.textContent = strings.dataCredit;
    els.chart.setAttribute("aria-label", strings.chartLabel);
    els.rainNow.textContent = strings.rainingNow;
  }

  function setStatus(text) {
    els.status.textContent = text || "";
  }

  function setError(text) {
    if (!text) {
      els.error.hidden = true;
      els.error.textContent = "";
      return;
    }
    els.error.hidden = false;
    els.error.textContent = text;
  }

  function setUnitsUi(units) {
    var isF = units === "F";
    els.unitC.setAttribute("aria-pressed", isF ? "false" : "true");
    els.unitF.setAttribute("aria-pressed", isF ? "true" : "false");
  }

  function readStoredSettings() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return logic.defaultSettings();
      if (raw.length > 16000) return logic.defaultSettings();
      var parsedJson = logic.parseJsonText(raw, logic.SETTINGS_MAX);
      if (!parsedJson.ok) return logic.defaultSettings();
      var parsed = logic.parseSettings(parsedJson.value);
      return parsed || logic.defaultSettings();
    } catch (err) {
      return logic.defaultSettings();
    }
  }

  function persistSettings(next) {
    var previous = memorySettings;
    var raw = logic.serializeSettings(next);
    if (!raw) {
      setError(strings.errStorage);
      return false;
    }
    memorySettings = logic.parseSettings(next);
    try {
      localStorage.setItem(STORAGE_KEY, raw);
      var check = localStorage.getItem(STORAGE_KEY);
      if (check !== raw) {
        throw new Error("verify");
      }
    } catch (err) {
      memorySettings = previous;
      try {
        var rollback = logic.serializeSettings(previous);
        if (rollback) localStorage.setItem(STORAGE_KEY, rollback);
      } catch (rollbackErr) {
        /* keep memory rolled back even if restore write fails */
      }
      setUnitsUi(memorySettings.units);
      setError(strings.errStorage);
      return false;
    }
    return true;
  }

  function abortActive() {
    if (activeController) {
      activeController.abort();
      activeController = null;
    }
  }

  function errorFromFetch(err) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return strings.errOffline;
    }
    if (err && err.name === "AbortError") return strings.errTimeout;
    if (err && err.kind === "http") return strings.errHttp;
    if (err && err.kind === "tooLarge") return strings.errTooLarge;
    if (err && err.kind === "malformed") return strings.errMalformed;
    return strings.errNetwork;
  }

  function fetchJson(url, seq) {
    abortActive();
    var controller = new AbortController();
    activeController = controller;
    var timer = setTimeout(function () {
      controller.abort();
    }, TIMEOUT_MS);

    return fetch(url, {
      method: "GET",
      signal: controller.signal,
      credentials: "omit",
      cache: "no-store",
      redirect: "error"
    })
      .then(function (response) {
        if (seq !== requestSeq) {
          var stale = new Error("stale");
          stale.kind = "stale";
          throw stale;
        }
        if (!response.ok) {
          var httpErr = new Error("http");
          httpErr.kind = "http";
          throw httpErr;
        }
        return response.text();
      })
      .then(function (text) {
        if (seq !== requestSeq) {
          var stale = new Error("stale");
          stale.kind = "stale";
          throw stale;
        }
        var parsed = logic.parseJsonText(text, logic.RESPONSE_MAX);
        if (!parsed.ok) {
          var bad = new Error(parsed.error);
          bad.kind = parsed.error === "tooLarge" ? "tooLarge" : "malformed";
          throw bad;
        }
        return parsed.value;
      })
      .finally(function () {
        clearTimeout(timer);
        if (activeController === controller) activeController = null;
      });
  }

  function hideMatches() {
    els.matches.hidden = true;
    while (els.matchList.firstChild) {
      els.matchList.removeChild(els.matchList.firstChild);
    }
  }

  function showMatches(places, dropped) {
    hideMatches();
    els.matches.hidden = false;
    for (var i = 0; i < places.length; i += 1) {
      (function (place) {
        var button = document.createElement("button");
        button.type = "button";
        button.textContent = logic.formatPlace(place);
        button.addEventListener("click", function () {
          choosePlace(place);
        });
        els.matchList.appendChild(button);
      })(places[i]);
    }
    if (dropped > 0) {
      setStatus(strings.droppedMatches);
    }
  }

  function cssColor(name, fallback) {
    var value = getComputedStyle(document.documentElement).getPropertyValue(name);
    value = value ? value.trim() : "";
    return value || fallback;
  }

  function drawChart(hours) {
    lastHours = hours || [];
    var canvas = els.chart;
    var bars = logic.chartBars(lastHours);
    var cssWidth = canvas.clientWidth || 320;
    var cssHeight = canvas.clientHeight || 148;
    var ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(cssWidth * ratio));
    canvas.height = Math.max(1, Math.round(cssHeight * ratio));
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    var ink = cssColor("--muted", "#5b645c");
    var bar = cssColor("--bar", "#3a6d86");
    var dim = cssColor("--bar-dim", "#b7c4c0");
    var line = cssColor("--line", "#cfc4ae");
    var padX = 4;
    var padTop = 4;
    var labelH = cssHeight > 48 ? 14 : 0;
    var plotH = cssHeight - padTop - labelH - 2;
    var n = bars.length || 1;
    var gap = 3;
    var barW = Math.max(2, (cssWidth - padX * 2 - gap * (n - 1)) / n);

    ctx.strokeStyle = line;
    ctx.beginPath();
    ctx.moveTo(padX, padTop + plotH);
    ctx.lineTo(cssWidth - padX, padTop + plotH);
    ctx.stroke();

    ctx.font = "10px system-ui, sans-serif";
    ctx.fillStyle = ink;
    ctx.textAlign = "center";

    for (var i = 0; i < bars.length; i += 1) {
      var x = padX + i * (barW + gap);
      var h = bars[i].known ? (bars[i].probability / 100) * plotH : 0;
      ctx.fillStyle = bars[i].known ? bar : dim;
      ctx.fillRect(x, padTop + plotH - h, barW, h);
      if (labelH && (i % 3 === 0 || i === bars.length - 1)) {
        ctx.fillStyle = ink;
        ctx.fillText(bars[i].label, x + barW / 2, cssHeight - 2);
      }
    }
  }

  function renderDays(days, units) {
    while (els.dayList.firstChild) {
      els.dayList.removeChild(els.dayList.firstChild);
    }
    for (var i = 0; i < days.length; i += 1) {
      var day = days[i];
      var item = document.createElement("li");
      var name = document.createElement("span");
      name.className = "day-name";
      var weekday = day.weekday >= 0 && day.weekday < strings.dayNames.length
        ? strings.dayNames[day.weekday]
        : day.date;
      name.textContent = weekday;
      var range = document.createElement("span");
      range.className = "day-range";
      range.textContent = logic.formatTemp(day.min, units) + " / " + logic.formatTemp(day.max, units);
      item.appendChild(name);
      item.appendChild(range);
      els.dayList.appendChild(item);
    }
  }

  function renderForecast(view, placeLabel) {
    els.forecast.hidden = false;
    els.refresh.hidden = false;
    els.placeName.textContent = placeLabel;
    els.verdict.textContent = view.conditions;
    els.verdict.className = "verdict";
    els.nowLine.textContent = logic.formatTemp(view.temperature, view.units);
    els.rainNow.hidden = false;
    els.rainNow.textContent = "Local time · " + logic.hourLabel(view.currentTime);
    if (view.maxProbability === null) {
      els.chanceLine.textContent = "";
    } else {
      var peak = view.hours.find(function (hour) { return hour.probability === view.maxProbability; });
      els.chanceLine.textContent = view.maxProbability === 0 ? "0% throughout" :
        "Peak chance " + Math.round(view.maxProbability) + "% at " + peak.label;
    }
    var summary = strings.chartLabel;
    if (view.maxProbability !== null) {
      summary += ". " + strings.highestChance + " " + Math.round(view.maxProbability) + "%";
    }
    els.chart.setAttribute("aria-label", summary);
    renderDays(view.days, view.units);
    drawChart(view.hours);
  }

  function loadForecast(place, units) {
    els.forecast.hidden = true;
    var seq = requestSeq + 1;
    requestSeq = seq;
    setError("");
    setStatus(strings.loadingForecast);
    hideMatches();
    var url = logic.buildForecastUrl(place.latitude, place.longitude, units);
    return fetchJson(url, seq)
      .then(function (data) {
        if (seq !== requestSeq) return;
        var view = logic.parseForecastResponse(data, units);
        if (!view.ok) {
          setStatus("");
          setError(strings.errMalformed);
          return;
        }
        setStatus("");
        renderForecast(view, place.label || place.name);
      })
      .catch(function (err) {
        if (seq !== requestSeq || (err && err.kind === "stale")) return;
        setStatus("");
        setError(errorFromFetch(err));
      });
  }

  function choosePlace(place) {
    var next = {
      city: logic.formatPlace(place),
      latitude: place.latitude,
      longitude: place.longitude,
      units: memorySettings.units
    };
    if (!persistSettings(next)) return;
    els.cityInput.value = next.city;
    loadForecast(
      {
        name: place.name,
        label: next.city,
        latitude: place.latitude,
        longitude: place.longitude
      },
      next.units
    );
  }

  function lookUpCity() {
    if (
      memorySettings.city &&
      memorySettings.latitude !== null &&
      memorySettings.longitude !== null &&
      els.cityInput.value === memorySettings.city
    ) {
      refreshForecast();
      return;
    }
    var checked = logic.validateCityQuery(els.cityInput.value);
    if (!checked.ok) {
      setError(checked.error === "long" ? strings.errCityLong : strings.errEmptyCity);
      return;
    }
    var seq = requestSeq + 1;
    requestSeq = seq;
    setError("");
    setStatus(strings.lookingUp);
    hideMatches();
    els.forecast.hidden = true;
    var language = typeof navigator !== "undefined" ? navigator.language : "en";
    var url = logic.buildGeocodeUrl(checked.name, language);
    fetchJson(url, seq)
      .then(function (data) {
        if (seq !== requestSeq) return;
        var parsed = logic.parseGeocodeResponse(data);
        if (!parsed.ok) {
          setStatus("");
          setError(strings.errMalformed);
          return;
        }
        if (parsed.places.length === 0) {
          setStatus(strings.noMatches);
          if (parsed.dropped > 0) setError(strings.droppedMatches);
          return;
        }
        setStatus("");
        showMatches(parsed.places, parsed.dropped);
      })
      .catch(function (err) {
        if (seq !== requestSeq || (err && err.kind === "stale")) return;
        setStatus("");
        setError(errorFromFetch(err));
      });
  }

  function refreshForecast() {
    if (memorySettings.latitude === null || memorySettings.longitude === null) return;
    loadForecast(
      {
        name: memorySettings.city,
        label: memorySettings.city,
        latitude: memorySettings.latitude,
        longitude: memorySettings.longitude
      },
      memorySettings.units
    );
  }

  function changeUnits(units) {
    if (units !== "C" && units !== "F") return;
    if (memorySettings.units === units) return;
    var next = {
      city: memorySettings.city,
      latitude: memorySettings.latitude,
      longitude: memorySettings.longitude,
      units: units
    };
    if (!persistSettings(next)) return;
    setUnitsUi(units);
    setError("");
    if (memorySettings.latitude !== null && memorySettings.longitude !== null) {
      refreshForecast();
    }
  }

  function onReady() {
    applyStaticStrings();
    memorySettings = readStoredSettings();
    setUnitsUi(memorySettings.units);
    if (memorySettings.city) {
      els.cityInput.value = memorySettings.city;
    }
    if (!memorySettings.city) {
      setStatus(strings.emptyHint);
    }

    els.lookUp.addEventListener("click", lookUpCity);
    els.refresh.addEventListener("click", refreshForecast);
    els.unitC.addEventListener("click", function () {
      changeUnits("C");
    });
    els.unitF.addEventListener("click", function () {
      changeUnits("F");
    });
    els.cityInput.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        lookUpCity();
      }
    });
    window.addEventListener("resize", function () {
      if (!els.forecast.hidden) drawChart(lastHours);
    });

    if (memorySettings.latitude !== null && memorySettings.longitude !== null) {
      refreshForecast();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", onReady);
  } else {
    onReady();
  }
})();
