"use strict";
const videoGroups = [];
for (const group of document.querySelectorAll("#video-benchmark .video-group")) {
  const allVideos = [...group.querySelectorAll("video")];
  let videos = allVideos.filter(video => !video.closest("[hidden]"));
  const playLabel = videos.length === 1 ? "Play" : "Play comparison";
  const pauseLabel = videos.length === 1 ? "Pause" : "Pause comparison";
  const play = group.querySelector(".group-play");
  const restart = group.querySelector(".group-restart");
  const progress = group.querySelector(".group-progress");
  const status = group.querySelector(".video-status");
  let running = false;
  let busy = false;
  let animation = null;
  function pause() {
    running = false;
    videos.forEach(video => video.pause());
    play.textContent = playLabel;
    cancelAnimationFrame(animation);
  }
  videoGroups.push({pause});
  group.addEventListener("comparisonchange", () => {
    pause();
    videos = allVideos.filter(video => !video.closest("[hidden]"));
    updateProgress();
  });
  function duration() {
    return Math.min(...videos.map(video => video.duration).filter(Number.isFinite));
  }
  function updateProgress() {
    const length = duration();
    if (Number.isFinite(length) && length > 0) progress.value = String(100 * videos[0].currentTime / length);
  }
  function ready(video) {
    if (video.readyState >= 2) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error("Video loading timed out")), 20000);
      const loaded = () => finish();
      const failed = () => finish(new Error("Video unavailable"));
      function finish(error) {
        clearTimeout(timer);
        video.removeEventListener("loadeddata", loaded);
        video.removeEventListener("error", failed);
        error ? reject(error) : resolve();
      }
      video.addEventListener("loadeddata", loaded, {once: true});
      video.addEventListener("error", failed, {once: true});
      video.preload = "auto";
      if (!video.getAttribute("src")) video.src = video.dataset.src;
      if (video.networkState === HTMLMediaElement.NETWORK_EMPTY || video.networkState === HTMLMediaElement.NETWORK_IDLE) video.load();
    });
  }
  function tick() {
    if (!running) return;
    const master = videos[0];
    for (const video of videos.slice(1)) {
      if (!video.seeking && Math.abs(video.currentTime - master.currentTime) > 1 / Number(group.dataset.fps)) video.currentTime = master.currentTime;
    }
    updateProgress();
    animation = requestAnimationFrame(tick);
  }
  async function start(fromBeginning = false) {
    if (busy) return;
    busy = true;
    play.disabled = true;
    if (restart) restart.disabled = true;
    status.textContent = "Loading…";
    videoGroups.forEach(item => item.pause());
    try {
      const selected = [...videos];
      await Promise.all(selected.map(ready));
      if (selected.some((video, i) => video !== videos[i])) { status.textContent = ""; return; }
      const time = fromBeginning || videos[0].ended || videos[0].currentTime >= duration() - 0.05 ? 0 : videos[0].currentTime;
      videos.forEach(video => { video.currentTime = time; });
      await Promise.all(videos.map(video => video.play()));
      running = true;
      play.textContent = pauseLabel;
      status.textContent = "";
      tick();
    } catch (_) {
      pause();
      status.textContent = "Could not play this comparison. Please try again.";
    } finally {
      busy = false;
      play.disabled = false;
      if (restart) restart.disabled = false;
    }
  }
  play.addEventListener("click", () => running ? pause() : start());
  if (restart) restart.addEventListener("click", () => start(true));
  progress.addEventListener("input", () => {
    pause();
    const length = duration();
    if (Number.isFinite(length)) videos.forEach(video => { video.currentTime = length * Number(progress.value) / 100; });
  });
  videos[0].addEventListener("timeupdate", updateProgress);
  allVideos.forEach(video => {
    video.muted = true;
    // Retain the most recently presented frame when the browser releases a paused decoder.
    const view = document.createElement("div");
    view.className = "video-view";
    video.before(view);
    view.append(video);
    const still = document.createElement("canvas");
    still.className = "video-still";
    still.setAttribute("aria-hidden", "true");
    view.append(still);
    const context = still.getContext("2d");
    let hasFrame = false;
    const poster = video.getAttribute("poster");
    if (poster) video.style.backgroundImage = `url("${poster}")`;
    function capture() {
      if (video.readyState < 2 || !video.videoWidth) return;
      if (still.width !== video.videoWidth || still.height !== video.videoHeight) {
        still.width = video.videoWidth;
        still.height = video.videoHeight;
      }
      context.drawImage(video, 0, 0, still.width, still.height);
      hasFrame = true;
      still.style.display = video.paused ? "block" : "none";
    }
    if (video.requestVideoFrameCallback) {
      const presented = () => { capture(); video.requestVideoFrameCallback(presented); };
      video.requestVideoFrameCallback(presented);
    }
    video.addEventListener("play", () => { still.style.display = "none"; });
    video.addEventListener("pause", () => { if (hasFrame) still.style.display = "block"; });
    video.addEventListener("seeked", capture);
    video.addEventListener("ended", () => { pause(); updateProgress(); });
    video.addEventListener("error", () => { pause(); status.textContent = "Video unavailable. Please reload the page."; });
  });
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) videoGroups.forEach(group => group.pause());
});

(() => {
  const prepare = async image => {
    const page = image.closest(".image-page");
    if (page && !page.classList.contains("is-active")) return;
    const source = image.dataset.fullSrc;
    if (!source || image.dataset.loadingFull) return;
    image.dataset.loadingFull = "true";
    const full = new Image();
    full.src = source;
    try {
      await full.decode();
      image.src = source;
    } catch (_) {
      delete image.dataset.loadingFull;
    }
  };
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) prepare(entry.target);
    }
  }, {rootMargin: "1600px 0px"});
  document.querySelectorAll("img[data-full-src]").forEach(image => observer.observe(image));
  document.getElementById("image-distillation").addEventListener("gallerychange", () => {
    for (const image of document.querySelectorAll(".image-page.is-active img[data-full-src]")) {
      const rect = image.getBoundingClientRect();
      if (rect.top < innerHeight + 1600 && rect.bottom > -1600) prepare(image);
    }
  });
})();
