"use strict";
(() => {
  const navigation = document.querySelector(".section-nav");
  if (!navigation) return;
  const entries = [...navigation.querySelectorAll('a[href^="#"]')].map(link => {
    const target = document.getElementById(link.hash.slice(1));
    return {link, section: target?.closest("section") || target};
  }).filter(entry => entry.section);
  let queued = false;
  let current = null;
  function update() {
    queued = false;
    const compact = matchMedia("(max-width: 1000px)").matches;
    const threshold = compact ? navigation.getBoundingClientRect().bottom + 35 : 80;
    let active = entries[0];
    for (const entry of entries) {
      if (entry.section.getBoundingClientRect().top <= threshold) active = entry;
    }
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 3) active = entries.at(-1);
    if (!active || active === current) return;
    current = active;
    for (const entry of entries) {
      if (entry === active) entry.link.setAttribute("aria-current", "location");
      else entry.link.removeAttribute("aria-current");
    }
    if (compact) {
      const bounds = navigation.getBoundingClientRect();
      const selected = active.link.getBoundingClientRect();
      if (selected.left < bounds.left || selected.right > bounds.right) {
        navigation.scrollLeft += selected.left - bounds.left - 12;
      }
    }
  }
  function schedule() {
    if (!queued) { queued = true; requestAnimationFrame(update); }
  }
  addEventListener("scroll", schedule, {passive: true});
  addEventListener("resize", schedule);
  addEventListener("hashchange", schedule);
  update();
})();

(() => {
  const area = document.getElementById("video-benchmark");
  const tabs = [...area.querySelectorAll("[data-teacher]")];
  function select(tab) {
    const teacher = tab.dataset.teacher;
    for (const item of tabs) {
      item.setAttribute("aria-selected", String(item === tab));
      item.tabIndex = item === tab ? 0 : -1;
    }
    for (const group of area.querySelectorAll(".video-group")) {
      for (const cell of group.querySelectorAll("[data-branch]")) cell.hidden = cell.dataset.branch !== "shared" && cell.dataset.branch !== teacher;
      group.dispatchEvent(new Event("comparisonchange"));
    }
    area.querySelector(".teacher-heading").textContent = teacher === "ltx" ? "LTX-2.5" : "Wan2.1-14B";
    area.querySelector("[role=tabpanel]").setAttribute("aria-labelledby", tab.id);
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? tabs[0] : event.key === "End" ? tabs.at(-1) : tabs[1 - index];
      next.focus(); select(next);
    });
  });
})();

(() => {
  const area = document.getElementById("image-distillation");
  const viewport = area.querySelector(".image-carousel");
  const pages = [...area.querySelectorAll(".image-page")];
  const previous = area.querySelector(".image-previous");
  const next = area.querySelector(".image-next");
  const thumbnails = [...area.querySelectorAll(".image-thumbnail")];
  let current = 0;
  function resize() {
    viewport.style.height = `${pages[current].offsetHeight}px`;
  }
  function select(index, returnToTop = false) {
    current = (index + pages.length) % pages.length;
    pages.forEach((page, i) => {
      let distance = (i - current + pages.length) % pages.length;
      if (distance > pages.length / 2) distance -= pages.length;
      const active = distance === 0;
      page.classList.toggle("is-active", active);
      page.classList.toggle("is-distant", Math.abs(distance) > 1);
      page.setAttribute("aria-hidden", String(!active));
      page.inert = !active;
      page.style.transform = `translateX(${distance * 100}%) translateX(${distance * (matchMedia("(max-width: 520px)").matches ? 6 : 12)}px) scale(${active ? 1 : 0.98})`;
    });
    area.querySelector(".image-page-status").textContent = `Page ${current + 1} of ${pages.length}`;
    thumbnails.forEach((button, i) => button.setAttribute("aria-pressed", String(i === current)));
    resize();
    if (returnToTop) area.scrollIntoView({behavior: "instant", block: "start"});
    area.dispatchEvent(new Event("gallerychange"));
  }
  previous.addEventListener("click", () => select(current - 1));
  next.addEventListener("click", () => select(current + 1));
  area.querySelector(".carousel-side-previous").addEventListener("click", () => select(current - 1));
  area.querySelector(".carousel-side-next").addEventListener("click", () => select(current + 1));
  thumbnails.forEach((button, i) => button.addEventListener("click", () => select(i, true)));
  area.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    select(current + (event.key === "ArrowLeft" ? -1 : 1));
  });
  matchMedia("(max-width: 520px)").addEventListener("change", () => select(current));
  new ResizeObserver(resize).observe(area);
  for (const page of pages) new ResizeObserver(resize).observe(page);
  select(0);
})();

