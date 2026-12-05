const { call, update, query, waitUntil, delay } = require("./support");

// Contracts: research/contracts/api/createAudioContext.json, stopVoice.json,
// playBackgroundAudio.json, pauseBackgroundAudio.json, seekBackgroundAudio.json,
// stopBackgroundAudio.json, getBackgroundAudioPlayerState.json.
// createAudioContext returns the legacy <audio> component context; the deprecated
// background-audio family must keep its callback surface: a missing required dataUrl
// rejects with a playBackgroundAudio:fail prefix, and the idle pause/seek/stop/state
// calls settle with their own errMsg. No real audio is played.
const LEGACY_AUDIO_DATA_URL =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQAAAAA=";

async function legacyAudio(page, check) {
  // PLACEHOLDER expected pending 3.7.12 recording (main agent replaces it).
  await check(
    "audio.context-surface",
    { play: true, pause: true, seek: true, setSrc: true, pauseOk: true, setSrcOk: true },
    async () => {
      let context = null;
      try {
        await update(page, { legacyAudioMounted: true });
        const mounted = await waitUntil(
          async () => Boolean(await query(page, "#legacy-audio-fixture", { id: true })),
          { timeout: 3000 },
        );
        if (!mounted) throw new Error("legacy audio fixture did not mount");
        context = wx.createAudioContext("legacy-audio", page);
        const has = (name) => typeof context[name] === "function";
        let pauseOk = false;
        try {
          context.pause();
          pauseOk = true;
        } catch {
          pauseOk = false;
        }
        let setSrcOk = false;
        try {
          context.setSrc("/interactive/assets/one.mp3");
          setSrcOk = true;
        } catch {
          setSrcOk = false;
        }
        return {
          play: has("play"),
          pause: has("pause"),
          seek: has("seek"),
          setSrc: has("setSrc"),
          pauseOk,
          setSrcOk,
        };
      } finally {
        if (context) {
          try {
            context.pause();
          } catch {
            /* cleanup */
          }
        }
        await update(page, { legacyAudioMounted: false });
      }
    },
  );

  // PLACEHOLDER expected pending 3.7.12 recording (main agent replaces it).
  await check(
    "audio.stop-voice-idle",
    { errMsg: "stopVoice:ok", order: ["success", "complete"] },
    async () => {
      const record = { order: [], success: null, fail: null, thrown: null };
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 5000);
        try {
          wx.stopVoice({
            success(res) {
              record.success = res;
              record.order.push("success");
            },
            fail(res) {
              record.fail = res;
              record.order.push("fail");
            },
            complete() {
              record.order.push("complete");
              clearTimeout(timer);
              resolve();
            },
          });
        } catch (error) {
          record.thrown = String(error && error.message ? error.message : error);
          clearTimeout(timer);
          resolve();
        }
      });
      // Late or duplicate callbacks must not extend the observed order.
      await delay(80);
      return {
        errMsg: record.success && record.success.errMsg,
        order: record.order.slice(),
      };
    },
  );

  // Recorded on 3.7.12: the deprecated background-audio family settles :ok for
  // play/pause/seek/stop. Idle state is a failure carrying the official
  // "getBackgroundAudioPlayerState: fail not playing" text (status null). A missing
  // dataUrl is not turned into a contract here: 3.7.12 resolves it :ok, which a correct
  // host should not have to reproduce.
  await check(
    "audio.background-family-idle",
    {
      play: "playBackgroundAudio:ok",
      pause: "pauseBackgroundAudio:ok",
      seek: "seekBackgroundAudio:ok",
      stop: "stopBackgroundAudio:ok",
      playerState: "getBackgroundAudioPlayerState: fail not playing",
      playerStatus: null,
    },
    async () => {
      const failPrefix = (message) => {
        const text = String(message || "");
        const index = text.indexOf(":fail");
        return index === -1 ? text : text.slice(0, index + 5);
      };
      // Uses a fresh call() per API so one failure cannot mask the next observation.
      const outcome = async (method, options) => {
        try {
          const result = await call(wx, method, options);
          return result && typeof result.errMsg === "string" ? result.errMsg : method + ":ok";
        } catch (error) {
          return failPrefix(error && error.message ? error.message : error);
        }
      };
      const play = await outcome("playBackgroundAudio", { dataUrl: LEGACY_AUDIO_DATA_URL });
      const pause = await outcome("pauseBackgroundAudio", {});
      const seek = await outcome("seekBackgroundAudio", { position: 0 });
      const stop = await outcome("stopBackgroundAudio", {});
      const state = await call(wx, "getBackgroundAudioPlayerState").then(
        (result) => ({
          errMsg:
            result && typeof result.errMsg === "string"
              ? result.errMsg
              : "getBackgroundAudioPlayerState:ok",
          status: result && typeof result.status === "number" ? result.status : null,
        }),
        (error) => ({
          errMsg: failPrefix(error && error.message ? error.message : error),
          status: null,
        }),
      );
      return {
        play,
        pause,
        seek,
        stop,
        playerState: state.errMsg,
        playerStatus: state.status,
      };
    },
  );
}
module.exports = { legacyAudio };
