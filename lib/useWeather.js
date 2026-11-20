"use client";

import { useEffect, useState } from "react";

// Meteo della città del profilo, preso direttamente dal browser da
// Open-Meteo (gratuito, senza chiave, senza registrazione). Non passa
// mai dal nostro server né da Supabase: zero banda consumata dalla nostra
// parte. Una lettura ogni mezz'ora al massimo, il resto viene dalla
// cache in localStorage — anche riaprendo l'app dieci volte.
const CACHE_KEY = "jarvis:weather";
const TTL_MS = 30 * 60 * 1000;
// La cache porta anche rainHour: una versione in più della chiave evita di
// mostrare per mezz'ora un dato vecchio salvato prima di questa aggiunta.
const CACHE_VERSION = 2;

// Codici WMO → emoji + descrizione breve (i codici sono quelli che
// Open-Meteo restituisce in weather_code).
function describe(code, isDay) {
  if (code === 0) return { icon: isDay ? "☀️" : "🌙", label: "sereno" };
  if (code <= 2) return { icon: isDay ? "🌤️" : "☁️", label: "poco nuvoloso" };
  if (code === 3) return { icon: "☁️", label: "coperto" };
  if (code <= 48) return { icon: "🌫️", label: "nebbia" };
  if (code <= 57) return { icon: "🌦️", label: "pioviggine" };
  if (code <= 67) return { icon: "🌧️", label: "pioggia" };
  if (code <= 77) return { icon: "🌨️", label: "neve" };
  if (code <= 82) return { icon: "🌧️", label: "rovesci" };
  if (code <= 86) return { icon: "🌨️", label: "neve" };
  return { icon: "⛈️", label: "temporale" };
}

function readCache(city) {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw);
    if (c.city !== city || c.v !== CACHE_VERSION || Date.now() - c.at > TTL_MS) return null;
    return c.data;
  } catch {
    return null;
  }
}

function writeCache(city, data) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ city, v: CACHE_VERSION, at: Date.now(), data }));
  } catch {}
}

async function fetchWeather(city, signal) {
  const geo = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=it&format=json`,
    { signal }
  ).then((r) => r.json());
  const place = geo?.results?.[0];
  if (!place) return null;
  const params = new URLSearchParams({
    latitude: place.latitude,
    longitude: place.longitude,
    current: "temperature_2m,weather_code,is_day",
    // hourly: serve solo a dire "pioggia verso le 18" invece di un generico
    // 60% sulla giornata — è la stessa unica richiesta, non una in più.
    hourly: "precipitation_probability",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    forecast_days: "1",
    timezone: "auto",
  });
  const w = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal }).then((r) => r.json());
  if (!w?.current) return null;
  const { icon, label } = describe(w.current.weather_code, w.current.is_day === 1);
  // La prima ora da adesso in avanti con almeno il 50% di pioggia: è
  // quella che serve sapere ("esci prima delle 18").
  let rainHour = null;
  const times = w.hourly?.time || [];
  const probs = w.hourly?.precipitation_probability || [];
  const nowHour = new Date().getHours();
  for (let i = 0; i < times.length; i++) {
    const h = Number(times[i].slice(11, 13));
    if (h < nowHour) continue;
    if ((probs[i] ?? 0) >= 50) { rainHour = times[i].slice(11, 16); break; }
  }
  return {
    temp: Math.round(w.current.temperature_2m),
    max: Math.round(w.daily?.temperature_2m_max?.[0]),
    min: Math.round(w.daily?.temperature_2m_min?.[0]),
    rain: w.daily?.precipitation_probability_max?.[0] ?? null,
    icon,
    label,
    rainHour,
  };
}

// Stessa fonte di sopra (Open-Meteo, gratis, dal browser), ma la
// probabilità di pioggia massima per ognuno dei prossimi giorni — non solo
// oggi. Serve solo per "Meteo Preventivo" (item 3): un evento marcato
// all'aperto controlla il suo giorno qui dentro, niente chiamata in più
// per evento, tutti condividono questa unica lettura. Cache separata da
// quella sopra: chiavi diverse, stesso principio (30 minuti, per città).
const FORECAST_CACHE_KEY = "jarvis:weather-daily";
const FORECAST_TTL_MS = 30 * 60 * 1000;
const FORECAST_DAYS = 10;

function readForecastCache(city) {
  try {
    const raw = localStorage.getItem(FORECAST_CACHE_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw);
    if (c.city !== city || Date.now() - c.at > FORECAST_TTL_MS) return null;
    return c.data;
  } catch {
    return null;
  }
}

function writeForecastCache(city, data) {
  try {
    localStorage.setItem(FORECAST_CACHE_KEY, JSON.stringify({ city, at: Date.now(), data }));
  } catch {}
}

async function fetchDailyForecast(city, signal) {
  const geo = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=it&format=json`,
    { signal }
  ).then((r) => r.json());
  const place = geo?.results?.[0];
  if (!place) return null;
  const params = new URLSearchParams({
    latitude: place.latitude,
    longitude: place.longitude,
    daily: "precipitation_probability_max",
    forecast_days: String(FORECAST_DAYS),
    timezone: "auto",
  });
  const w = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal }).then((r) => r.json());
  if (!w?.daily?.time) return null;
  const byDate = {};
  w.daily.time.forEach((date, i) => {
    byDate[date] = w.daily.precipitation_probability_max?.[i] ?? null;
  });
  return byDate;
}

// Restituisce { "2027-01-05": 80, ... } — probabilità massima di pioggia
// per data (AAAA-MM-GG), null finché non è arrivata. Chi la usa controlla
// solo dateKey in dateKey >= 50 circa, senza doversi preoccupare della
// chiamata di rete sotto.
export function useDailyRainForecast(city) {
  const [forecast, setForecast] = useState(null);

  useEffect(() => {
    if (!city) return;
    const cached = readForecastCache(city);
    if (cached) {
      setForecast(cached);
      return;
    }
    const controller = new AbortController();
    fetchDailyForecast(city, controller.signal)
      .then((data) => {
        if (!data) return;
        writeForecastCache(city, data);
        setForecast(data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [city]);

  return forecast;
}

export function useWeather(city) {
  const [weather, setWeather] = useState(null);

  useEffect(() => {
    if (!city) return;
    const cached = readCache(city);
    if (cached) {
      setWeather(cached);
      return;
    }
    const controller = new AbortController();
    fetchWeather(city, controller.signal)
      .then((data) => {
        if (!data) return;
        writeCache(city, data);
        setWeather(data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [city]);

  return weather;
}
