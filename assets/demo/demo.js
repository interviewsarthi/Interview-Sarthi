/* Demo strip: a short silent clip that loads and plays only while it is on screen, and the narrated video in a dialog.
 * Without scripting the button is a plain link to the video file. */
(function () {
  "use strict";
  var strip = document.querySelector("[data-demo]");
  if (!strip) return;
  var name = strip.getAttribute("data-demo");
  function track(event, place) { if (window.sarthiTrack) window.sarthiTrack(event, place ? { demo: name, place: place } : { demo: name }); }

  var clip = strip.querySelector("video[data-src]");
  var toggle = strip.querySelector(".demo-toggle");
  if (clip && toggle && "IntersectionObserver" in window) {
    var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches || (navigator.connection && navigator.connection.saveData);
    var wanted = !calm, onScreen = false, seen = false;
    var label = function () { toggle.textContent = wanted ? "Pause clip" : "Play clip"; };
    var apply = function () {
      if (!wanted || !onScreen) { clip.pause(); return; }
      if (!clip.src) clip.src = clip.getAttribute("data-src");
      var started = clip.play();
      if (started && started.catch) started.catch(function () { });
    };
    clip.addEventListener("playing", function () {
      clip.classList.add("on");
      if (!seen) { seen = true; track("demo_loop_seen"); }
    });
    toggle.addEventListener("click", function () { wanted = !wanted; label(); apply(); });
    label();
    toggle.hidden = false;
    var watch = function () {
      new IntersectionObserver(function (entries) {
        onScreen = entries[entries.length - 1].isIntersecting;
        apply();
      }, { threshold: 0.3 }).observe(clip.parentNode);
    };
    if (document.readyState === "complete") watch(); else window.addEventListener("load", watch);
  }

  var dialog = strip.querySelector("dialog");
  var video = dialog && dialog.querySelector("video");
  if (!dialog || !dialog.showModal) return;
  // the picture at the top of the page opens the same box as the strip
  document.querySelectorAll("[data-demo-open]").forEach(function (link) {
    link.addEventListener("click", function (event) {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      if (!video.src) video.src = link.href;
      dialog.showModal();
      if (clip) clip.pause();
      var started = video.play();
      if (started && started.catch) started.catch(function () { });
      track("demo_open", link.getAttribute("data-demo-open") || "strip");
    });
  });
  var finished = false;
  video.addEventListener("ended", function () { if (!finished) { finished = true; track("demo_finish"); } });
  dialog.querySelector(".demo-close").addEventListener("click", function () { dialog.close(); });
  // a click outside the box, or on its button, closes it (the "send me the link" sheet must not open behind it)
  dialog.addEventListener("click", function (event) {
    if (event.target === dialog || event.target.closest(".demo-bar a")) dialog.close();
  }, true);
  dialog.addEventListener("close", function () { video.pause(); if (clip && toggle && toggle.textContent === "Pause clip") clip.play().catch(function () { }); });
})();
