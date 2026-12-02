(function () {
  "use strict";

  const MANIFEST_URL = "./ads-manifest.json";
  const SUPPORTED_PATH = /^(?:Before-login-adds|After-login-adds)\/[^/\\]+\.(?:jpe?g|png)$/i;
  let manifestPromise;
  let beforeLoginRotator;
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
            beforeLoginDuration: Math.min(30000, Math.max(1000, Number(manifest.beforeLoginDisplayDurationMs) || 4000)),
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

  function createRotator(container, image, paths, duration, options) {
    if (!container || !image || !paths.length) return null;

    const config = options || {};
    const state = {
      index: -1,
      failed: new Set(),
      shown: new Set(),
      timer: null,
      countdownTimer: null,
      fadeTimer: null,
      dueAt: 0,
      remaining: duration,
      pauses: new Set(),
      pointerId: null,
      keyHeld: false,
      visible: false,
      stopped: false,
    };

    function updateCountdown() {
      if (!config.countdown) return;
      const seconds = state.timer === null
        ? Math.ceil(state.remaining / 1000)
        : Math.ceil(Math.max(0, state.dueAt - Date.now()) / 1000);
      config.countdown.textContent = String(Math.max(0, seconds));
    }

    function clearCountdownTimer() {
      if (state.countdownTimer !== null) {
        clearInterval(state.countdownTimer);
        state.countdownTimer = null;
      }
    }

    function clearSlideTimer() {
      if (state.timer !== null) {
        clearTimeout(state.timer);
        state.timer = null;
        state.remaining = Math.max(0, state.dueAt - Date.now());
      }
      clearCountdownTimer();
      updateCountdown();
    }

    function schedule() {
      if (state.stopped || !state.visible || state.pauses.size || state.timer !== null) return;
      if (state.remaining <= 0) state.remaining = duration;
      state.dueAt = Date.now() + state.remaining;
      updateCountdown();
      state.countdownTimer = setInterval(updateCountdown, 100);
      state.timer = setTimeout(function () {
        state.timer = null;
        clearCountdownTimer();
        state.remaining = duration;
        showNext();
      }, state.remaining);
    }

    function pause(reason) {
      if (state.pauses.has(reason)) return;
      if (state.pauses.size === 0) clearSlideTimer();
      state.pauses.add(reason);
    }

    function resume(reason) {
      state.pauses.delete(reason);
      schedule();
    }

    function finish() {
      if (state.stopped) return;
      state.stopped = true;
      state.visible = false;
      clearSlideTimer();
      if (state.fadeTimer !== null) clearTimeout(state.fadeTimer);
      image.onload = null;
      image.onerror = null;
      image.removeAttribute("src");
      container.hidden = true;
      if (config.onFinish) config.onFinish();
    }

    function nextIndex() {
      for (let step = 1; step <= paths.length; step += 1) {
        const candidate = (state.index + step) % paths.length;
        const path = paths[candidate];
        if (state.failed.has(path)) continue;
        if (config.once && state.shown.has(path)) continue;
        return candidate;
      }
      return -1;
    }

    function showNext() {
      if (state.stopped) return;
      const candidate = nextIndex();
      if (candidate < 0) {
        finish();
        return;
      }

      state.index = candidate;
      image.classList.remove("is-visible");
      if (state.fadeTimer !== null) clearTimeout(state.fadeTimer);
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
          state.shown.add(paths[state.index]);
          image.classList.add("is-visible");
          container.hidden = false;
          state.visible = true;
          state.remaining = duration;
          if (config.onShow) config.onShow();
          schedule();
        };
        image.onerror = function () {
          image.onload = null;
          image.onerror = null;
          if (state.stopped) return;
          state.failed.add(paths[state.index]);
          showNext();
        };
        image.src = safeImageUrl(paths[state.index]);
      }, state.visible ? 180 : 0);
    }

    container.addEventListener("pointerdown", function (event) {
      if (event.button !== undefined && event.button !== 0) return;
      if (event.target.closest && event.target.closest("button")) return;
      if (state.pointerId !== null) return;
      state.pointerId = event.pointerId;
      pause("hold");
      try { container.focus({ preventScroll: true }); } catch (error) { container.focus(); }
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
      if (event.target === container && (event.code === "Space" || event.code === "Enter") && !event.repeat) {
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
        clearSlideTimer();
        if (state.fadeTimer !== null) clearTimeout(state.fadeTimer);
        image.onload = null;
        image.onerror = null;
      },
    };
  }

  function initBeforeLogin(manifest) {
    const dialog = document.getElementById("before_login_ads");
    const stage = document.getElementById("before_login_ad_stage");
    const image = document.getElementById("before_login_ad_image");
    const skipButton = document.getElementById("before_login_ads_skip");
    const countLabel = document.getElementById("before_login_ad_count");
    const countdownLabel = document.getElementById("before_login_ad_countdown");
    const progress = document.getElementById("before_login_ad_progress");
    const paths = manifest.beforeLogin;
    if (!dialog || !stage || !image || !skipButton || !paths.length || typeof dialog.showModal !== "function") return;

    const duration = manifest.beforeLoginDuration;
    const state = { index: -1, shown: 0, failed: new Set(), timer: null, ticker: null, fade: null, dueAt: 0, remaining: duration, pauses: new Set(), pointerId: null, keyHeld: false, done: false };

    function clearTimers() {
      if (state.timer !== null) clearTimeout(state.timer);
      if (state.ticker !== null) clearInterval(state.ticker);
      if (state.fade !== null) clearTimeout(state.fade);
      state.timer = null;
      state.ticker = null;
      state.fade = null;
    }

    function closePopup() {
      if (state.done) return;
      state.done = true;
      clearTimers();
      releaseHold();
      state.pauses.clear();
      window.removeEventListener("resize", fitImage);
      dialog.classList.add("is-closing");
      window.setTimeout(function () {
        if (dialog.open) dialog.close();
        dialog.classList.remove("is-closing");
      }, 190);
    }

    function validRemaining() {
      return paths.length - state.failed.size;
    }

    function refreshLabels(remainingMs) {
      const total = validRemaining();
      const seconds = Math.max(0, Math.ceil(remainingMs / 1000));
      countLabel.textContent = "Advertisement " + state.shown + " of " + total;
      const isLast = state.shown >= total;
      countdownLabel.textContent = (isLast ? "Closing" : "Next advertisement") + " in " + seconds + (seconds === 1 ? " second" : " seconds");
    }

    function fitImage() {
      if (!image.naturalWidth || !image.naturalHeight) return;
      const ratio = image.naturalWidth / image.naturalHeight;
      const maxWidth = Math.max(120, Math.min(900, window.innerWidth - 60));
      const maxHeight = Math.max(100, Math.min(700, window.innerHeight - 210));
      const width = Math.min(maxWidth, maxHeight * ratio);
      const height = width / ratio;
      const dialogWidth = Math.min(window.innerWidth - 24, Math.max(280, width + 38));
      dialog.style.width = dialogWidth + "px";
      stage.style.width = width + "px";
      stage.style.height = height + "px";
    }

    function scheduleTimer() {
      if (state.done || !dialog.open || state.pauses.size || state.timer !== null) return;
      if (state.remaining <= 0) state.remaining = duration;
      state.dueAt = Date.now() + state.remaining;
      function update() {
        const remaining = Math.max(0, state.dueAt - Date.now());
        refreshLabels(remaining);
      }
      refreshLabels(state.remaining);
      const progressRatio = Math.max(0, Math.min(1, state.remaining / duration));
      progress.style.transition = "none";
      progress.style.transform = "scaleX(" + progressRatio + ")";
      void progress.offsetWidth;
      progress.style.transition = "transform " + state.remaining + "ms linear";
      requestAnimationFrame(function () { progress.style.transform = "scaleX(0)"; });
      state.ticker = setInterval(update, 100);
      state.timer = setTimeout(function () {
        state.timer = null;
        if (state.ticker !== null) clearInterval(state.ticker);
        state.ticker = null;
        state.remaining = duration;
        showNext();
      }, state.remaining);
    }

    function pause(reason) {
      if (state.done || state.pauses.has(reason)) return;
      if (state.pauses.size === 0 && state.timer !== null) {
        state.remaining = Math.max(0, state.dueAt - Date.now());
        clearTimeout(state.timer);
        clearInterval(state.ticker);
        state.timer = null;
        state.ticker = null;
        refreshLabels(state.remaining);
        progress.style.transition = "none";
        progress.style.transform = "scaleX(" + Math.max(0, Math.min(1, state.remaining / duration)) + ")";
      }
      state.pauses.add(reason);
      countdownLabel.textContent = "Paused — release to resume";
    }

    function resume(reason) {
      if (!state.pauses.delete(reason) || state.pauses.size) return;
      scheduleTimer();
    }

    function releaseHold() {
      if (state.pointerId !== null) {
        try { stage.releasePointerCapture(state.pointerId); } catch (_) { /* capture may already be released */ }
        state.pointerId = null;
        resume("hold");
      }
      if (state.keyHeld) {
        state.keyHeld = false;
        resume("hold");
      }
    }

    stage.addEventListener("pointerdown", function (event) {
      if (event.button !== undefined && event.button !== 0) return;
      state.pointerId = event.pointerId;
      pause("hold");
      if (stage.focus) stage.focus({ preventScroll: true });
      if (stage.setPointerCapture) {
        try { stage.setPointerCapture(event.pointerId); } catch (_) { /* capture is optional */ }
      }
    });
    stage.addEventListener("pointerup", releaseHold);
    stage.addEventListener("pointercancel", releaseHold);
    stage.addEventListener("lostpointercapture", releaseHold);
    stage.addEventListener("keydown", function (event) {
      if ((event.code === "Space" || event.code === "Enter") && !event.repeat) {
        event.preventDefault();
        state.keyHeld = true;
        pause("hold");
      }
    });
    window.addEventListener("keyup", function (event) {
      if (state.keyHeld && (event.code === "Space" || event.code === "Enter")) releaseHold();
    });
    window.addEventListener("blur", releaseHold);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        releaseHold();
        pause("hidden");
      } else {
        resume("hidden");
      }
    });

    function showNext() {
      if (state.done) return;
      if (state.timer !== null) clearTimeout(state.timer);
      if (state.ticker !== null) clearInterval(state.ticker);
      state.timer = null;
      state.ticker = null;

      let candidate = state.index + 1;
      while (candidate < paths.length && state.failed.has(paths[candidate])) candidate += 1;
      if (candidate >= paths.length) {
        closePopup();
        return;
      }

      state.index = candidate;
      image.classList.remove("is-visible");
      image.onload = null;
      image.onerror = null;
      if (state.fade !== null) clearTimeout(state.fade);
      state.fade = setTimeout(function () {
        state.fade = null;
        image.onload = function () {
          image.onload = null;
          image.onerror = null;
          if (state.done) return;
          if (!image.naturalWidth || !image.naturalHeight) {
            state.failed.add(paths[state.index]);
            showNext();
            return;
          }
          state.shown += 1;
          fitImage();
          countLabel.textContent = "Advertisement " + state.shown + " of " + validRemaining();
          const isLast = state.shown >= validRemaining();
          countdownLabel.textContent = (isLast ? "Closing" : "Next advertisement") + " in 4 seconds";
          if (!dialog.open) dialog.showModal();
          dialog.classList.remove("is-closing");
          requestAnimationFrame(function () { image.classList.add("is-visible"); });
          if (state.shown === 1) window.addEventListener("resize", fitImage);
      scheduleTimer();
        };
        image.onerror = function () {
          image.onload = null;
          image.onerror = null;
          if (state.done) return;
          state.failed.add(paths[state.index]);
          showNext();
        };
        image.src = safeImageUrl(paths[state.index]);
      }, state.shown ? 180 : 0);
    }

    skipButton.addEventListener("click", showNext);
    dialog.addEventListener("close", function onClose() {
      state.done = true;
      clearTimers();
      releaseHold();
      state.pauses.clear();
      window.removeEventListener("resize", fitImage);
      image.onload = null;
      image.onerror = null;
      dialog.removeEventListener("close", onClose);
    });

    beforeLoginRotator = { stop: closePopup };
    showNext();
  }

  function skipBeforeLogin() {
    if (beforeLoginRotator) beforeLoginRotator.stop();
    const container = document.getElementById("before_login_ads");
    const image = document.getElementById("before_login_ad_image");
    if (image) image.removeAttribute("src");
    if (container) container.hidden = true;
  }

  function showAfterLogin() {
    return getManifest().then(function (manifest) {
      const dialog = document.getElementById("after_login_ads");
      const stage = document.getElementById("after_login_ad_stage");
      const image = document.getElementById("after_login_ad_image");
      if (!dialog || !stage || !image || !manifest.afterLogin.length || typeof dialog.showModal !== "function") return false;

      if (afterLoginRotator) afterLoginRotator.stop();
      if (dialog.open) dialog.close();
      image.classList.remove("is-visible");
      stage.hidden = false;
      dialog.showModal();
      afterLoginRotator = createRotator(dialog, image, manifest.afterLogin, manifest.duration, {
        countdown: document.getElementById("after_login_countdown"),
      });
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

  window.TCMITAds = { showAfterLogin: showAfterLogin, skipBeforeLogin: skipBeforeLogin };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
