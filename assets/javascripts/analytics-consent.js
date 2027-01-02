  (() => {
    const storageKey = "slides-analytics-consent";
    const restrictedRegions = [
      "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE",
      "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
      "IS", "LI", "NO", "GB", "CH",
    ];
    const deniedAds = {
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    };

    window.dataLayer = window.dataLayer || [];
    function gtag() {
      window.dataLayer.push(arguments);
    }

    gtag("consent", "default", {
      analytics_storage: "denied",
      ...deniedAds,
      region: restrictedRegions,
    });
    gtag("consent", "default", {
      analytics_storage: "granted",
      ...deniedAds,
    });

    // content_group goes in each page's gtag config call (GA4 ignores it in set()):
    // the blog in overrides/partials/integrations/analytics/google.html,
    // the subnet calculator in azure-subnets.html, slides in /slides/.

    function readPreference() {
      try {
        const saved = localStorage.getItem(storageKey);
        return saved === "granted" || saved === "denied" ? saved : null;
      } catch (error) {
        console.warn("Could not read the analytics preference.", error);
        return null;
      }
    }

    function updateConsent(choice) {
      gtag("consent", "update", { analytics_storage: choice, ...deniedAds });
    }

    window.blogAnalyticsConsent = {
      preference: readPreference(),
      setPreference(choice) {
        this.preference = choice;
        updateConsent(choice);
        try {
          localStorage.setItem(storageKey, choice);
          return true;
        } catch (error) {
          console.warn("Could not save the analytics preference.", error);
          return false;
        }
      },
    };
    if (window.blogAnalyticsConsent.preference !== null)
      updateConsent(window.blogAnalyticsConsent.preference);
  })();