(() => {
  const area = document.getElementById("video-720p");
  const samples = [...area.querySelectorAll(".video-sample")];
  const buttons = [...area.querySelectorAll(".video-thumbnail")];
  const switches = [...area.querySelectorAll("[data-version-choice]")];
  let current = 0, version = "hopd", generation = 0;
  let userPaused = false, visible = false;
  let pendingSeek = null;
  const activeVideo = () => samples[current].querySelector(`video[data-version="${version}"]`);
  function pause() {
    generation++;
    area.querySelectorAll("video").forEach(video => video.pause());
  }
  videoGroups.push({pause});
  async function start(time) {
    const sample = samples[current], video = activeVideo();
    if (Number.isFinite(time)) pendingSeek = {video, time};
    videoGroups.forEach(group => group.pause());
    const request = generation;
    try {
      video.muted = true;
      video.preload = "auto";
      if (!video.getAttribute("src")) video.src = video.dataset.src;
      if (video.readyState === 0) {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => done(new Error("Video loading timed out")), 20000);
          const loaded = () => done();
          const failed = () => done(new Error("Video unavailable"));
          function done(error) {
            clearTimeout(timer);
            video.removeEventListener("loadedmetadata", loaded);
            video.removeEventListener("error", failed);
            error ? reject(error) : resolve();
          }
          video.addEventListener("loadedmetadata", loaded, {once: true});
          video.addEventListener("error", failed, {once: true});
        });
      }
      if (request !== generation) return;
      if (pendingSeek?.video === video && Number.isFinite(video.duration)) {
        video.currentTime = Math.min(pendingSeek.time, Math.max(0, video.duration - 0.01));
        pendingSeek = null;
      }
      await video.play();
      if (request !== generation) {
        if (video !== activeVideo() || document.hidden || userPaused || !visible) video.pause();
        return;
      }
      sample.querySelector(".video-status").textContent = "";
    } catch (error) {
      if (request === generation && error.name !== "AbortError") sample.querySelector(".video-status").textContent = "Select Play to start.";
    }
  }
  samples.forEach(sample => {
    const play = sample.querySelector(".group-play");
    const progress = sample.querySelector(".group-progress");
    play.addEventListener("click", () => {
      userPaused = !activeVideo().paused;
      if (userPaused) pause(); else start();
    });
    sample.querySelectorAll("video").forEach(video => {
      video.addEventListener("play", () => { if (video === activeVideo()) play.textContent = "Pause"; });
      video.addEventListener("pause", () => { if (video === activeVideo()) play.textContent = "Play"; });
      video.addEventListener("timeupdate", () => {
        if (video === activeVideo() && video.duration) progress.value = String(video.currentTime / video.duration * 100);
      });
    });
    progress.addEventListener("input", () => {
      const video = activeVideo();
      if (Number.isFinite(video.duration)) video.currentTime = video.duration * Number(progress.value) / 100;
    });
  });
  buttons.forEach((button, index) => button.addEventListener("click", () => {
    pause(); current = index; userPaused = false;
    samples.forEach((sample, i) => { sample.hidden = i !== index; });
    buttons.forEach((item, i) => item.setAttribute("aria-pressed", String(i === index)));
    start(0);
  }));
  switches.forEach(button => button.addEventListener("click", () => {
    if (button.dataset.versionChoice === version) return;
    const time = activeVideo().currentTime;
    pause(); version = button.dataset.versionChoice; userPaused = false;
    switches.forEach(item => item.setAttribute("aria-pressed", String(item === button)));
    area.querySelectorAll("[data-version]").forEach(item => { item.hidden = item.dataset.version !== version; });
    start(time);
  }));
  new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    if (visible && !userPaused && !document.hidden) start(); else pause();
  }, {threshold: 0.15}).observe(area.querySelector(".video-stage"));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && visible && !userPaused) start();
  });
})();

requestAnimationFrame(() => {
  setTimeout(() => {
    const script = document.createElement("script");
    script.src = document.body.dataset.previewBundle;
    script.async = true;
    document.head.append(script);
  }, 0);
});
