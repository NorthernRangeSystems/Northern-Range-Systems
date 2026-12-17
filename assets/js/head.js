// Runs before the page renders. Marks JavaScript as available and loads
// Google Analytics unless the visitor has opted out on the privacy page.
(function () {
  "use strict";

  document.documentElement.classList.add("has-js");

  var measurementId = "G-Y0L9CV3XEL";
  var containerId = "GTM-KH95DWRK";
  var optedOut = navigator.globalPrivacyControl === true;

  try {
    optedOut = optedOut || window.localStorage.getItem("nrs-analytics") === "off";
  } catch (error) {
    // Storage is unavailable; the opt-out cannot have been set.
  }

  if (optedOut) return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function () {
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  // No advertising features, as the privacy policy says.
  window.gtag("config", measurementId, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false
  });

  function loadScript(src) {
    var script = document.createElement("script");
    script.async = true;
    script.src = src;
    document.head.appendChild(script);
  }

  loadScript("https://www.googletagmanager.com/gtag/js?id=" + measurementId);

  // Google Tag Manager container.
  window.dataLayer.push({ "gtm.start": new Date().getTime(), event: "gtm.js" });
  loadScript("https://www.googletagmanager.com/gtm.js?id=" + containerId);
})();
