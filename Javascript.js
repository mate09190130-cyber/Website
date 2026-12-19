"use strict";

const overlay = document.getElementById("overlay");
const enterButton = document.getElementById("enterButton");
const video = document.getElementById("backgroundVideo");
const playerControls = document.getElementById("playerControls");
const playPauseButton = document.getElementById("playPauseButton");
const playPauseIcon = document.getElementById("playPauseIcon");
const muteButton = document.getElementById("muteButton");
const volumeIcon = document.getElementById("volumeIcon");
const volumeSlider = document.getElementById("volumeSlider");
const timeDisplay = document.getElementById("timeDisplay");

const icons = {
    play: '<path d="M8 5v14l11-7z"/>',
    pause: '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>',
    high: '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>',
    low: '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/>',
    mute: '<path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/>'
};

const state = { started: false, starting: false, lastVolume: 0.5 };

function getSafeVolume(value, fallback = 0.5) {
    const volume = Number(value);
    return Number.isFinite(volume)
        ? Math.min(1, Math.max(0, volume))
        : fallback;
}

function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${minutes}:${String(secs).padStart(2, "0")}`;
}

function setIcon(element, icon) {
    if (element) element.innerHTML = icon;
}

function updateControls() {
    if (!video) return;
    const paused = video.paused;
    setIcon(playPauseIcon, paused ? icons.play : icons.pause);
    playPauseButton?.setAttribute("aria-label", paused ? "Play video" : "Pause video");
    playPauseButton?.setAttribute("title", paused ? "Play" : "Pause");

    const muted = video.muted || video.volume === 0;
    setIcon(volumeIcon, muted ? icons.mute : video.volume < 0.5 ? icons.low : icons.high);
    muteButton?.setAttribute("aria-label", muted ? "Unmute video" : "Mute video");
    muteButton?.setAttribute("title", muted ? "Unmute" : "Mute");

    if (volumeSlider) volumeSlider.value = muted ? "0" : String(video.volume);
    if (timeDisplay) timeDisplay.textContent = `${formatTime(video.currentTime)} / ${formatTime(video.duration)}`;
}

async function startMedia() {
    if (!video || state.starting) return;
    state.starting = true;
    video.preload = "auto";
    video.load();
    overlay?.classList.add("hidden");
    playerControls?.classList.add("visible");

    try {
        video.muted = video.volume === 0;
        await video.play();
        state.started = true;
    } catch (error) {
        console.warn("Video could not start:", error);
        state.started = false;
        overlay?.classList.remove("hidden");
        playerControls?.classList.remove("visible");
        if (enterButton) enterButton.textContent = "Tap to retry";
    } finally {
        state.starting = false;
        updateControls();
    }
}

function togglePlayPause() {
    if (!video) return;
    if (!state.started) return void startMedia();
    if (video.paused) video.play().catch(() => undefined);
    else video.pause();
}

function toggleMute() {
    if (!video) return;
    if (video.muted || video.volume === 0) {
        video.muted = false;
        video.volume = state.lastVolume || 0.5;
    } else {
        state.lastVolume = video.volume;
        video.muted = true;
    }
    updateControls();
}

function setViewportHeight() {
    document.documentElement.style.setProperty("--vh", `${window.innerHeight * 0.01}px`);
}

document.addEventListener("DOMContentLoaded", () => {
    if (!video) return;
    video.preload = "none";
    video.volume = getSafeVolume(volumeSlider?.value);
    state.lastVolume = video.volume || state.lastVolume;
    video.disablePictureInPicture = true;
    setViewportHeight();
    updateControls();
});

overlay?.addEventListener("click", startMedia);
enterButton?.addEventListener("click", event => { event.stopPropagation(); startMedia(); });
playPauseButton?.addEventListener("click", togglePlayPause);
muteButton?.addEventListener("click", toggleMute);
volumeSlider?.addEventListener("input", event => {
    if (!video) return;
    const volume = getSafeVolume(event.target.value, video.volume);
    video.volume = volume;
    video.muted = volume === 0;
    if (volume > 0) state.lastVolume = volume;
    updateControls();
});

video?.addEventListener("timeupdate", updateControls);
video?.addEventListener("loadedmetadata", updateControls);
video?.addEventListener("play", updateControls);
video?.addEventListener("pause", updateControls);
video?.addEventListener("volumechange", updateControls);
video?.addEventListener("error", () => {
    if (!state.started) return;
    state.started = false;
    overlay?.classList.remove("hidden");
    playerControls?.classList.remove("visible");
    if (enterButton) enterButton.textContent = "Tap to retry";
});

document.addEventListener("keydown", event => {
    if (
        event.key === " " ||
        event.key === "Escape" ||
        event.key === "Tab"
    ) {
        event.preventDefault();
        event.stopPropagation();
        document.activeElement?.blur?.();
        return;
    }

    if (event.key === "Enter") {
        if (event.target instanceof HTMLInputElement) return;
        event.preventDefault();
        togglePlayPause();
    }
    if (event.key.toLowerCase() === "m") toggleMute();
});

window.addEventListener("resize", setViewportHeight, { passive: true });
