/* Labirynt Sokobana — Moduł tabeli wyników online (Supabase REST API + fallback lokalny) */
(function () {
  "use strict";

  var OVERRIDE_KEY = "sokoban_supabase_override";
  var LOCAL_SCORES_KEY = "sokoban_local_leaderboard";
  var PLAYER_NAME_KEY = "sokoban_player_name";
  var MAX_ENTRIES = 10;

  function normalizeUrl(url) {
    return String(url || "")
      .trim()
      .replace(/\/+$/, "")
      .replace(/\/rest\/v1(?:\/.*)?$/i, "")
      .replace(/\/+$/, "");
  }

  function isJwtKey(key) {
    return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(String(key || "").trim());
  }

  function sanitizeName(name) {
    var cleaned = String(name || "").trim().replace(/\s+/g, " ");
    if (!cleaned) return "Gracz";
    if (cleaned.length > 24) return cleaned.slice(0, 24).trim();
    return cleaned;
  }

  function getBaseConfig() {
    var cfg = window.SOKOBAN_SUPABASE_CONFIG || {};
    return {
      url: normalizeUrl(cfg.url),
      anonKey: String(cfg.anonKey || "").trim(),
      table: String(cfg.table || "sokoban_scores").trim() || "sokoban_scores"
    };
  }

  function readOverride() {
    try {
      var raw = window.localStorage.getItem(OVERRIDE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return {
          url: normalizeUrl(parsed.url),
          anonKey: String(parsed.anonKey || "").trim()
        };
      }
    } catch (e) {
      // Ignore storage errors
    }
    return null;
  }

  function getConfig() {
    var base = getBaseConfig();
    var ov = readOverride();
    if (ov && (ov.url || ov.anonKey)) {
      return {
        url: ov.url,
        anonKey: ov.anonKey,
        table: base.table,
        isOverride: true
      };
    }
    return {
      url: base.url,
      anonKey: base.anonKey,
      table: base.table,
      isOverride: false
    };
  }

  function saveConfigOverride(url, anonKey) {
    var cleanUrl = normalizeUrl(url);
    var cleanKey = String(anonKey || "").trim();
    try {
      window.localStorage.setItem(
        OVERRIDE_KEY,
        JSON.stringify({ url: cleanUrl, anonKey: cleanKey })
      );
    } catch (e) {
      // Ignore storage errors
    }
    return getConfig();
  }

  function clearConfigOverride() {
    try {
      window.localStorage.removeItem(OVERRIDE_KEY);
    } catch (e) {
      // Ignore storage errors
    }
    return getConfig();
  }

  function isOnlineConfigured() {
    var cfg = getConfig();
    return Boolean(cfg.url && cfg.anonKey && /^https?:\/\//i.test(cfg.url));
  }

  function getSavedPlayerName() {
    try {
      return window.localStorage.getItem(PLAYER_NAME_KEY) || "";
    } catch (e) {
      return "";
    }
  }

  function savePlayerName(name) {
    var clean = sanitizeName(name);
    try {
      window.localStorage.setItem(PLAYER_NAME_KEY, clean);
    } catch (e) {
      // Ignore storage errors
    }
    return clean;
  }

  function formatTime(ms, includeHundredths) {
    var safeMs = Math.max(0, Math.round(Number(ms) || 0));
    var totalSec = Math.floor(safeMs / 1000);
    var mins = Math.floor(totalSec / 60);
    var secs = totalSec % 60;
    var remMs = safeMs % 1000;
    var mStr = mins < 10 ? "0" + mins : String(mins);
    var sStr = secs < 10 ? "0" + secs : String(secs);
    if (includeHundredths === false) {
      var tenths = Math.floor(remMs / 100);
      return mStr + ":" + sStr + "." + tenths;
    }
    var hundredths = Math.floor(remMs / 10);
    var hStr = hundredths < 10 ? "0" + hundredths : String(hundredths);
    return mStr + ":" + sStr + "." + hStr;
  }

  function buildHeaders(anonKey, extra) {
    var cleanKey = String(anonKey || "").trim();
    var headers = {
      apikey: cleanKey,
      Accept: "application/json"
    };
    if (isJwtKey(cleanKey)) {
      headers.Authorization = "Bearer " + cleanKey;
    }
    if (extra) {
      for (var k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k)) {
          headers[k] = extra[k];
        }
      }
    }
    return headers;
  }

  function loadLocalMap() {
    try {
      var raw = window.localStorage.getItem(LOCAL_SCORES_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (e) {
      // Ignore storage errors
    }
    return {};
  }

  function saveLocalMap(map) {
    try {
      window.localStorage.setItem(LOCAL_SCORES_KEY, JSON.stringify(map));
    } catch (e) {
      // Ignore storage errors
    }
  }

  function sortScores(list) {
    return list.slice().sort(function (a, b) {
      if (a.time_ms !== b.time_ms) return a.time_ms - b.time_ms;
      if (a.moves !== b.moves) return a.moves - b.moves;
      return String(a.created_at || "").localeCompare(String(b.created_at || ""));
    });
  }

  function getLocalScores(levelId) {
    var map = loadLocalMap();
    var arr = map[String(levelId)];
    if (!Array.isArray(arr)) return [];
    return sortScores(arr).slice(0, MAX_ENTRIES);
  }

  function saveLocalScore(entry) {
    var map = loadLocalMap();
    var key = String(entry.level_id);
    var arr = Array.isArray(map[key]) ? map[key] : [];
    arr.push(entry);
    map[key] = sortScores(arr).slice(0, MAX_ENTRIES);
    saveLocalMap(map);
    return map[key];
  }

  function parseErrorMessage(response, bodyText) {
    if (bodyText) {
      try {
        var json = JSON.parse(bodyText);
        if (json && json.message) return json.message;
        if (json && json.error) return String(json.error);
      } catch (e) {
        // Non-JSON response
      }
    }
    return "HTTP " + response.status + (response.statusText ? " " + response.statusText : "");
  }

  function testConnection(url, anonKey) {
    var cleanUrl = normalizeUrl(url);
    var cleanKey = String(anonKey || "").trim();
    var table = getBaseConfig().table;

    if (!cleanUrl || !cleanKey) {
      return Promise.resolve({
        ok: false,
        error: "Podaj zarówno Project URL, jak i klucz anon / publishable."
      });
    }
    if (!/^https?:\/\//i.test(cleanUrl)) {
      return Promise.resolve({
        ok: false,
        error: "Adres URL musi zaczynać się od https://"
      });
    }

    var endpoint = cleanUrl + "/rest/v1/" + encodeURIComponent(table) + "?select=id&limit=1";
    return fetch(endpoint, {
      method: "GET",
      headers: buildHeaders(cleanKey)
    })
      .then(function (res) {
        if (!res.ok) {
          return res.text().then(function (txt) {
            return { ok: false, error: parseErrorMessage(res, txt) };
          });
        }
        return { ok: true, error: null };
      })
      .catch(function (err) {
        return {
          ok: false,
          error: (err && err.message) ? err.message : "Nie udało się połączyć z Supabase."
        };
      });
  }

  function getTopScores(levelId) {
    var lvl = Number(levelId);
    if (!isOnlineConfigured()) {
      return Promise.resolve({
        mode: "local",
        scores: getLocalScores(lvl),
        error: null
      });
    }

    var cfg = getConfig();
    var endpoint =
      cfg.url +
      "/rest/v1/" +
      encodeURIComponent(cfg.table) +
      "?select=id,level_id,player_name,time_ms,moves,pushes,created_at" +
      "&level_id=eq." + encodeURIComponent(String(lvl)) +
      "&order=time_ms.asc,moves.asc,created_at.asc" +
      "&limit=" + MAX_ENTRIES;

    return fetch(endpoint, {
      method: "GET",
      headers: buildHeaders(cfg.anonKey)
    })
      .then(function (res) {
        if (!res.ok) {
          return res.text().then(function (txt) {
            return {
              mode: "local",
              scores: getLocalScores(lvl),
              error: parseErrorMessage(res, txt)
            };
          });
        }
        return res.json().then(function (rows) {
          return {
            mode: "online",
            scores: Array.isArray(rows) ? rows : [],
            error: null
          };
        });
      })
      .catch(function (err) {
        return {
          mode: "local",
          scores: getLocalScores(lvl),
          error: (err && err.message) ? err.message : "Błąd połączenia z Supabase."
        };
      });
  }

  function submitScore(payload) {
    var levelId = Number(payload.levelId);
    var playerName = sanitizeName(payload.playerName);
    var timeMs = Math.max(1, Math.round(Number(payload.timeMs) || 1));
    var moves = Math.max(1, Math.round(Number(payload.moves) || 1));
    var pushes = Math.max(0, Math.round(Number(payload.pushes) || 0));

    savePlayerName(playerName);

    var localEntry = {
      id: "local-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7),
      level_id: levelId,
      player_name: playerName,
      time_ms: timeMs,
      moves: moves,
      pushes: pushes,
      created_at: new Date().toISOString()
    };

    // Always keep a local copy as fallback
    saveLocalScore(localEntry);

    if (!isOnlineConfigured()) {
      return Promise.resolve({
        ok: true,
        mode: "local",
        entry: localEntry,
        error: null
      });
    }

    var cfg = getConfig();
    var endpoint = cfg.url + "/rest/v1/" + encodeURIComponent(cfg.table);
    var body = {
      level_id: levelId,
      player_name: playerName,
      time_ms: timeMs,
      moves: moves,
      pushes: pushes
    };

    return fetch(endpoint, {
      method: "POST",
      headers: buildHeaders(cfg.anonKey, {
        "Content-Type": "application/json",
        Prefer: "return=representation"
      }),
      body: JSON.stringify(body)
    })
      .then(function (res) {
        if (!res.ok) {
          return res.text().then(function (txt) {
            return {
              ok: false,
              mode: "local",
              entry: localEntry,
              error: parseErrorMessage(res, txt)
            };
          });
        }
        return res.json().then(function (rows) {
          var saved = Array.isArray(rows) && rows.length > 0 ? rows[0] : localEntry;
          return {
            ok: true,
            mode: "online",
            entry: saved,
            error: null
          };
        });
      })
      .catch(function (err) {
        return {
          ok: false,
          mode: "local",
          entry: localEntry,
          error: (err && err.message) ? err.message : "Błąd sieci podczas wysyłania wyniku."
        };
      });
  }

  window.SokobanLeaderboard = {
    getConfig: getConfig,
    saveConfigOverride: saveConfigOverride,
    clearConfigOverride: clearConfigOverride,
    isOnlineConfigured: isOnlineConfigured,
    getSavedPlayerName: getSavedPlayerName,
    savePlayerName: savePlayerName,
    formatTime: formatTime,
    testConnection: testConnection,
    getTopScores: getTopScores,
    submitScore: submitScore
  };
})();
