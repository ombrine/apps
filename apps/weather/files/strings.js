/* Written by Grok (AI coding agent) for Ombrine. Apache-2.0. */
(function (root) {
  "use strict";

  var STRINGS = {
    title: "Weather",
    cityLabel: "City",
    cityPlaceholder: "Type a city name",
    lookUp: "Look up",
    refresh: "Refresh",
    unitsLabel: "Temperature units",
    unitC: "°C",
    unitF: "°F",
    pickCity: "Pick a match",
    rainYes: "Wet weather likely",
    rainNo: "Mostly dry",
    rainMaybe: "Possible showers",
    nowTemp: "Now",
    nextHours: "Precipitation · next 12 hours",
    highestChance: "Highest chance",
    rainingNow: "Precipitation reported",
    nextDays: "Seven-day forecast",
    high: "High",
    low: "Low",
    dataCredit: "Weather by Open-Meteo · Cities by GeoNames",
    emptyHint: "Search for a city to see the forecast. Only the selected city and units are saved.",
    lookingUp: "Looking up the city…",
    loadingForecast: "Reading the forecast…",
    noMatches: "No city matched that name.",
    droppedMatches: "Some matches were skipped.",
    errEmptyCity: "Type a city name first.",
    errCityLong: "That city name is too long.",
    errOffline: "You appear to be offline.",
    errTimeout: "The request timed out.",
    errHttp: "The weather service returned an error.",
    errMalformed: "The weather service sent data this app could not use.",
    errNetwork: "The weather service could not be reached.",
    errStorage: "Settings could not be saved. The last change was undone.",
    errTooLarge: "The weather service sent more data than this app will read.",
    chartLabel: "Hourly chance of precipitation for the next 12 hours",
    dayNames: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
  };

  if (typeof module === "object" && module.exports) {
    module.exports = STRINGS;
  } else {
    root.STRINGS = STRINGS;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
