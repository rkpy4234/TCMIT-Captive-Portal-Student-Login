(function () {
  "use strict";

  const MANIFEST_URL = "./ads-manifest.json";
  const SUPPORTED_PATH = /^(?:Before-login-adds|After-login-adds)\/[^/\\]+\.(?:jpe?g|png)$/i;
  let manifestPromise;
  let afterLoginRotator;

  function getManifest() {
    if (!manifestPromise) {
      manifestPromise = fetch(MANIFEST_URL, { cache: "no-store" })
        .then(function (response) {
          if (!response.ok) throw new Error("Advertisement manifest unavailable");
          return response.json();
        })
        .then(function (manifest) {
          return {
            duration: Math.min(30000, Math.max(1000, Number(manifest.displayDurationMs) || 3000)),
            beforeLogin: validList(manifest.beforeLogin, "Before-login-adds/"),
            afterLogin: validList(manifest.afterLogin, "After-login-adds/"),
          };
        })
        .catch(function () {
          manifestPromise = null;
          return { duration: 3000, beforeLogin: [], afterLogin: [] };
        });
    }
    return manifestPromise;
  }

  function validList(list, requiredPrefix) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (item) {
      return typeof item === "string" && item.indexOf(requiredPrefix) === 0 && SUPPORTED_PATH.test(item);
    });
  }

  function safeImageUrl(relativePath) {
    return "./" + relativePath.split("/").map(encodeURIComponent).join("/");
  }

  function createRotator(container, image, paths, duration, onReady) {
    if (!container || !image || !paths.length) return null;

    const state = {
      index: -1,
      failed: new Set(),
      attempts: 0,
      timer: null,
      fadeTimer: null,
      dueAt: 0,
      remaining: duration,
      pauses: new Set(),
      pointerId: null,
      keyHeld: false,
      visible: false,
      stopped: false,
    };

    function clearTimer() {
      if (state.timer !== null) {
        clearTimeout(state.timer);
        state.timer = null;
        state.remaining = Math.max(0, state.dueAt - Date.now());
      }
    }

    function schedule() {
      if (state.stopped || !state.visible || state.pauses.size || state.timer !== null) return;
      if (state.remaining <= 0) state.remaining = duration;
      state.dueAt = Date.now() + state.remaining;
      state.timer = setTimeout(function () {
        state.timer = null;
        state.remaining = duration;
        showNext();
      }, state.remaining);
    }

    function pause(reason) {
      if (state.pauses.has(reason)) return;
      if (state.pauses.size === 0) clearTimer();
      state.pauses.add(reason);
    }

    function resume(reason) {
      state.pauses.delete(reason);
      schedule();
    }

    function hideIfAllUnavailable() {
      if (state.attempts >= paths.length) {
        state.visible = false;
        container.hidden = true;
        image.removeAttribute("src");
        if (onReady) onReady(false);
        return true;
      }
      return false;
    }

    function showNext() {
      if (state.stopped) return;
      if (state.fadeTimer !== null) clearTimeout(state.fadeTimer);
      let nextIndex = state.index;
      let walked = 0;
      do {
        nextIndex = (nextIndex + 1) % paths.length;
        walked += 1;
      } while (state.failed.has(paths[nextIndex]) && walked < paths.length);

      if (state.failed.has(paths[nextIndex])) {
        hideIfAllUnavailable();
        return;
      }

      state.index = nextIndex;
      state.attempts += 1;
      image.classList.remove("is-visible");
      state.fadeTimer = setTimeout(function () {
        state.fadeTimer = null;
        image.onload = function () {
          image.onload = null;
          image.onerror = null;
          if (state.stopped) return;
          if (!image.naturalWidth || !image.naturalHeight) {
            state.failed.add(paths[state.index]);
            showNext();
            return;
          }
          image.classList.add("is-visible");
          container.hidden = false;
          state.visible = true;
          state.attempts = 0;
          state.remaining = duration;
          if (onReady) onReady(true);
          schedule();
        };
        image.onerror = function () {
          image.onload = null;
          image.onerror = null;
          if (state.stopped) return;
          state.failed.add(paths[state.index]);
          if (!hideIfAllUnavailable()) showNext();
        };
        image.src = safeImageUrl(paths[state.index]);
      }, state.visible ? 180 : 0);
    }

    container.addEventListener("pointerdown", function (event) {
      if (event.button !== undefined && event.button !== 0) return;
      if (state.pointerId !== null) return;
      state.pointerId = event.pointerId;
      pause("hold");
      if (container.focus) container.focus({ preventScroll: true });
      try { container.setPointerCapture(event.pointerId); } catch (error) {}
    });
    function releasePointer(event) {
      if (state.pointerId === null || (event && event.pointerId !== state.pointerId)) return;
      state.pointerId = null;
      resume("hold");
    }
    container.addEventListener("pointerup", releasePointer);
    container.addEventListener("pointercancel", releasePointer);
    container.addEventListener("lostpointercapture", releasePointer);
    container.addEventListener("keydown", function (event) {
      if ((event.code === "Space" || event.code === "Enter") && !event.repeat) {
        event.preventDefault();
        state.keyHeld = true;
        pause("hold");
      }
    });
    container.addEventListener("keyup", function (event) {
      if (state.keyHeld && (event.code === "Space" || event.code === "Enter")) {
        state.keyHeld = false;
        resume("hold");
      }
    });
    container.addEventListener("blur", function () {
      if (state.keyHeld) {
        state.keyHeld = false;
        resume("hold");
      }
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        pause("document-hidden");
        if (state.pointerId !== null) {
          state.pointerId = null;
          resume("hold");
        }
        if (state.keyHeld) {
          state.keyHeld = false;
          resume("hold");
        }
      } else resume("document-hidden");
    });

    if (document.hidden) pause("document-hidden");
    showNext();
    return {
      stop: function () {
        state.stopped = true;
        clearTimer();
        if (state.fadeTimer !== null) clearTimeout(state.fadeTimer);
        image.onload = null;
        image.onerror = null;
      },
    };
  }

  function initBeforeLogin(manifest) {
    const container = document.getElementById("before_login_ads");
    const image = document.getElementById("before_login_ad_image");
    if (!container || !image || !manifest.beforeLogin.length) return;
    createRotator(container, image, manifest.beforeLogin, manifest.duration);
  }

  function showAfterLogin() {
    return getManifest().then(function (manifest) {
      const dialog = document.getElementById("after_login_ads");
      const stage = document.getElementById("after_login_ad_stage");
      const image = document.getElementById("after_login_ad_image");
      if (!dialog || !stage || !image || !manifest.afterLogin.length || typeof dialog.showModal !== "function") return false;

      if (afterLoginRotator) afterLoginRotator.stop();
      image.classList.remove("is-visible");
      stage.hidden = false;
      dialog.showModal();
      afterLoginRotator = createRotator(stage, image, manifest.afterLogin, manifest.duration);
      return true;
    }).catch(function () {
      return false;
    });
  }

  function init() {
    const closeButton = document.getElementById("after_login_ads_close");
    const dialog = document.getElementById("after_login_ads");
    if (closeButton && dialog) {
      closeButton.addEventListener("click", function () { dialog.close(); });
      dialog.addEventListener("close", function () {
        if (afterLoginRotator) {
          afterLoginRotator.stop();
          afterLoginRotator = null;
        }
      });
    }
    getManifest().then(initBeforeLogin).catch(function () {});
  }

  window.TCMITAds = { showAfterLogin: showAfterLogin };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
