/* ===== Clima e previsão (Open-Meteo, grátis e sem chave) ===== */
const Weather = (() => {
  const WMO = { 0: 'céu limpo', 1: 'predominantemente limpo', 2: 'parcialmente nublado', 3: 'nublado', 45: 'neblina', 48: 'neblina com geada', 51: 'garoa fraca', 53: 'garoa', 55: 'garoa forte', 61: 'chuva fraca', 63: 'chuva', 65: 'chuva forte', 66: 'chuva congelante', 67: 'chuva congelante forte', 71: 'neve fraca', 73: 'neve', 75: 'neve forte', 80: 'pancadas de chuva', 81: 'pancadas de chuva fortes', 82: 'tempestade de chuva', 95: 'trovoadas', 96: 'trovoadas com granizo', 99: 'trovoadas fortes com granizo' };
  let cache = null;
  async function coords(D) {
    const p = D.profile;
    if (p.lat && p.lon && Date.now() - (p.geoAt || 0) < 864e5 * 7) return { lat: p.lat, lon: p.lon, city: p.city };
    // 1) GPS do aparelho
    const gps = await new Promise(res => {
      if (!navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition(x => res({ lat: x.coords.latitude, lon: x.coords.longitude }), () => res(null), { timeout: 6000, maximumAge: 36e5 });
    });
    if (gps) { Object.assign(p, gps, { geoAt: Date.now() }); Store.save(); return { ...gps, city: p.city }; }
    // 2) cidade digitada no perfil
    if (p.city) {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=pt&name=${encodeURIComponent(p.city)}`).then(r => r.json()).catch(() => null);
      const g = r?.results?.[0]; if (g) { Object.assign(p, { lat: g.latitude, lon: g.longitude, geoAt: Date.now() }); Store.save(); return { lat: g.latitude, lon: g.longitude, city: p.city }; }
    }
    return null;
  }
  async function get(D, force) {
    if (!force && cache && Date.now() - cache.at < 15 * 6e4) return cache;
    const c = await coords(D); if (!c) return null;
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&hourly=precipitation_probability&timezone=auto&forecast_days=3`;
    const j = await fetch(u).then(r => r.json()).catch(() => null); if (!j?.current) return null;
    const cur = j.current, d = j.daily;
    const hours = (j.hourly?.time || []).map((t, i) => ({ t: new Date(t), p: j.hourly.precipitation_probability[i] })).filter(h => h.t > Date.now() && h.t - Date.now() < 12 * 36e5);
    const rainH = hours.find(h => h.p >= 50);
    cache = {
      at: Date.now(), city: c.city || '',
      temp: Math.round(cur.temperature_2m), feels: Math.round(cur.apparent_temperature), hum: cur.relative_humidity_2m, wind: Math.round(cur.wind_speed_10m),
      desc: WMO[cur.weather_code] || 'tempo estável', code: cur.weather_code,
      days: d.time.map((t, i) => ({ date: t, max: Math.round(d.temperature_2m_max[i]), min: Math.round(d.temperature_2m_min[i]), rain: d.precipitation_probability_max[i], desc: WMO[d.weather_code[i]] || '' })),
      rainAt: rainH ? rainH.t.getHours() : null
    };
    return cache;
  }
  function speech(w) {
    if (!w) return '';
    const t = w.days[0], tm = w.days[1];
    let s = `Agora faz ${w.temp} graus${w.city ? ' em ' + w.city : ''}, ${w.desc}${Math.abs(w.feels - w.temp) >= 3 ? `, com sensação de ${w.feels}` : ''}. Hoje a máxima é de ${t.max} e a mínima de ${t.min} graus`;
    s += t.rain >= 50 ? `, com ${t.rain}% de chance de chuva${w.rainAt != null ? `, principalmente perto das ${w.rainAt} horas` : ''}. Leve um guarda-chuva.` : t.rain >= 20 ? `, e uma pequena chance de chuva.` : ', sem chuva prevista.';
    if (tm) s += ` Amanhã: ${tm.desc}, entre ${tm.min} e ${tm.max} graus.`;
    return s;
  }
  function brief(w) { return w ? `${w.temp}°C ${w.desc}; hoje ${w.days[0].min}–${w.days[0].max}°C, chuva ${w.days[0].rain}%; amanhã ${w.days[1]?.desc} ${w.days[1]?.min}–${w.days[1]?.max}°C` : 'indisponível'; }
  return { get, speech, brief, get last() { return cache; } };
})();
