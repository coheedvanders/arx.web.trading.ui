(function (global) {
  global.AIRO = global.AIRO || {};
  global.AIRO.Page = {
    goTo: function (path, isPreserveQuery = true) {
      if (!global.__AIRO_ROUTER__) {
        console.warn("Vue router is not available globally.");
        return;
      }

      const router = global.__AIRO_ROUTER__;
      const current = router.currentRoute.value;

      // clone current queries if preserving
      const newQuery = isPreserveQuery ? { ...current.query } : {};

      let newPath = path;

      // Prepend navigation if needed
      if (current.params?.navigation && !newPath.startsWith('/' + current.params.navigation)) {
        newPath = `/${current.params.navigation}/${current.params.action_id}/${newPath.replace(/^\/+/, '')}`;
      }

      // Split path and query string
      const [pathPart, queryString] = newPath.split('?');
      newPath = pathPart;

      if (queryString) {
        const urlParams = new URLSearchParams(queryString);
        for (const [key, value] of urlParams) {
          newQuery[key] = value; // override or add
        }
      }

      router.replace({
        path: newPath,
        query: newQuery
      });
    },

    getPageType: function(){
      return "pagetype"
    },
    
    getCurrentUserId: function() {
      return localStorage.getItem("uid");
    }
  };
})(typeof window !== "undefined" ? window : globalThis);