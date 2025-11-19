(function (global) {
  global.AIRO = global.AIRO || {};
  global.AIRO.API = {
    retrieve: function (entityName, recordId, query = '', successCallback = () => {}, errorCallback = () => {}) {
      if (!global.AIRO.HttpClient) {
        console.error("AIRO.HttpClient is not available.");
        return;
      }

      const queryString = query ? (query.startsWith('?') ? query : `?${query}`) : '';
      const url = `/api/adata/${entityName}/${recordId}${queryString}`;

      global.AIRO.HttpClient
        .get(url)
        .then((res) => successCallback(res))
        .catch((err) => errorCallback(err));
    },

    retrieveMultiple: function (entityName, query = '', successCallback = () => {}, errorCallback = () => {}) {
      if (!global.AIRO.HttpClient) {
        console.error("AIRO.HttpClient is not available.");
        return;
      }
      
      const queryString = query ? (query.startsWith('?') ? query : `?${query}`) : '';
      const url = `/api/adata/${entityName}/${queryString}`;

      global.AIRO.HttpClient
        .get(url)
        .then((res) => successCallback(res))
        .catch((err) => errorCallback(err));
    },

    create: function (entityName, data = {}, successCallback = () => {}, errorCallback = () => {}) {
      if (!global.AIRO.HttpClient) {
        console.error("AIRO.HttpClient is not available.");
        return;
      }

      global.AIRO.HttpClient
        .post(`/api/adata/${entityName}`, data)
        .then((res) => successCallback(res))
        .catch((err) => errorCallback(err));
    },

    triggerPulsar: function (pulsarName, entityName, recordId, successCallback = () => {}, errorCallback = () => {}) {
      if (!global.AIRO.HttpClient) {
        console.error("AIRO.HttpClient is not available.");
        return;
      }

      var data = {
        pulsarName: pulsarName,
        entityName: entityName,
        recordId: recordId
      }

      global.AIRO.HttpClient
        .post(`/api/dynamic-operation/trigger-pulsar`, data)
        .then((res) => successCallback(res))
        .catch((err) => errorCallback(err));
    },

    update: function (entityName, recordId, data = {}, successCallback = () => {}, errorCallback = () => {}) {
      if (!global.AIRO.HttpClient) {
        console.error("AIRO.HttpClient is not available.");
        return;
      }

      global.AIRO.HttpClient
        .put(`/api/adata/${entityName}/${recordId}`, data)
        .then((res) => successCallback(res))
        .catch((err) => errorCallback(err));
    },

    delete: function (entityName, recordId, successCallback = () => {}, errorCallback = () => {}) {
      if (!global.AIRO.HttpClient) {
        console.error("AIRO.HttpClient is not available.");
        return;
      }

      // Uses PATCH to perform a soft-delete (e.g., set status to 'archived')
      global.AIRO.HttpClient
        .delete(`/api/adata/${entityName}/${recordId}`)
        .then((res) => successCallback(res))
        .catch((err) => errorCallback(err));
    }
  };
})(typeof window !== "undefined" ? window : globalThis);