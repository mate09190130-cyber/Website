"use strict";

const overlay = document.getElementById("overlay");
const enterButton = document.getElementById("enterButton");
const video = document.getElementById("backgroundVideo");
const audio = document.getElementById("backgroundAudio");
const media = audio || video;
const muteButton = document.getElementById("muteButton");
const volumeIcon = document.getElementById("volumeIcon");

const icons = {
    high: "M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z",
    mute: "M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"
};

const state = { started: false, starting: false };

const mediaSessionArtwork = [
    { src: "media-artwork.png", sizes: "512x512", type: "image/png" }
];

function updateMuteButton() {
    const muted = media.muted;
    const label = muted ? "Unmute video" : "Mute video";
    muteButton.setAttribute("aria-label", label);
    muteButton.title = label;
    volumeIcon.querySelector("path").setAttribute("d", muted ? icons.mute : icons.high);
}

function syncVideoToAudio(shouldPlay = false) {
    if (!audio || !video) return Promise.resolve();

    if (Math.abs(video.currentTime - audio.currentTime) > 0.25) {
        video.currentTime = audio.currentTime;
    }

    if (!shouldPlay || document.hidden || audio.paused) return Promise.resolve();
    return video.play().catch(() => undefined);
}

function pauseMedia() {
    media?.pause();
    video?.pause();
    updateMediaSession();
}

function seekMedia(time) {
    if (!media || !Number.isFinite(time)) return;
    const duration = Number.isFinite(media.duration) ? media.duration : time;
    const targetTime = Math.max(0, Math.min(time, duration));
    media.currentTime = targetTime;
    if (video) video.currentTime = targetTime;
    updateMediaSession();
}

function updateMediaSession() {
    if (!media || !("mediaSession" in navigator)) return;

    navigator.mediaSession.playbackState = media.paused ? "paused" : "playing";

    if (!Number.isFinite(media.duration) || media.duration <= 0) return;
    try {
        navigator.mediaSession.setPositionState({
            duration: media.duration,
            playbackRate: media.playbackRate,
            position: Math.min(media.currentTime, media.duration)
        });
    } catch {
        // Older mobile browsers may not support position state for streamed media.
    }
}

function configureMediaSession() {
    if (!("mediaSession" in navigator)) return;

    if ("MediaMetadata" in window) {
        navigator.mediaSession.metadata = new MediaMetadata({
            title: "mateee",
            artist: "mateee",
            album: "mateee.xyz",
            artwork: mediaSessionArtwork
        });
    }

    const handlers = {
        play: () => { startMedia(); },
        pause: pauseMedia,
        seekbackward: details => { seekMedia((media?.currentTime || 0) - (details.seekOffset || 10)); },
        seekforward: details => { seekMedia((media?.currentTime || 0) + (details.seekOffset || 10)); },
        seekto: details => { if (details.seekTime !== undefined) seekMedia(details.seekTime); }
    };

    Object.entries(handlers).forEach(([action, handler]) => {
        try {
            navigator.mediaSession.setActionHandler(action, handler);
        } catch {
            // Unsupported actions are optional and safely ignored.
        }
    });
}

async function startMedia() {
    if (!media || state.starting) return;
    state.starting = true;

    if (!state.started) {
        video?.setAttribute("preload", "auto");
        audio?.setAttribute("preload", "auto");
        video?.load();
        audio?.load();
    }

    overlay?.classList.add("hidden");
    muteButton?.classList.add("visible");

    try {
        if (video) video.muted = true;
        await media.play();
        state.started = true;
        await syncVideoToAudio(true);
    } catch (error) {
        console.warn("Media could not start:", error);
        state.started = false;
        overlay?.classList.remove("hidden");
        muteButton?.classList.remove("visible");
        if (enterButton) enterButton.textContent = "Tap to retry";
    } finally {
        state.starting = false;
        updateMediaSession();
    }
}

function togglePlayPause() {
    if (!media) return;
    if (!state.started) return void startMedia();
    if (media.paused) startMedia();
    else pauseMedia();
}

function toggleMute() {
    media.muted = !media.muted;
}

function setViewportHeight() {
    document.documentElement.style.setProperty("--vh", `${window.innerHeight * 0.01}px`);
}

document.addEventListener("DOMContentLoaded", () => {
    if (!media) return;
    video?.setAttribute("preload", "none");
    audio?.setAttribute("preload", "none");
    media.volume = 0.5;
    updateMuteButton();
    if (video) {
        video.muted = true;
        video.disablePictureInPicture = true;
    }
    setViewportHeight();
    configureMediaSession();
    updateMediaSession();
});

overlay?.addEventListener("click", startMedia);
enterButton?.addEventListener("click", event => { event.stopPropagation(); startMedia(); });
muteButton?.addEventListener("click", toggleMute);
media?.addEventListener("timeupdate", () => {
    syncVideoToAudio();
    updateMediaSession();
});
media?.addEventListener("loadedmetadata", updateMediaSession);
media?.addEventListener("play", () => {
    syncVideoToAudio(true);
    updateMediaSession();
});
media?.addEventListener("pause", updateMediaSession);
media?.addEventListener("volumechange", updateMuteButton);
media?.addEventListener("error", () => {
    if (!state.started) return;
    state.started = false;
    overlay?.classList.remove("hidden");
    muteButton?.classList.remove("visible");
    if (enterButton) enterButton.textContent = "Tap to retry";
});

document.addEventListener("visibilitychange", () => {
    if (!document.hidden && state.started && !media?.paused) {
        syncVideoToAudio(true);
    }
});

document.addEventListener("keydown", event => {
    if (event.target === muteButton && (event.key === "Enter" || event.key === " ")) return;
    if (event.key === " " || event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        document.activeElement?.blur?.();
        return;
    }

    if (event.key === "Enter") {
        event.preventDefault();
        togglePlayPause();
    }
    if (event.key.toLowerCase() === "m") toggleMute();
});

window.addEventListener("resize", setViewportHeight, { passive: true });
